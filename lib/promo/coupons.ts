import type { PromoGroup, PromoOrder } from "./types"

export type CouponTotal = {
  code: string
  orders: number
  accounts: number
  estimatedDiscount: number | null
  trend: { date: string; orders: number }[]
}

export function couponKey(code: string) {
  return code.trim().toLocaleUpperCase("fr")
}

export function inPeriod(date: string, from: string, to: string) {
  return (!from || date >= from) && (!to || date <= to)
}

export function summarizeCoupons(orders: PromoOrder[], from: string, to: string, amountsAvailable: boolean): CouponTotal[] {
  const byCode = new Map<string, { code: string; orders: number; accounts: Set<string>; discount: number; amountsComplete: boolean; trend: Map<string, number> }>()
  for (const order of orders) {
    const code = order.promoCode?.trim()
    if (!code || !inPeriod(order.orderDate, from, to)) continue
    const key = couponKey(code)
    const entry = byCode.get(key) ?? { code, orders: 0, accounts: new Set<string>(), discount: 0, amountsComplete: true, trend: new Map<string, number>() }
    entry.orders += 1
    if (order.customerId) entry.accounts.add(order.customerId)
    entry.discount += order.estimatedDiscount ?? 0
    if (order.estimatedDiscount === undefined) entry.amountsComplete = false
    entry.trend.set(order.orderDate, (entry.trend.get(order.orderDate) ?? 0) + 1)
    byCode.set(key, entry)
  }
  return [...byCode.values()].map((entry) => ({ code: entry.code, orders: entry.orders, accounts: entry.accounts.size, estimatedDiscount: amountsAvailable && entry.amountsComplete ? entry.discount : null, trend: [...entry.trend].sort(([a], [b]) => a.localeCompare(b)).map(([date, orders]) => ({ date, orders })) }))
}

export function flaggedCouponMetrics(code: string, groups: PromoGroup[], from: string, to: string) {
  const key = couponKey(code)
  const seen = new Set<string>()
  let orders = 0
  let discount = 0
  let groupCount = 0
  for (const group of groups) {
    const matching = group.orders.filter((order) => order.promoCode && couponKey(order.promoCode) === key && inPeriod(order.orderDate, from, to))
    if (!matching.length) continue
    groupCount += 1
    for (const order of matching) {
      const id = `${order.orderNumber}\0${order.customerId}\0${order.orderTimestamp}`
      if (seen.has(id)) continue
      seen.add(id)
      orders += 1
      discount += order.estimatedDiscount ?? 0
    }
  }
  return { groupCount, orders, discount }
}
