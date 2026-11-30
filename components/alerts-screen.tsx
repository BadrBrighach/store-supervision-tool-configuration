"use client"

import { useEffect, useMemo, useState } from "react"
import useSWR from "swr"
import { AlertTriangle, ShieldAlert } from "lucide-react"
import { OrderDetailDrawer } from "@/components/order-detail-drawer"
import { getIllustrativeStoreFormat, getStatusLabel, getStoreSummaries, isFastDeliveryStore, type CapacityStore, type DashboardAlert, type DashboardFilters, type DashboardOrder, type DashboardSummary } from "@/lib/dashboard-analytics"
import { normalizeStoreName, parseDeliveryDate } from "@/lib/ops-domain"
import type { Store } from "@/lib/types"

const fetcher = async <T,>(url: string): Promise<T> => { const response = await fetch(url); const payload = await response.json(); if (!response.ok) throw new Error(payload.error ?? "Données indisponibles."); return payload as T }
type CapacityResponse = { stores: CapacityStore[] }

function moroccoToday() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()) }
function moroccoMinutes() { const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Casablanca", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()); return Number(parts.find((part) => part.type === "hour")?.value ?? 0) * 60 + Number(parts.find((part) => part.type === "minute")?.value ?? 0) }

export function AlertsScreen({ stores, selectedDate, filters, searchQuery, refreshInterval, refreshKey, onOverviewMeta }: { stores: Store[]; selectedDate: string; filters: DashboardFilters; searchQuery: string; refreshInterval: number; refreshKey: number; onOverviewMeta?: (date: string, generatedAt: string) => void }) {
  const [capacityThreshold, setCapacityThreshold] = useState(80)
  const [waitingMinutes, setWaitingMinutes] = useState(15)
  const [cancellationThreshold, setCancellationThreshold] = useState(25)
  const [selectedOrder, setSelectedOrder] = useState<DashboardOrder | null>(null)
  const overviewUrl = `/api/overview${selectedDate ? `?date=${encodeURIComponent(selectedDate)}` : ""}`
  const { data, error, isLoading, mutate: mutateOverview } = useSWR<DashboardSummary>(overviewUrl, fetcher, { refreshInterval, revalidateOnFocus: true })
  const date = selectedDate || data?.selectedDay || ""
  const { data: capacity, error: capacityError, mutate: mutateCapacity } = useSWR<CapacityResponse>(date ? `/api/capacity?date=${encodeURIComponent(date)}` : null, fetcher, { refreshInterval, revalidateOnFocus: true })
  useEffect(() => { if (refreshKey > 0) void Promise.all([mutateOverview(), mutateCapacity()]) }, [refreshKey, mutateOverview, mutateCapacity])
  useEffect(() => { if (data) onOverviewMeta?.(data.selectedDay, data.generatedAt) }, [data?.selectedDay, data?.generatedAt, onOverviewMeta])

  const alertRows = useMemo(() => {
    if (!data) return [] as Array<DashboardAlert & { source: string }>
    const now = Date.now()
    const derived: Array<DashboardAlert & { source: string }> = data.alerts.filter((alert) => !["aucune commande aujourd’hui", "commande en attente", "annulations élevées", "risque de retard"].some((label) => alert.title.toLocaleLowerCase("fr").includes(label))).map((alert) => ({ ...alert, source: "Redash" }))
    const today = moroccoToday()
    for (const order of data.orders) {
      const status = getStatusLabel(order.status)
      const deliveryDay = parseDeliveryDate(order.deliveryDay) ?? date
      const isPastDeliveryDay = deliveryDay < today
      if (status === "Nouvelle" && (isPastDeliveryDay || now - order.orderTimestamp >= waitingMinutes * 60_000)) derived.push({ kind: "danger", title: `Commande en attente depuis plus de ${waitingMinutes} min`, description: `${order.store} · ${status}${isPastDeliveryDay ? " · livraison en retard depuis la veille" : ""}`, orderNumber: order.orderNumber, source: "Seuil équipe" })
      const end = order.deliveryEnd.match(/^(\d{1,2}):?(\d{2})?/)
      if (isFastDeliveryStore(order.store) && end && ["Préparation", "En livraison", "Prête"].includes(status)) {
        const endMinutes = Number(end[1]) * 60 + Number(end[2] ?? 0)
        const deadlinePassed = isPastDeliveryDay || (deliveryDay === today && moroccoMinutes() > endMinutes + 15)
        if (deadlinePassed) derived.push({ kind: "warning", title: "Risque de retard de livraison", description: `${order.store} · créneau ${order.deliveryStart.slice(0, 5)}–${order.deliveryEnd.slice(0, 5)}${isPastDeliveryDay ? " · en retard depuis la veille" : ""}`, orderNumber: order.orderNumber, source: "Horaires disponibles" })
      }
    }
    for (const store of getStoreSummaries(data.orders)) {
      const rate = store.orders ? store.cancelled / store.orders : 0
      if (store.orders >= 3 && rate >= cancellationThreshold / 100) derived.push({ kind: "warning", title: "Annulations élevées", description: `${store.name} · ${store.cancelled} sur ${store.orders} commandes (${Math.round(rate * 100)} %)`, source: "Seuil équipe" })
    }
    for (const store of capacity?.stores ?? []) for (const slot of store.slots) {
      if (slot.capacity > 0 && slot.reservations / slot.capacity * 100 >= capacityThreshold) derived.push({ kind: "warning", title: `Capacité à surveiller · ${store.name}`, description: `${slot.label} · ${slot.reservations} / ${slot.capacity} places (${Math.round(slot.reservations / slot.capacity * 100)} %)`, source: "Seuil équipe" })
    }
    return derived.filter((alert) => {
      const candidates = [alert.description.split(" · ")[0] ?? "", alert.title.split(" · ").at(-1) ?? ""]
      const matchedStore = stores.find((store) => candidates.some((candidate) => normalizeStoreName(store.name) === normalizeStoreName(candidate)))
      const format = getIllustrativeStoreFormat(matchedStore?.name ?? candidates[0])
      const query = searchQuery.trim().toLocaleLowerCase("fr")
      const matchesSearch = !query || [alert.title, alert.description, alert.orderNumber ?? "", matchedStore?.name ?? ""].some((value) => value.toLocaleLowerCase("fr").includes(query))
      return matchesSearch && (!filters.city || matchedStore?.city === filters.city) && (!filters.status || matchedStore?.status === filters.status) && (!filters.format || format === filters.format)
    }).sort((a, b) => ["danger", "warning", "info"].indexOf(a.kind) - ["danger", "warning", "info"].indexOf(b.kind))
  }, [data, capacity?.stores, stores, filters.city, filters.status, filters.format, searchQuery, waitingMinutes, capacityThreshold, cancellationThreshold, date])

  const orderMap = new Map((data?.orders ?? []).map((order) => [order.orderNumber, order]))
  const groupedAlerts = useMemo(() => {
    const groups = new Map<string, DashboardAlert & { source: string; count: number; orderNumbers: string[] }>()
    for (const alert of alertRows) {
      const identity = alert.orderNumber ? alert.description.split(" · ")[0] : alert.description
      const key = `${alert.kind}:${alert.title}:${alert.source}:${identity}`
      const group = groups.get(key) ?? { ...alert, count: 0, orderNumbers: [] }
      group.count += 1
      if (alert.orderNumber && !group.orderNumbers.includes(alert.orderNumber)) group.orderNumbers.push(alert.orderNumber)
      groups.set(key, group)
    }
    return [...groups.values()]
  }, [alertRows])
  const severityCounts = { danger: alertRows.filter((item) => item.kind === "danger").length, warning: alertRows.filter((item) => item.kind === "warning").length, info: alertRows.filter((item) => item.kind === "info").length }

  return (
    <section className="ops-screen" aria-labelledby="alerts-screen-title">
      <div className="ops-screen-heading"><div><span className="ops-eyebrow">SURVEILLANCE · SEUILS OPÉRATIONNELS</span><h1 id="alerts-screen-title">Alertes</h1><p>Signaux Redash existants et règles calculées à partir des champs disponibles.</p></div><span className="ops-count">{alertRows.length} alertes</span></div>
      {(error || capacityError) && <div className="overview-error" role="alert">{error?.message ?? capacityError?.message}</div>}
      <div className="ops-alert-summary"><article><ShieldAlert aria-hidden="true" /><div><small>CRITIQUES</small><strong>{severityCounts.danger}</strong></div></article><article><AlertTriangle aria-hidden="true" /><div><small>À SURVEILLER</small><strong>{severityCounts.warning}</strong></div></article><article><span className="ops-info-dot" /><div><small>INFORMATIVES</small><strong>{severityCounts.info}</strong></div></article></div>
      <section className="ops-panel ops-threshold-panel"><div className="ops-panel-heading"><div><h2>Seuils d’alerte</h2><p>Réglages de la vue courante, sans modification du backoffice.</p></div></div><div className="ops-threshold-controls"><label>Créneau chargé à partir de <span><input type="number" min={1} max={100} value={capacityThreshold} onChange={(event) => setCapacityThreshold(Math.min(100, Math.max(1, Number(event.target.value) || 1)))} /> %</span></label><label>Commande nouvelle en attente <span><input type="number" min={1} max={180} value={waitingMinutes} onChange={(event) => setWaitingMinutes(Math.min(180, Math.max(1, Number(event.target.value) || 1)))} /> min</span></label><label>Annulations magasin à partir de <span><input type="number" min={1} max={100} value={cancellationThreshold} onChange={(event) => setCancellationThreshold(Math.min(100, Math.max(1, Number(event.target.value) || 1)))} /> %</span></label></div></section>
      <section className="ops-panel ops-alert-feed">
        <div className="ops-panel-heading"><div><h2>Liste priorisée</h2><p>{data?.selectedDay ?? "Chargement de la date"} · magasins filtrés selon les contrôles globaux</p></div><span className="ops-count">{groupedAlerts.length} groupes</span></div>
        <div className="ops-alert-feed-list">{groupedAlerts.map((alert, index) => {
          const description = alert.count > 1 ? `${alert.description.split(" · ")[0]} · ${alert.count} commandes concernées` : alert.description
          return <article className={`ops-alert-feed-row ops-alert-${alert.kind}`} key={`${alert.title}-${alert.description}-${index}`}>
            <span className="ops-alert-icon">{alert.kind === "danger" ? <ShieldAlert aria-hidden="true" /> : <AlertTriangle aria-hidden="true" />}</span>
            <div className="ops-alert-copy"><strong>{alert.title}{alert.count > 1 && <span className="ops-alert-group-count">× {alert.count}</span>}</strong><span>{description}</span><small>Source : {alert.source}</small></div>
            {alert.orderNumbers.length > 0 && <div className="ops-alert-order-links">{alert.orderNumbers.slice(0, 3).map((orderNumber) => orderMap.has(orderNumber) && <button type="button" className="ops-table-link" key={orderNumber} onClick={() => setSelectedOrder(orderMap.get(orderNumber) ?? null)}>#{orderNumber}</button>)}{alert.orderNumbers.length > 3 && <small>+ {alert.orderNumbers.length - 3} autres</small>}</div>}
          </article>
        })}{!alertRows.length && <div className="ops-empty">{isLoading ? "Chargement des alertes…" : <><span className="ops-success-dot" />Aucune alerte ne correspond aux seuils et filtres actuels.</>}</div>}</div>
      </section>
      <p className="ops-screen-footnote">Les champs de contact, promotions et événements non fournis par Redash ne sont pas utilisés pour créer des alertes. Les seuils sont réglés dans cette vue et ne modifient pas les règles serveur.</p>
      <OrderDetailDrawer order={selectedOrder} onClose={() => setSelectedOrder(null)} />
    </section>
  )
}
