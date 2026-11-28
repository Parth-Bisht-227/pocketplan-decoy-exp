import { useEffect, useState } from 'react'
import { LAYOUTS, PLANS, type Plan } from './plans'
import { getPurchasedPlan, loadAssignment, resetVisitor, trackPurchase, type Assignment } from './flagsmith'

const showDebug = new URLSearchParams(location.search).has('debug')

export default function App() {
  const [assignment, setAssignment] = useState<Assignment | null>(null)
  const [checkout, setCheckout] = useState<Plan | null>(null)
  const [purchased, setPurchased] = useState<string | null>(getPurchasedPlan)

  useEffect(() => {
    loadAssignment().then(setAssignment)
  }, [])

  return (
    <div className="page">
      <header className="nav">
        <span className="logo">
          <span className="logo-mark" aria-hidden>✈</span> Pocketplan
        </span>
      </header>

      <main>
        <section className="hero">
          <p className="eyebrow">Pricing</p>
          <h1>Plan the trip in minutes,<br />not over the weekend.</h1>
          <p className="lede">
            Pocketplan's AI builds day-by-day itineraries around your budget and pace.
            Pick a plan and start packing.
          </p>
        </section>

        {assignment ? (
          <PlanGrid layout={assignment.layout} purchased={purchased} onChoose={setCheckout} />
        ) : (
          <div className="loading" aria-live="polite">Loading plans…</div>
        )}

        <p className="fineprint">Billed monthly in USD. Cancel any time.</p>
      </main>

      {/* Same on both layouts, so it can't favour either variant. */}
      <footer className="disclosure">
        Pocketplan is a demo product for a pricing experiment built for{' '}
        <a href="https://www.wemakedevs.org/hackathons/flagsmith" target="_blank" rel="noreferrer">
          Toggle Wars
        </a>
        , the Flagsmith Experimentation Hackathon. Nothing is sold or charged.{' '}
        <a href="https://github.com/Parth-Bisht-227/pocketplan-decoy-exp" target="_blank" rel="noreferrer">
          Source on GitHub
        </a>
      </footer>

      {checkout && (
        <CheckoutModal
          plan={checkout}
          onPurchased={() => setPurchased(checkout.id)}
          onClose={() => setCheckout(null)}
        />
      )}
      {showDebug && assignment && <DebugPanel assignment={assignment} />}
    </div>
  )
}

function PlanGrid({
  layout,
  purchased,
  onChoose,
}: {
  layout: Assignment['layout']
  purchased: string | null
  onChoose: (p: Plan) => void
}) {
  const plans = LAYOUTS[layout].map((id) => PLANS[id])
  return (
    <section className={`plans plans-${plans.length}`} aria-label="Plans">
      {plans.map((plan) => (
        <article key={plan.id} className={`plan ${plan.id === 'pro' ? 'plan-featured' : ''}`}>
          <h2>{plan.name}</h2>
          <p className="tagline">{plan.tagline}</p>
          <p className="price">
            <span className="amount">${plan.price}</span>
            <span className="per">/month</span>
          </p>
          <button className="choose" onClick={() => onChoose(plan)} disabled={purchased !== null}>
            {purchased === plan.id ? 'Your plan' : `Choose ${plan.name}`}
          </button>
          <ul>
            {plan.features.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </article>
      ))}
    </section>
  )
}

function CheckoutModal({
  plan,
  onPurchased,
  onClose,
}: {
  plan: Plan
  onPurchased: () => void
  onClose: () => void
}) {
  const [state, setState] = useState<'confirm' | 'paying' | 'done'>('confirm')

  async function pay() {
    setState('paying')
    await trackPurchase(plan)
    onPurchased()
    setState('done')
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="checkout-title" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        {state === 'done' ? (
          <>
            <p className="done-mark" aria-hidden>✓</p>
            <h2 id="checkout-title">You're on {plan.name}</h2>
            <p className="modal-sub">Your first trip plan is one prompt away.</p>
            <button className="choose" onClick={onClose}>Start planning</button>
          </>
        ) : (
          <>
            <h2 id="checkout-title">Checkout</h2>
            <div className="summary">
              <span>Pocketplan {plan.name}</span>
              <strong>${plan.price}/month</strong>
            </div>
            <p className="modal-sub">
              Demo store: no card details are collected and nothing is charged.
            </p>
            <button className="choose" onClick={pay} disabled={state === 'paying'}>
              {state === 'paying' ? 'Processing…' : `Pay $${plan.price}/month`}
            </button>
            <button className="link" onClick={onClose}>Back to plans</button>
          </>
        )}
      </div>
    </div>
  )
}

// Visible with ?debug in the URL: handy for the demo video and for checking bucketing.
function DebugPanel({ assignment }: { assignment: Assignment }) {
  return (
    <aside className="debug">
      <div><span>visitor</span> {assignment.visitorId.slice(0, 16)}…</div>
      <div><span>layout</span> {assignment.layout}</div>
      <div><span>in experiment</span> {String(assignment.inExperiment)}</div>
      <button
        onClick={async () => {
          await resetVisitor()
          location.reload()
        }}
      >
        New visitor
      </button>
    </aside>
  )
}
