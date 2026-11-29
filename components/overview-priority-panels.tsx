import { AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, CircleAlert, Store as StoreIcon } from "lucide-react"
import { getCancellationRate, getMetricDelta, getSlotDistribution, getStatusDistribution, getStoreRankings, getSlotLoadPercent, type CapacityStore, type DashboardAlert, type DashboardSummary } from "@/lib/dashboard-analytics"

function money(value: number) {
  return new Intl.NumberFormat("fr-MA", { style: "currency", currency: "MAD", maximumFractionDigits: 0 }).format(value)
}

function trend(current: number, previous: number | undefined) {
  const delta = getMetricDelta(current, previous)
  if (delta === null) return { label: "Comparaison indisponible", direction: "neutral" as const }
  const rounded = Math.abs(delta) < 0.1 ? 0 : Math.round(delta)
  return { label: `${rounded > 0 ? "+" : ""}${rounded} % vs J−7`, direction: rounded > 0 ? "up" as const : rounded < 0 ? "down" as const : "neutral" as const }
}

export function OverviewPriorityPanels({ data, capacityStores }: { data: DashboardSummary; capacityStores: CapacityStore[] }) {
  const cancelledRate = getCancellationRate(data.orders)
  const previous = data.comparison?.metrics
  const metrics = [
    { label: "Commandes actives", value: data.metrics.activeOrders.toLocaleString("fr-FR"), current: data.metrics.activeOrders, past: previous?.activeOrders, note: `${data.totalOrders} au total`, tone: "blue" },
    { label: "Montant encaissé", value: money(data.metrics.paidAmount), current: data.metrics.paidAmount, past: previous?.paidAmount, note: "Commandes actives uniquement", tone: "mint" },
    { label: "Panier moyen", value: money(data.metrics.averageBasket), current: data.metrics.averageBasket, past: previous?.averageBasket, note: "Valeur initiale par commande active", tone: "lavender" },
    { label: "Taux d’annulation", value: `${Math.round(cancelledRate * 100)} %`, current: cancelledRate * 100, past: undefined, note: `${data.cancelledOrders} commande${data.cancelledOrders === 1 ? "" : "s"} annulée${data.cancelledOrders === 1 ? "" : "s"}`, tone: "cream" },
  ] as const
  const capacityAlerts: DashboardAlert[] = capacityStores.flatMap((store) => store.slots.filter((slot) => slot.capacity > 0 && slot.reservations / slot.capacity >= 0.8).map((slot) => ({ kind: "warning" as const, title: `Créneau chargé · ${store.name}`, description: `${slot.label} · ${slot.reservations} / ${slot.capacity} places (${Math.round(slot.reservations / slot.capacity * 100)} %)` })))
  const alerts = [...data.alerts, ...capacityAlerts].sort((a, b) => ["danger", "warning", "info"].indexOf(a.kind) - ["danger", "warning", "info"].indexOf(b.kind))
  const statuses = getStatusDistribution(data.orders)
  const stores = getStoreRankings(data.orders).slice(0, 5)
  const slotStats = getSlotDistribution(data.orders)
  const capacityByLabel = new Map<string, { capacity: number; reservations: number }>()
  for (const store of capacityStores) for (const slot of store.slots) {
    const current = capacityByLabel.get(slot.label) ?? { capacity: 0, reservations: 0 }
    current.capacity += slot.capacity
    current.reservations += slot.reservations
    capacityByLabel.set(slot.label, current)
  }

  return (
    <>
      <div className="ops-kpi-grid" aria-label="Indicateurs de la journée">
        {metrics.map((metric) => {
          const comparison = trend(metric.current, metric.past)
          const Icon = comparison.direction === "down" ? ArrowDownRight : ArrowUpRight
          return <article className={`ops-kpi ops-kpi-${metric.tone}`} key={metric.label}><span>{metric.label}</span><strong>{metric.value}</strong><small>{metric.note}</small><span className={`ops-kpi-trend ops-kpi-trend-${comparison.direction}`}>{comparison.direction !== "neutral" && <Icon aria-hidden="true" />}{comparison.label}</span></article>
        })}
      </div>

      <div className="ops-overview-grid">
        <section className="ops-panel" aria-labelledby="ops-alerts-title">
          <div className="ops-panel-heading"><div><h2 id="ops-alerts-title">À surveiller</h2><p>Priorité calculée depuis les alertes disponibles</p></div><span className="ops-count">{alerts.length}</span></div>
          <div className="ops-alert-list">{alerts.slice(0, 5).map((alert, index) => <article className={`ops-alert ops-alert-${alert.kind}`} key={`${alert.title}-${index}`}><AlertTriangle aria-hidden="true" /><div><strong>{alert.title}</strong><span>{alert.description}</span></div>{alert.orderNumber && <small>#{alert.orderNumber}</small>}</article>)}{!alerts.length && <div className="ops-empty"><CheckCircle2 aria-hidden="true" />Aucune alerte prioritaire pour cette journée.</div>}</div>
          {alerts.length > 5 && <p className="ops-panel-footnote">+ {alerts.length - 5} alertes supplémentaires dans l’onglet Alertes</p>}
        </section>

        <section className="ops-panel" aria-labelledby="ops-status-title">
          <div className="ops-panel-heading"><div><h2 id="ops-status-title">Répartition des statuts</h2><p>Commandes de la date sélectionnée</p></div></div>
          <div className="ops-status-list">{statuses.map((stage) => <div className="ops-status-row" key={stage.label}><span>{stage.label}</span><div className="ops-status-track" role="img" aria-label={`${stage.label} : ${stage.count} commandes`}><span style={{ width: `${data.orders.length ? Math.max(2, stage.count / data.orders.length * 100) : 0}%` }} /></div><strong>{stage.count}</strong></div>)}{!statuses.length && <div className="ops-empty-inline">Aucune commande à répartir.</div>}</div>
        </section>
      </div>

      <div className="ops-overview-grid ops-overview-grid-bottom">
        <section className="ops-panel" aria-labelledby="ops-stores-title">
          <div className="ops-panel-heading"><div><h2 id="ops-stores-title">Magasins les plus actifs</h2><p>Classés par nombre de commandes · cinq premiers</p></div><StoreIcon aria-hidden="true" /></div>
          <div className="ops-store-ranking">{stores.map((store, index) => <article key={store.name}><span className="ops-rank-number">{String(index + 1).padStart(2, "0")}</span><div><strong>{store.name}</strong><small>{store.cancelled} annulation{store.cancelled === 1 ? "" : "s"}</small></div><b>{store.orders}<small> cmd</small></b></article>)}{!stores.length && <div className="ops-empty-inline">Aucun magasin avec activité.</div>}</div>
        </section>

        <section className="ops-panel" aria-labelledby="ops-slot-title">
          <div className="ops-panel-heading"><div><h2 id="ops-slot-title">Charge par créneau</h2><p>Réservations et capacité configurée</p></div></div>
          <div className="ops-slot-list">{slotStats.map((slot) => {
            const capacity = capacityByLabel.get(slot.label) ?? { capacity: 0, reservations: slot.count }
            const percent = getSlotLoadPercent(capacity.reservations || slot.count, capacity.capacity)
            return <div className="ops-slot-row" key={slot.label}><span>{slot.label}</span><div className="ops-slot-track" role="img" aria-label={`${slot.label} : ${slot.count} commandes${percent === null ? ", capacité non configurée" : `, ${percent} % occupé`}`}><span className={percent !== null && percent >= 80 ? "is-high" : ""} style={{ width: `${percent ?? Math.min(100, slot.count * 5)}%` }} /></div><strong>{capacity.capacity > 0 ? `${capacity.reservations} / ${capacity.capacity}` : `${slot.count} cmd`}</strong></div>
          })}</div>
          {capacityStores.length > 0 && ![...capacityByLabel.values()].some((slot) => slot.capacity > 0) && <p className="ops-panel-footnote">Capacités non configurées · barres proportionnelles au volume de commandes</p>}
        </section>
      </div>

      <div className="ops-risk-strip"><article><CircleAlert aria-hidden="true" /><div><small>ANNULATIONS</small><strong>{data.cancelledOrders} <span>· {Math.round(cancelledRate * 100)} % du volume</span></strong></div></article><article><AlertTriangle aria-hidden="true" /><div><small>RISQUES DE RETARD</small><strong>{data.alerts.filter((alert) => alert.title.toLocaleLowerCase("fr").includes("retard")).length} <span>alerte(s) détectée(s)</span></strong></div></article></div>
    </>
  )
}
