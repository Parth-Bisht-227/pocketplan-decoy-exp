import flagsmith from '@flagsmith/flagsmith'
import type { Layout, Plan } from './plans'

// The experiment flag. Its variant decides which pricing layout a visitor sees.
export const EXPERIMENT_FLAG = 'pricing_layout'

const ENV_ID = import.meta.env.VITE_FLAGSMITH_ENVIRONMENT_ID as string | undefined
const VISITOR_KEY = 'pocketplan_visitor_id'

// Visitors are anonymous, so each browser gets a persistent random ID.
// Flagsmith buckets by this ID, so the same visitor always sees the same layout,
// and exposures and purchases are joined on it.
export function getVisitorId(): string {
  let id = localStorage.getItem(VISITOR_KEY)
  if (!id) {
    id = `web_${crypto.randomUUID()}`
    localStorage.setItem(VISITOR_KEY, id)
  }
  return id
}

const PURCHASE_KEY = 'pocketplan_plan'

// One purchase per visitor, like a real subscription: the plan is remembered in the browser.
export function getPurchasedPlan(): string | null {
  return localStorage.getItem(PURCHASE_KEY)
}

// "New visitor" in the debug panel: send anything buffered, then forget this visitor.
export async function resetVisitor() {
  await flagsmith.flushEvents().catch(() => {})
  localStorage.removeItem(VISITOR_KEY)
  localStorage.removeItem(PURCHASE_KEY)
}

export interface Assignment {
  layout: Layout
  inExperiment: boolean
  visitorId: string
}

let ready: Promise<Assignment> | null = null

// Initialise once (React StrictMode runs effects twice in development).
export function loadAssignment(): Promise<Assignment> {
  if (!ready) ready = init()
  return ready
}

async function init(): Promise<Assignment> {
  const visitorId = getVisitorId()
  if (!ENV_ID) {
    console.warn('VITE_FLAGSMITH_ENVIRONMENT_ID is not set: showing the control layout')
    return { layout: 'control', inExperiment: false, visitorId }
  }
  try {
    await flagsmith.init({
      environmentID: ENV_ID,
      identity: visitorId,
      enableEvents: true, // needed for exposures and conversion events
    })
  } catch (err) {
    console.error('Flagsmith init failed: showing the control layout', err)
    return { layout: 'control', inExperiment: false, visitorId }
  }
  // Evaluates the flag AND records the exposure ("this visitor saw this layout").
  // Called right before the pricing table renders, which is where the visitor experiences it.
  const flag = flagsmith.getExperimentFlag(EXPERIMENT_FLAG)
  const layout: Layout = flag?.value === 'decoy' ? 'decoy' : 'control'
  // Events are batched every ~10s. Send the exposure now, so a visitor who leaves or
  // reloads quickly is still counted (otherwise the experiment under-counts bounces).
  void flagsmith.flushEvents()
  // Best effort for anything still buffered when the tab is hidden or closed.
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flagsmith.flushEvents()
  })
  return { layout, inExperiment: Boolean(flag?.experiment?.inExperiment), visitorId }
}

// Conversion events. Names must match the metrics in Flagsmith exactly.
//   plan_purchased (value = monthly price) -> "Revenue per visitor" (sum) and "Purchase rate" (occurrence)
//   pro_purchased                          -> "Pro plan chosen" (occurrence)
export async function trackPurchase(plan: Plan) {
  localStorage.setItem(PURCHASE_KEY, plan.id)
  if (!ENV_ID) return
  flagsmith.trackEvent('plan_purchased', { value: plan.price, metadata: { plan: plan.id } })
  if (plan.id === 'pro') flagsmith.trackEvent('pro_purchased')
  // Events are batched every ~10s; send now so a closed tab doesn't lose the purchase.
  await flagsmith.flushEvents()
}
