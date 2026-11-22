import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { getRedashOrders, serializeCsv } from "@/lib/backoffice/redash"

const validDay = /^\d{4}-\d{2}-\d{2}$/

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 })

  const day = new URL(request.url).searchParams.get("date")
  if (!day || !validDay.test(day)) {
    return NextResponse.json({ error: "Sélectionnez une date valide avant l’export." }, { status: 400 })
  }

  try {
    const { headers: columns, orders } = await getRedashOrders()
    const rows = orders.filter((order) => order.orderDate === day).map((order) => order.raw)
    if (rows.length === 0) return NextResponse.json({ error: "Aucune commande à exporter pour cette date." }, { status: 404 })

    return new Response(`\uFEFF${serializeCsv(columns, rows)}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="commandes-${day}.csv"`,
        "Cache-Control": "private, no-store",
      },
    })
  } catch (error) {
    console.error("[v0] Redash CSV export failed:", error instanceof Error ? error.message : "Unknown error")
    return NextResponse.json({ error: "Impossible de générer l’export Redash." }, { status: 502 })
  }
}
