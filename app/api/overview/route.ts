import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { getRedashOrders, isCancelledStatus } from "@/lib/backoffice/redash"
import { isFastDeliveryStore } from "@/lib/dashboard-analytics"
import { mockStores } from "@/lib/backoffice/mock"
import { normalizeStoreName, parseDeliveryDate } from "@/lib/ops-domain"

const validDay = /^\d{4}-\d{2}-\d{2}$/
const funnelStages = ["Nouvelle", "Préparation", "Prête", "En livraison", "Livrée"]

type MetricSnapshot = { totalValue: number; averageBasket: number; paidAmount: number; pendingAmount: number; paidOrders: number; pendingOrders: number; activeOrders: number }

function metricsFor(orders: Awaited<ReturnType<typeof getRedashOrders>>["orders"]): MetricSnapshot {
  const active = orders.filter((order) => !isCancelledStatus(order.status))
  const totalValue = active.reduce((sum, order) => sum + Math.max(0, order.initialAmount), 0)
  const paidAmount = active.reduce((sum, order) => sum + Math.min(Math.max(0, order.totalPaid), Math.max(0, order.initialAmount)), 0)
  const pendingAmount = active.reduce((sum, order) => sum + Math.max(0, order.initialAmount - order.totalPaid), 0)
  return {
    totalValue,
    averageBasket: active.length ? totalValue / active.length : 0,
    paidAmount,
    pendingAmount,
    paidOrders: active.filter((order) => order.initialAmount > 0 && order.totalPaid >= order.initialAmount).length,
    pendingOrders: active.filter((order) => order.initialAmount > 0 && order.totalPaid < order.initialAmount).length,
    activeOrders: active.length,
  }
}

