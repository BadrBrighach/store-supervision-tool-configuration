import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { getOrder } from "@/lib/backoffice/client"
import { mockOrders } from "@/lib/backoffice/mock"
import { BackofficeConfigurationError, BackofficeContractMissingError } from "@/lib/backoffice/types"

export async function GET(_request: Request, context: { params: Promise<{ numero: string }> }) {
  const { numero } = await context.params
  const normalizedNumber = numero.trim()
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    const order = mockOrders.find((item) => item.orderNumber.toLocaleLowerCase() === normalizedNumber.toLocaleLowerCase())
    if (!order) return NextResponse.json({ error: "Commande introuvable." }, { status: 404 })
    return NextResponse.json({ mode: "demo", order })
  }

  try {
    const order = await getOrder(normalizedNumber)
    if (!order) return NextResponse.json({ error: "Commande introuvable." }, { status: 404 })
    return NextResponse.json({ mode: process.env.USE_MOCK === "true" || process.env.NODE_ENV === "development" ? "demo" : "live", order })
  } catch (error) {
    const status = error instanceof BackofficeConfigurationError ? 503 : error instanceof BackofficeContractMissingError ? 501 : 502
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur du backoffice." }, { status })
  }
}
