// The plans shown on the pricing page.
// The experiment flag `pricing_layout` decides which set a visitor sees:
//   control -> Starter + Pro
//   decoy   -> Starter + Plus + Pro   (Plus is the decoy: almost Pro's price, far less value)

export type PlanId = 'starter' | 'plus' | 'pro'

export interface Plan {
  id: PlanId
  name: string
  price: number // USD per month, also sent as the event value for the revenue metric
  tagline: string
  features: string[]
}

export const PLANS: Record<PlanId, Plan> = {
  starter: {
    id: 'starter',
    name: 'Starter',
    price: 12,
    tagline: 'For the occasional weekend trip.',
    features: ['5 AI trip plans a month', 'Day-by-day itineraries', 'PDF export'],
  },
  plus: {
    id: 'plus',
    name: 'Plus',
    price: 26,
    tagline: 'More plans for frequent travellers.',
    features: ['15 AI trip plans a month', 'Day-by-day itineraries', 'PDF export'],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    price: 29,
    tagline: 'Everything, for people who live to travel.',
    features: [
      'Unlimited AI trip plans',
      'Day-by-day itineraries',
      'PDF export',
      'Live re-planning when plans change',
      'Offline maps',
      'Plan trips together with friends',
    ],
  },
}

export type Layout = 'control' | 'decoy'

export const LAYOUTS: Record<Layout, PlanId[]> = {
  control: ['starter', 'pro'],
  decoy: ['starter', 'plus', 'pro'],
}
