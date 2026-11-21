import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { getStoreSlots } from "@/lib/backoffice/client"
import { BackofficeConfigurationError, BackofficeContractMissingError } from "@/lib/backoffice/types"

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const { id } = await context.params
  try {
    const slots = await getStoreSlots(id)
    if (!slots) return NextResponse.json({ error: "Magasin introuvable." }, { status: 404 })
    return NextResponse.json({ mode: process.env.USE_MOCK === "true" || process.env.NODE_ENV === "development" ? "demo" : "live", slots })
  } catch (error) {
    const status = error instanceof BackofficeConfigurationError ? 503 : error instanceof BackofficeContractMissingError ? 501 : 502
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur du backoffice." }, { status })
  }
}
