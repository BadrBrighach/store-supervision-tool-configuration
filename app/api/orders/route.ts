import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { getOrdersByPromo, searchOrders } from "@/lib/backoffice/client"
import { mockOrders } from "@/lib/backoffice/mock"
import { BackofficeConfigurationError, BackofficeContractMissingError } from "@/lib/backoffice/types"

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const promo = params.get("promo")?.trim()
  const query = params.get("q")?.trim()
  if (promo && (promo.length > 80 || !promo)) return NextResponse.json({ error: "Code promo invalide." }, { status: 400 })
  if (!promo && (!query || query.length < 3 || query.length > 160)) {
    return NextResponse.json({ error: "Saisissez au moins 3 caractères." }, { status: 400 })
  }

  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    const normalized = (promo ?? query ?? "").toLocaleLowerCase()
    const orders = mockOrders.filter((order) => promo
      ? order.promoCode?.trim().toLocaleLowerCase() === normalized
      : [order.orderNumber, order.email, order.phone].some((value) => value.toLocaleLowerCase().includes(normalized)))
    return NextResponse.json({ mode: "demo", orders })
  }

  try {
    const orders = promo ? await getOrdersByPromo(promo) : await searchOrders(query ?? "")
    return NextResponse.json({ mode: process.env.USE_MOCK === "true" || process.env.NODE_ENV === "development" ? "demo" : "live", orders })
  } catch (error) {
    const status = error instanceof BackofficeConfigurationError ? 503 : error instanceof BackofficeContractMissingError ? 501 : 502
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur du backoffice." }, { status })
  }
}
