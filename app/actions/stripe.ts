'use server'

import { getStripe } from '@/lib/stripe'
import { PRODUCTS } from '@/lib/products'
import { z } from 'zod'

const cart = z.array(z.object({
  productId: z.string().max(64).refine(id => PRODUCTS.some(product => product.id === id)),
  quantity: z.number().int().min(1).max(99),
}).strict()).min(1).max(PRODUCTS.length).refine(items =>
  new Set(items.map(item => item.productId)).size === items.length
)


type CheckoutItem = {
  productId: string
  quantity: number
}

type CheckoutSessionResult =
  | { clientSecret: string }
  | { error: string }

interface CheckoutLineItem {
  price_data: {
    currency: 'usd'
    product_data: {
      name: string
      description: string
      metadata: {
        product_id: string
      }
    }
    unit_amount: number
  }
  quantity: number
}

function buildLineItem(item: CheckoutItem): CheckoutLineItem {
  const product = PRODUCTS.find((p) => p.id === item.productId)
  if (!product) {
    throw new Error(`Product with id "${item.productId}" not found`)
  }

  if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
    throw new Error(`Invalid quantity for "${product.name}"`)
  }

  return {
    price_data: {
      currency: 'usd',
      product_data: {
        name: product.name,
        description: product.description,
        metadata: {
          product_id: product.id,
        },
      },
      unit_amount: product.priceInCents,
    },
    quantity: item.quantity,
  }
}

export async function startCheckoutSession(productId: string): Promise<CheckoutSessionResult> {
  return startMultiProductCheckoutSession([{ productId, quantity: 1 }])
}

export async function startMultiProductCheckoutSession(
  items: CheckoutItem[],
): Promise<CheckoutSessionResult> {
  const parsed = cart.safeParse(items)
  if (!parsed.success) {
    return { error: 'Please check the products and quantities in your order.' }
  }

  try {
    const lineItems = parsed.data.map(buildLineItem)
    const stripe = getStripe()

    const session = await stripe.checkout.sessions.create({
      ui_mode: 'embedded_page',
      redirect_on_completion: 'never',
      line_items: lineItems,
      mode: 'payment',
      shipping_address_collection: {
        allowed_countries: ['US'],
      },
      metadata: {
        product_ids: parsed.data.map((item) => item.productId).join(','),
      },
    })

    if (!session.client_secret) {
      throw new Error('Failed to create checkout session - no client secret returned')
    }
    return { clientSecret: session.client_secret }
  } catch {
    console.error('[checkout] Unable to initialize a payment session')
    return { error: 'Checkout is temporarily unavailable. Please try again.' }
  }
}
