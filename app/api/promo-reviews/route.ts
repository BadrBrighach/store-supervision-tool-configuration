import { createHash, randomUUID } from "node:crypto"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { desc, eq } from "drizzle-orm"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { promoReviewEvents } from "@/lib/db/schema"
import { findReopenedGroups, latestReviews, reviewStatuses, type ReviewEvent, type ReviewStatus } from "@/lib/promo/reviews"
import type { PromoGroup } from "@/lib/promo/types"
import { GET as getPromotions } from "@/app/api/promotions/route"

const decisionSchema = z.object({ groupKey: z.string().regex(/^[a-f0-9]{8}$/), status: z.enum(reviewStatuses), note: z.string().trim().max(2000) })

function serialize(row: typeof promoReviewEvents.$inferSelect): ReviewEvent {
  return { id: row.id, groupKey: row.groupKey, customerIds: row.customerIds, couponCodes: row.couponCodes, previousStatus: row.previousStatus as ReviewStatus, newStatus: row.newStatus as ReviewStatus, note: row.note, authorName: row.authorName, createdAt: row.createdAt.toISOString() }
}

async function getGroups(): Promise<PromoGroup[] | null> {
  const response = await getPromotions()
  if (!response.ok) return null
  const data = await response.json()
  return data.mode === "live" && Array.isArray(data.groups) ? data.groups : null
}

function codes(group: PromoGroup): string[] {
  return [...new Set(group.orders.map((order) => order.promoCode).filter((code): code is string => Boolean(code)))]
}

async function getEvents(userId: string) {
  const rows = await db.select().from(promoReviewEvents).where(eq(promoReviewEvents.userId, userId)).orderBy(desc(promoReviewEvents.createdAt), desc(promoReviewEvents.id))
  return rows.map(serialize)
}

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin")
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host")
  if (!origin || !host) return false
  try { return new URL(origin).host === host } catch { return false }
}

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 })
  try {
    let events = await getEvents(session.user.id)
    const groups = await getGroups()
    if (groups) {
      const reopenings = findReopenedGroups(groups, events)
      for (const { group, previous } of reopenings) {
        const id = createHash("sha256").update(`${session.user.id}\0${previous.id}\0${group.key}`).digest("hex")
        await db.insert(promoReviewEvents).values({ id, userId: session.user.id, groupKey: group.key, customerIds: group.customerIds, couponCodes: codes(group), previousStatus: "false_positive", newStatus: "new", note: "Nouveau compte dans le groupe", authorName: "Réouverture automatique" }).onConflictDoNothing()
      }
      if (reopenings.length) events = await getEvents(session.user.id)
    }
    return NextResponse.json({ events, analysisAvailable: groups !== null }, { headers: { "Cache-Control": "private, no-store" } })
  } catch {
    return NextResponse.json({ error: "Impossible de charger l’historique des décisions." }, { status: 503 })
  }
}

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 })
  if (!sameOrigin(request)) return NextResponse.json({ error: "Origine de la requête refusée." }, { status: 403 })
  const parsed = decisionSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Décision invalide." }, { status: 400 })
  try {
    const groups = await getGroups()
    if (!groups) return NextResponse.json({ error: "Analyse indisponible : aucune décision n’a été enregistrée." }, { status: 503 })
    const group = groups.find((item) => item.key === parsed.data.groupKey)
    if (!group) return NextResponse.json({ error: "Ce groupe n’est plus présent dans l’analyse. Actualisez les résultats." }, { status: 409 })
    const previous = latestReviews(await getEvents(session.user.id)).get(group.key)?.newStatus ?? "new"
    if (previous === parsed.data.status && !parsed.data.note) return NextResponse.json({ error: "Choisissez un nouveau statut ou ajoutez une note." }, { status: 400 })
    await db.insert(promoReviewEvents).values({ id: randomUUID(), userId: session.user.id, groupKey: group.key, customerIds: group.customerIds, couponCodes: codes(group), previousStatus: previous, newStatus: parsed.data.status, note: parsed.data.note, authorName: session.user.name || "Équipe opérations" })
    return NextResponse.json({ events: await getEvents(session.user.id) }, { headers: { "Cache-Control": "private, no-store" } })
  } catch {
    return NextResponse.json({ error: "Impossible d’enregistrer la décision." }, { status: 503 })
  }
}
