import { AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2 } from "lucide-react"
import { getCancellationRate, getMetricDelta, type DashboardAlert, type DashboardSummary } from "@/lib/dashboard-analytics"

function money(value: number) {
  return new Intl.NumberFormat("fr-MA", { style: "currency", currency: "MAD", maximumFractionDigits: 0 }).format(value)
}

function trend(current: number, previous: number | undefined) {
  const delta = getMetricDelta(current, previous)
  if (delta === null) return null
  const rounded = Math.abs(delta) < 0.1 ? 0 : Math.round(delta)
  return { label: `${rounded > 0 ? "+" : ""}${rounded} % vs J−7`, direction: rounded > 0 ? "up" as const : rounded < 0 ? "down" as const : "neutral" as const }
}

export function OverviewPriorityPanels({ data }: { data: DashboardSummary }) {
  const cancelledRate = getCancellationRate(data.orders)
  const previous = data.comparison?.metrics
  const metrics = [
    { label: "Commandes actives", value: data.metrics.activeOrders.toLocaleString("fr-FR"), current: data.metrics.activeOrders, past: previous?.activeOrders, note: `${data.totalOrders} au total`, tone: "blue" },
    { label: "Montant encaissé", value: money(data.metrics.paidAmount), current: data.metrics.paidAmount, past: previous?.paidAmount, note: "Commandes actives uniquement", tone: "mint" },
    { label: "Panier moyen", value: money(data.metrics.averageBasket), current: data.metrics.averageBasket, past: previous?.averageBasket, note: "Valeur initiale par commande active", tone: "lavender" },
    { label: "Taux d’annulation", value: `${Math.round(cancelledRate * 100)} %`, current: cancelledRate * 100, past: undefined, note: `${data.cancelledOrders} commande${data.cancelledOrders === 1 ? "" : "s"} annulée${data.cancelledOrders === 1 ? "" : "s"}`, tone: "cream" },
  ] as const

  return <div className="ops-kpi-grid ops-grid-12" aria-label="Indicateurs de la journée">{metrics.map((metric) => {
    const comparison = trend(metric.current, metric.past)
    const Icon = comparison?.direction === "down" ? ArrowDownRight : ArrowUpRight
    return <article className={`ops-kpi ops-kpi-${metric.tone}`} key={metric.label}><span>{metric.label}</span><strong>{metric.value}</strong><small>{metric.note}</small>{comparison && <span className={`ops-kpi-trend ops-kpi-trend-${comparison.direction}`}>{comparison.direction !== "neutral" && <Icon aria-hidden="true" />}{comparison.label}</span>}</article>
  })}</div>
}

export function OverviewAlertsPanel({ data, capacityStores, onViewAll }: { data: DashboardSummary; capacityStores: { name: string; slots: { label: string; capacity: number; reservations: number }[] }[]; onViewAll: () => void }) {
  const capacityAlerts: DashboardAlert[] = capacityStores.flatMap((store) => store.slots.filter((slot) => slot.capacity > 0 && slot.reservations / slot.capacity >= 0.8).map((slot) => ({ kind: "warning" as const, title: `Créneau chargé · ${store.name}`, description: `${slot.label} · ${slot.reservations} / ${slot.capacity} places (${Math.round(slot.reservations / slot.capacity * 100)} %)` })))
  const alerts = [...data.alerts, ...capacityAlerts].sort((a, b) => ["danger", "warning", "info"].indexOf(a.kind) - ["danger", "warning", "info"].indexOf(b.kind))
  const groups = [...alerts.reduce((map, alert) => {
    const key = `${alert.kind}:${alert.title}`
    const group = map.get(key) ?? { ...alert, rows: [] as DashboardAlert[] }
    group.rows.push(alert)
    map.set(key, group)
    return map
  }, new Map<string, DashboardAlert & { rows: DashboardAlert[] }>()).values()]

  return <section className="ops-panel ops-alerts-panel" aria-labelledby="ops-alerts-title">
    <div className="ops-panel-heading"><div><h2 id="ops-alerts-title">À traiter</h2><p>Alertes regroupées par type</p></div><span className="ops-count">{alerts.length}</span></div>
    <div className="ops-alert-list">{groups.slice(0, 5).map((group, index) => <article className={`ops-alert ops-alert-${group.kind}`} key={`${group.kind}-${group.title}-${index}`}><AlertTriangle aria-hidden="true" /><div><strong>{group.title}{group.rows.length > 1 && <span className="ops-alert-count"> · {group.rows.length}</span>}</strong><span>{group.description}</span>{group.rows.length > 1 && <details className="ops-alert-details"><summary>Afficher les {group.rows.length} commandes concernées</summary><ul>{group.rows.map((row, rowIndex) => <li key={`${row.orderNumber ?? row.description}-${rowIndex}`}><span>{row.description.split(" · ").slice(1).join(" · ") || group.title}</span>{row.orderNumber && <strong>#{row.orderNumber}</strong>}</li>)}</ul></details>}</div></article>)}{!groups.length && <div className="ops-empty"><CheckCircle2 aria-hidden="true" />Aucune alerte prioritaire pour cette journée.</div>}</div>
    {groups.length > 5 && <button className="ops-view-all" type="button" onClick={onViewAll}>Voir tout dans Alertes <span aria-hidden="true">→</span></button>}
  </section>
}
