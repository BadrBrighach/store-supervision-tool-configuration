"use client"

import { useEffect, useMemo, useState } from "react"
import useSWR from "swr"
import { ArrowDown, ArrowUp, Search } from "lucide-react"
import { OrderDetailDrawer } from "@/components/order-detail-drawer"
import { StoreDetailDrawer } from "@/components/store-detail-drawer"
import type { DashboardFilters, DashboardOrder, DashboardSummary } from "@/lib/dashboard-analytics"
import { buildStorePerformance, type StorePerformance } from "@/lib/store-performance"
import type { Store } from "@/lib/types"

const fetcher = async <T,>(url: string): Promise<T> => { const response = await fetch(url); const payload = await response.json(); if (!response.ok) throw new Error(payload.error ?? "Données indisponibles."); return payload as T }
type SortKey = "name" | "format" | "city" | "status" | "orders" | "cancelled" | "revenue" | "basket" | "preparation" | "delivery" | "slots"
const columns: { key: SortKey; label: string }[] = [{ key: "name", label: "Magasin" }, { key: "format", label: "Format" }, { key: "city", label: "Ville" }, { key: "status", label: "Statut" }, { key: "orders", label: "Commandes" }, { key: "cancelled", label: "Annulées" }, { key: "revenue", label: "Chiffre d’affaires" }, { key: "basket", label: "Panier moyen" }, { key: "preparation", label: "Préparation moyenne" }, { key: "delivery", label: "Livraison moyenne" }, { key: "slots", label: "Créneaux" }]
const money = (value: number | null) => value === null ? "—" : `${value.toLocaleString("fr-MA", { maximumFractionDigits: 2 })} MAD`
const minutes = (value: number | null) => value === null ? "—" : `${Math.round(value)} min`

