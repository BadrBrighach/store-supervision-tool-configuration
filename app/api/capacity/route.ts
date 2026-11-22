import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { and, eq } from "drizzle-orm"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { storeSlotCapacity } from "@/lib/db/schema"
import { getRedashOrders, isCancelledStatus } from "@/lib/backoffice/redash"
import { mockStores } from "@/lib/backoffice/mock"
import { SLOTS } from "@/lib/constants"
import { normalizeStoreName, parseDeliveryDate, slotLabelFromTimes } from "@/lib/ops-domain"

const capacitySchema = z.object({
  storeId: z.string().trim().min(1).max(80),
  slots: z.array(z.object({ label: z.enum(SLOTS), capacity: z.number().int().min(0).max(10000) })).length(SLOTS.length),
}).refine(({ slots }) => new Set(slots.map((slot) => slot.label)).size === SLOTS.length)

function sameStore(redashStore: string, storeName: string): boolean {
  const source = normalizeStoreName(redashStore)
  const candidate = normalizeStoreName(storeName)
  return Boolean(source && candidate) && (source === candidate || source.includes(candidate) || candidate.includes(source))
}

function todayInMorocco(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Casablanca",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date())
  const year = parts.find((part) => part.type === "year")?.value ?? ""
  const month = parts.find((part) => part.type === "month")?.value ?? ""
  const day = parts.find((part) => part.type === "day")?.value ?? ""
  return `${year}-${month}-${day}`
}

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user?.id ?? null
}

export async function GET(request: Request) {
  const userId = await getUserId()
  if (!userId) return NextResponse.json({ error: "Authentification requise." }, { status: 401 })

  const [saved, redashResult] = await Promise.all([
    db.select().from(storeSlotCapacity).where(eq(storeSlotCapacity.userId, userId)),
    getRedashOrders().then((result) => ({ orders: result.orders, available: true })).catch(() => ({ orders: [], available: false })),
  ])
  const capacityByKey = new Map(saved.map((entry) => [`${entry.storeId}:${entry.slotLabel}`, entry.capacity]))
  const datedOrders = redashResult.orders.flatMap((order) => {
    const deliveryDate = parseDeliveryDate(order.deliveryDay)
    return deliveryDate && !isCancelledStatus(order.status) ? [{ order, deliveryDate }] : []
  })
  const availableDates = [...new Set(datedOrders.map((entry) => entry.deliveryDate))].sort()
  const requestedDate = new URL(request.url).searchParams.get("date")
  const today = todayInMorocco()
  const latestPastDate = availableDates.filter((date) => date <= today).at(-1)
  const selectedDate = requestedDate && availableDates.includes(requestedDate)
    ? requestedDate
    : availableDates.includes(today)
      ? today
      : latestPastDate ?? availableDates[0] ?? null
  const dailyOrders = selectedDate
    ? datedOrders.filter((entry) => entry.deliveryDate === selectedDate).map((entry) => entry.order)
    : []
  const stores = mockStores.map((store) => ({
    id: store.id,
    name: store.name,
    city: store.city,
    slots: SLOTS.map((label) => ({
      label,
      capacity: capacityByKey.get(`${store.id}:${label}`) ?? 0,
      reservations: dailyOrders.filter((order) => sameStore(order.store, store.name) && slotLabelFromTimes(order.deliveryStart, order.deliveryEnd) === label).length,
    })),
  }))

  return NextResponse.json({ stores, selectedDate, availableDates, usageAvailable: redashResult.available }, { headers: { "Cache-Control": "private, no-store" } })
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
