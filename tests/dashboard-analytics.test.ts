import { describe, expect, it } from "vitest"
import { filterLiveOrders, getCancellationRate, getMetricDelta, getOrderCategoryCounts, getOrderMetrics, getSlotDistribution, getStatusDistribution, getStoreRankings, isFastDeliveryStore, matchesOrderCategory, type DashboardOrder } from "@/lib/dashboard-analytics"

const order = (overrides: Partial<DashboardOrder> = {}): DashboardOrder => ({
  orderDate: "2026-11-29", orderTimestamp: Date.UTC(2026, 10, 29, 11), orderNumber: "A", customerId: "client-1", store: "Agadir", status: "En préparation", initialAmount: 100, totalPaid: 80,
  deliveryDay: "2026-11-29", deliveryStart: "10:00:00", deliveryEnd: "12:00:00", productCount: 2, deliveryType: "Livraison", organization: "", cancelReason: "", ...overrides,
})

describe("dashboard analytics", () => {
  it("calculates order category counts from all matching filters before selecting a category", () => {
    const stores = [
      { name: "Sidi Maarouf", city: "Casablanca", status: "open" as const },
      { name: "Tanger", city: "Tanger", status: "open" as const },
      { name: "Ain Sebaa", city: "Casablanca", status: "temp_closed" as const },
    ]
    const orders = [
      order({ orderNumber: "1", store: "Hyper Sidi Maarouf", status: "new" }),
      order({ orderNumber: "2", store: "Hyper Sidi Maarouf", status: "delivered" }),
      order({ orderNumber: "3", store: "Hyper Sidi Maarouf", status: "closed" }),
      order({ orderNumber: "4", store: "Hyper Sidi Maarouf", status: "cancelled" }),
      order({ orderNumber: "5", store: "Tanger", status: "new" }),
      order({ orderNumber: "6", store: "Ain Sebaa", status: "new" }),
    ]
    const options = { query: "", globalQuery: "", status: "", storeName: "" }
    const matching = filterLiveOrders(orders, stores, { city: "Casablanca", status: "open", format: "Hyper" }, options)
    expect(getOrderCategoryCounts(matching)).toEqual({ active: 1, delivered: 1, closed: 1, all: 4 })
    expect(matching.filter((item) => matchesOrderCategory(item, "active")).map((item) => item.orderNumber)).toEqual(["1"])
    expect(getOrderCategoryCounts(filterLiveOrders(orders, stores, { city: "", status: "", format: "" }, { ...options, query: "tanger" }))).toEqual({ active: 1, delivered: 0, closed: 0, all: 1 })
    expect(getOrderCategoryCounts(filterLiveOrders(orders, stores, { city: "", status: "", format: "" }, { ...options, status: "Livrée" }))).toEqual({ active: 0, delivered: 1, closed: 0, all: 1 })
    expect(getOrderCategoryCounts(filterLiveOrders(orders, stores, { city: "", status: "", format: "" }, { ...options, globalQuery: "missing" }))).toEqual({ active: 0, delivered: 0, closed: 0, all: 0 })
  })

  it("limits delivery-delay alerts to fast store formats", () => {
    expect(isFastDeliveryStore("Sidi Maarouf")).toBe(false)
    expect(isFastDeliveryStore("El Mazar")).toBe(true)
    expect(isFastDeliveryStore("Gourmet Zaers")).toBe(true)
  })

  it("groups supported statuses and cancellation labels", () => {
    const result = getStatusDistribution([order(), order({ orderNumber: "B", status: "Annulée" }), order({ orderNumber: "C", status: "Prête au retrait" })])
    expect(result).toEqual([{ label: "Préparation", count: 1 }, { label: "Prête", count: 1 }, { label: "Annulée", count: 1 }])
    expect(getCancellationRate([order(), order({ status: "cancelled" })])).toBe(0.5)
  })

  it("aggregates metrics from active orders only", () => {
    const metrics = getOrderMetrics([order(), order({ orderNumber: "B", status: "Annulée", initialAmount: 400, totalPaid: 400 })])
    expect(metrics.activeOrders).toBe(1)
    expect(metrics.totalValue).toBe(100)
    expect(metrics.paidAmount).toBe(80)
    expect(metrics.averageBasket).toBe(100)
  })

  it("counts orders in the fixed six delivery slots", () => {
    const result = getSlotDistribution([order(), order({ orderNumber: "B", deliveryStart: "18:00:00", deliveryEnd: "20:00:00" }), order({ orderNumber: "C", deliveryStart: "08:00:00", deliveryEnd: "10:00:00" })])
    expect(result.map((slot) => slot.count)).toEqual([1, 0, 0, 0, 1, 0])
  })

  it("ranks stores and returns comparison deltas only when comparable", () => {
    const ranked = getStoreRankings([order(), order({ orderNumber: "B", store: "Tanger" }), order({ orderNumber: "C", store: "Tanger" })])
    expect(ranked[0].name).toBe("Tanger")
    expect(getMetricDelta(120, 100)).toBe(20)
    expect(getMetricDelta(10, undefined)).toBeNull()
    expect(getMetricDelta(10, 0)).toBeNull()
  })
})
