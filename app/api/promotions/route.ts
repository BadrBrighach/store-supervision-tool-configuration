import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { eq } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { opsPreferences } from "@/lib/db/schema"
import { getRedashOrders, isCancelledStatus } from "@/lib/backoffice/redash"
import { demoPromotionOrders } from "@/lib/backoffice/mock"
import { findNearbyOrderClusters, findPossiblePromoAbuse, parseCoordinates } from "@/lib/ops-domain"
import { detectPromoGroups } from "@/lib/promo/detection"
import { mapRedashPromoOrders } from "@/lib/promo/mappers"
import { summarizeCoupons } from "@/lib/promo/coupons"
import { DEFAULT_PROMO_CODE } from "@/lib/constants"

function isFraudMarked(value: string | undefined): boolean {
  return /^(?:oui|yes|true|1|fraude|fraud|fraudster)$/i.test(value?.trim() ?? "")
}

export async function GET(request?: Request) {
  const params = request ? new URL(request.url).searchParams : new URLSearchParams()
  const from = /^\d{4}-\d{2}-\d{2}$/.test(params.get("from") ?? "") ? params.get("from")! : ""
  const to = /^\d{4}-\d{2}-\d{2}$/.test(params.get("to") ?? "") ? params.get("to")! : ""
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    const promotions = findPossiblePromoAbuse(demoPromotionOrders)
    const demoOrders = demoPromotionOrders.map((order) => ({
      orderNumber: order.orderNumber,
      orderTimestamp: Date.parse(order.createdAt),
      orderDate: order.createdAt.slice(0, 10),
      customerId: order.customerId,
      customerName: order.customerName,
      phone: order.phone,
      address: order.deliveryAddress,
      promoCode: order.promoCode,
      firstOrderCoupon: order.promoCode === DEFAULT_PROMO_CODE,
      totalPaid: 0,
      estimatedDiscount: 0,
    }))
    const groups = detectPromoGroups(demoOrders, { firstOrderCouponCodes: [DEFAULT_PROMO_CODE] })
    return NextResponse.json({
      mode: "demo",
      promoCode: DEFAULT_PROMO_CODE,
      promoOrderCount: demoPromotionOrders.length,
      implicatedAccounts: new Set(promotions.flatMap((group) => group.orders.map((order) => order.customerId))).size,
      promotions,
      groups,
      couponTotals: summarizeCoupons(demoOrders, from, to, false),
      promoDataAvailable: false,
      firstOrderPromoAvailable: false,
      nearbyRadiusMeters: 500,
      nearbyOrderCount: 0,
      nearbyClusters: [],
      fraudTaggedOrders: [],
      missingPromoFields: ["Code promo de première commande", "coordonnées GPS des commandes"],
    })
  }

  const [preferences] = await db.select({ promoCode: opsPreferences.promoCode }).from(opsPreferences).where(eq(opsPreferences.userId, session.user.id)).limit(1)
  const promoCode = preferences?.promoCode ?? DEFAULT_PROMO_CODE

  try {
    const { orders, headers: sourceHeaders } = await getRedashOrders()
    const eligibleOrders = orders.filter((order) => !isCancelledStatus(order.status))
    const promoOrders = mapRedashPromoOrders(eligibleOrders, sourceHeaders, [promoCode])
    const groups = detectPromoGroups(promoOrders, { firstOrderCouponCodes: [promoCode] })
    const amountsAreValid = (raw: Record<string, string>) => [raw["Initial Amount"], raw["Total Amount Paid"]].every((value) => Boolean(value?.trim()) && Number.isFinite(Number(value.trim().replace(/\s/g, "").replace(/,/g, "."))))
    const summaryOrders = promoOrders.map((order, index) => amountsAreValid(eligibleOrders[index].raw) ? order : { ...order, estimatedDiscount: undefined })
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
    return NextResponse.json({
      mode: "live",
      promoCode,
      promoOrderCount: promoOrders.filter((order) => order.firstOrderCoupon).length,
      implicatedAccounts: new Set(groups.flatMap((group) => group.customerIds)).size,
      promotions: [],
      groups,
      couponTotals: summarizeCoupons(summaryOrders, from, to, sourceHeaders.includes("Initial Amount") && sourceHeaders.includes("Total Amount Paid")),
      promoDataAvailable: promoFields.length > 0,
      firstOrderPromoAvailable: promoFields.length > 0,
      nearbyRadiusMeters: 500,
      nearbyOrderCount: nearbyOrders.length,
      nearbyClusters,
      fraudTaggedOrders,
      missingPromoFields,
    }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    console.error("[v0] Redash promotion review failed:", error instanceof Error ? error.message : "Unknown error")
    return NextResponse.json({ error: "Impossible de charger les signaux Redash. Réessayez dans un instant." }, { status: 502 })
  }
}
