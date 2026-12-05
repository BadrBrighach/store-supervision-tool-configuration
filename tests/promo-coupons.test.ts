import { describe, expect, it } from "vitest"
import { flaggedCouponMetrics, summarizeCoupons } from "@/lib/promo/coupons"
import type { PromoGroup, PromoOrder } from "@/lib/promo/types"

const order = (id: string, date: string, code = "SAVE"): PromoOrder => ({ orderNumber: id, customerId: id === "3" ? "a" : id, orderDate: date, orderTimestamp: Date.parse(date), promoCode: code, estimatedDiscount: 10 })

describe("coupon summaries", () => {
  it("counts all orders and distinct accounts in the selected period", () => {
    const totals = summarizeCoupons([order("1", "2026-11-01"), order("2", "2026-11-02", "save"), order("3", "2026-11-02")], "2026-11-02", "", true)
    expect(totals).toEqual([{ code: "save", orders: 2, accounts: 2, estimatedDiscount: 20, trend: [{ date: "2026-11-02", orders: 2 }] }])
  })
  it("does not invent unavailable monetary values", () => {
    expect(summarizeCoupons([order("1", "2026-11-01")], "", "", false)[0].estimatedDiscount).toBeNull()
    expect(summarizeCoupons([{ ...order("1", "2026-11-01"), estimatedDiscount: undefined }], "", "", true)[0].estimatedDiscount).toBeNull()
  })
  it("counts flagged orders once across overlapping groups", () => {
    const item = order("1", "2026-11-01")
    const group = { key: "a", orders: [item] } as PromoGroup
    expect(flaggedCouponMetrics("save", [group, { ...group, key: "b" }], "", "")).toEqual({ groupCount: 2, orders: 1, discount: 10 })
  })
})
