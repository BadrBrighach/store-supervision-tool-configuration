import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { getStores } from "@/lib/backoffice/client"
import { mockStores } from "@/lib/backoffice/mock"
import { BackofficeConfigurationError, BackofficeContractMissingError } from "@/lib/backoffice/types"
import { checkStoreCoverage } from "@/lib/zone-engine"
import { geocodeStoreLocations } from "@/lib/google-maps"

const requestSchema = z.object({
  customer: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
})

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  const parsed = requestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Coordonnées invalides." }, { status: 400 })
  try {
    const stores = await geocodeStoreLocations(session?.user ? await getStores() : mockStores)
    const mode = !session?.user || process.env.USE_MOCK === "true" || process.env.NODE_ENV === "development" ? "demo" : "live"
    const results = checkStoreCoverage(parsed.data.customer, stores)
    if (!stores.some((store) => store.coordinates)) {
      return NextResponse.json({ status: "unavailable", mode, reason: "Les coordonnées GPS des magasins ne sont pas disponibles.", stores: [], results: [] })
    }
    const nearbyStores = results.map((result) => result.store)
    return NextResponse.json({
      status: "ready",
      mode,
      customer: parsed.data.customer,
      stores: nearbyStores,
      results,
      coveredStores: results.length,
    })
  } catch (error) {
    const status = error instanceof BackofficeConfigurationError ? 503 : error instanceof BackofficeContractMissingError ? 501 : 502
    return NextResponse.json({ error: error instanceof Error ? error.message : "La vérification de zone a échoué." }, { status })
  }
}
