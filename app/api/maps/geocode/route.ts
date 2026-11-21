import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { geocodeAddress } from "@/lib/google-maps"

const requestSchema = z.object({ address: z.string().trim().min(3).max(200) })

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const parsed = requestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Saisissez une adresse valide." }, { status: 400 })
  try {
    const result = await geocodeAddress(parsed.data.address)
    if (!result) return NextResponse.json({ error: "Adresse introuvable." }, { status: 404 })
    return NextResponse.json(result)
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Le géocodage a échoué." }, { status: 502 })
  }
}
