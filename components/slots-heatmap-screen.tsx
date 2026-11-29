"use client"

import { useEffect, useMemo, useState } from "react"
import useSWR from "swr"
import { Search } from "lucide-react"
import { getIllustrativeStoreFormat, getTimingHeatmapValue, type CapacityStore, type DashboardFilters, type DashboardSummary } from "@/lib/dashboard-analytics"
import { normalizeStoreName } from "@/lib/ops-domain"
import type { Store } from "@/lib/types"

type CapacityResponse = { stores: CapacityStore[]; selectedDate: string; availableDates: string[]; usageAvailable: boolean }
const fetcher = async <T,>(url: string): Promise<T> => { const response = await fetch(url); const payload = await response.json(); if (!response.ok) throw new Error(payload.error ?? "Données indisponibles."); return payload as T }
type HeatMode = "occupancy" | "preparation" | "delivery"

export function SlotsHeatmapScreen({ stores, selectedDate, filters, searchQuery, refreshInterval, refreshKey, onOverviewMeta }: { stores: Store[]; selectedDate: string; filters: DashboardFilters; searchQuery: string; refreshInterval: number; refreshKey: number; onOverviewMeta?: (date: string, generatedAt: string) => void }) {
  const [mode, setMode] = useState<HeatMode>("occupancy")
  const [search, setSearch] = useState("")
  const [alertsOnly, setAlertsOnly] = useState(false)
  const [threshold, setThreshold] = useState(80)
  const [prepThreshold, setPrepThreshold] = useState(25)
  const [deliveryThreshold, setDeliveryThreshold] = useState(60)
  const overviewUrl = `/api/overview${selectedDate ? `?date=${encodeURIComponent(selectedDate)}` : ""}`
  const { data: overview, error: overviewError, mutate: mutateOverview } = useSWR<DashboardSummary>(overviewUrl, fetcher, { refreshInterval, revalidateOnFocus: true })
  const date = selectedDate || overview?.selectedDay || ""
  const { data: capacity, error: capacityError, isLoading, mutate: mutateCapacity } = useSWR<CapacityResponse>(date ? `/api/capacity?date=${encodeURIComponent(date)}` : null, fetcher, { refreshInterval, revalidateOnFocus: true })
  useEffect(() => { if (refreshKey > 0) void Promise.all([mutateOverview(), mutateCapacity()]) }, [refreshKey, mutateOverview, mutateCapacity])
  useEffect(() => { if (overview) onOverviewMeta?.(overview.selectedDay, overview.generatedAt) }, [overview?.selectedDay, overview?.generatedAt, onOverviewMeta])

  const storesByName = new Map(stores.map((store) => [normalizeStoreName(store.name), store]))
  const rows = useMemo(() => (capacity?.stores ?? []).filter((item) => {
    const store = storesByName.get(normalizeStoreName(item.name))
    const queries = [search, searchQuery].map((value) => value.trim().toLocaleLowerCase("fr")).filter(Boolean)
    const searchable = [item.name, store?.city ?? ""]
    return queries.every((query) => searchable.some((value) => value.toLocaleLowerCase("fr").includes(query))) && (!filters.city || store?.city === filters.city) && (!filters.status || store?.status === filters.status) && (!filters.format || getIllustrativeStoreFormat(item.name) === filters.format)
  }).filter((item) => {
    if (!alertsOnly) return true
    return item.slots.some((slot) => {
      if (mode === "occupancy") return slot.capacity > 0 && slot.reservations / slot.capacity * 100 >= threshold
      const value = getTimingHeatmapValue(mode, item.name, slot.label, overview?.timings ?? [])
      return value !== null && value >= (mode === "preparation" ? prepThreshold : deliveryThreshold)
    })
  }), [capacity, search, searchQuery, filters.city, filters.status, filters.format, alertsOnly, mode, threshold, prepThreshold, deliveryThreshold, overview?.timings])

  function cellValue(store: CapacityStore, label: string) {
    const slot = store.slots.find((item) => item.label === label)
    if (mode === "occupancy") return slot?.capacity ? Math.round(slot.reservations / slot.capacity * 100) : null
    return getTimingHeatmapValue(mode, store.name, label, overview?.timings ?? [])
  }
  function isHot(value: number | null) { return value !== null && value >= (mode === "occupancy" ? threshold : mode === "preparation" ? prepThreshold : deliveryThreshold) }
  function shade(value: number | null) { if (value === null) return "unknown"; const max = mode === "occupancy" ? 100 : mode === "preparation" ? prepThreshold * 2 : deliveryThreshold * 2; return value >= (mode === "occupancy" ? threshold : mode === "preparation" ? prepThreshold : deliveryThreshold) ? "high" : value >= max * 0.55 ? "medium" : "low" }

  return (
    <section className="ops-screen" aria-labelledby="slots-screen-title">
      <div className="ops-screen-heading"><div><span className="ops-eyebrow">CAPACITÉ · TEMPS OPÉRATIONNELS</span><h1 id="slots-screen-title">Créneaux</h1><p>Carte thermique par magasin et par plage de livraison.</p></div><span className="ops-count">{rows.length} magasins · 6 créneaux</span></div>
      {(overviewError || capacityError) && <div className="overview-error" role="alert">{overviewError?.message ?? capacityError?.message}</div>}
      <section className="ops-panel heatmap-panel"><div className="ops-heatmap-controls"><div className="ops-segmented" role="group" aria-label="Mesure de la carte thermique">{([ ["occupancy", "Occupation"], ["preparation", "Préparation"], ["delivery", "Livraison"] ] as const).map(([value, label]) => <button type="button" key={value} className={mode === value ? "is-active" : ""} aria-pressed={mode === value} onClick={() => setMode(value)}>{label}</button>)}</div><label className="ops-search"><Search aria-hidden="true" /><span className="sr-only">Rechercher un magasin dans la carte thermique</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Magasin ou ville" /></label><label className="ops-check-control"><input type="checkbox" checked={alertsOnly} onChange={(event) => setAlertsOnly(event.target.checked)} />Alertes seulement</label></div>
        <div className="ops-threshold-row"><span>Seuil de signalement</span>{mode === "occupancy" ? <label><input aria-label="Seuil d’occupation en pourcentage" type="number" min={1} max={100} value={threshold} onChange={(event) => setThreshold(Math.min(100, Math.max(1, Number(event.target.value) || 1)))} /> % occupation</label> : mode === "preparation" ? <label><input aria-label="Seuil de préparation en minutes" type="number" min={1} max={240} value={prepThreshold} onChange={(event) => setPrepThreshold(Math.min(240, Math.max(1, Number(event.target.value) || 1)))} /> min préparation</label> : <label><input aria-label="Seuil de livraison en minutes" type="number" min={1} max={360} value={deliveryThreshold} onChange={(event) => setDeliveryThreshold(Math.min(360, Math.max(1, Number(event.target.value) || 1)))} /> min livraison</label>}</div>
        <div className="ops-heatmap-wrap"><table className="ops-heatmap-table"><thead><tr><th scope="col">Magasin</th>{["10-12", "12-14", "14-16", "16-18", "18-20", "20-22"].map((slot) => <th key={slot} scope="col">{slot}</th>)}</tr></thead><tbody>{rows.map((store) => <tr key={store.id ?? store.name}><th scope="row"><span className="ops-heatmap-store"><b>{store.name.slice(0, 1)}</b><span>{store.name}<small>{storesByName.get(normalizeStoreName(store.name))?.city ?? store.city ?? "Ville non renseignée"}</small></span></span></th>{store.slots.map((slot) => {
          const value = cellValue(store, slot.label)
          const status = shade(value)
          const display = value === null ? "—" : mode === "occupancy" ? `${value}%` : `${Math.round(value)} min`
          const detail = mode === "occupancy" ? `${slot.reservations} réservations sur ${slot.capacity || "capacité non configurée"}` : "Moyenne basée sur les horodatages disponibles dans Redash"
          return <td key={slot.label}><div className={`ops-heat-cell ops-heat-${status}`} title={`${store.name} · ${slot.label} · ${detail}`} aria-label={`${store.name}, ${slot.label} : ${display}. ${detail}`}><strong>{display}</strong>{mode === "occupancy" && <small>{slot.reservations}/{slot.capacity || "—"}</small>}</div></td>
        })}</tr>)}{!rows.length && <tr><td colSpan={7} className="ops-table-empty">{isLoading ? "Chargement des créneaux…" : "Aucun magasin ne correspond à ces filtres."}</td></tr>}</tbody></table></div>
        <div className="ops-heatmap-legend"><span><i className="ops-heat-low" />Sous le seuil</span><span><i className="ops-heat-medium" />À surveiller</span><span><i className="ops-heat-high" />Au-dessus du seuil</span><span><i className="ops-heat-unknown" />Donnée indisponible</span></div>
        {mode !== "occupancy" && <p className="ops-panel-footnote">Les durées ne s’affichent que lorsque les horodatages correspondants sont présents dans les données Redash.</p>}
        {!capacity?.usageAvailable && mode === "occupancy" && <p className="ops-panel-footnote">Les réservations Redash sont indisponibles pour le moment.</p>}
      </section>
    </section>
  )
}
