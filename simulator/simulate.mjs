// Pocketplan traffic simulator.
//
// Each simulated visitor goes through the same steps as a real one in the app:
//   1. identify with a fresh ID            -> Flagsmith buckets them into `control` or `decoy`
//   2. getExperimentFlag('pricing_layout')  -> records the exposure, tells us which plans they see
//   3. maybe buy a plan                     -> trackEvent('plan_purchased', { value: price }) (+ 'pro_purchased')
//
// Flagsmith decides the bucket; this script only decides how a visitor *behaves* once they
// see a layout. The behaviour model below is our assumption, written down so it can be
// checked against what Flagsmith reports. Flagsmith never sees these numbers, only events.
//
// Usage:
//   node simulate.mjs --users 2000 [--concurrency 16] [--dry-run]
//   FLAGSMITH_ENVIRONMENT_ID can be set, otherwise it is read from ../app/.env.local

import { createFlagsmithInstance } from '@flagsmith/flagsmith/isomorphic'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

const FLAG = 'pricing_layout'
const PRICES = { starter: 12, plus: 26, pro: 29 }

// ---- Behaviour model (assumptions) -------------------------------------------------------
// Visitors come in three kinds. `buy` is the chance they buy anything; `choice` is how they
// split between plans for each layout. The decoy (Plus at $26) mostly changes what
// "regular" travellers pick: next to Plus, Pro looks like a bargain. A few visitors are
// put off by the extra choice, so the decoy layout's buy rate is slightly lower.
const PERSONAS = [
  {
    name: 'budget', share: 0.45,
    buy: { control: 0.12, decoy: 0.115 },
    choice: { control: { starter: 0.9, pro: 0.1 }, decoy: { starter: 0.8, plus: 0.03, pro: 0.17 } },
  },
  {
    name: 'regular', share: 0.4,
    buy: { control: 0.2, decoy: 0.19 },
    choice: { control: { starter: 0.6, pro: 0.4 }, decoy: { starter: 0.22, plus: 0.06, pro: 0.72 } },
  },
  {
    name: 'enthusiast', share: 0.15,
    buy: { control: 0.3, decoy: 0.3 },
    choice: { control: { starter: 0.15, pro: 0.85 }, decoy: { starter: 0.1, plus: 0.03, pro: 0.87 } },
  },
]

// ---- CLI args --------------------------------------------------------------------------------
const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i === -1 ? fallback : args[i + 1]
}
const USERS = Number(arg('users', 2000))
const CONCURRENCY = Number(arg('concurrency', 16))
const DRY_RUN = args.includes('--dry-run')

function envKey() {
  if (process.env.FLAGSMITH_ENVIRONMENT_ID) return process.env.FLAGSMITH_ENVIRONMENT_ID
  try {
    const text = readFileSync(new URL('../app/.env.local', import.meta.url), 'utf8')
    const m = text.match(/^VITE_FLAGSMITH_ENVIRONMENT_ID=(.+)$/m)
    if (m) return m[1].trim()
  } catch {}
  throw new Error('Set FLAGSMITH_ENVIRONMENT_ID or create app/.env.local')
}

function pick(weights) {
  let r = Math.random()
  for (const [key, w] of Object.entries(weights)) {
    if ((r -= w) < 0) return key
  }
  return Object.keys(weights).at(-1)
}

function behave(layout) {
  const persona = pick(Object.fromEntries(PERSONAS.map((p) => [p.name, p.share])))
  const p = PERSONAS.find((x) => x.name === persona)
  const plan = Math.random() < p.buy[layout] ? pick(p.choice[layout]) : null
  return { persona, plan }
}

// ---- Expected outcome from the model (so results can be sanity-checked) ---------------------
function expected(layout) {
  let buy = 0, revenue = 0, pro = 0
  for (const p of PERSONAS) {
    buy += p.share * p.buy[layout]
    for (const [plan, w] of Object.entries(p.choice[layout])) {
      revenue += p.share * p.buy[layout] * w * PRICES[plan]
      if (plan === 'pro') pro += p.share * p.buy[layout] * w
    }
  }
  return { buy, revenue, pro }
}

