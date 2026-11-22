import { AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, Clock3, ShieldAlert } from "lucide-react"

type MetricSnapshot = {
  totalValue: number
  averageBasket: number
  paidAmount: number
  pendingAmount: number
  paidOrders: number
  pendingOrders: number
  activeOrders: number
}

type OverviewData = {
  totalOrders: number
  metrics: MetricSnapshot
  comparison: { date: string; metrics: MetricSnapshot } | null
  funnel: { label: string; count: number }[]
  timings: { store: string; slot: string; preparationMinutes: number | null; deliveryMinutes: number | null; samples: number }[]
  alerts: { kind: "warning" | "danger" | "info"; title: string; description: string; orderNumber?: string }[]
}

type CapacityStore = { name: string; slots: { label: string; capacity: number; reservations: number }[] }

function money(value: number) {
  return new Intl.NumberFormat("fr-MA", { style: "currency", currency: "MAD", maximumFractionDigits: 0 }).format(value)
}

function trend(current: number, previous: number | undefined) {
  if (previous === undefined) return { label: "Comparaison indisponible", direction: "neutral" }
  if (previous === 0) return current === 0
    ? { label: "Stable · 0 %", direction: "neutral" }
    : { label: "Nouveau cette semaine", direction: "up" }
  const delta = ((current - previous) / Math.abs(previous)) * 100
  const rounded = Math.abs(delta) < 0.1 ? 0 : Math.round(delta)
  return { label: `${rounded > 0 ? "+" : ""}${rounded} % vs J−7`, direction: rounded > 0 ? "up" : rounded < 0 ? "down" : "neutral" }
}

function duration(value: number | null) {
  if (value === null) return "—"
  if (value < 60) return `${Math.round(value)} min`
  const hours = Math.floor(value / 60)
  const minutes = Math.round(value % 60)
  return `${hours} h ${minutes.toString().padStart(2, "0")}`
}

