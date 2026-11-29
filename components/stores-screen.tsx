"use client"

import { useEffect, useMemo, useState } from "react"
import useSWR from "swr"
import { ArrowDown, ArrowUp, Search, Store as StoreIcon } from "lucide-react"
import { OrderDetailDrawer } from "@/components/order-detail-drawer"
import { StoreDetailDrawer } from "@/components/store-detail-drawer"
import { getIllustrativeStoreFormat, getSlotLoadPercent, isCancelledStatus, type CapacityStore, type DashboardFilters, type DashboardOrder, type DashboardSummary } from "@/lib/dashboard-analytics"
import { normalizeStoreName } from "@/lib/ops-domain"
import type { Store } from "@/lib/types"

type CapacityResponse = { stores: CapacityStore[] }
const fetcher = async <T,>(url: string): Promise<T> => { const response = await fetch(url); const payload = await response.json(); if (!response.ok) throw new Error(payload.error ?? "Données indisponibles."); return payload as T }
type SortKey = "name" | "city" | "orders" | "cancelled" | "occupancy"

export function StoresScreen({ stores, selectedDate, filters, searchQuery, refreshInterval, refreshKey, onOverviewMeta }: { stores: Store[]; selectedDate: string; filters: DashboardFilters; searchQuery: string; refreshInterval: number; refreshKey: number; onOverviewMeta?: (date: string, generatedAt: string) => void }) {
  const [search, setSearch] = useState("")
  const [sortKey, setSortKey] = useState<SortKey>("orders")
  const [descending, setDescending] = useState(true)
  const [page, setPage] = useState(0)
  const [selectedStore, setSelectedStore] = useState<Store | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<DashboardOrder | null>(null)
  const overviewUrl = `/api/overview${selectedDate ? `?date=${encodeURIComponent(selectedDate)}` : ""}`
  const { data: overview, error: overviewError, isLoading: overviewLoading, mutate: mutateOverview } = useSWR<DashboardSummary>(overviewUrl, fetcher, { refreshInterval, revalidateOnFocus: true })
  const date = selectedDate || overview?.selectedDay || ""
  const { data: capacity, error: capacityError, mutate: mutateCapacity } = useSWR<CapacityResponse>(date ? `/api/capacity?date=${encodeURIComponent(date)}` : null, fetcher, { refreshInterval, revalidateOnFocus: true })
  useEffect(() => { if (refreshKey > 0) void Promise.all([mutateOverview(), mutateCapacity()]) }, [refreshKey, mutateOverview, mutateCapacity])
  useEffect(() => { if (overview) onOverviewMeta?.(overview.selectedDay, overview.generatedAt) }, [overview?.selectedDay, overview?.generatedAt, onOverviewMeta])

  const capacityMap = new Map((capacity?.stores ?? []).map((item) => [normalizeStoreName(item.name), item]))
  const dataOrders = overview?.orders ?? []
  const tableRows = useMemo(() => stores.map((store) => {
    const matched = dataOrders.filter((order) => normalizeStoreName(order.store) === normalizeStoreName(store.name))
    const cancelled = matched.filter((order) => isCancelledStatus(order.status)).length
    const slotRows = capacityMap.get(normalizeStoreName(store.name))?.slots ?? store.slots
    const capacityTotal = slotRows.reduce((sum, slot) => sum + slot.capacity, 0)
    const reservations = slotRows.reduce((sum, slot) => sum + slot.reservations, 0)
    const occupancy = getSlotLoadPercent(reservations, capacityTotal)
    return { store, orders: matched.length, cancelled, occupancy, slots: slotRows, format: getIllustrativeStoreFormat(store.name) }
  }).filter((row) => {
    const queries = [search, searchQuery].map((value) => value.trim().toLocaleLowerCase("fr")).filter(Boolean)
    const searchable = [row.store.name, row.store.city, row.store.reason ?? ""]
    return queries.every((query) => searchable.some((item) => item.toLocaleLowerCase("fr").includes(query))) && (!filters.city || row.store.city === filters.city) && (!filters.status || row.store.status === filters.status) && (!filters.format || row.format === filters.format)
  }).sort((a, b) => {
    const sortValue = (row: typeof a) => sortKey === "name" ? row.store.name : sortKey === "city" ? row.store.city : sortKey === "orders" ? row.orders : sortKey === "cancelled" ? row.cancelled : row.occupancy ?? -1
    const left = sortValue(a)
    const right = sortValue(b)
    const compare = typeof left === "string" && typeof right === "string" ? left.localeCompare(right, "fr") : Number(left) - Number(right)
    return descending ? -compare : compare
  }), [stores, dataOrders, search, searchQuery, filters.city, filters.status, filters.format, sortKey, descending, capacity])
  const pageCount = Math.max(1, Math.ceil(tableRows.length / 10))
  const visibleRows = tableRows.slice(page * 10, (page + 1) * 10)
  const selectedCapacity = selectedStore ? capacityMap.get(normalizeStoreName(selectedStore.name)) : undefined

  function changeSort(key: SortKey) { if (sortKey === key) setDescending((value) => !value); else { setSortKey(key); setDescending(key !== "name" && key !== "city") } }

  return (
    <section className="ops-screen" aria-labelledby="stores-screen-title">
      <div className="ops-screen-heading"><div><span className="ops-eyebrow">RÉSEAU · PERFORMANCE</span><h1 id="stores-screen-title">Magasins</h1><p>Activité, statut et capacité sur la date sélectionnée.</p></div><span className="ops-count">{tableRows.length} magasins</span></div>
      {(overviewError || capacityError) && <div className="overview-error" role="alert">Impossible de charger toutes les données magasin. {overviewError?.message ?? capacityError?.message}</div>}
      <section className="ops-panel ops-table-panel"><div className="ops-table-toolbar"><label className="ops-search"><Search aria-hidden="true" /><span className="sr-only">Rechercher un magasin</span><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0) }} placeholder="Rechercher un magasin ou une ville" /></label><span className="ops-data-note-inline">Les formats affichés sont illustratifs, pas issus du backoffice.</span></div>
        <div className="ops-table-scroll"><table className="ops-data-table"><thead><tr><th><button type="button" onClick={() => changeSort("name")}>Magasin {sortKey === "name" && (descending ? <ArrowDown /> : <ArrowUp />)}</button></th><th><button type="button" onClick={() => changeSort("city")}>Ville {sortKey === "city" && (descending ? <ArrowDown /> : <ArrowUp />)}</button></th><th>Format*</th><th>Statut</th><th><button type="button" onClick={() => changeSort("orders")}>Commandes {sortKey === "orders" && (descending ? <ArrowDown /> : <ArrowUp />)}</button></th><th><button type="button" onClick={() => changeSort("cancelled")}>Annulées {sortKey === "cancelled" && (descending ? <ArrowDown /> : <ArrowUp />)}</button></th><th><button type="button" onClick={() => changeSort("occupancy")}>Occupation {sortKey === "occupancy" && (descending ? <ArrowDown /> : <ArrowUp />)}</button></th><th>Fiche</th></tr></thead><tbody>
          {visibleRows.map(({ store, orders, cancelled, occupancy, slots, format }) => <tr key={store.id}><th scope="row"><span className="ops-store-cell"><span className="ops-store-initial" aria-hidden="true">{store.name.slice(0, 1)}</span><strong>{store.name}</strong></span></th><td>{store.city}</td><td><span className="ops-format-tag">{format}*</span></td><td><span className={`ops-store-status ops-store-status-${store.status}`}><i />{store.status === "open" ? "Ouvert" : store.status === "temp_closed" ? "Temporaire" : "Fermé"}</span>{store.reason && <small className="ops-cell-note">{store.reason}</small>}</td><td>{orders}</td><td>{cancelled}</td><td><span className="ops-occupancy-cell">{occupancy === null ? "—" : `${occupancy} %`}<span className="ops-mini-track"><span style={{ width: `${occupancy ?? 0}%` }} /></span></span></td><td><button type="button" className="ops-table-link" onClick={() => setSelectedStore(store)}>Ouvrir</button><span className="sr-only">{slots.length} créneaux</span></td></tr>)}
          {!visibleRows.length && <tr><td colSpan={8} className="ops-table-empty">{overviewLoading ? "Chargement des magasins…" : "Aucun magasin ne correspond à ces filtres."}</td></tr>}
        </tbody></table></div>
        <div className="ops-table-footer"><span>{tableRows.length ? `${page * 10 + 1}–${Math.min((page + 1) * 10, tableRows.length)} sur ${tableRows.length}` : "Aucun résultat"}</span><div><button type="button" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Précédent</button><span>Page {page + 1} / {pageCount}</span><button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}>Suivant</button></div></div>
      </section>
      <div className="ops-screen-footnote"><StoreIcon aria-hidden="true" />La répartition par format est une indication visuelle uniquement. Les statuts et coordonnées proviennent de la source magasins configurée.</div>
      <StoreDetailDrawer store={selectedStore} capacity={selectedCapacity} orders={dataOrders} onClose={() => setSelectedStore(null)} onSelectOrder={(order) => { setSelectedStore(null); setSelectedOrder(order) }} />
      <OrderDetailDrawer order={selectedOrder} onClose={() => setSelectedOrder(null)} />
    </section>
  )
}