export function StoresScreen({ stores, storesError, mapsBrowserKey, selectedDate, filters, searchQuery, refreshInterval, refreshKey, onOverviewMeta }: { stores: Store[]; storesError: boolean; mapsBrowserKey: string; selectedDate: string; filters: DashboardFilters; searchQuery: string; refreshInterval: number; refreshKey: number; onOverviewMeta?: (date: string, generatedAt: string) => void }) {
  const [search, setSearch] = useState("")
  const [alertsOnly, setAlertsOnly] = useState(false)
  const [sortKey, setSortKey] = useState<SortKey>("orders")
  const [descending, setDescending] = useState(true)
  const [page, setPage] = useState(0)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<DashboardOrder | null>(null)
  const overviewUrl = `/api/overview${selectedDate ? `?date=${encodeURIComponent(selectedDate)}` : ""}`
  const { data: overview, error, isLoading, mutate } = useSWR<DashboardSummary>(overviewUrl, fetcher, { refreshInterval, revalidateOnFocus: true })
  useEffect(() => { if (refreshKey > 0) void mutate() }, [refreshKey, mutate])
  useEffect(() => { if (overview) onOverviewMeta?.(overview.selectedDay, overview.generatedAt) }, [overview?.selectedDay, overview?.generatedAt, onOverviewMeta])
  const allRows = useMemo(() => overview ? buildStorePerformance(overview.orders, stores, overview.timings, overview.alerts) : [], [overview, stores])
  const filteredRows = useMemo(() => {
    const queries = [search, searchQuery].map((value) => value.trim().toLocaleLowerCase("fr")).filter(Boolean)
    return allRows.filter((row) => queries.every((query) => row.name.toLocaleLowerCase("fr").includes(query)) && (!filters.city || row.city === filters.city) && (!filters.status || row.status === filters.status) && (!filters.format || row.format === filters.format) && (!alertsOnly || row.hasAlert))
  }, [allRows, search, searchQuery, filters, alertsOnly])
  const sortedRows = useMemo(() => [...filteredRows].sort((a, b) => {
    const value = (row: StorePerformance): string | number | null => sortKey === "orders" ? row.orders.length : sortKey === "slots" ? row.slots.reduce((sum, slot) => sum + slot.count, 0) : row[sortKey]
    const left = value(a), right = value(b)
    if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1
    const result = typeof left === "string" && typeof right === "string" ? left.localeCompare(right, "fr") : Number(left) - Number(right)
    return descending ? -result : result
  }), [filteredRows, sortKey, descending])
  const pageCount = Math.max(1, Math.ceil(sortedRows.length / 15))
  const currentPage = Math.min(page, pageCount - 1)
  const visibleRows = sortedRows.slice(currentPage * 15, (currentPage + 1) * 15)
  const selectedStore = allRows.find((row) => row.key === selectedKey) ?? null
  const knownStatus = filteredRows.filter((row) => row.status !== null)
  const totalOrders = filteredRows.reduce((sum, row) => sum + row.orders.length, 0)
  const cancelled = filteredRows.reduce((sum, row) => sum + row.cancelled, 0)
  function changeSort(key: SortKey) { if (sortKey === key) setDescending((value) => !value); else { setSortKey(key); setDescending(!["name", "format", "city", "status"].includes(key)) } setPage(0) }
  return <section className="ops-screen" aria-labelledby="stores-screen-title">
    <div className="ops-screen-heading"><div><span className="ops-eyebrow">RÉSEAU · PERFORMANCE</span><h1 id="stores-screen-title">Magasins</h1><p>Activité et performance sur la date sélectionnée.</p></div><span className="ops-count">{filteredRows.length} magasins</span></div>
    {error && <div className="overview-error" role="alert">Impossible de charger les commandes. {error.message}</div>}
    {storesError && overview && <div className="overview-error" role="status">Source magasins indisponible : les statuts et coordonnées ne sont pas disponibles.</div>}
    <div className="ops-kpi-grid" aria-label="Indicateurs magasins">
      {[{ title: "Magasins actifs", value: knownStatus.length ? String(knownStatus.filter((row) => row.status === "open").length) : "—", detail: "Statuts connus", color: "blue" }, { title: "Fermés / temporairement fermés", value: knownStatus.length ? String(knownStatus.filter((row) => row.status === "closed" || row.status === "temp_closed").length) : "—", detail: "Statuts connus", color: "mint" }, { title: "Commandes du jour", value: overview ? String(totalOrders) : "—", detail: "Date sélectionnée", color: "lavender" }, { title: "Taux d’annulation moyen", value: totalOrders ? `${(cancelled / totalOrders * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %` : "—", detail: "Toutes commandes confondues", color: "cream" }].map((card) => <article className={`ops-kpi ops-kpi-${card.color}`} key={card.title}><span>{card.title}</span>{isLoading ? <span className="ops-loading-bar" aria-label="Chargement" /> : <strong className={card.value === "—" ? "ops-missing" : undefined}>{card.value}</strong>}<small>{card.detail}</small></article>)}
    </div>
    <section className="ops-panel ops-table-panel"><div className="ops-table-toolbar"><label className="ops-search"><Search aria-hidden="true" /><span className="sr-only">Rechercher un magasin</span><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0) }} placeholder="Rechercher un magasin" /></label><label className="ops-alert-filter"><input type="checkbox" checked={alertsOnly} onChange={(event) => { setAlertsOnly(event.target.checked); setPage(0) }} /> Magasins avec alertes seulement</label></div>
      <div className="ops-table-scroll"><table className="ops-data-table"><thead><tr>{columns.map((column) => <th key={column.key} scope="col" aria-sort={sortKey === column.key ? (descending ? "descending" : "ascending") : undefined}><button type="button" onClick={() => changeSort(column.key)}>{column.label} {sortKey === column.key && (descending ? <ArrowDown aria-hidden="true" /> : <ArrowUp aria-hidden="true" />)}</button></th>)}</tr></thead><tbody>
      {isLoading && !overview ? Array.from({ length: 5 }, (_, i) => <tr key={i}>{columns.map((column) => <td key={column.key}><span className="ops-loading-bar" /></td>)}</tr>) : visibleRows.map((row) => { const max = Math.max(1, ...row.slots.map((slot) => slot.count)); return <tr className="ops-store-row" key={row.key} onClick={() => setSelectedKey(row.key)}><th scope="row"><button type="button" className="ops-store-name-button ops-store-cell" onClick={() => setSelectedKey(row.key)}><span className="ops-store-initial" aria-hidden="true">{row.name.slice(0, 1) || "—"}</span><strong>{row.name || "—"}</strong></button></th><td>{row.format ? <span className="ops-format-tag">{row.format}</span> : <span className="ops-missing">—</span>}</td><td className={!row.city ? "ops-missing" : undefined}>{row.city ?? "—"}</td><td>{row.status ? <><span className={`ops-store-status ops-store-status-${row.status}`}><i />{row.status === "open" ? "Ouvert" : row.status === "temp_closed" ? "Fermé temporairement" : "Fermé"}</span>{row.reason && <small className="ops-cell-note">{row.reason}</small>}</> : <span className="ops-missing">—</span>}</td><td>{row.orders.length}</td><td>{row.cancelled} <small>({(row.cancelled / row.orders.length * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %)</small></td><td className={row.revenue === null ? "ops-missing" : undefined}>{money(row.revenue)}</td><td className={row.basket === null ? "ops-missing" : undefined}>{money(row.basket)}</td><td className={row.preparation === null ? "ops-missing" : undefined}>{minutes(row.preparation)}</td><td className={row.delivery === null ? "ops-missing" : undefined}>{minutes(row.delivery)}</td><td><div className="ops-slot-bars" aria-label={row.slots.map((slot) => `${slot.label} : ${slot.count}`).join(", ")}>{row.slots.map((slot) => <span key={slot.label} title={`${slot.label} : ${slot.count}`} style={{ height: `${Math.max(8, slot.count / max * 100)}%` }} />)}</div></td></tr> })}
      {!isLoading && !visibleRows.length && <tr><td colSpan={columns.length} className="ops-table-empty">{error && !overview ? "Impossible de charger les commandes." : !allRows.length ? "Aucune commande sur cette date" : "Aucun magasin ne correspond à ces filtres."}</td></tr>}
      </tbody></table></div><div className="ops-table-footer"><span>{sortedRows.length ? `${currentPage * 15 + 1}–${Math.min((currentPage + 1) * 15, sortedRows.length)} sur ${sortedRows.length}` : "Aucun résultat"}</span><div><button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Précédent</button><span>Page {currentPage + 1} / {pageCount}</span><button type="button" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Suivant</button></div></div>
    </section>
    <StoreDetailDrawer store={selectedStore} mapsBrowserKey={mapsBrowserKey} onClose={() => setSelectedKey(null)} onSelectOrder={(order) => { setSelectedKey(null); setSelectedOrder(order) }} /><OrderDetailDrawer order={selectedOrder} onClose={() => setSelectedOrder(null)} />
  </section>
}