export function OverviewPriorityPanels({ data, capacityStores }: { data: OverviewData; capacityStores: CapacityStore[] }) {
  const previous = data.comparison?.metrics
  const metrics = [
    { label: "Valeur totale des commandes", value: money(data.metrics.totalValue), current: data.metrics.totalValue, past: previous?.totalValue, note: `${data.metrics.activeOrders} commande${data.metrics.activeOrders === 1 ? "" : "s"} active${data.metrics.activeOrders === 1 ? "" : "s"}`, tone: "blue" },
    { label: "Panier moyen", value: money(data.metrics.averageBasket), current: data.metrics.averageBasket, past: previous?.averageBasket, note: "Valeur moyenne par commande active", tone: "coral" },
    { label: "Montant payé", value: money(data.metrics.paidAmount), current: data.metrics.paidAmount, past: previous?.paidAmount, note: `${data.metrics.paidOrders} commande${data.metrics.paidOrders === 1 ? "" : "s"} réglée${data.metrics.paidOrders === 1 ? "" : "s"}`, tone: "green" },
    { label: "Commandes actives", value: data.metrics.activeOrders.toLocaleString("fr-FR"), current: data.metrics.activeOrders, past: previous?.activeOrders, note: `${data.totalOrders} commande${data.totalOrders === 1 ? "" : "s"} enregistrée${data.totalOrders === 1 ? "" : "s"} sur la journée`, tone: "sand" },
  ] as const

  const capacityAlerts: OverviewData["alerts"] = capacityStores.flatMap((store) => store.slots
    .filter((slot) => slot.capacity > 0 && slot.reservations / slot.capacity >= 0.8)
    .map((slot) => ({ kind: "warning" as const, title: `Créneau chargé · ${store.name}`, description: `${slot.label} · ${slot.reservations} / ${slot.capacity} places (${Math.round(slot.reservations / slot.capacity * 100)} %)` })))
  const alerts = [...data.alerts, ...capacityAlerts]

  return (
    <>
      <div className="overview-stats" aria-label="Indicateurs de la journée">
        {metrics.map((metric) => {
          const comparison = trend(metric.current, metric.past)
          const Icon = comparison.direction === "down" ? ArrowDownRight : ArrowUpRight
          return <article className={`overview-stat overview-stat-${metric.tone}`} key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <small>{metric.note}</small>
            <span className={`overview-stat-trend overview-stat-trend-${comparison.direction}`}>
              {comparison.direction !== "neutral" && <Icon aria-hidden="true" />}
              {comparison.label}
            </span>
          </article>
        })}
      </div>

      <div className="overview-priority-grid">
        <section className="overview-panel priority-panel" aria-labelledby="priority-alerts-title">
          <div className="overview-panel-heading"><div><h2 id="priority-alerts-title">À surveiller</h2><p>Alertes calculées à partir des commandes et des capacités configurées</p></div><span className="count-badge">{alerts.length}</span></div>
          <div className="priority-alert-list">
            {alerts.slice(0, 10).map((alert, index) => <article className={`priority-alert priority-alert-${alert.kind}`} key={`${alert.title}-${index}`}>
              {alert.kind === "danger" ? <ShieldAlert aria-hidden="true" /> : alert.kind === "warning" ? <AlertTriangle aria-hidden="true" /> : <Clock3 aria-hidden="true" />}
              <div><strong>{alert.title}</strong><span>{alert.description}</span></div>
              {alert.orderNumber && <small>#{alert.orderNumber}</small>}
            </article>)}
            {!alerts.length && <div className="priority-empty"><CheckCircle2 aria-hidden="true" /><span>Aucune alerte prioritaire sur cette journée.</span></div>}
            {alerts.length > 10 && <p className="priority-overflow">+ {alerts.length - 10} autre{alerts.length - 10 === 1 ? "" : "s"} alerte{alerts.length - 10 === 1 ? "" : "s"}</p>}
          </div>
          <p className="priority-footnote">Nouvelle en attente &gt; 15 min · créneau chargé à partir de 80 % · commande élevée &gt; 2 000 MAD</p>
        </section>

        <section className="overview-panel priority-panel" aria-labelledby="priority-funnel-title">
          <div className="overview-panel-heading"><div><h2 id="priority-funnel-title">Entonnoir des statuts</h2><p>Commandes par étape opérationnelle</p></div></div>
          <div className="status-funnel-list">
            {data.funnel.map((stage, index) => <div className="status-funnel-row" key={stage.label}>
              <div className="status-funnel-label"><span>{String(index + 1).padStart(2, "0")}</span><strong>{stage.label}</strong><b>{stage.count}</b></div>
              <div className="status-funnel-track" role="img" aria-label={`${stage.label} : ${stage.count} commandes`}><span style={{ width: `${data.totalOrders ? Math.max(stage.count ? 4 : 0, stage.count / data.totalOrders * 100) : 0}%` }} /></div>
            </div>)}
            {!data.totalOrders && <div className="overview-empty">Aucune commande à répartir.</div>}
          </div>
        </section>
      </div>

      <section className="overview-panel priority-panel priority-timings" aria-labelledby="priority-timings-title">
        <div className="overview-panel-heading"><div><h2 id="priority-timings-title">Temps moyens par magasin et créneau</h2><p>Préparation : acceptation → fin · Livraison : assignation → clôture</p></div><span className="count-badge">{data.timings.length} groupes</span></div>
        <div className="timing-table-wrap">
          <table className="timing-table">
            <thead><tr><th scope="col">Magasin</th><th scope="col">Créneau</th><th scope="col">Préparation</th><th scope="col">Livraison</th><th scope="col">Mesures</th></tr></thead>
            <tbody>{data.timings.map((row) => <tr key={`${row.store}-${row.slot}`}><th scope="row">{row.store}</th><td>{row.slot}</td><td>{duration(row.preparationMinutes)}</td><td>{duration(row.deliveryMinutes)}</td><td>{row.samples}</td></tr>)}</tbody>
          </table>
          {!data.timings.length && <div className="overview-empty">Les horodatages nécessaires ne sont pas disponibles dans Redash pour cette journée.</div>}
        </div>
      </section>
    </>
  )
}
