import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { getStores } from "@/lib/backoffice/client"
import { BackofficeConfigurationError, BackofficeContractMissingError } from "@/lib/backoffice/types"
import { checkStoreCoverage } from "@/lib/zone-engine"

const requestSchema = z.object({
  customer: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  mode: z.enum(["route", "circle"]),
})

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const parsed = requestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Coordonnées ou mode de calcul invalides." }, { status: 400 })
  try {
    const stores = await getStores()
    const results = await checkStoreCoverage(parsed.data.customer, stores, parsed.data.mode)
    const storesWithLocations = stores.filter((store) => store.coordinates || store.coveragePolygon)
    if (!storesWithLocations.length) {
      return NextResponse.json({ status: "unavailable", reason: "Les coordonnées et polygones des magasins ne sont pas présents dans les données backoffice.", stores, results: [] })
    }
    return NextResponse.json({
      status: "ready",
      mode: parsed.data.mode,
      customer: parsed.data.customer,
      stores,
      results,
      coveredStores: results.filter((result) => result.withinZone && result.store.status === "open").length,
      unavailableRoutes: results.filter((result) => result.routeError).length,
    })
  } catch (error) {
    const status = error instanceof BackofficeConfigurationError ? 503 : error instanceof BackofficeContractMissingError ? 501 : 502
    return NextResponse.json({ error: error instanceof Error ? error.message : "La vérification de zone a échoué." }, { status })
  }
}
