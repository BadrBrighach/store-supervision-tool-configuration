import { NextResponse } from "next/server"
import { z } from "zod"
import { parseCoordinates } from "@/lib/ops-domain"

const requestSchema = z.object({ url: z.string().url().max(2048) })
const redirectStatuses = new Set([301, 302, 303, 307, 308])

function isAllowedMapsHost(hostname: string) {
  return hostname === "maps.app.goo.gl"
    || hostname === "goo.gl"
    || hostname === "google.com"
    || hostname.endsWith(".google.com")
    || hostname === "google.co.ma"
    || hostname.endsWith(".google.co.ma")
}

export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Lien Google Maps invalide." }, { status: 400 })

  let current: URL
  try {
    current = new URL(parsed.data.url)
  } catch {
    return NextResponse.json({ error: "Lien Google Maps invalide." }, { status: 400 })
  }

  if (current.protocol !== "https:" || !["maps.app.goo.gl", "goo.gl"].includes(current.hostname) || (current.hostname === "goo.gl" && !current.pathname.startsWith("/maps"))) {
    return NextResponse.json({ error: "Utilisez un lien maps.app.goo.gl ou goo.gl/maps." }, { status: 400 })
  }

  try {
    for (let hop = 0; hop < 6; hop += 1) {
      if (!isAllowedMapsHost(current.hostname)) {
        return NextResponse.json({ error: "Le lien redirige vers un domaine non autorisé." }, { status: 400 })
      }

      if (hop > 0) {
        const coordinates = parseCoordinates(current.toString())
        if (coordinates) {
          return NextResponse.json({ coordinates, address: "Localisation depuis Google Maps" })
        }
      }

      const response = await fetch(current, {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
        headers: { "User-Agent": "Mozilla/5.0 (compatible; StoreZoneChecker/1.0)" },
      })

      if (!redirectStatuses.has(response.status)) {
        await response.body?.cancel()
        const coordinates = parseCoordinates(current.toString())
        if (coordinates) {
          return NextResponse.json({ coordinates, address: "Localisation depuis Google Maps" })
        }
        return NextResponse.json({ error: "Aucune coordonnée n’a été trouvée dans ce lien Google Maps." }, { status: 422 })
      }

      const location = response.headers.get("location")
      await response.body?.cancel()
      if (!location) break
      current = new URL(location, current)
    }

    return NextResponse.json({ error: "Le lien Google Maps n’a pas pu être résolu." }, { status: 422 })
  } catch {
    return NextResponse.json({ error: "Impossible de contacter Google Maps pour résoudre ce lien." }, { status: 502 })
  }
}
