import { describe, expect, it } from "vitest"
import { demoPromotionOrders, mockStores } from "@/lib/backoffice/mock"
import { distanceKm, findNearbyOrderClusters, findPossiblePromoAbuse, isWithinCircle, normalizeAddress, normalizeStoreName, parseCoordinates, parseDeliveryDate, slotLabelFromTimes } from "@/lib/ops-domain"
import { checkStoreCoverage } from "@/lib/zone-engine"
import type { Store } from "@/lib/types"

describe("parseCoordinates", () => {
  it("parses coordinate pairs and Google Maps-style links", () => {
    expect(parseCoordinates("33.5731, -7.5898")).toEqual({ lat: 33.5731, lng: -7.5898 })
    expect(parseCoordinates("https://maps.google.com/?q=33.5731%2C-7.5898")).toEqual({ lat: 33.5731, lng: -7.5898 })
    expect(parseCoordinates("https://maps.google.com/@33.5731,-7.5898,12z")).toEqual({ lat: 33.5731, lng: -7.5898 })
    expect(parseCoordinates("https://www.google.com/maps/search/33.544959,+-7.668318")).toEqual({ lat: 33.544959, lng: -7.668318 })
  })

  it("rejects malformed or out-of-range coordinates", () => {
    expect(parseCoordinates("not an address")).toBeNull()
    expect(parseCoordinates("91, 0")).toBeNull()
    expect(parseCoordinates("0, 181")).toBeNull()
  })
})

describe("zone distance rules", () => {
  it("calculates zero distance for identical points and a symmetric great-circle distance", () => {
    const casablanca = { lat: 33.5731, lng: -7.5898 }
    expect(distanceKm(casablanca, casablanca)).toBe(0)
    expect(distanceKm(casablanca, { lat: 34.0209, lng: -6.8416 })).toBeCloseTo(distanceKm({ lat: 34.0209, lng: -6.8416 }, casablanca), 8)
  })

  it("includes the exact 6 km boundary and excludes the next point beyond it", () => {
    const origin = { lat: 33.5731, lng: -7.5898 }
    const sixKmInDegrees = (6 / 6371.0088) * (180 / Math.PI)
    const boundary = { lat: origin.lat + sixKmInDegrees, lng: origin.lng }
    const outside = { lat: boundary.lat + 0.00001, lng: origin.lng }
    expect(isWithinCircle(origin, boundary)).toBe(true)
    expect(isWithinCircle(origin, outside)).toBe(false)
  })
})

describe("nearby orders", () => {
  it("groups separate customer accounts within 500 metres and leaves distant orders out", () => {
    const orders = [
      { orderNumber: "A", orderDate: "2026-11-20", customerId: "client-1", store: "Fès", status: "Livrée", coordinates: { lat: 34.0321, lng: -5.0414 } },
      { orderNumber: "B", orderDate: "2026-11-21", customerId: "client-2", store: "Fès", status: "Livrée", coordinates: { lat: 34.0325, lng: -5.0414 } },
      { orderNumber: "C", orderDate: "2026-11-22", customerId: "client-3", store: "Agadir", status: "Livrée", coordinates: { lat: 30.3895, lng: -9.5098 } },
    ]

    const clusters = findNearbyOrderClusters(orders)
    expect(clusters).toHaveLength(1)
    expect(clusters[0].customerCount).toBe(2)
    expect(clusters[0].orders.map((order) => order.orderNumber)).toEqual(["A", "B"])
  })

  it("does not treat repeated orders from one account as a multi-account cluster", () => {
    const orders = ["A", "B"].map((orderNumber) => ({
      orderNumber, orderDate: "2026-11-20", customerId: "same-client", store: "Fès", status: "Livrée",
      coordinates: { lat: 34.0321, lng: -5.0414 },
    }))
    expect(findNearbyOrderClusters(orders)).toHaveLength(0)
  })
})

describe("capacity order matching", () => {
  it("maps the backoffice Al Mazar label to the El Mazar store", () => {
    expect(normalizeStoreName("Hyper Al Mazar")).toBe(normalizeStoreName("El Mazar"))
  })

  it("parses Moroccan delivery dates and rejects impossible dates", () => {
    expect(parseDeliveryDate("22/11/26")).toBe("2026-11-22")
    expect(parseDeliveryDate("2026-11-22")).toBe("2026-11-22")
    expect(parseDeliveryDate("31/02/2026")).toBeNull()
  })

  it("maps Redash time values to the configured two-hour slot labels", () => {
    expect(slotLabelFromTimes("10:00:00", "12:00:00")).toBe("10-12")
    expect(slotLabelFromTimes("18:00:00", "20:00:00")).toBe("18-20")
    expect(slotLabelFromTimes("08:00:00", "10:00:00")).toBeNull()
  })
})

describe("store coverage by direct distance", () => {
  const store = (overrides: Partial<Store>): Store => ({
    id: "store",
    name: "Magasin",
    city: "Casablanca",
    status: "open",
    slots: [],
    ...overrides,
  })

  it("finds the Casablanca stores near the supplied customer coordinates", () => {
    const customer = { lat: 33.532231, lng: -7.647037 }
    const results = checkStoreCoverage(customer, mockStores)
    expect(results.map((result) => result.store.name)).toEqual(["Sidi Maarouf"])
    expect(results[0].distanceStraightKm).toBeLessThan(1)
  })

  it("calculates client-to-store distance and ignores stores without GPS coordinates", () => {
    const customer = { lat: 33.5731, lng: -7.5898 }
    const stores = [
      store({ id: "near", coordinates: customer }),
      store({ id: "closed-near", status: "closed", coordinates: customer }),
      store({ id: "far", coordinates: { lat: 34.0209, lng: -6.8416 } }),
      store({ id: "unmapped", coveragePolygon: [{ lat: 33.5, lng: -7.6 }, { lat: 33.6, lng: -7.6 }, { lat: 33.6, lng: -7.5 }] }),
    ]

    const results = checkStoreCoverage(customer, stores)
    expect(results.map((result) => result.store.id)).toEqual(["near"])
    expect(results[0].withinZone).toBe(true)
    expect(results[0].distanceStraightKm).toBe(0)
    expect(results[0].distanceRouteKm).toBeNull()
  })
})

describe("promotion review", () => {
  it("normalizes accents, punctuation, and street abbreviations in addresses", () => {
    expect(normalizeAddress(" 12 Rue Éxemple, Casablanca ")).toBe("12 exemple casablanca")
    expect(normalizeAddress("8 bd des Lilas, n° 3")).toBe("8 des lilas 3")
  })

  it("flags repeated use of one promo at a shared address across distinct accounts", () => {
    const clusters = findPossiblePromoAbuse(demoPromotionOrders)
    expect(clusters).toHaveLength(1)
    expect(clusters[0].customerCount).toBe(2)
    expect(clusters[0].orders.map((order) => order.orderNumber)).toEqual(["DEMO-2026-001", "DEMO-2026-002"])
  })

  it("does not flag repeated orders from the same customer", () => {
    const orders = demoPromotionOrders.map((order) => ({ ...order, customerId: "same-customer" }))
    expect(findPossiblePromoAbuse(orders)).toHaveLength(0)
  })
})