function dateOffset(day: string, offset: number) {
  const date = new Date(`${day}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

function stageFor(status: string): number {
  const value = status.trim().toLocaleLowerCase("fr")
  if (isCancelledStatus(value)) return -1
  if (value.includes("livrée") || value.includes("livree") || value.includes("delivered") || value === "fulfilled" || value.includes("terminée") || value.includes("terminee")) return 4
  if (value.includes("en route") || value.includes("out for") || value.includes("delivery") || value.includes("livraison")) return 3
  if (value.includes("prêt") || value.includes("prete") || value.includes("ready")) return 2
  if (value.includes("prépar") || value.includes("prepar") || value.includes("picker")) return 1
  if (value.includes("nouvelle") || value.includes("new") || value.includes("created")) return 0
  return -1
}

function hasAmount(value: string | undefined): boolean {
  if (!value?.trim()) return false
  return Number.isFinite(Number(value.trim().replace(/\s/g, "").replace(/,/g, ".")))
}

function parseTimestamp(value: string | undefined): number | null {
  if (!value?.trim()) return null
  const match = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/)
  if (match) {
    const [, day, month, rawYear, hour = "0", minute = "0", second = "0"] = match
    const year = rawYear.length === 2 ? 2000 + Number(rawYear) : Number(rawYear)
    const timestamp = Date.UTC(year, Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second))
    return Number.isNaN(timestamp) ? null : timestamp
  }
  const timestamp = Date.parse(value)
  return Number.isNaN(timestamp) ? null : timestamp
}

function slotLabel(start: string, end: string) {
  return start ? `${start.slice(0, 5)}${end ? `–${end.slice(0, 5)}` : ""}` : "Sans créneau"
}

function sameStore(source: string, candidate: string) {
  const left = normalizeStoreName(source)
  const right = normalizeStoreName(candidate)
  return Boolean(left && right) && (left === right || left.includes(right) || right.includes(left))
}

function todayInMorocco() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date())
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`
}

function minutesInMorocco() {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Casablanca", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date())
  return Number(parts.find((part) => part.type === "hour")?.value ?? 0) * 60 + Number(parts.find((part) => part.type === "minute")?.value ?? 0)
}

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 })

  const requestedDay = new URL(request.url).searchParams.get("date")
  if (requestedDay && !validDay.test(requestedDay)) {
    return NextResponse.json({ error: "La date doit être au format AAAA-MM-JJ." }, { status: 400 })
  }

  try {
    const { orders: allOrders } = await getRedashOrders()
    const deliveryOrders = allOrders.flatMap((order) => {
      const deliveryDate = parseDeliveryDate(order.deliveryDay)
      return deliveryDate ? [{ order, deliveryDate }] : []
    })
    const today = todayInMorocco()
    const days = [...new Set([today, ...deliveryOrders.map((entry) => entry.deliveryDate)])].sort()
    const selectedDay = requestedDay ?? today

    const orders = deliveryOrders
      .filter((entry) => entry.deliveryDate === selectedDay)
      .map((entry) => entry.order)
      .sort((a, b) => a.orderTimestamp - b.orderTimestamp || a.orderNumber.localeCompare(b.orderNumber))
    const previousDay = dateOffset(selectedDay, -7)
    const comparisonOrders = deliveryOrders.filter((entry) => entry.deliveryDate === previousDay).map((entry) => entry.order)
    const activeOrders = orders.filter((order) => !isCancelledStatus(order.status))
    const metrics = metricsFor(orders)
    const funnel = funnelStages.map((label, index) => ({ label, count: orders.filter((order) => stageFor(order.status) === index).length }))
    const alerts: { kind: "warning" | "danger" | "info"; title: string; description: string; orderNumber?: string }[] = []
    const isToday = selectedDay === todayInMorocco()
    const now = Date.now()
    const localMinutes = minutesInMorocco()

    for (const order of activeOrders) {
      const stage = stageFor(order.status)
      const deliveryDay = parseDeliveryDate(order.deliveryDay) ?? selectedDay
      const isPastDeliveryDay = deliveryDay < today
      const waitingTooLong = now - order.orderTimestamp > 15 * 60_000
      if (stage === 0 && (isPastDeliveryDay || waitingTooLong)) {
        alerts.push({ kind: "danger", title: "Commande en attente depuis plus de 15 min", description: `${order.store} · ${order.status}${isPastDeliveryDay ? " · livraison en retard depuis la veille" : ""}`, orderNumber: order.orderNumber })
      }
      const slotEnd = Number(order.deliveryEnd.slice(0, 2)) * 60 + Number(order.deliveryEnd.slice(3, 5))
      const deliveryDeadlinePassed = isPastDeliveryDay || (deliveryDay === today && Number.isFinite(slotEnd) && localMinutes > slotEnd + 15)
      if (isFastDeliveryStore(order.store) && deliveryDeadlinePassed && order.deliveryEnd && stage >= 1 && stage < 4) {
        alerts.push({ kind: "warning", title: "Risque de retard de livraison", description: `${order.store} · créneau ${slotLabel(order.deliveryStart, order.deliveryEnd)}${isPastDeliveryDay ? " · en retard depuis la veille" : ""}`, orderNumber: order.orderNumber })
      }
    }

    if (isToday) {
      for (const store of mockStores) {
        const storeOrders = orders.filter((order) => sameStore(order.store, store.name))
        if (!storeOrders.length) {
          alerts.push({ kind: "info", title: "Aucune commande aujourd’hui", description: store.name })
        } else {
          const cancelled = storeOrders.filter((order) => isCancelledStatus(order.status)).length
          const cancellationRate = cancelled / storeOrders.length
          if (storeOrders.length >= 3 && cancellationRate >= 0.25) {
            alerts.push({ kind: "warning", title: "Annulations élevées", description: `${store.name} · ${cancelled} sur ${storeOrders.length} commandes (${Math.round(cancellationRate * 100)} %)` })
          }
        }
      }
    }

    for (const order of activeOrders.filter((item) => item.initialAmount > 2_000)) {
      alerts.push({ kind: "info", title: "Commande de valeur élevée", description: `${order.store} · ${order.initialAmount.toLocaleString("fr-MA")} MAD`, orderNumber: order.orderNumber })
    }

    const timingGroups = new Map<string, { store: string; slot: string; prepTotal: number; prepCount: number; deliveryTotal: number; deliveryCount: number }>()
    for (const order of orders) {
      const slot = slotLabel(order.deliveryStart, order.deliveryEnd)
      const key = `${order.store}\u0000${slot}`
      const group = timingGroups.get(key) ?? { store: order.store, slot, prepTotal: 0, prepCount: 0, deliveryTotal: 0, deliveryCount: 0 }
      const prepStart = parseTimestamp(order.raw["Date d'acceptation prep"])
      const prepEnd = parseTimestamp(order.raw["Order Preparation End"])
      const deliveryStart = parseTimestamp(order.raw["Date d'assignation"])
      const deliveryEnd = parseTimestamp(order.raw["Date de cloture"])
      if (prepStart !== null && prepEnd !== null && prepEnd >= prepStart) {
        group.prepTotal += (prepEnd - prepStart) / 60_000
        group.prepCount += 1
      }
      if (deliveryStart !== null && deliveryEnd !== null && deliveryEnd >= deliveryStart) {
        group.deliveryTotal += (deliveryEnd - deliveryStart) / 60_000
        group.deliveryCount += 1
      }
      timingGroups.set(key, group)
    }

    const stores = new Map<string, { orders: number; cancelled: number; collected: number; initialAmount: number }>()
    for (const order of orders) {
      const summary = stores.get(order.store) ?? { orders: 0, cancelled: 0, collected: 0, initialAmount: 0 }
      summary.orders += 1
      summary.cancelled += Number(isCancelledStatus(order.status))
      summary.collected += order.totalPaid
      summary.initialAmount += order.initialAmount
      stores.set(order.store, summary)
    }

    return NextResponse.json({
      mode: "live",
      selectedDay,
      availableDays: days,
      generatedAt: new Date().toISOString(),
      totalOrders: orders.length,
      cancelledOrders: orders.filter((order) => isCancelledStatus(order.status)).length,
      collectedAmount: orders.reduce((sum, order) => sum + order.totalPaid, 0),
      initialAmount: orders.reduce((sum, order) => sum + order.initialAmount, 0),
      metrics,
      comparison: comparisonOrders.length ? { date: previousDay, metrics: metricsFor(comparisonOrders) } : null,
      alerts,
      funnel,
      timings: [...timingGroups.values()].map((group) => ({
        store: group.store,
        slot: group.slot,
        preparationMinutes: group.prepCount ? group.prepTotal / group.prepCount : null,
        deliveryMinutes: group.deliveryCount ? group.deliveryTotal / group.deliveryCount : null,
        samples: Math.max(group.prepCount, group.deliveryCount),
        preparationSamples: group.prepCount,
        deliverySamples: group.deliveryCount,
      })).sort((a, b) => a.store.localeCompare(b.store, "fr") || a.slot.localeCompare(b.slot, "fr")),
      stores: [...stores.entries()]
        .map(([name, summary]) => ({ name, ...summary }))
        .sort((a, b) => b.collected - a.collected || a.name.localeCompare(b.name, "fr")),
      orders: orders.map(({ raw, ...order }) => ({ ...order, initialAmountAvailable: hasAmount(raw["Initial Amount"]), totalPaidAvailable: hasAmount(raw["Total Amount Paid"]) })),
    }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    console.error("[v0] Redash overview request failed:", error instanceof Error ? error.message : "Unknown error")
    return NextResponse.json({ error: "Impossible de charger les commandes Redash. Réessayez dans un instant." }, { status: 502 })
  }
}
