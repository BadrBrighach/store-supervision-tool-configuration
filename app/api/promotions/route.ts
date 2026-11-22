import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { eq } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { opsPreferences } from "@/lib/db/schema"
import { getRedashOrders } from "@/lib/backoffice/redash"
import { demoPromotionOrders } from "@/lib/backoffice/mock"
import { findPossiblePromoAbuse } from "@/lib/ops-domain"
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
      fraudTaggedOrders: [],
      missingPromoFields: ["Code promo", "Adresse de livraison"],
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
    const missingPromoFields = ["Promo Code", "Delivery Address"].filter((field) => !sourceHeaders.includes(field))

    return NextResponse.json({
      mode: "live",
      promoCode,
      promoOrderCount: 0,
      implicatedAccounts: new Set(fraudTaggedOrders.map((order) => order.customerId).filter(Boolean)).size,
      promotions: [],
      promoDataAvailable: missingPromoFields.length === 0,
      fraudTaggedOrders,
      missingPromoFields,
    }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    console.error("[v0] Redash promotion review failed:", error instanceof Error ? error.message : "Unknown error")
    return NextResponse.json({ error: "Impossible de charger les signaux Redash. Réessayez dans un instant." }, { status: 502 })
  }
}
