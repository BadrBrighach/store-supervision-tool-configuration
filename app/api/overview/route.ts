import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { getRedashOrders, isCancelledStatus } from "@/lib/backoffice/redash"

const validDay = /^\d{4}-\d{2}-\d{2}$/

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 })

  const requestedDay = new URL(request.url).searchParams.get("date")
  if (requestedDay && !validDay.test(requestedDay)) {
    return NextResponse.json({ error: "La date doit être au format AAAA-MM-JJ." }, { status: 400 })
  }

  try {
    const { orders: allOrders } = await getRedashOrders()
    const days = [...new Set(allOrders.map((order) => order.orderDate))].sort()
    const selectedDay = requestedDay ?? days.at(-1)
    if (!selectedDay || !days.includes(selectedDay)) {
      return NextResponse.json({ error: "Aucune commande trouvée pour cette date." }, { status: 404 })
    }

    const orders = allOrders
      .filter((order) => order.orderDate === selectedDay)
      .sort((a, b) => a.orderTimestamp - b.orderTimestamp || a.orderNumber.localeCompare(b.orderNumber))
    const stores = new Map<string, { orders: number; cancelled: number; collected: number; initialAmount: number }>()
    for (const order of orders) {
      const summary = stores.get(order.store) ?? { orders: 0, cancelled: 0, collected: 0, initialAmount: 0 }
      summary.orders += 1
      summary.cancelled += Number(isCancelledStatus(order.status))
      summary.collected += order.totalPaid
      summary.initialAmount += order.initialAmount
      stores.set(order.store, summary)
    }

    return NextResponse.json({
      mode: "live",
      selectedDay,
      availableDays: days,
      generatedAt: new Date().toISOString(),
      totalOrders: orders.length,
      cancelledOrders: orders.filter((order) => isCancelledStatus(order.status)).length,
      collectedAmount: orders.reduce((sum, order) => sum + order.totalPaid, 0),
      initialAmount: orders.reduce((sum, order) => sum + order.initialAmount, 0),
      stores: [...stores.entries()]
        .map(([name, summary]) => ({ name, ...summary }))
        .sort((a, b) => b.collected - a.collected || a.name.localeCompare(b.name, "fr")),
      orders: orders.map(({ raw: _raw, ...order }) => order),
    }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    console.error("[v0] Redash overview request failed:", error instanceof Error ? error.message : "Unknown error")
    return NextResponse.json({ error: "Impossible de charger les commandes Redash. Réessayez dans un instant." }, { status: 502 })
  }
}
