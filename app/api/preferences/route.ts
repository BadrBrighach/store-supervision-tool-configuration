import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { eq } from "drizzle-orm"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { opsPreferences } from "@/lib/db/schema"

const preferencesSchema = z.object({
  promoCode: z.string().trim().min(1).max(80),
  refreshSeconds: z.union([z.literal(15), z.literal(30), z.literal(60), z.literal(300)]),
  zoneMode: z.enum(["route", "circle"]),
})

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user?.id ?? null
}

export async function GET() {
  const userId = await getUserId()
  if (!userId) {
    return NextResponse.json({
      preferences: { promoCode: "OFFRE 1ÈRE COMMANDE", refreshSeconds: 30, zoneMode: "route" },
      integrations: { backofficeConfigured: false, mapsConfigured: false },
    })
  }

  const [saved] = await db.select().from(opsPreferences).where(eq(opsPreferences.userId, userId)).limit(1)
  return NextResponse.json({
    preferences: saved ?? { promoCode: "OFFRE 1ÈRE COMMANDE", refreshSeconds: 30, zoneMode: "route" },
    integrations: {
      backofficeConfigured: Boolean(process.env.BACKOFFICE_URL && process.env.BACKOFFICE_TOKEN),
      mapsConfigured: Boolean(process.env.GOOGLE_MAPS_BROWSER_KEY && process.env.GOOGLE_MAPS_SERVER_KEY),
    },
  })
}

export async function PUT(request: Request) {
  const userId = await getUserId()
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const parsed = preferencesSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Paramètres invalides." }, { status: 400 })

  const [preferences] = await db
    .insert(opsPreferences)
    .values({ userId, ...parsed.data })
    .onConflictDoUpdate({
      target: opsPreferences.userId,
      set: { ...parsed.data, updatedAt: new Date() },
    })
    .returning({ promoCode: opsPreferences.promoCode, refreshSeconds: opsPreferences.refreshSeconds, zoneMode: opsPreferences.zoneMode })

  return NextResponse.json({ preferences })
}
