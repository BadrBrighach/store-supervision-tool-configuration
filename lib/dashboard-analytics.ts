import { SLOTS } from "@/lib/constants"
import { normalizeStoreName, slotLabelFromTimes } from "@/lib/ops-domain"
import type { Store } from "@/lib/types"

export type DashboardOrder = {
  orderDate: string
  orderTimestamp: number
  orderNumber: string
  customerId: string
  store: string
  status: string
  initialAmount: number
  totalPaid: number
  initialAmountAvailable?: boolean
  totalPaidAvailable?: boolean
  deliveryDay: string
  deliveryStart: string
  deliveryEnd: string
  productCount: number
  deliveryType: string
  organization: string
  cancelReason: string
}

export type DashboardMetrics = {
  totalValue: number
  averageBasket: number
  paidAmount: number
  pendingAmount: number
  paidOrders: number
  pendingOrders: number
  activeOrders: number
}

export type DashboardAlert = { kind: "warning" | "danger" | "info"; title: string; description: string; orderNumber?: string }
export type DashboardSummary = {
  mode: "live" | "demo"
  selectedDay: string
  availableDays: string[]
  generatedAt: string
  totalOrders: number
  cancelledOrders: number
  collectedAmount: number
  initialAmount: number
  metrics: DashboardMetrics
  comparison: { date: string; metrics: DashboardMetrics } | null
  alerts: DashboardAlert[]
  funnel: { label: string; count: number }[]
  timings: { store: string; slot: string; preparationMinutes: number | null; deliveryMinutes: number | null; samples: number; preparationSamples?: number; deliverySamples?: number }[]
  stores: { name: string; orders: number; cancelled: number; collected: number; initialAmount: number }[]
  orders: DashboardOrder[]
}

export type CapacityStore = { id?: string; name: string; city?: string; slots: { label: string; capacity: number; reservations: number }[] }
export type DashboardFilters = { format: string; city: string; status: string }

// TODO: Replace these illustrative formats when the stores API provides authoritative format metadata.
export const ILLUSTRATIVE_STORE_FORMATS: Record<string, string> = {
  Agadir: "Hyper",
  "El Mazar": "Market",
  Targa: "Express",
  "Sidi Maarouf": "Hyper",
  "Ain Sebaa": "Market",
  "Borj Fès": "Hyper",
  "Dar Bouazza": "Express",
  Salé: "Market",
  Tanger: "Hyper",
  Témara: "Express",
  Zenata: "Market",
  Tétouan: "Hyper",
  "Gourmet Zaers": "Gourmet",
}

const formatsByStore = new Map(Object.entries(ILLUSTRATIVE_STORE_FORMATS).map(([name, format]) => [normalizeStoreName(name), format]))

export function getIllustrativeStoreFormat(name: string): string {
  return formatsByStore.get(normalizeStoreName(name)) ?? "Non renseigné"
}

export function isFastDeliveryStore(name: string): boolean {
  return ["Market", "Express", "Gourmet"].includes(getIllustrativeStoreFormat(name))
}

export function isCancelledStatus(status: string): boolean {
  const value = status.toLocaleLowerCase("fr")
  return value.includes("annul") || value.includes("cancel") || value === "canceled" || value === "cancelled"
}

export function getStatusLabel(status: string): string {
  const value = status.trim().toLocaleLowerCase("fr")
  if (isCancelledStatus(value)) return "Annulée"
  if (value === "new" || value.includes("nouvelle") || value.includes("created")) return "Nouvelle"
  if (value.includes("prépar") || value.includes("prepar") || value.includes("picker")) return "Préparation"
  if (value.includes("prêt") || value.includes("prete") || value.includes("ready")) return "Prête"
  if ((value.includes("livraison") && !value.includes("livrée") && !value.includes("livree")) || value.includes("en route") || value.includes("out for delivery")) return "En livraison"
  if (value.includes("livr") || value.includes("delivery") || value.includes("delivered") || value.includes("fulfilled") || value.includes("termin")) return "Livrée"
  return "Autre"
}

export type OrderCategory = "active" | "delivered" | "closed" | "all"

export function filterLiveOrders(orders: DashboardOrder[], stores: Pick<Store, "name" | "city" | "status">[], filters: DashboardFilters, options: { query: string; globalQuery: string; status: string; storeName: string }): DashboardOrder[] {
  const storeMap = new Map(stores.map((store) => [normalizeStoreName(store.name), store]))
  const localQuery = options.query.trim().toLocaleLowerCase("fr")
  const globalQuery = options.globalQuery.trim().toLocaleLowerCase("fr")
  return orders.filter((order) => {
    const store = storeMap.get(normalizeStoreName(order.store))
    const searchable = [order.orderNumber, order.store, order.status, order.deliveryType]
    return (!localQuery || searchable.some((value) => value.toLocaleLowerCase("fr").includes(localQuery))) && (!globalQuery || searchable.some((value) => value.toLocaleLowerCase("fr").includes(globalQuery))) && (!options.status || getStatusLabel(order.status) === options.status) && (!options.storeName || order.store === options.storeName) && (!filters.city || store?.city === filters.city) && (!filters.status || store?.status === filters.status) && (!filters.format || getIllustrativeStoreFormat(order.store) === filters.format)
  })
}

