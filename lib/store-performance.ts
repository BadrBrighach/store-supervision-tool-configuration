import { getOrderMetrics, getSlotDistribution, isCancelledStatus, type DashboardOrder, type DashboardSummary } from "@/lib/dashboard-analytics"
import { normalizeAddress } from "@/lib/ops-domain"
import { getStoreCity, getStoreFormat, storeLookupKey } from "@/lib/store-cities"
import type { Store } from "@/lib/types"

export type StorePerformance = {
  key: string
  name: string
  city: string | null
  format: string | null
  status: Store["status"] | null
  reason?: string
  coordinates?: Store["coordinates"]
  orders: DashboardOrder[]
  cancelled: number
  revenue: number | null
  basket: number | null
  preparation: number | null
  delivery: number | null
  slots: ReturnType<typeof getSlotDistribution>
  hasAlert: boolean
}

export function buildStorePerformance(orders: DashboardOrder[], stores: Store[], timings: DashboardSummary["timings"], alerts: DashboardSummary["alerts"]): StorePerformance[] {
  const groups = new Map<string, DashboardOrder[]>()
  for (const order of orders) {
    const key = normalizeAddress(order.store) || "__unknown__"
    const group = groups.get(key) ?? []
    group.push(order)
    groups.set(key, group)
  }
  const directory = new Map<string, Store[]>()
  for (const store of stores) {
    const key = storeLookupKey(store.name)
    directory.set(key, [...(directory.get(key) ?? []), store])
  }
  return [...groups.entries()].map(([key, group]) => {
    const name = group[0].store.trim()
    const matches = name ? directory.get(storeLookupKey(name)) ?? [] : []
    const exact = matches.find((item) => normalizeAddress(item.name) === key)
    const store = exact ?? (matches.length === 1 ? matches[0] : undefined)
    const timingRows = timings.filter((item) => normalizeAddress(item.store) === key)
    const average = (metric: "preparation" | "delivery") => {
      let total = 0, count = 0
      for (const row of timingRows) {
        const value = metric === "preparation" ? row.preparationMinutes : row.deliveryMinutes
        const samples = metric === "preparation" ? row.preparationSamples : row.deliverySamples
        if (value !== null && samples && samples > 0) { total += value * samples; count += samples }
      }
      return count ? total / count : null
    }
    const cancelled = group.filter((order) => isCancelledStatus(order.status)).length
    const active = group.filter((order) => !isCancelledStatus(order.status))
    const metrics = getOrderMetrics(group)
    const orderNumbers = new Set(group.map((order) => order.orderNumber))
    const hasAlert = (group.length >= 3 && cancelled / group.length >= .25) || alerts.some((alert) => alert.kind !== "info" && ((alert.orderNumber && orderNumbers.has(alert.orderNumber)) || (name && normalizeAddress(alert.description.split(" · ")[0]) === key)))
    return {
      key, name, city: getStoreCity(name) ?? store?.city ?? null, format: getStoreFormat(name), status: store?.status ?? null,
      reason: store?.reason, coordinates: store?.coordinates, orders: group, cancelled,
      revenue: active.length && active.every((order) => order.totalPaidAvailable !== false) ? active.reduce((sum, order) => sum + order.totalPaid, 0) : null,
      basket: active.length && active.every((order) => order.initialAmountAvailable !== false) ? metrics.averageBasket : null,
      preparation: average("preparation"), delivery: average("delivery"), slots: getSlotDistribution(group), hasAlert: Boolean(hasAlert),
    }
  })
}
