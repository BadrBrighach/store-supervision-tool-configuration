import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { getStoreSlots } from "@/lib/backoffice/client"
import { mockStores } from "@/lib/backoffice/mock"
import { BackofficeConfigurationError, BackofficeContractMissingError } from "@/lib/backoffice/types"

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  const { id } = await context.params
  if (!session?.user) {
    const store = mockStores.find((item) => item.id === id)
    if (!store) return NextResponse.json({ error: "Magasin introuvable." }, { status: 404 })
    return NextResponse.json({ mode: "demo", slots: store.slots })
  }
  try {
    const slots = await getStoreSlots(id)
    if (!slots) return NextResponse.json({ error: "Magasin introuvable." }, { status: 404 })
    return NextResponse.json({ mode: process.env.USE_MOCK === "true" || process.env.NODE_ENV === "development" ? "demo" : "live", slots })
  } catch (error) {
    const status = error instanceof BackofficeConfigurationError ? 503 : error instanceof BackofficeContractMissingError ? 501 : 502
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur du backoffice." }, { status })
  }
}
