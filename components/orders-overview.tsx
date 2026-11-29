"use client"

import { useEffect, useMemo, useState } from "react"
import useSWR from "swr"
import { ArrowUpRight, Clock3, PackageSearch } from "lucide-react"
import { OverviewPriorityPanels } from "@/components/overview-priority-panels"
import { OrdersByHourChart } from "@/components/orders-by-hour-chart"
import { OrderDetailDrawer } from "@/components/order-detail-drawer"
import { getIllustrativeStoreFormat, getOrderMetrics, getSlotDistribution, getStatusLabel, getStoreSummaries, isCancelledStatus, type CapacityStore, type DashboardFilters, type DashboardOrder, type DashboardSummary } from "@/lib/dashboard-analytics"
import { normalizeStoreName } from "@/lib/ops-domain"
import type { Store } from "@/lib/types"

const fetcher = async (url: string): Promise<DashboardSummary> => {
  const response = await fetch(url)
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error ?? "Impossible de charger l’activité.")
  return payload as DashboardSummary
}
const capacityFetcher = async (url: string): Promise<{ stores: CapacityStore[] }> => {
  const response = await fetch(url)
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error ?? "Capacités indisponibles")
  return payload as { stores: CapacityStore[] }
}

function money(value: number) {
  return new Intl.NumberFormat("fr-MA", { style: "currency", currency: "MAD", maximumFractionDigits: 0 }).format(value)
}

function displayDate(date: string) {
  const [year, month, day] = date.split("-").map(Number)
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)))
}

