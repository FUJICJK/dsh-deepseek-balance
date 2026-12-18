window.__ModuleLoader__.load({
  id: '@local/deepseek-balance',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'deepseek-balance'
    const POLL_MS = 30_000
    const USAGE_REFRESH_DELAY_MS = 1_500

    const en = {
      loading: 'DeepSeek total balance loading…',
      label: 'DeepSeek total balance {amount}',
      refreshing: 'DeepSeek total balance {amount} · refreshing…',
      checking: 'DeepSeek total balance · checking…',
      signedOut: 'DeepSeek total balance · not signed in',
      error: 'DeepSeek total balance unavailable · Retry',
      stale: 'DeepSeek total balance {amount} · refresh failed',
      missing: '—',
      none: 'none',
      tipLoading: 'Loading the DeepSeek account balance. Click to check again.',
      tipReady: 'DeepSeek total balance: {total}. Recharge: {recharge}. Bonus: {bonus}. Last updated {time}. Click to refresh.',
      tipStale: 'DeepSeek total balance: {total}. Last successful update: {time}. The latest refresh failed. Click to retry.',
      tipRefreshing: 'Refreshing the DeepSeek account balance. Last confirmed total: {total}. Last updated {time}.',
      tipChecking: 'Checking the DeepSeek account balance.',
      tipSignedOut: 'Sign in to your DeepSeek account in Settings to show its balance. Click to check again.',
      tipError: 'Could not load the DeepSeek balance. Click to retry.',
    }

    const zh = {
      loading: 'DeepSeek 总余额读取中…',
      label: 'DeepSeek 总余额 {amount}',
      refreshing: 'DeepSeek 总余额 {amount} · 刷新中…',
      checking: 'DeepSeek 总余额 · 检查中…',
      signedOut: 'DeepSeek 总余额 · 未登录',
      error: 'DeepSeek 总余额不可用 · 点击重试',
      stale: 'DeepSeek 总余额 {amount} · 刷新失败',
      missing: '—',
      none: '无',
      tipLoading: '正在读取 DeepSeek 账号余额。点击可重试。',
      tipReady: 'DeepSeek 总余额：{total}。充值余额：{recharge}；赠送余额：{bonus}。更新于 {time}。点击刷新。',
      tipStale: 'DeepSeek 总余额：{total}。上次成功更新：{time}。最新一次刷新失败，点击重试。',
      tipRefreshing: '正在刷新 DeepSeek 账号余额。上次确认的总额：{total}。更新时间：{time}。',
      tipChecking: '正在检查 DeepSeek 账号余额。',
      tipSignedOut: '请先在设置中登录 DeepSeek 账号以显示余额，点击可重新检查。',
      tipError: '无法读取 DeepSeek 余额，点击重试。',
    }

    const CSS = [
      '.dsb-anchor{display:inline-flex;min-width:0;font-size:calc(var(--dsh-content-font-size-secondary,13px) - 1px);line-height:calc(20px + var(--dsh-content-font-delta-secondary,0px));}',
      '.dsb-pill{display:inline-flex;align-items:center;gap:6px;box-sizing:border-box;max-width:100%;padding:1px 8px;border:0;border-radius:var(--dsw-radius-sm,6px);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-variant-numeric:tabular-nums;line-height:inherit;white-space:nowrap;cursor:pointer;}',
      '.dsb-pill:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);}',
      '.dsb-pill:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;}',
      '.dsb-pill[data-phase="error"]{color:var(--dsw-alias-state-error-primary);}',
      '.dsb-pill[data-stale="true"]{color:var(--dsw-alias-state-warn-primary);}',
      '.dsb-icon{width:14px;height:14px;flex:none;}',
      '.dsb-label{min-width:0;overflow:hidden;text-overflow:ellipsis;}',
      '.dsb-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}',
      '.dsb-pill[data-refreshing="true"] .dsb-icon{animation:dsb-pulse 1s ease-in-out infinite;}',
      '@keyframes dsb-pulse{0%,100%{opacity:1}50%{opacity:.45}}',
      '@media (prefers-reduced-motion:reduce){.dsb-pill[data-refreshing="true"] .dsb-icon{animation:none}}',
    ].join('')

    const DECIMAL_RE = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/

    function parseDecimal(text) {
      if (typeof text !== 'string') return null
      const match = DECIMAL_RE.exec(text.trim())
      if (match === null || (match[2] === '' && (match[3] ?? '') === '')) return null
      const exponentText = match[4]
      const exponent = (exponentText === undefined ? 0 : Number(exponentText)) - (match[3] ?? '').length
      if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 1000) return null
      const digits = ((match[2] ?? '') + (match[3] ?? '')).replace(/^0+(?=\d)/, '') || '0'
      const coefficient = BigInt((match[1] === '-' ? '-' : '') + digits)
      return { coefficient, exponent }
    }

    function sumDecimals(values) {
      const parsed = []
      for (const value of values) {
        const decimal = parseDecimal(value)
        if (decimal !== null) parsed.push(decimal)
      }
      if (parsed.length === 0) return null
      const exponent = Math.min(...parsed.map(decimal => decimal.exponent))
      let coefficient = 0n
      for (const decimal of parsed) {
        coefficient += decimal.coefficient * 10n ** BigInt(decimal.exponent - exponent)
      }
      return { coefficient, exponent }
    }

    function currencySymbol(currency) {
      if (currency === 'CNY') return '¥'
      if (currency === 'USD') return '$'
      return currency + ' '
    }

    function formatMoney(decimal, currency) {
      if (decimal === null) return ''
      const symbol = currencySymbol(currency)
      const negative = decimal.coefficient < 0n
      const magnitude = negative ? -decimal.coefficient : decimal.coefficient
      if (magnitude === 0n) return symbol + '0.00'
      const shift = decimal.exponent + 2
      let cents
      if (shift >= 0) {
        cents = magnitude * 10n ** BigInt(shift)
      } else if (negative) {
        const divisor = 10n ** BigInt(-shift)
        cents = (magnitude + divisor / 2n) / divisor
      } else {
        cents = magnitude / 10n ** BigInt(-shift)
      }
      if (cents === 0n) return negative ? '-' + symbol + '0.01' : '<' + symbol + '0.01'
      const whole = cents / 100n
      const fraction = (cents % 100n).toString().padStart(2, '0')
      const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
      return (negative ? '-' : '') + symbol + grouped + '.' + fraction
    }

    function formatWalletSet(wallets) {
      if (!Array.isArray(wallets)) return ''
      const buckets = new Map()
      for (const wallet of wallets) {
        if (wallet === null || typeof wallet !== 'object') continue
        if (typeof wallet.currency !== 'string' || typeof wallet.balance !== 'string') continue
        if (!buckets.has(wallet.currency)) buckets.set(wallet.currency, [])
        buckets.get(wallet.currency).push(wallet.balance)
      }
      return [...buckets].map(([currency, values]) => formatMoney(sumDecimals(values), currency))
        .filter(Boolean)
        .join(' · ')
    }

    function formatTotals(wallets, bonusWallets) {
      return {
        total: formatWalletSet([...(Array.isArray(wallets) ? wallets : []), ...(Array.isArray(bonusWallets) ? bonusWallets : [])]),
        recharge: formatWalletSet(wallets),
        bonus: formatWalletSet(bonusWallets),
      }
    }

    function formatTime(timestamp, locale) {
      try {
        return new Intl.DateTimeFormat(locale || undefined, {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }).format(new Date(timestamp))
      } catch {
        return new Date(timestamp).toLocaleTimeString()
      }
    }

    function createBalanceController(ctx) {
      let state = Object.freeze({
        phase: 'loading',
        wallets: [],
        bonusWallets: [],
        updatedAt: null,
        stale: false,
        refreshing: false,
        manualRefreshing: false,
      })
      let inFlight = null
      let disposed = false
      const listeners = new Set()

      function publish(next) {
        state = Object.freeze(next)
        for (const listener of [...listeners]) {
          try {
            listener()
          } catch {
            // A removed or failed subscriber must not break the shared balance read.
          }
        }
      }

      function fail() {
        const wasReady = state.phase === 'ready'
        publish({
          ...state,
          phase: wasReady ? 'ready' : 'error',
          stale: wasReady,
          refreshing: false,
          manualRefreshing: false,
        })
      }

      async function load() {
        try {
          const metadata = ctx.accountUi.clientMetadata(ctx.locale.getSnapshot().active)
          const result = await ctx.remote.account.getBalance(metadata)
          if (disposed) return
          if (result === null || typeof result !== 'object' || !result.ok) {
            fail()
            return
          }
          const value = result.value
          if (value === null) {
            publish({
              phase: 'signed-out',
              wallets: [],
              bonusWallets: [],
              updatedAt: null,
              stale: false,
              refreshing: false,
              manualRefreshing: false,
            })
            return
          }
          if (value.status === 'ready') {
            publish({
              phase: 'ready',
              wallets: Array.isArray(value.value) ? value.value : [],
              bonusWallets: Array.isArray(value.bonusWallets) ? value.bonusWallets : [],
              updatedAt: Date.now(),
              stale: false,
              refreshing: false,
              manualRefreshing: false,
            })
            return
          }
          fail()
        } catch {
          if (!disposed) fail()
        }
      }

      function refresh(options) {
        if (disposed) return Promise.resolve()
        const manual = options?.manual === true
        if (inFlight !== null) {
          if (manual && !state.manualRefreshing) publish({ ...state, manualRefreshing: true })
          return inFlight
        }
        publish({ ...state, refreshing: true, manualRefreshing: manual })
        const task = load()
        inFlight = task
        const finish = () => {
          if (inFlight === task) inFlight = null
        }
        task.then(finish, finish)
        return task
      }

      return {
        refresh,
        subscribe(listener) {
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
        getSnapshot() {
          return state
        },
        dispose() {
          disposed = true
          listeners.clear()
        },
      }
    }

    function WalletIcon() {
      return h(
        'svg',
        {
          className: 'dsb-icon',
          viewBox: '0 0 24 24',
          fill: 'none',
          'aria-hidden': true,
          focusable: 'false',
        },
        h('path', {
          d: 'M6.5 7V5.75A1.75 1.75 0 0 1 8.25 4H17a1.75 1.75 0 0 1 1.75 1.75V7',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
        }),
        h('rect', {
          x: 3.75,
          y: 7,
          width: 16.5,
          height: 13,
          rx: 3.25,
          stroke: 'currentColor',
          strokeWidth: 1.8,
        }),
        h('path', {
          d: 'M14.75 11.25h3.25a1.75 1.75 0 0 1 1.75 1.75v.5a1.75 1.75 0 0 1-1.75 1.75h-3.25a2 2 0 0 1 0-4Z',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinejoin: 'round',
        }),
        h('path', {
          d: 'M7 12h3.5',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
        }),
      )
    }

    function usageSignature(usage) {
      if (usage === null || typeof usage !== 'object') return ''
      return [
        usage.uncachedInputTokens ?? 0,
        usage.cacheReadTokens ?? 0,
        usage.cacheWriteTokens ?? 0,
        usage.outputTokens ?? 0,
      ].join('|')
    }

    function UsageRefresh({ useProjection, controller }) {
      const usage = useProjection('tokenUsage')
      const signature = usageSignature(usage)
      const previous = React.useRef(signature)
      React.useEffect(() => {
        if (previous.current === signature) return undefined
        previous.current = signature
        const timer = window.setTimeout(() => {
          void controller.refresh()
        }, USAGE_REFRESH_DELAY_MS)
        return () => window.clearTimeout(timer)
      }, [controller, signature])
      return null
    }

    function BalancePill({ t, useProjection }) {
      const controller = BalancePill.controller
      const state = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot)
      const locale = BalancePill.locale.getSnapshot().active

      React.useEffect(() => {
        void controller.refresh()
        const timer = window.setInterval(() => {
          if (document.visibilityState === 'visible') void controller.refresh()
        }, POLL_MS)
        const onVisibilityChange = () => {
          if (document.visibilityState === 'visible') void controller.refresh()
        }
        document.addEventListener('visibilitychange', onVisibilityChange)
        return () => {
          window.clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisibilityChange)
        }
      }, [controller])

      const totals = state.phase === 'ready' ? formatTotals(state.wallets, state.bonusWallets) : null
      const amount = totals === null ? '' : totals.total || t('missing')
      const time = state.updatedAt === null ? '' : formatTime(state.updatedAt, locale)
      let label
      let hint
      if (state.phase === 'ready') {
        label = t(state.stale ? 'stale' : 'label', { amount })
        hint = t(state.stale ? 'tipStale' : 'tipReady', {
          total: totals.total || t('missing'),
          recharge: totals.recharge || t('none'),
          bonus: totals.bonus || t('none'),
          time,
        })
      } else if (state.phase === 'signed-out') {
        label = t('signedOut')
        hint = t('tipSignedOut')
      } else if (state.phase === 'error') {
        label = t('error')
        hint = t('tipError')
      } else {
        label = t('loading')
        hint = t('tipLoading')
      }
      if (state.manualRefreshing && state.phase !== 'loading') {
        if (state.phase === 'ready') {
          label = t('refreshing', { amount })
          hint = t('tipRefreshing', { total: totals.total || t('missing'), time })
        } else {
          label = t('checking')
          hint = t('tipChecking')
        }
      }
      // Keep automatic balance changes out of the live region so a long run
      // does not repeatedly interrupt screen-reader users. Manual refreshes,
      // sign-in changes, and failures still receive accessible feedback.
      const liveText = state.manualRefreshing || state.phase === 'error' || state.phase === 'signed-out'
        ? label
        : ''

      return h(
        React.Fragment,
        null,
        h('style', { 'data-deepseek-balance-style': true }, CSS),
        h(
          'span',
          { className: 'dsb-anchor' },
          h(
            'button',
            {
              type: 'button',
              className: 'dsb-pill',
              title: hint,
              'aria-label': hint,
              'aria-busy': state.refreshing || undefined,
              'data-deepseek-balance': true,
              'data-phase': state.phase,
              'data-stale': state.stale ? 'true' : 'false',
              'data-refreshing': state.refreshing ? 'true' : 'false',
              onClick: () => {
                void controller.refresh({ manual: true })
              },
            },
            h(WalletIcon),
            h('span', { className: 'dsb-label' }, label),
          ),
          liveText === '' ? null : h('span', {
            className: 'dsb-sr',
            role: 'status',
            'aria-live': 'polite',
            'aria-atomic': 'true',
          }, liveText),
        ),
        h(UsageRefresh, { useProjection, controller }),
      )
    }

    function apply(ctx) {
      const controller = createBalanceController(ctx)
      BalancePill.controller = controller
      BalancePill.locale = ctx.locale
      ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'deepseek-balance: locale')
      ctx.effect(() => () => controller.dispose(), 'deepseek-balance: lifecycle')
      ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
        name: 'conversation.composer.dock',
        id: 'deepseek-balance',
        order: 2,
        locale: NS,
      }, BalancePill))
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.account', 'accountUi'],
      apply,
      __test: { parseDecimal, sumDecimals, formatMoney, formatTotals, createBalanceController },
    }
  },
})
