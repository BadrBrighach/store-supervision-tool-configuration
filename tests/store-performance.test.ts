import { describe, expect, it } from "vitest"
import { buildStorePerformance } from "@/lib/store-performance"
import { getStoreCity, getStoreFormat } from "@/lib/store-cities"
import type { DashboardOrder } from "@/lib/dashboard-analytics"

const order = (changes: Partial<DashboardOrder> = {}): DashboardOrder => ({ orderDate: "2026-11-29", orderTimestamp: 1, orderNumber: "1", customerId: "1", store: "Hyper Al Mazar", status: "new", initialAmount: 100, totalPaid: 50, deliveryDay: "2026-11-29", deliveryStart: "10:00", deliveryEnd: "12:00", productCount: 1, deliveryType: "", organization: "", cancelReason: "", ...changes })

describe("store performance", () => {
  it("builds stores from orders when the directory is empty", () => {
    const rows = buildStorePerformance([order(), order({ orderNumber: "2", status: "cancelled" })], [], [], [])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ name: "Hyper Al Mazar", city: "Marrakech", format: "Hyper", status: null, cancelled: 1, revenue: 50, basket: 100 })
    expect(rows[0].slots[0].count).toBe(2)
  })
  it("merges directory details and weights timing samples independently", () => {
    const rows = buildStorePerformance([order()], [{ id: "1", name: "El Mazar", city: "Marrakech", status: "temp_closed", reason: "Maintenance", slots: [], coordinates: { lat: 31, lng: -8 } }], [
      { store: "Hyper Al Mazar", slot: "10-12", preparationMinutes: 10, deliveryMinutes: 50, samples: 10, preparationSamples: 2, deliverySamples: 1 },
      { store: "Hyper Al Mazar", slot: "12-14", preparationMinutes: 20, deliveryMinutes: 20, samples: 10, preparationSamples: 1, deliverySamples: 3 },
    ], [])
    expect(rows[0].status).toBe("temp_closed")
    expect(rows[0].coordinates).toEqual({ lat: 31, lng: -8 })
    expect(rows[0].preparation).toBeCloseTo(40 / 3)
    expect(rows[0].delivery).toBeCloseTo(27.5)
  })
  it("does not invent formats or missing amounts", () => {
    expect(getStoreFormat("Agadir")).toBeNull()
    expect(getStoreFormat("Carrefour Express Agadir")).toBe("Express")
    expect(getStoreCity("Market El Mazar")).toBe("Marrakech")
    const [row] = buildStorePerformance([order({ initialAmountAvailable: false, totalPaidAvailable: false })], [], [], [])
    expect(row.revenue).toBeNull()
    expect(row.basket).toBeNull()
  })
})