export function matchesOrderCategory(order: DashboardOrder, category: OrderCategory): boolean {
  if (category === "all") return true
  const closed = /cl[oô]tur|closed|complete|termin[eé]/i.test(order.status)
  if (category === "closed") return closed
  const delivered = !closed && getStatusLabel(order.status) === "Livrée"
  if (category === "delivered") return delivered
  return !closed && !delivered && !isCancelledStatus(order.status)
}

export function getOrderCategoryCounts(orders: DashboardOrder[]): Record<OrderCategory, number> {
  return {
    active: orders.filter((order) => matchesOrderCategory(order, "active")).length,
    delivered: orders.filter((order) => matchesOrderCategory(order, "delivered")).length,
    closed: orders.filter((order) => matchesOrderCategory(order, "closed")).length,
    all: orders.length,
  }
}

export function getStatusDistribution(orders: DashboardOrder[]) {
  const labels = ["Nouvelle", "Préparation", "Prête", "En livraison", "Livrée", "Annulée", "Autre"]
  const counts = new Map(labels.map((label) => [label, 0]))
  for (const order of orders) {
    const label = getStatusLabel(order.status)
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return labels.map((label) => ({ label, count: counts.get(label) ?? 0 })).filter((entry) => entry.count > 0)
}

export function getCancellationRate(orders: DashboardOrder[]): number {
  return orders.length ? orders.filter((order) => isCancelledStatus(order.status)).length / orders.length : 0
}

export function getOrderMetrics(orders: DashboardOrder[]): DashboardMetrics {
  const active = orders.filter((order) => !isCancelledStatus(order.status))
  const totalValue = active.reduce((sum, order) => sum + Math.max(0, order.initialAmount), 0)
  const paidAmount = active.reduce((sum, order) => sum + Math.min(Math.max(0, order.totalPaid), Math.max(0, order.initialAmount)), 0)
  const pendingAmount = active.reduce((sum, order) => sum + Math.max(0, order.initialAmount - order.totalPaid), 0)
  return {
    totalValue,
    averageBasket: active.length ? totalValue / active.length : 0,
    paidAmount,
    pendingAmount,
    paidOrders: active.filter((order) => order.initialAmount > 0 && order.totalPaid >= order.initialAmount).length,
    pendingOrders: active.filter((order) => order.initialAmount > 0 && order.totalPaid < order.initialAmount).length,
    activeOrders: active.length,
  }
}

export function getStoreSummaries(orders: DashboardOrder[]) {
  const rows = new Map<string, { name: string; orders: number; cancelled: number; collected: number; initialAmount: number }>()
  for (const order of orders) {
    const name = order.store || "Magasin non renseigné"
    const row = rows.get(name) ?? { name, orders: 0, cancelled: 0, collected: 0, initialAmount: 0 }
    row.orders += 1
    row.cancelled += Number(isCancelledStatus(order.status))
    row.collected += Math.max(0, order.totalPaid)
    row.initialAmount += Math.max(0, order.initialAmount)
    rows.set(name, row)
  }
  return [...rows.values()].sort((a, b) => b.collected - a.collected || a.name.localeCompare(b.name, "fr"))
}

export function getMetricDelta(current: number, previous: number | undefined): number | null {
  if (previous === undefined) return null
  if (previous === 0) return current === 0 ? 0 : null
  return ((current - previous) / Math.abs(previous)) * 100
}

export function getHourlyOrderCounts(orders: DashboardOrder[]) {
  const counts = Array.from({ length: 24 }, (_, hour) => ({ hour, label: `${String(hour).padStart(2, "0")} h`, count: 0 }))
  for (const order of orders) {
    const timestamp = Number(order.orderTimestamp)
    if (!Number.isFinite(timestamp)) continue
    const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Casablanca", hour: "2-digit", hourCycle: "h23" }).format(new Date(timestamp)))
    if (hour >= 0 && hour < 24) counts[hour].count += 1
  }
  return counts
}

export function getSlotDistribution(orders: DashboardOrder[]) {
  const counts = new Map((SLOTS as readonly string[]).map((slot) => [slot, 0]))
  for (const order of orders) {
    const slot = slotLabelFromTimes(order.deliveryStart, order.deliveryEnd)
    if (slot) counts.set(slot, (counts.get(slot) ?? 0) + 1)
  }
  return SLOTS.map((label) => ({ label, count: counts.get(label) ?? 0 }))
}

export function getStoreRankings(orders: DashboardOrder[]) {
  const rows = new Map<string, { name: string; orders: number; cancelled: number; collected: number }>()
  for (const order of orders) {
    const name = order.store || "Magasin non renseigné"
    const row = rows.get(name) ?? { name, orders: 0, cancelled: 0, collected: 0 }
    row.orders += 1
    row.cancelled += Number(isCancelledStatus(order.status))
    row.collected += Math.max(0, order.totalPaid)
    rows.set(name, row)
  }
  return [...rows.values()].sort((a, b) => b.orders - a.orders || a.name.localeCompare(b.name, "fr"))
}

export function getSlotLoadPercent(reservations: number, capacity: number): number | null {
  if (capacity <= 0) return null
  return Math.min(100, Math.round((reservations / capacity) * 100))
}

export function getTimingHeatmapValue(mode: "preparation" | "delivery", storeName: string, slot: string, timings: DashboardSummary["timings"]): number | null {
  const row = timings.find((item) => normalizeStoreName(item.store) === normalizeStoreName(storeName) && item.slot.replace("–", "-").replace(/:00/g, "") === slot)
  return row ? (mode === "preparation" ? row.preparationMinutes : row.deliveryMinutes) : null
}
