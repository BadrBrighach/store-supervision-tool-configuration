"use client"

import { useEffect, useMemo } from "react"
import useSWR from "swr"
import { OverviewAlertsPanel, OverviewPriorityPanels } from "@/components/overview-priority-panels"
import { OrdersByHourChart } from "@/components/orders-by-hour-chart"
import { getIllustrativeStoreFormat, getOrderMetrics, getStoreSummaries, isCancelledStatus, type CapacityStore, type DashboardFilters, type DashboardSummary } from "@/lib/dashboard-analytics"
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

export function OrdersOverview({ searchQuery = "", selectedDay = "", filters = { format: "", city: "", status: "" }, stores = [], refreshKey = 0, refreshInterval = 30_000, onOverviewMeta, onViewAll }: {
  searchQuery?: string
  selectedDay?: string
  filters?: DashboardFilters
  stores?: Store[]
  refreshKey?: number
  refreshInterval?: number
  onOverviewMeta?: (date: string, generatedAt: string) => void
  onViewAll: () => void
}) {
  const overviewUrl = `/api/overview${selectedDay ? `?date=${encodeURIComponent(selectedDay)}` : ""}`
  const { data, error, isLoading, mutate } = useSWR(overviewUrl, fetcher, { refreshInterval, revalidateOnFocus: true })
  const activeDay = selectedDay || data?.selectedDay || ""
  const { data: capacityData, error: capacityError, mutate: mutateCapacity } = useSWR(activeDay ? `/api/capacity?date=${encodeURIComponent(activeDay)}` : null, capacityFetcher, { refreshInterval, revalidateOnFocus: true })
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
  return (
    <section className="overview-page ops-overview-page" aria-label="Vue d’ensemble des commandes">
      {error && <div className="overview-error" role="alert">{error.message}</div>}
      {capacityError && <div className="overview-error" role="status">Les capacités configurées ne sont pas disponibles.</div>}
      {isLoading && !data && <div className="overview-loading" role="status">Chargement des commandes…</div>}
      {data && viewData && <>
        <OverviewPriorityPanels data={viewData} />
        <div className="ops-overview-grid ops-grid-12 ops-charts-row">
          <OrdersByHourChart orders={filteredOrders} />
          <OverviewAlertsPanel data={viewData} capacityStores={filteredCapacity} onViewAll={onViewAll} />
        </div>
      </>}
    </section>
  )
}
