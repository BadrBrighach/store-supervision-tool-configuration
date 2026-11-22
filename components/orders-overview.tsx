"use client"

import { useState } from "react"
import useSWR from "swr"
import { ArrowDownToLine, CalendarDays, Clock3, RotateCw } from "lucide-react"
import { OverviewPriorityPanels } from "@/components/overview-priority-panels"

type DailyOrder = {
  orderDate: string
  orderTimestamp: number
  orderNumber: string
  store: string
  status: string
  initialAmount: number
  totalPaid: number
  deliveryDay: string
  deliveryStart: string
  deliveryEnd: string
  productCount: number
  deliveryType: string
  organization: string
  cancelReason: string
}
type DailySummary = {
  mode: "live"
  selectedDay: string
  availableDays: string[]
  generatedAt: string
  totalOrders: number
  cancelledOrders: number
  collectedAmount: number
  initialAmount: number
  metrics: { totalValue: number; averageBasket: number; paidAmount: number; pendingAmount: number; paidOrders: number; pendingOrders: number; activeOrders: number }
  comparison: { date: string; metrics: { totalValue: number; averageBasket: number; paidAmount: number; pendingAmount: number; paidOrders: number; pendingOrders: number; activeOrders: number } } | null
  alerts: { kind: "warning" | "danger" | "info"; title: string; description: string; orderNumber?: string }[]
  funnel: { label: string; count: number }[]
  timings: { store: string; slot: string; preparationMinutes: number | null; deliveryMinutes: number | null; samples: number }[]
  stores: { name: string; orders: number; cancelled: number; collected: number; initialAmount: number }[]
  orders: DailyOrder[]
}
type CapacitySnapshot = { stores: { name: string; slots: { label: string; capacity: number; reservations: number }[] }[] }

const fetcher = async (url: string): Promise<DailySummary> => {
  const response = await fetch(url)
  if (!response.ok) {
    const payload = await response.json().catch(() => null)
    throw new Error(payload?.error ?? "Impossible de charger l’activité.")
  }
  return response.json()
}

const capacityFetcher = async (url: string): Promise<CapacitySnapshot> => {
  const response = await fetch(url)
  if (!response.ok) throw new Error("Capacités indisponibles")
  return response.json()
}

function displayDate(date: string) {
  const [year, month, day] = date.split("-").map(Number)
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)))
}

function money(value: number) {
  return new Intl.NumberFormat("fr-MA", { style: "currency", currency: "MAD", maximumFractionDigits: 2 }).format(value)
}

function statusLabel(status: string) {
  const key = status.toLocaleLowerCase("fr")
  if (key.includes("cancel") || key.includes("annul")) return "Annulée"
  if (key === "fulfilled") return "Terminée"
  if (key === "new") return "Nouvelle"
  return status || "Inconnue"
}

