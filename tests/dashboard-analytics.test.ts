import { describe, expect, it } from "vitest"
import { getCancellationRate, getMetricDelta, getOrderMetrics, getSlotDistribution, getStatusDistribution, getStoreRankings, isFastDeliveryStore, type DashboardOrder } from "@/lib/dashboard-analytics"

const order = (overrides: Partial<DashboardOrder> = {}): DashboardOrder => ({
  orderDate: "2026-11-29", orderTimestamp: Date.UTC(2026, 10, 29, 11), orderNumber: "A", customerId: "client-1", store: "Agadir", status: "En préparation", initialAmount: 100, totalPaid: 80,
  deliveryDay: "2026-11-29", deliveryStart: "10:00:00", deliveryEnd: "12:00:00", productCount: 2, deliveryType: "Livraison", organization: "", cancelReason: "", ...overrides,
})

describe("dashboard analytics", () => {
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
