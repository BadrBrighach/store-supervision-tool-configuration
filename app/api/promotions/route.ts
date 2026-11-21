import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { eq } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { opsPreferences } from "@/lib/db/schema"
import { getOrdersByPromo } from "@/lib/backoffice/client"
import { demoPromotionOrders } from "@/lib/backoffice/mock"
import { BackofficeConfigurationError, BackofficeContractMissingError } from "@/lib/backoffice/types"
import { findPossiblePromoAbuse } from "@/lib/ops-domain"
import type { PromotionOrder } from "@/lib/types"
import { DEFAULT_PROMO_CODE } from "@/lib/constants"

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
    })
  }

  const [preferences] = await db.select({ promoCode: opsPreferences.promoCode }).from(opsPreferences).where(eq(opsPreferences.userId, session.user.id)).limit(1)
  const promoCode = preferences?.promoCode ?? DEFAULT_PROMO_CODE
  try {
    const orders = await getOrdersByPromo(promoCode)
    const promotionOrders: PromotionOrder[] = orders.map((order) => ({
      orderNumber: order.orderNumber,
      customerId: order.customerId,
      customerName: order.customerName,
      phone: order.phone,
      status: order.status,
      promoCode: order.promoCode ?? promoCode,
      deliveryAddress: order.deliveryAddress,
      createdAt: order.createdAt,
    }))
    const promotions = findPossiblePromoAbuse(promotionOrders)
    return NextResponse.json({
      mode: process.env.USE_MOCK === "true" || process.env.NODE_ENV === "development" ? "demo" : "live",
      promoCode,
      promoOrderCount: orders.length,
      implicatedAccounts: new Set(promotions.flatMap((group) => group.orders.map((order) => order.customerId))).size,
      promotions,
    })
  } catch (error) {
    const status = error instanceof BackofficeConfigurationError ? 503 : error instanceof BackofficeContractMissingError ? 501 : 502
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur du backoffice." }, { status })
  }
}
