"use client"

import { useState } from "react"
import useSWR from "swr"
import { ArrowDownToLine, CalendarDays, Clock3, RotateCw } from "lucide-react"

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
  stores: { name: string; orders: number; cancelled: number; collected: number; initialAmount: number }[]
  orders: DailyOrder[]
}

const fetcher = async (url: string): Promise<DailySummary> => {
  const response = await fetch(url)
  if (!response.ok) {
    const payload = await response.json().catch(() => null)
    throw new Error(payload?.error ?? "Impossible de charger l’activité.")
  }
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

export function OrdersOverview() {
  const [selectedDay, setSelectedDay] = useState("")
  const { data, error, isLoading, mutate } = useSWR<DailySummary>(`/api/overview${selectedDay ? `?date=${encodeURIComponent(selectedDay)}` : ""}`, fetcher, { refreshInterval: 30_000, revalidateOnFocus: true })
  const activeDay = selectedDay || data?.selectedDay || ""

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
        <div className="overview-stats" aria-label="Indicateurs de la journée">
          <article className="overview-stat overview-stat-blue"><span>Commandes reçues</span><strong>{data.totalOrders.toLocaleString("fr-FR")}</strong><small>{displayDate(data.selectedDay)}</small></article>
          <article className="overview-stat overview-stat-coral"><span>Commandes annulées</span><strong>{data.cancelledOrders.toLocaleString("fr-FR")}</strong><small>{data.totalOrders ? `${Math.round(data.cancelledOrders / data.totalOrders * 100)} % des commandes` : "Aucune commande"}</small></article>
          <article className="overview-stat overview-stat-green"><span>Montant payé</span><strong>{money(data.collectedAmount)}</strong><small>Sur les commandes de la journée</small></article>
        </div>

        <div className="overview-layout">
          <section className="overview-panel overview-timeline" aria-labelledby="timeline-title">
            <div className="overview-panel-heading"><div><div className="panel-title-line"><h2 id="timeline-title">Déroulé de la journée</h2><span className="count-badge">{data.orders.length}</span></div><p>Classées de la première à la dernière commande</p></div><span className="overview-day-caption">{displayDate(data.selectedDay)}</span></div>
            <div className="timeline-list">
              {data.orders.map((order, index) => {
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
              {!data.orders.length && <div className="overview-empty">Aucune commande enregistrée ce jour-là.</div>}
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
