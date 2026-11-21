import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { getStores } from "@/lib/backoffice/client"
import { geocodeStoreLocations } from "@/lib/google-maps"
import { mockStores } from "@/lib/backoffice/mock"
import { BackofficeConfigurationError, BackofficeContractMissingError } from "@/lib/backoffice/types"

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ mode: "demo", stores: await geocodeStoreLocations(mockStores) })
  try {
    return NextResponse.json({ mode: process.env.USE_MOCK === "true" || process.env.NODE_ENV === "development" ? "demo" : "live", stores: await geocodeStoreLocations(await getStores()) })
  } catch (error) {
    const status = error instanceof BackofficeConfigurationError ? 503 : error instanceof BackofficeContractMissingError ? 501 : 502
    return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur du backoffice." }, { status })
  }
}
