import { DEFAULT_ZONE_RADIUS_KM } from "@/lib/constants"
import type { Coordinates, NearbyOrder, NearbyOrderCluster, PromotionCluster, PromotionOrder } from "@/lib/types"

export type { Coordinates } from "@/lib/types"

export function parseCoordinates(input: string): Coordinates | null {
  const decoded = input.trim().replace(/%2C/gi, ",").replace(/\+\-/g, "-")
  const match = decoded.match(/([+-]?\d{1,2}(?:\.\d+)?)\s*,\s*([+-]?\d{1,3}(?:\.\d+)?)/)
  if (!match) return null
  const lat = Number(match[1])
  const lng = Number(match[2])
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return { lat, lng }
}

export function normalizeAddress(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\b(?:rue|r|bd|boulevard|avenue|av|numero|no|n)\b/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export function distanceKm(from: Coordinates, to: Coordinates): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180
  const latitudeDelta = radians(to.lat - from.lat)
  const longitudeDelta = radians(to.lng - from.lng)
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(longitudeDelta / 2) ** 2
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function findNearbyOrderClusters(orders: NearbyOrder[], radiusMeters = 500): NearbyOrderCluster[] {
  const radiusKm = radiusMeters / 1000
  const usedOrderNumbers = new Set<string>()
  const clusters: NearbyOrderCluster[] = []

  for (const centerOrder of orders) {
    if (usedOrderNumbers.has(centerOrder.orderNumber)) continue
    const nearbyOrders = orders.filter((order) =>
      !usedOrderNumbers.has(order.orderNumber) && distanceKm(centerOrder.coordinates, order.coordinates) <= radiusKm,
    )
    const customerCount = new Set(nearbyOrders.map((order) => order.customerId).filter(Boolean)).size
    if (nearbyOrders.length < 2 || customerCount < 2) continue

    nearbyOrders.forEach((order) => usedOrderNumbers.add(order.orderNumber))
    clusters.push({ center: centerOrder.coordinates, radiusMeters, customerCount, orders: nearbyOrders })
  }

  return clusters.sort((first, second) => second.customerCount - first.customerCount || second.orders.length - first.orders.length)
}

export function isWithinCircle(from: Coordinates, to: Coordinates, radiusKm = DEFAULT_ZONE_RADIUS_KM): boolean {
  return distanceKm(from, to) <= radiusKm
}

export function findPossiblePromoAbuse(orders: PromotionOrder[], minimumCustomers = 2): PromotionCluster[] {
  const groups = new Map<string, PromotionOrder[]>()
  for (const order of orders) {
    const address = normalizeAddress(order.deliveryAddress)
    const promo = normalizeAddress(order.promoCode)
    if (!address || !promo) continue
    const key = `${address}\u0000${promo}`
    groups.set(key, [...(groups.get(key) ?? []), order])
  }

  return [...groups.values()]
    .map((group) => ({
      address: group[0].deliveryAddress,
      promoCode: group[0].promoCode,
      customerCount: new Set(group.map((order) => order.customerId)).size,
      orders: group,
    }))
    .filter((group) => group.customerCount >= minimumCustomers)
    .sort((a, b) => b.customerCount - a.customerCount)
}
