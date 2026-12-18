import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import vm from 'node:vm'

const clientPath = fileURLToPath(new URL('../client.js', import.meta.url))
const source = await readFile(clientPath, 'utf8')
let loaded
const sandbox = {
  window: {
    __ModuleLoader__: {
      load(module) {
        loaded = module
      },
    },
  },
  Intl,
  Date,
  BigInt,
  Math,
  Number,
  Object,
  Array,
  Map,
  Set,
  Promise,
  console,
}
vm.runInNewContext(source, sandbox, { filename: clientPath })
assert.equal(loaded.id, '@local/deepseek-balance')
const plugin = loaded.factory(name => {
  assert.equal(name, 'react')
  return { createElement() {} }
})
const { parseDecimal, sumDecimals, formatMoney, formatTotals, createBalanceController } = plugin.__test

const parsed = (text, coefficient, exponent) => {
  const decimal = parseDecimal(text)
  assert.equal(decimal?.coefficient, coefficient)
  assert.equal(decimal?.exponent, exponent)
}
parsed('0E-16', 0n, -16)
parsed('.5', 5n, -1)
parsed('5.0000000000000000', 50000000000000000n, -16)
assert.equal(parseDecimal('nope'), null)
assert.equal(parseDecimal('--1'), null)

const money = (values, currency = 'CNY') => formatMoney(sumDecimals(values), currency)
assert.equal(money(['0.1', '0.2']), '¥0.30')
assert.equal(money(['0E-16']), '¥0.00')
assert.equal(money(['5.0000000000000000']), '¥5.00')
assert.equal(money(['0.009']), '<¥0.01')
assert.equal(money(['1234.567']), '¥1,234.56')
assert.equal(money(['1e2']), '¥100.00')
assert.equal(money(['2.5'], 'USD'), '$2.50')

const totals = formatTotals(
  [
    { currency: 'CNY', balance: '12.34' },
    { currency: 'CNY', balance: '0.20' },
  ],
  [
    { currency: 'CNY', balance: '1.005' },
    { currency: 'USD', balance: '2.5' },
  ],
)
assert.equal(totals.total, '¥13.54 · $2.50')
assert.equal(totals.recharge, '¥12.54')
assert.equal(totals.bonus, '¥1.00 · $2.50')

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

let nextResult = deferred()
const metadata = { version: 'test', locale: 'zh', timezoneOffsetSeconds: 28800 }
const listeners = new Set()
const controller = createBalanceController({
  accountUi: { clientMetadata: locale => ({ ...metadata, locale }) },
  locale: { getSnapshot: () => ({ active: 'zh' }) },
  remote: {
    account: {
      getBalance: async supplied => {
        assert.deepEqual(supplied, metadata)
        return nextResult.promise
      },
    },
  },
})
assert.equal(controller.getSnapshot().phase, 'loading')
controller.subscribe(() => listeners.add('notified'))
const first = controller.refresh()
const same = controller.refresh()
assert.equal(first, same, 'concurrent refresh calls must share one request')
assert.equal(controller.getSnapshot().refreshing, true)
assert.equal(controller.getSnapshot().manualRefreshing, false)
nextResult.resolve({
  ok: true,
  value: {
    status: 'ready',
    value: [{ currency: 'CNY', balance: '8.00' }],
    bonusWallets: [{ currency: 'CNY', balance: '2.00' }],
  },
})
await first
assert.equal(controller.getSnapshot().phase, 'ready')
assert.equal(controller.getSnapshot().refreshing, false)
assert.equal(controller.getSnapshot().manualRefreshing, false)
assert.equal(controller.getSnapshot().stale, false)
assert.equal(formatTotals(controller.getSnapshot().wallets, controller.getSnapshot().bonusWallets).total, '¥10.00')

nextResult = deferred()
const manual = controller.refresh({ manual: true })
assert.equal(controller.getSnapshot().manualRefreshing, true)
assert.equal(controller.refresh(), manual, 'an automatic poll must join the manual request')
assert.equal(controller.getSnapshot().manualRefreshing, true)
nextResult.resolve({
  ok: true,
  value: {
    status: 'ready',
    value: [{ currency: 'CNY', balance: '9.50' }],
    bonusWallets: [],
  },
})
await manual
assert.equal(controller.getSnapshot().manualRefreshing, false)
assert.equal(formatTotals(controller.getSnapshot().wallets, controller.getSnapshot().bonusWallets).total, '¥9.50')

nextResult = deferred()
const failed = controller.refresh()
nextResult.resolve({ ok: false })
await failed
assert.equal(controller.getSnapshot().phase, 'ready')
assert.equal(controller.getSnapshot().stale, true)
assert.equal(formatTotals(controller.getSnapshot().wallets, controller.getSnapshot().bonusWallets).total, '¥9.50')

nextResult = deferred()
const signedOut = controller.refresh()
nextResult.resolve({ ok: true, value: null })
await signedOut
assert.equal(controller.getSnapshot().phase, 'signed-out')
assert.equal(controller.getSnapshot().stale, false)

nextResult = deferred()
const recovered = controller.refresh()
nextResult.resolve({
  ok: true,
  value: {
    status: 'ready',
    value: [{ currency: 'CNY', balance: '7.50' }],
    bonusWallets: [],
  },
})
await recovered
assert.equal(controller.getSnapshot().phase, 'ready')
assert.equal(formatTotals(controller.getSnapshot().wallets, controller.getSnapshot().bonusWallets).total, '¥7.50')

controller.dispose()
assert.equal(await controller.refresh(), undefined)

console.log('DeepSeek balance smoke tests passed')
