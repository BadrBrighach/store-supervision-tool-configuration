import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { computeDrivingRoute } from "@/lib/google-maps"

const coordinatesSchema = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
const requestSchema = z.object({ origin: coordinatesSchema, destination: coordinatesSchema })

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const parsed = requestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Coordonnées invalides." }, { status: 400 })
  try {
    return NextResponse.json(await computeDrivingRoute(parsed.data.origin, parsed.data.destination))
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Le calcul d’itinéraire a échoué." }, { status: 502 })
  }
}
