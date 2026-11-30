import { describe, expect, it } from "vitest"
import { detectPromoGroups } from "@/lib/promo/detection"
import { mapRedashPromoOrder } from "@/lib/promo/mappers"
import type { PromoOrder } from "@/lib/promo/types"

const origin = { lat: 33.5731, lng: -7.5898 }
const day = Date.UTC(2026, 10, 20, 12)

function order(overrides: Partial<PromoOrder> = {}): PromoOrder {
  return {
    orderNumber: `order-${overrides.customerId ?? "1"}`,
    orderTimestamp: day,
    orderDate: "2026-11-20",
    customerId: "customer-1",
    ...overrides,
  }
}

describe("mapRedashPromoOrder", () => {
  it("maps the existing Redash fields without exposing raw values beyond supported fields", () => {
    const mapped = mapRedashPromoOrder({
      orderDate: "2026-11-20",
      orderTimestamp: day,
      orderNumber: "R-1",
      customerId: "customer-1",
      initialAmount: 150,
      totalPaid: 100,
      raw: {
        "Customer Full Name": "Sara Benali",
        "Customer Phone Number": "+212 612345678",
        "Customer Email": "sara@example.ma",
        "Promo Code": "OFFRE 1ÈRE COMMANDE",
        LatLong: "33.5731, -7.5898",
      },
    }, ["Customer Full Name", "Customer Phone Number", "Customer Email", "Promo Code", "LatLong"], ["OFFRE 1ÈRE COMMANDE"])

    expect(mapped).toMatchObject({
      orderNumber: "R-1",
      customerId: "customer-1",
      customerName: "Sara Benali",
      phone: "+212 612345678",
      email: "sara@example.ma",
      coordinates: origin,
      promoCode: "OFFRE 1ÈRE COMMANDE",
      firstOrderCoupon: true,
      totalPaid: 100,
      estimatedDiscount: 50,
    })
    expect(mapped).not.toHaveProperty("cardLast4")
    expect(mapped).not.toHaveProperty("deviceId")
    expect(mapped).not.toHaveProperty("accountCreatedAt")
  })

  it("leaves a coupon unclassified when it is not in the configured first-order set", () => {
    const mapped = mapRedashPromoOrder({
      orderDate: "2026-11-20", orderTimestamp: day, orderNumber: "R-2", customerId: "customer-2",
      initialAmount: 120, totalPaid: 100, raw: { "Promo Code": "BIENVENUE10" },
    }, ["Promo Code"], ["OFFRE 1ÈRE COMMANDE"])
    expect(mapped.promoCode).toBe("BIENVENUE10")
    expect(mapped.firstOrderCoupon).toBe(false)
  })
})

describe("detectPromoGroups", () => {
  it("creates a distinct-account GPS group and keeps a GPS-only family below high risk", () => {
    const groups = detectPromoGroups([
      order({ customerId: "customer-1", coordinates: origin }),
      order({ customerId: "customer-2", coordinates: { lat: 33.57325, lng: -7.5898 } }),
    ])

    expect(groups).toHaveLength(1)
    expect(groups[0].customerCount).toBe(2)
    expect(groups[0].signals.map((signal) => signal.id)).toContain("gpsCluster")
    expect(groups[0].signals.map((signal) => signal.id)).toContain("closeOrders")
    expect(groups[0].riskScore).toBe(50)
    expect(groups[0].riskLevel).toBe("medium")
  })

  it("does not group distinct customers on address, email pattern or name alone", () => {
    const groups = detectPromoGroups([
      order({ customerId: "customer-1", address: "12 Rue Éxemple, Casablanca", email: "sara1@example.ma", customerName: "Sara Benali" }),
      order({ customerId: "customer-2", address: "12 rue Exemple Casablanca", email: "sara2@example.ma", customerName: "Sara Benali" }),
    ])
    expect(groups).toHaveLength(0)
  })

  it("groups distinct accounts sharing the configured first-order coupon", () => {
    const groups = detectPromoGroups([
      order({ customerId: "customer-1", promoCode: "OFFRE 1ÈRE COMMANDE" }),
      order({ customerId: "customer-2", promoCode: "OFFRE 1ÈRE COMMANDE" }),
    ])
    expect(groups).toHaveLength(1)
    expect(groups[0].riskScore).toBe(25)
    expect(groups[0].signals.map((signal) => signal.id)).toEqual(["firstOrderCoupon"])
  })

  it("recognizes equivalent country-code phone formats as the same number", () => {
    const groups = detectPromoGroups([
      order({ customerId: "customer-1", phone: "+212 612345678" }),
      order({ customerId: "customer-2", phone: "0612345678" }),
    ])
    expect(groups).toHaveLength(1)
    expect(groups[0].signals.map((signal) => signal.id)).toContain("samePhone")
    expect(groups[0].riskScore).toBe(30)
  })

  it("recognizes near phone numbers and weak signals once a strong link forms a group", () => {
    const groups = detectPromoGroups([
      order({ customerId: "customer-1", phone: "0612345678", address: "12 Rue Exemple, Casablanca", email: "sara1@example.ma" }),
      order({ customerId: "customer-2", phone: "0612345679", address: "12 rue Exemple Casablanca", email: "sara2@example.ma" }),
    ])
    expect(groups).toHaveLength(1)
    expect(groups[0].signals.map((signal) => signal.id)).toEqual(expect.arrayContaining(["nearPhone", "addressMatch", "emailPattern"]))
  })

  it("adds recent-account, close-order and watchlist signals without leaking personal data", () => {
    const watchlist = [{ id: "watch-1", type: "phone" as const, value: "+212 612345678" }]
    const groups = detectPromoGroups([
      order({ customerId: "customer-1", coordinates: origin, phone: "+212 612345678", accountCreatedAt: new Date(day - 86_400_000).toISOString() }),
      order({ customerId: "customer-2", coordinates: { lat: 33.5732, lng: -7.5898 }, phone: "0612345678", orderTimestamp: day + 3_600_000 }),
    ], { watchlist })

    expect(groups).toHaveLength(1)
    expect(groups[0].signals.map((signal) => signal.id)).toEqual(expect.arrayContaining(["gpsCluster", "closeOrders", "recentAccount", "watchlist", "samePhone"]))
    expect(JSON.stringify(groups[0].signals)).not.toContain("612345678")
    expect(groups[0].riskScore).toBe(100)
  })

  it("uses configurable weights and score caps, with stable keys independent of input order", () => {
    const first = order({ customerId: "customer-a", deviceId: "device-1" })
    const second = order({ customerId: "customer-b", deviceId: "device-1" })
    const options = { weights: { deviceId: 120 } }
    const forward = detectPromoGroups([first, second], options)
    const reversed = detectPromoGroups([second, first], options)

    expect(forward[0].riskScore).toBe(100)
    expect(forward[0].riskLevel).toBe("high")
    expect(forward[0].key).toBe(reversed[0].key)
  })

  it("never combines repeated orders from one customer into a group", () => {
    const groups = detectPromoGroups([
      order({ customerId: "same-customer", phone: "0612345678" }),
      order({ customerId: "same-customer", phone: "0612345678", orderNumber: "order-duplicate" }),
    ])
    expect(groups).toHaveLength(0)
  })
})
