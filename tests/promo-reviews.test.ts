import { describe, expect, it } from "vitest"
import { findReopenedGroups, latestReviews, type ReviewEvent } from "@/lib/promo/reviews"
import type { PromoGroup } from "@/lib/promo/types"

const event = (overrides: Partial<ReviewEvent> = {}): ReviewEvent => ({ id: "a", groupKey: "old", customerIds: ["1", "2"], couponCodes: [], previousStatus: "new", newStatus: "false_positive", note: "", authorName: "Analyste", createdAt: "2026-01-01T12:00:00.000Z", ...overrides })
const group = (customerIds: string[], key = "new"): PromoGroup => ({ key, clusterKey: "cluster", customerIds, customerCount: customerIds.length, orders: [], riskScore: 40, riskLevel: "medium", signals: [] })

describe("review lifecycle", () => {
  it("uses the newest decision for each group", () => {
    expect(latestReviews([event(), event({ id: "b", newStatus: "confirmed", createdAt: "2026-01-02T12:00:00.000Z" })]).get("old")?.newStatus).toBe("confirmed")
  })
  it("reopens a false positive only when all prior customers remain and a new account joins", () => {
    expect(findReopenedGroups([group(["1", "2", "3"])], [event()])).toHaveLength(1)
    expect(findReopenedGroups([group(["1", "3"])], [event()])).toHaveLength(0)
    expect(findReopenedGroups([group(["1", "2"])], [event()])).toHaveLength(0)
    expect(findReopenedGroups([group(["1", "2", "3"])], [event(), event({ id: "b", groupKey: "new", customerIds: ["1", "2", "3"], newStatus: "new" })])).toHaveLength(0)
  })
  it("does not reopen a group whose false-positive decision was superseded", () => {
    expect(findReopenedGroups([group(["1", "2", "3"])], [event(), event({ id: "b", newStatus: "confirmed", createdAt: "2026-01-02T12:00:00.000Z" })])).toHaveLength(0)
  })
})
