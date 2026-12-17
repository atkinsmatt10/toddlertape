// Run with node --test tests/checkout.test.cjs. No network, keys or provider account required.
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

function load(file, dependencies = {}, env = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  })
  const exported = {}
  const resolve = name => {
    if (!Object.hasOwn(dependencies, name)) throw new Error('Unexpected dependency ' + name)
    return dependencies[name]
  }
  new Function('require', 'exports', 'process', 'console', outputText)(resolve, exported, { env }, { error() {} })
  return exported
}

function fixture(create) {
  return load('app/actions/stripe.ts', {
    '@/lib/products': load('lib/products.ts'),
    '@/lib/stripe': { getStripe: () => ({ checkout: { sessions: { create } } }) },
    zod: require('zod'),
  })
}

test('invalid carts never contact Stripe', async () => {
  let requests = 0
  const checkout = fixture(() => { requests++ })
  const item = { productId: 'starter-pack', quantity: 1 }
  for (const cart of [null, [], 'a', [null], [item, item], [{ ...item, price: 1 }],
    [{ ...item, productId: 'unknown' }], ...[0, 100, 1.1, '2'].map(quantity => [{ ...item, quantity }])]) {
    assert.ok((await checkout.startMultiProductCheckoutSession(cart)).error)
  }
  assert.equal(requests, 0)
})

test('server pricing, shipping, mode and returned fields', async () => {
  let request
  const checkout = fixture(input => { request = input; return { client_secret: 'fixture', id: 'internal' } })
  assert.deepEqual(await checkout.startCheckoutSession('starter-pack'), { clientSecret: 'fixture' })
  assert.equal(request.line_items[0].price_data.unit_amount, 5999)
  assert.equal(request.line_items[0].price_data.currency, 'usd')
  assert.deepEqual(request.shipping_address_collection.allowed_countries, ['US'])
  assert.equal(request.mode, 'payment')
  assert.equal(request.ui_mode, 'embedded_page')
})

test('provider failures and absent secrets have a generic public response', async () => {
  for (const create of [() => { throw new Error('private provider details') }, () => ({})]) {
    const result = await fixture(create).startCheckoutSession('starter-pack')
    assert.deepEqual(result, { error: 'Checkout is temporarily unavailable. Please try again.' })
  }
})

test('preview rejects live keys, allows test keys', () => {
  const get = key => load('lib/stripe.ts', { 'server-only': {}, stripe: class {} },
    { STRIPE_SECRET_KEY: key, VERCEL_ENV: 'preview' }).getStripe()
  for (const key of ['sk_live_fixture', 'rk_live_fixture', '', 'unknown']) assert.throws(() => get(key))
  for (const key of ['sk_test_fixture', 'rk_test_fixture']) assert.ok(get(key))
})