export function OrdersOverview({ searchQuery = "" }: { searchQuery?: string }) {
  const [selectedDay, setSelectedDay] = useState("")
  const { data, error, isLoading, mutate } = useSWR<DailySummary>(`/api/overview${selectedDay ? `?date=${encodeURIComponent(selectedDay)}` : ""}`, fetcher, { refreshInterval: 30_000, revalidateOnFocus: true })
  const activeDay = selectedDay || data?.selectedDay || ""
  const { data: capacityData } = useSWR<CapacitySnapshot>(activeDay ? `/api/capacity?date=${encodeURIComponent(activeDay)}` : null, capacityFetcher, { refreshInterval: 30_000, revalidateOnFocus: true })
  const slotStats = data ? [...data.orders.reduce((totals, order) => {
    const start = order.deliveryStart.slice(0, 5)
    const end = order.deliveryEnd.slice(0, 5)
    const label = start ? `${start}${end ? `–${end}` : ""}` : "Sans créneau"
    totals.set(label, (totals.get(label) ?? 0) + 1)
    return totals
  }, new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1]).slice(0, 5) : []
  const busiestStore = data?.stores.slice().sort((a, b) => b.orders - a.orders)[0]
  const cancellationReasons = data ? [...data.orders.reduce((reasons, order) => {
    if (order.cancelReason) reasons.set(order.cancelReason, (reasons.get(order.cancelReason) ?? 0) + 1)
    return reasons
  }, new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1]) : []
  const topCancellationReason = cancellationReasons[0]
  const normalizedQuery = searchQuery.trim().toLocaleLowerCase("fr")
  const filteredOrders = (data?.orders ?? []).filter((order) => !normalizedQuery || [order.orderNumber, order.store, order.status, order.deliveryType].some((value) => value.toLocaleLowerCase("fr").includes(normalizedQuery)))

  return (
    <section className="overview-page" aria-labelledby="overview-title">
      <div className="overview-heading">
        <div>
          <div className="heading-kicker"><CalendarDays aria-hidden="true" /> SUIVI DES COMMANDES <span className="kicker-divider" /> BACKOFFICE EN DIRECT</div>
          <h1 id="overview-title">Vue d’ensemble <span className="heading-period">/ Activité du jour</span></h1>
          <p>Le fil chronologique des commandes et les montants par magasin.</p>
        </div>
        <div className="overview-actions">
          {data?.availableDays.length ? <label className="overview-day-picker"><span className="sr-only">Choisir une journée</span><CalendarDays aria-hidden="true" /><select aria-label="Choisir une journée" value={activeDay} onChange={(event) => setSelectedDay(event.target.value)}>{data.availableDays.map((day) => <option key={day} value={day}>{displayDate(day)}</option>)}</select></label> : null}
          <a className="overview-export" href={activeDay ? `/api/overview/export?date=${encodeURIComponent(activeDay)}` : undefined} aria-disabled={!activeDay || isLoading || Boolean(error)}><ArrowDownToLine aria-hidden="true" /> Exporter CSV</a>
          <button className="overview-refresh" type="button" aria-label="Actualiser les commandes" onClick={() => void mutate()}><RotateCw aria-hidden="true" /></button>
        </div>
      </div>

      {error ? <div className="overview-error" role="alert">{error.message}</div> : null}
      {isLoading && !data ? <div className="overview-loading" role="status">Chargement des commandes depuis Redash…</div> : null}
      {data ? <>
        <div className="overview-live-line"><span className="live-dot" /> Source Redash · Actualisé à {new Intl.DateTimeFormat("fr-MA", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(data.generatedAt))}</div>
        <OverviewPriorityPanels data={data} capacityStores={capacityData?.stores ?? []} />

        <div className="overview-insights-grid" aria-label="Indicateurs opérationnels complémentaires">
          <section className="overview-panel insight-panel" aria-labelledby="slot-insights-title">
            <div className="overview-panel-heading"><div><h2 id="slot-insights-title">Créneaux les plus chargés</h2><p>Répartition des commandes de la journée</p></div><span className="count-badge">{slotStats.length} créneaux</span></div>
            <div className="slot-insights-list">{slotStats.map(([label, count]) => <div className="slot-insight-row" key={label}><span>{label}</span><div className="store-total-track" role="img" aria-label={`${label}: ${count} commandes`}><span style={{ width: `${data.orders.length ? Math.max(3, count / data.orders.length * 100) : 0}%` }} /></div><strong>{count}</strong></div>)}{!slotStats.length && <div className="overview-empty">Aucun créneau renseigné.</div>}</div>
          </section>
          <section className="overview-panel insight-panel" aria-labelledby="watch-title">
            <div className="overview-panel-heading"><div><h2 id="watch-title">Repères rapides</h2><p>Les points d’attention du jour</p></div></div>
            <div className="watch-insight-list">
              <article><span className="watch-insight-label">Magasin le plus actif</span><strong>{busiestStore?.name ?? "—"}</strong><small>{busiestStore ? `${busiestStore.orders} commandes · ${busiestStore.cancelled} annulées` : "Aucune commande"}</small></article>
              <article><span className="watch-insight-label">Motif d’annulation fréquent</span><strong>{topCancellationReason?.[0] ?? "Aucun motif renseigné"}</strong><small>{topCancellationReason ? `${topCancellationReason[1]} commande${topCancellationReason[1] === 1 ? "" : "s"}` : `${data.cancelledOrders} annulation${data.cancelledOrders === 1 ? "" : "s"} au total`}</small></article>
            </div>
          </section>
        </div>

        <div className="overview-layout">
          <section className="overview-panel overview-timeline" aria-labelledby="timeline-title">
            <div className="overview-panel-heading"><div><div className="panel-title-line"><h2 id="timeline-title">{normalizedQuery ? "Résultats de recherche" : "Déroulé de la journée"}</h2><span className="count-badge">{filteredOrders.length}</span></div><p>Classées de la première à la dernière commande</p></div><span className="overview-day-caption">{displayDate(data.selectedDay)}</span></div>
            <div className="timeline-list" aria-live="polite">
              {filteredOrders.map((order, index) => {
                const cancelled = statusLabel(order.status) === "Annulée"
                const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(order.orderTimestamp))
                return <article className="timeline-order" key={`${order.orderNumber}-${index}`}>
                  <div className="timeline-time"><Clock3 aria-hidden="true" /><time dateTime={new Date(order.orderTimestamp).toISOString()}>{time}</time></div>
                  <span className={`timeline-marker ${cancelled ? "timeline-marker-cancelled" : ""}`} aria-hidden="true" />
                  <div className="timeline-order-main">
                    <div className="timeline-order-top"><strong>#{order.orderNumber || "—"}</strong><span className={`timeline-status ${cancelled ? "timeline-status-cancelled" : ""}`}>{statusLabel(order.status)}</span></div>
                    <div className="timeline-order-meta"><strong>{order.store}</strong><span>{order.productCount} article{order.productCount === 1 ? "" : "s"}{order.deliveryType ? ` · ${order.deliveryType}` : ""}</span>{order.deliveryDay && <span>Livraison {order.deliveryDay}{order.deliveryStart ? ` · ${order.deliveryStart.slice(0, 5)}${order.deliveryEnd ? `–${order.deliveryEnd.slice(0, 5)}` : ""}` : ""}</span>}</div>
                    {cancelled && order.cancelReason && <p className="timeline-cancel-reason">Motif : {order.cancelReason}</p>}
                  </div>
                  <strong className="timeline-amount">{money(order.totalPaid || (cancelled ? 0 : order.initialAmount))}</strong>
                </article>
              })}
              {!filteredOrders.length && <div className="overview-empty">{normalizedQuery ? "Aucune commande ne correspond à votre recherche." : "Aucune commande enregistrée ce jour-là."}</div>}
            </div>
          </section>

          <aside className="overview-panel overview-stores" aria-labelledby="store-totals-title">
            <div className="overview-panel-heading"><div><h2 id="store-totals-title">Résultats par magasin</h2><p>Montant encaissé et activité</p></div></div>
            <div className="store-totals-list">
              {data.stores.map((store) => <article className="store-total-row" key={store.name}><div className="store-total-heading"><strong>{store.name}</strong><span>{money(store.collected)}</span></div><div className="store-total-subline"><span>{store.orders} commande{store.orders === 1 ? "" : "s"}</span><span>{store.cancelled} annulation{store.cancelled === 1 ? "" : "s"}</span></div><div className="store-total-track" aria-label={`${store.name} : ${store.orders} commandes`}><span style={{ width: `${data.totalOrders ? Math.max(2, store.orders / data.totalOrders * 100) : 0}%` }} /></div></article>)}
              {!data.stores.length && <div className="overview-empty">Aucun magasin pour cette journée.</div>}
            </div>
            <div className="store-totals-footer"><span>Total initial</span><strong>{money(data.initialAmount)}</strong></div>
          </aside>
        </div>
      </> : null}
    </section>
  )
}
