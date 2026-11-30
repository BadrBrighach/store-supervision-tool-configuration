"use client"

import { useEffect, useMemo, useState } from "react"
import useSWR from "swr"
import { Download, Search } from "lucide-react"
import { OrderDetailDrawer } from "@/components/order-detail-drawer"
import { getIllustrativeStoreFormat, getStatusLabel, isCancelledStatus, type DashboardFilters, type DashboardOrder, type DashboardSummary } from "@/lib/dashboard-analytics"
import { normalizeStoreName } from "@/lib/ops-domain"
import type { Store } from "@/lib/types"

const fetcher = async (url: string): Promise<DashboardSummary> => { const response = await fetch(url); const payload = await response.json(); if (!response.ok) throw new Error(payload.error ?? "Impossible de charger les commandes."); return payload as DashboardSummary }

export function LiveOrdersScreen({ stores, selectedDate, filters, searchQuery, refreshInterval, refreshKey, onOverviewMeta }: { stores: Store[]; selectedDate: string; filters: DashboardFilters; searchQuery: string; refreshInterval: number; refreshKey: number; onOverviewMeta?: (date: string, generatedAt: string) => void }) {
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState("")
  const [category, setCategory] = useState<"active" | "delivered" | "closed" | "all">("active")
  const [storeName, setStoreName] = useState("")
  const [page, setPage] = useState(0)
  const [selectedOrder, setSelectedOrder] = useState<DashboardOrder | null>(null)
  const url = `/api/overview${selectedDate ? `?date=${encodeURIComponent(selectedDate)}` : ""}`
  const { data, error, isLoading, mutate } = useSWR<DashboardSummary>(url, fetcher, { refreshInterval, revalidateOnFocus: true })
  useEffect(() => { if (refreshKey > 0) void mutate() }, [refreshKey, mutate])
  useEffect(() => { if (data) onOverviewMeta?.(data.selectedDay, data.generatedAt) }, [data?.selectedDay, data?.generatedAt, onOverviewMeta])
  const storeMap = new Map(stores.map((store) => [normalizeStoreName(store.name), store]))
  const localQuery = query.trim().toLocaleLowerCase("fr")
  const globalQuery = searchQuery.trim().toLocaleLowerCase("fr")
  const isClosed = (value: string) => /cl[oô]tur|closed|complete|termin[eé]/i.test(value)
  const isDelivered = (value: string) => !isClosed(value) && getStatusLabel(value) === "Livrée"
  const categoryOrders = (data?.orders ?? []).filter((order) => {
    if (category === "all") return true
    if (category === "closed") return isClosed(order.status)
    if (category === "delivered") return isDelivered(order.status)
    return !isClosed(order.status) && getStatusLabel(order.status) !== "Livrée" && !isCancelledStatus(order.status)
  })
  const categoryCounts = {
    active: (data?.orders ?? []).filter((order) => !isClosed(order.status) && getStatusLabel(order.status) !== "Livrée" && !isCancelledStatus(order.status)).length,
    delivered: (data?.orders ?? []).filter((order) => isDelivered(order.status)).length,
    closed: (data?.orders ?? []).filter((order) => isClosed(order.status)).length,
    all: data?.orders.length ?? 0,
  }
  const filtered = useMemo(() => categoryOrders.filter((order) => {
    const store = storeMap.get(normalizeStoreName(order.store))
    const searchable = [order.orderNumber, order.store, order.status, order.deliveryType]
    return (!localQuery || searchable.some((value) => value.toLocaleLowerCase("fr").includes(localQuery))) && (!globalQuery || searchable.some((value) => value.toLocaleLowerCase("fr").includes(globalQuery))) && (!status || getStatusLabel(order.status) === status) && (!storeName || order.store === storeName) && (!filters.city || store?.city === filters.city) && (!filters.status || store?.status === filters.status) && (!filters.format || getIllustrativeStoreFormat(order.store) === filters.format)
  }).slice().sort((a, b) => b.orderTimestamp - a.orderTimestamp), [categoryOrders, localQuery, globalQuery, status, storeName, filters.city, filters.status, filters.format, stores])
  const pageCount = Math.max(1, Math.ceil(filtered.length / 12))
  const pageOrders = filtered.slice(page * 12, (page + 1) * 12)
  const statuses = [...new Set((data?.orders ?? []).map((order) => getStatusLabel(order.status)))].sort((a, b) => a.localeCompare(b, "fr"))

  return (
    <section className="ops-screen" aria-labelledby="orders-screen-title">
      <div className="ops-screen-heading"><div><span className="ops-eyebrow">BACKOFFICE · REDASH</span><h1 id="orders-screen-title">Commandes</h1><p>Fil d’activité pour la date sélectionnée. Ouvrez une ligne pour les champs disponibles.</p></div>{data && <a className="ops-export-link" href={`/api/overview/export?date=${encodeURIComponent(data.selectedDay)}`}><Download aria-hidden="true" />Exporter CSV</a>}</div>
      {error && <div className="overview-error" role="alert">{error.message}</div>}
      <section className="ops-panel ops-table-panel"><div className="order-period-tabs" role="group" aria-label="Catégorie des commandes">{([ ["active", "Commandes actives"], ["delivered", "Commandes livrées"], ["closed", "Commandes clôturées"], ["all", "Toutes les commandes"] ] as const).map(([value, label]) => <button key={value} type="button" className={category === value ? "order-period-tab order-period-tab-active" : "order-period-tab"} aria-pressed={category === value} onClick={() => { setCategory(value); setPage(0) }}>{label} <span>{categoryCounts[value]}</span></button>)}</div><div className="ops-order-filters"><label className="ops-search"><Search aria-hidden="true" /><span className="sr-only">Rechercher une commande</span><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0) }} placeholder="N° de commande, magasin, statut…" /></label><label><span className="sr-only">Filtrer par statut</span><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(0) }}><option value="">Tous les statuts</option>{statuses.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label><span className="sr-only">Filtrer par magasin</span><select value={storeName} onChange={(event) => { setStoreName(event.target.value); setPage(0) }}><option value="">Tous les magasins</option>{stores.map((store) => <option key={store.id} value={store.name}>{store.name}</option>)}</select></label><span className="ops-count">{filtered.length} commandes</span></div>
        <div className="ops-table-scroll"><table className="ops-data-table ops-orders-table"><thead><tr><th scope="col">Commande</th><th scope="col">Heure</th><th scope="col">Magasin</th><th scope="col">Créneau</th><th scope="col">Statut</th><th scope="col">Articles</th><th scope="col">Total payé</th><th scope="col">Détail</th></tr></thead><tbody>{pageOrders.map((order) => <tr key={order.orderNumber}><th scope="row">#{order.orderNumber || "—"}</th><td>{new Intl.DateTimeFormat("fr-MA", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Casablanca" }).format(new Date(order.orderTimestamp))}</td><td>{order.store}</td><td>{order.deliveryStart ? `${order.deliveryStart.slice(0, 5)}–${order.deliveryEnd.slice(0, 5)}` : "—"}</td><td><span className={`ops-status-pill ops-status-${getStatusLabel(order.status).toLocaleLowerCase("fr").replaceAll(" ", "-")}`}>{getStatusLabel(order.status)}</span></td><td>{order.productCount}</td><td>{(order.totalPaid || (isCancelledStatus(order.status) ? 0 : order.initialAmount)).toLocaleString("fr-MA")} MAD</td><td><button type="button" className="ops-table-link" onClick={() => setSelectedOrder(order)}>Détail</button></td></tr>)}{!pageOrders.length && <tr><td colSpan={8} className="ops-table-empty">{isLoading ? "Chargement des commandes…" : "Aucune commande ne correspond aux filtres."}</td></tr>}</tbody></table></div>
        <div className="ops-table-footer"><span>{filtered.length ? `${page * 12 + 1}–${Math.min((page + 1) * 12, filtered.length)} sur ${filtered.length}` : "Aucun résultat"}</span><div><button type="button" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Précédent</button><span>Page {page + 1} / {pageCount}</span><button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}>Suivant</button></div></div>
      </section>
      <p className="ops-screen-footnote">Le flux présente les commandes de la journée sélectionnée renvoyées par l’endpoint overview. Les contacts client, l’adresse, les promotions et les noms d’articles ne sont pas exposés par cette source.</p>
      <OrderDetailDrawer order={selectedOrder} onClose={() => setSelectedOrder(null)} />
    </section>
  )
}
