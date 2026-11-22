import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { getRedashOrders } from "@/lib/backoffice/redash"
import { mockOrders } from "@/lib/backoffice/mock"

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim()
  if (!query || query.length < 3 || query.length > 160) {
    return NextResponse.json({ error: "Saisissez au moins 3 caractères." }, { status: 400 })
  }

  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    const normalized = query.toLocaleLowerCase("fr")
    const orders = mockOrders.filter((order) => [order.orderNumber, order.email, order.phone].some((value) => value.toLocaleLowerCase("fr").includes(normalized)))
    return NextResponse.json({ mode: "demo", orders })
  }

  try {
    const { orders: allOrders } = await getRedashOrders()
    const normalized = query.toLocaleLowerCase("fr")
    const orders = allOrders
      .filter((order) => [order.orderNumber, order.customerId].some((value) => value.toLocaleLowerCase("fr").includes(normalized)))
      .map(({ raw: _raw, ...order }) => order)
    return NextResponse.json({ mode: "live", orders }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    console.error("[v0] Redash order search failed:", error instanceof Error ? error.message : "Unknown error")
    return NextResponse.json({ error: "Impossible de rechercher les commandes Redash. Réessayez dans un instant." }, { status: 502 })
  }
}
