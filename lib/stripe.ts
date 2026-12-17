import 'server-only'

import Stripe from 'stripe'

let stripe: Stripe | null = null

export function getStripe() {
  const secretKey = process.env.STRIPE_SECRET_KEY

  if (!secretKey) {
    throw new Error('Missing STRIPE_SECRET_KEY')
  }

  // A preview must never create live purchases, even if it inherits production keys.
  if (process.env.VERCEL_ENV === 'preview' && !/^(sk|rk)_test_/.test(secretKey)) {
    throw new Error('Test credentials are required for preview checkout')
  }

  if (!stripe) {
    stripe = new Stripe(secretKey, {
      apiVersion: Stripe.API_VERSION,
      typescript: true,
    })
  }

  return stripe
}
