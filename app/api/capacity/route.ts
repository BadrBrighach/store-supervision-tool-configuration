import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { and, eq } from "drizzle-orm"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { storeSlotCapacity } from "@/lib/db/schema"
import { getRedashOrders } from "@/lib/backoffice/redash"
import { mockStores } from "@/lib/backoffice/mock"
import { SLOTS } from "@/lib/constants"
import { normalizeAddress } from "@/lib/ops-domain"

const capacitySchema = z.object({
  storeId: z.string().trim().min(1).max(80),
  slots: z.array(z.object({ label: z.enum(SLOTS), capacity: z.number().int().min(0).max(10000) })).length(SLOTS.length),
}).refine(({ slots }) => new Set(slots.map((slot) => slot.label)).size === SLOTS.length)

function slotFromTimes(start: string, end: string): string | null {
  const startHour = start.trim().match(/^(\d{1,2})/)?.[1]
  const endHour = end.trim().match(/^(\d{1,2})/)?.[1]
  if (!startHour || !endHour) return null
  return `${Number(startHour)}-${Number(endHour)}`
}

function sameStore(redashStore: string, storeName: string): boolean {
  const source = normalizeAddress(redashStore)
  const candidate = normalizeAddress(storeName)
  return source === candidate || source.includes(candidate) || candidate.includes(source)
}

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user?.id ?? null
}

export async function GET() {
  const userId = await getUserId()
  if (!userId) return NextResponse.json({ error: "Authentification requise." }, { status: 401 })

  const [saved, redashResult] = await Promise.all([
    db.select().from(storeSlotCapacity).where(eq(storeSlotCapacity.userId, userId)),
    getRedashOrders().then((result) => ({ orders: result.orders, available: true })).catch(() => ({ orders: [], available: false })),
  ])
  const capacityByKey = new Map(saved.map((entry) => [`${entry.storeId}:${entry.slotLabel}`, entry.capacity]))
  const latestDate = redashResult.orders.map((order) => order.orderDate).sort().at(-1) ?? null
  const dailyOrders = latestDate ? redashResult.orders.filter((order) => order.orderDate === latestDate) : []
  const stores = mockStores.map((store) => ({
    id: store.id,
    name: store.name,
    city: store.city,
    slots: SLOTS.map((label) => ({
      label,
      capacity: capacityByKey.get(`${store.id}:${label}`) ?? 0,
      reservations: dailyOrders.filter((order) => sameStore(order.store, store.name) && slotFromTimes(order.deliveryStart, order.deliveryEnd) === label).length,
    })),
  }))

  return NextResponse.json({ stores, selectedDate: latestDate, usageAvailable: redashResult.available }, { headers: { "Cache-Control": "private, no-store" } })
}

export async function PUT(request: Request) {
  const userId = await getUserId()
  if (!userId) return NextResponse.json({ error: "Authentification requise." }, { status: 401 })

  const parsed = capacitySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: "Capacités invalides. Vérifiez le magasin et les six créneaux." }, { status: 400 })
  }
  if (!mockStores.some((store) => store.id === parsed.data.storeId)) {
    return NextResponse.json({ error: "Magasin invalide." }, { status: 400 })
  }

  await db.transaction(async (transaction) => {
    for (const slot of parsed.data.slots) {
      await transaction.insert(storeSlotCapacity).values({ userId, storeId: parsed.data.storeId, slotLabel: slot.label, capacity: slot.capacity }).onConflictDoUpdate({
        target: [storeSlotCapacity.userId, storeSlotCapacity.storeId, storeSlotCapacity.slotLabel],
        set: { capacity: slot.capacity, updatedAt: new Date() },
      })
    }
  })

  return NextResponse.json({ saved: true, storeId: parsed.data.storeId })
}
