import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { eq } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { opsPreferences } from "@/lib/db/schema"
import { getRedashOrders, isCancelledStatus } from "@/lib/backoffice/redash"
import { demoPromotionOrders } from "@/lib/backoffice/mock"
import { findNearbyOrderClusters, findPossiblePromoAbuse, parseCoordinates } from "@/lib/ops-domain"
import { DEFAULT_PROMO_CODE } from "@/lib/constants"

function isFraudMarked(value: string | undefined): boolean {
  return /^(?:oui|yes|true|1|fraude|fraud|fraudster)$/i.test(value?.trim() ?? "")
}

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    const promotions = findPossiblePromoAbuse(demoPromotionOrders)
    return NextResponse.json({
      mode: "demo",
      promoCode: DEFAULT_PROMO_CODE,
      promoOrderCount: demoPromotionOrders.length,
      implicatedAccounts: new Set(promotions.flatMap((group) => group.orders.map((order) => order.customerId))).size,
      promotions,
      promoDataAvailable: false,
      firstOrderPromoAvailable: false,
      nearbyRadiusMeters: 500,
      nearbyOrderCount: 0,
      nearbyClusters: [],
      customerActivity: [],
      fraudTaggedOrders: [],
      missingPromoFields: ["Code promo de première commande", "coordonnées GPS des commandes"],
    })
  }

  const [preferences] = await db.select({ promoCode: opsPreferences.promoCode }).from(opsPreferences).where(eq(opsPreferences.userId, session.user.id)).limit(1)
  const promoCode = preferences?.promoCode ?? DEFAULT_PROMO_CODE

  try {
    const { orders, headers: sourceHeaders } = await getRedashOrders()
    const fraudTaggedOrders = orders.filter((order) => isFraudMarked(order.raw.Fraudeur)).map((order) => ({
      orderNumber: order.orderNumber,
      customerId: order.customerId,
      store: order.store,
      status: order.status,
      orderDate: order.orderDate,
    }))
    const promoFields = sourceHeaders.filter((field) => /promo|coupon|voucher/i.test(field))
    const missingPromoFields = [
      ...(promoFields.length ? [] : ["Code promo de première commande"]),
      ...(!sourceHeaders.some((field) => /latlong|latitude|longitude/i.test(field)) ? ["Coordonnées GPS"] : []),
    ]
    const nearbyOrders = orders
      .filter((order) => !isCancelledStatus(order.status))
      .flatMap((order) => {
        const coordinates = parseCoordinates(order.raw.LatLong ?? "")
          ?? parseCoordinates(`${order.raw.Latitude ?? ""}, ${order.raw.Longitude ?? ""}`)
        if (!coordinates) return []
        return [{
          orderNumber: order.orderNumber,
          orderDate: order.orderDate,
          customerId: order.customerId,
          store: order.store,
          status: order.status,
          coordinates,
        }]
      })
    const nearbyClusters = findNearbyOrderClusters(nearbyOrders)
    const promoFieldValues = promoFields.map((field) => field)
    const customerActivityMap = new Map<string, { customerId: string; customerName: string; customerPhone: string; orderCount: number; promoOrderCount: number; latestOrderDate: string }>()
    for (const order of orders.filter((candidate) => !isCancelledStatus(candidate.status) && candidate.customerId)) {
      const customerId = order.customerId.trim()
      const customerName = order.raw["Customer Name"]?.trim() || order.raw["Customer Full Name"]?.trim() || order.raw["Client Name"]?.trim() || ""
      const customerPhone = order.raw["Customer Phone"]?.trim() || order.raw["Phone Number"]?.trim() || order.raw["Phone"]?.trim() || ""
      const promoUsed = promoFieldValues.some((field) => order.raw[field]?.trim().toLocaleLowerCase("fr") === promoCode.trim().toLocaleLowerCase("fr"))
      const activity = customerActivityMap.get(customerId) ?? { customerId, customerName, customerPhone, orderCount: 0, promoOrderCount: 0, latestOrderDate: order.orderDate }
      activity.customerName ||= customerName
      activity.customerPhone ||= customerPhone
      activity.orderCount += 1
      activity.promoOrderCount += Number(promoUsed)
      if (order.orderDate > activity.latestOrderDate) activity.latestOrderDate = order.orderDate
      customerActivityMap.set(customerId, activity)
    }
    const customerActivity = [...customerActivityMap.values()]
      .filter((activity) => activity.orderCount > 1)
      .sort((first, second) => second.promoOrderCount - first.promoOrderCount || second.orderCount - first.orderCount)
      .slice(0, 20)

    return NextResponse.json({
      mode: "live",
      promoCode,
      promoOrderCount: 0,
      implicatedAccounts: new Set(fraudTaggedOrders.map((order) => order.customerId).filter(Boolean)).size,
      promotions: [],
      promoDataAvailable: promoFields.length > 0,
      firstOrderPromoAvailable: promoFields.length > 0,
      nearbyRadiusMeters: 500,
      nearbyOrderCount: nearbyOrders.length,
      nearbyClusters,
      customerActivity,
      fraudTaggedOrders,
      missingPromoFields,
    }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    console.error("[v0] Redash promotion review failed:", error instanceof Error ? error.message : "Unknown error")
    return NextResponse.json({ error: "Impossible de charger les signaux Redash. Réessayez dans un instant." }, { status: 502 })
  }
}