export function OrdersOverview({ searchQuery = "", selectedDay = "", filters = { format: "", city: "", status: "" }, stores = [], refreshKey = 0, refreshInterval = 30_000, onOverviewMeta }: {
  searchQuery?: string
  selectedDay?: string
  filters?: DashboardFilters
  stores?: Store[]
  refreshKey?: number
  refreshInterval?: number
  onOverviewMeta?: (date: string, generatedAt: string) => void
}) {
  const overviewUrl = `/api/overview${selectedDay ? `?date=${encodeURIComponent(selectedDay)}` : ""}`
  const { data, error, isLoading, mutate } = useSWR(overviewUrl, fetcher, { refreshInterval, revalidateOnFocus: true })
  const activeDay = selectedDay || data?.selectedDay || ""
  const { data: capacityData, error: capacityError, mutate: mutateCapacity } = useSWR(activeDay ? `/api/capacity?date=${encodeURIComponent(activeDay)}` : null, capacityFetcher, { refreshInterval, revalidateOnFocus: true })
  const [selectedOrder, setSelectedOrder] = useState<DashboardOrder | null>(null)

  useEffect(() => {
    if (refreshKey > 0) void Promise.all([mutate(), mutateCapacity()])
  }, [refreshKey, mutate, mutateCapacity])
  useEffect(() => {
    if (data) onOverviewMeta?.(data.selectedDay, data.generatedAt)
  }, [data?.selectedDay, data?.generatedAt, onOverviewMeta])

  const storesByName = useMemo(() => new Map(stores.map((store) => [normalizeStoreName(store.name), store])), [stores])
  const normalizedQuery = searchQuery.trim().toLocaleLowerCase("fr")
  const filteredOrders = (data?.orders ?? []).filter((order) => {
    const store = storesByName.get(normalizeStoreName(order.store))
    const format = getIllustrativeStoreFormat(order.store)
    const matchesQuery = !normalizedQuery || [order.orderNumber, order.store, order.status, order.deliveryType].some((value) => value.toLocaleLowerCase("fr").includes(normalizedQuery))
    return matchesQuery && (!filters.city || store?.city === filters.city) && (!filters.status || store?.status === filters.status) && (!filters.format || format === filters.format)
  })
  const viewData = useMemo(() => data ? {
    ...data,
    totalOrders: filteredOrders.length,
    cancelledOrders: filteredOrders.filter((order) => isCancelledStatus(order.status)).length,
    metrics: getOrderMetrics(filteredOrders),
    comparison: normalizedQuery || filters.city || filters.status || filters.format ? null : data.comparison,
    stores: getStoreSummaries(filteredOrders),
    orders: filteredOrders,
  } : null, [data, filteredOrders, normalizedQuery, filters.city, filters.status, filters.format])
  const filteredCapacity = (capacityData?.stores ?? []).filter((capacityStore) => {
    const store = storesByName.get(normalizeStoreName(capacityStore.name))
    return (!filters.city || store?.city === filters.city) && (!filters.status || store?.status === filters.status) && (!filters.format || getIllustrativeStoreFormat(capacityStore.name) === filters.format)
  })
  const latestOrders = filteredOrders.slice().sort((a, b) => b.orderTimestamp - a.orderTimestamp).slice(0, 8)
  const slotStats = getSlotDistribution(filteredOrders)
  const cancelledOrders = filteredOrders.filter((order) => isCancelledStatus(order.status))
  const topReason = [...cancelledOrders.reduce((groups, order) => {
    if (order.cancelReason) groups.set(order.cancelReason, (groups.get(order.cancelReason) ?? 0) + 1)
    return groups
  }, new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1])[0]

  return (
    <section className="overview-page ops-overview-page" aria-labelledby="overview-title">
      <div className="overview-heading"><div><div className="heading-kicker"><Clock3 aria-hidden="true" /> SUIVI DES COMMANDES <span className="kicker-divider" /> {data?.mode === "demo" ? "DÉMONSTRATION" : "BACKOFFICE"}</div><h1 id="overview-title">Vue d’ensemble <span className="heading-period">/ {data ? displayDate(data.selectedDay) : "Activité du jour"}</span></h1><p>Activité opérationnelle, charge des créneaux et commandes récentes.</p></div>{data && <div className="ops-live-status"><span className="live-dot" />Actualisé à {new Intl.DateTimeFormat("fr-MA", { hour: "2-digit", minute: "2-digit" }).format(new Date(data.generatedAt))}</div>}</div>
      {error && <div className="overview-error" role="alert">{error.message}</div>}
      {capacityError && <div className="overview-error" role="status">Les capacités configurées ne sont pas disponibles.</div>}
      {isLoading && !data && <div className="overview-loading" role="status">Chargement des commandes…</div>}
      {data && viewData && <>
        <OverviewPriorityPanels data={viewData} capacityStores={filteredCapacity} />
        <div className="ops-overview-grid ops-charts-row">
          <OrdersByHourChart orders={filteredOrders} />
          <section className="ops-panel ops-cancel-panel" aria-labelledby="ops-cancel-title"><div className="ops-panel-heading"><div><h2 id="ops-cancel-title">Annulations & retards</h2><p>Indicateurs issus des données disponibles</p></div></div><div className="ops-cancel-cards"><article><small>COMMANDES ANNULÉES</small><strong>{cancelledOrders.length}</strong><span>{topReason ? `Motif fréquent : ${topReason[0]}` : "Aucun motif fourni par la source"}</span></article><article><small>RISQUES DE RETARD</small><strong>{data.alerts.filter((alert) => alert.title.toLocaleLowerCase("fr").includes("retard")).length}</strong><span>Détection selon la fin de créneau et l’état remontés</span></article></div></section>
        </div>
        <div className="ops-overview-grid ops-latest-grid">
          <section className="ops-panel ops-latest-orders" aria-labelledby="ops-latest-title"><div className="ops-panel-heading"><div><h2 id="ops-latest-title">Dernières commandes</h2><p>Les huit commandes les plus récentes de la date sélectionnée</p></div><span className="ops-count">{filteredOrders.length}</span></div><div className="ops-order-list">{latestOrders.map((order) => <button className="ops-order-row" type="button" key={order.orderNumber} onClick={() => setSelectedOrder(order)}><span className="ops-order-time"><Clock3 aria-hidden="true" />{new Intl.DateTimeFormat("fr-MA", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Casablanca" }).format(new Date(order.orderTimestamp))}</span><span className="ops-order-main"><strong>#{order.orderNumber || "—"}</strong><small>{order.store} · {order.productCount} article{order.productCount === 1 ? "" : "s"}</small></span><span className="ops-order-status">{getStatusLabel(order.status)}</span><strong className="ops-order-total">{money(order.totalPaid || (isCancelledStatus(order.status) ? 0 : order.initialAmount))}</strong><ArrowUpRight aria-hidden="true" /></button>)}{!latestOrders.length && <div className="ops-empty"><PackageSearch aria-hidden="true" />{normalizedQuery ? "Aucune commande ne correspond aux filtres." : "Aucune commande enregistrée ce jour-là."}</div>}</div><p className="ops-panel-footnote">Détails accessibles dans le panneau latéral. Les informations absentes de Redash ne sont pas reconstituées.</p></section>
          <section className="ops-panel ops-cancel-panel" aria-labelledby="ops-slot-summary-title"><div className="ops-panel-heading"><div><h2 id="ops-slot-summary-title">Volumes par créneau</h2><p>Nombre de commandes dans chaque plage</p></div></div><div className="ops-slot-list">{slotStats.map((slot) => <div className="ops-slot-row" key={slot.label}><span>{slot.label}</span><div className="ops-slot-track" role="img" aria-label={`${slot.label} : ${slot.count} commandes`}><span style={{ width: `${filteredOrders.length ? Math.max(slot.count ? 3 : 0, slot.count / filteredOrders.length * 100) : 0}%` }} /></div><strong>{slot.count}</strong></div>)}</div><p className="ops-panel-footnote">Les six plages horaires sont issues de la configuration métier.</p></section>
        </div>
      </>}
      <OrderDetailDrawer order={selectedOrder} onClose={() => setSelectedOrder(null)} />
    </section>
  )
}