// ---- Run -------------------------------------------------------------------------------------
const stats = {
  control: { visitors: 0, buyers: 0, revenue: 0, pro: 0 },
  decoy: { visitors: 0, buyers: 0, revenue: 0, pro: 0 },
  notEnrolled: 0,
}

function record(layout, plan) {
  const s = stats[layout]
  s.visitors++
  if (plan) {
    s.buyers++
    s.revenue += PRICES[plan]
    if (plan === 'pro') s.pro++
  }
}

async function worker(id, count, key) {
  const fs = createFlagsmithInstance()
  let initialised = false
  for (let i = 0; i < count; i++) {
    const identity = `sim_${randomUUID()}`
    if (!initialised) {
      await fs.init({ environmentID: key, identity, enableEvents: true })
      initialised = true
    } else {
      await fs.identify(identity)
    }
    const flag = fs.getExperimentFlag(FLAG) // records the exposure
    if (!flag?.experiment?.inExperiment) {
      stats.notEnrolled++
      continue
    }
    const layout = flag.value === 'decoy' ? 'decoy' : 'control'
    const { plan } = behave(layout)
    if (plan) {
      fs.trackEvent('plan_purchased', { identifier: identity, value: PRICES[plan], metadata: { plan } })
      if (plan === 'pro') fs.trackEvent('pro_purchased', { identifier: identity })
    }
    record(layout, plan)
  }
  await fs.close(30_000) // sends any buffered events before the worker exits
}

function report() {
  const row = (name, s) => {
    const rate = s.visitors ? (100 * s.buyers) / s.visitors : 0
    const rpv = s.visitors ? s.revenue / s.visitors : 0
    const pro = s.visitors ? (100 * s.pro) / s.visitors : 0
    return `${name.padEnd(8)} visitors ${String(s.visitors).padStart(5)}  buy ${rate.toFixed(1).padStart(5)}%  revenue/visitor $${rpv.toFixed(2)}  pro ${pro.toFixed(1)}%`
  }
  console.log(row('control', stats.control))
  console.log(row('decoy', stats.decoy))
  if (stats.notEnrolled) console.log(`not enrolled (experiment not running?): ${stats.notEnrolled}`)
}

console.log('Model expectation (per visitor):')
for (const layout of ['control', 'decoy']) {
  const e = expected(layout)
  console.log(`  ${layout.padEnd(8)} buy ${(100 * e.buy).toFixed(1)}%  revenue/visitor $${e.revenue.toFixed(2)}  pro ${(100 * e.pro).toFixed(1)}%`)
}

if (DRY_RUN) {
  // Simulate locally with a 50/50 coin flip instead of Flagsmith, to preview the numbers.
  for (let i = 0; i < USERS; i++) {
    const layout = Math.random() < 0.5 ? 'control' : 'decoy'
    record(layout, behave(layout).plan)
  }
  console.log(`\nDry run, ${USERS} visitors, nothing sent:`)
  report()
} else {
  const key = envKey()
  console.log(`\nSending ${USERS} visitors to Flagsmith with ${CONCURRENCY} workers…`)
  const started = Date.now()
  const per = Math.ceil(USERS / CONCURRENCY)
  const progress = setInterval(() => {
    const done = stats.control.visitors + stats.decoy.visitors + stats.notEnrolled
    process.stdout.write(`\r  ${done}/${USERS} visitors`)
  }, 1000)
  await Promise.all(
    Array.from({ length: CONCURRENCY }, (_, w) => worker(w, Math.min(per, USERS - w * per), key)),
  )
  clearInterval(progress)
  console.log(`\nDone in ${((Date.now() - started) / 1000).toFixed(0)}s. What was sent:`)
  report()
}
