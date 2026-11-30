import type { DashboardOrder } from "@/lib/dashboard-analytics"
import { getHourlyOrderCounts } from "@/lib/dashboard-analytics"

export function OrdersByHourChart({ orders }: { orders: DashboardOrder[] }) {
  const buckets = getHourlyOrderCounts(orders)
  const maxCount = Math.max(1, ...buckets.map((bucket) => bucket.count))

  return (
    <section className="ops-panel hourly-chart-panel" aria-labelledby="orders-hour-title">
      <div className="ops-panel-heading"><div><h2 id="orders-hour-title">Commandes par heure</h2><p>Répartition selon l’heure de création · fuseau Africa/Casablanca</p></div><span className="ops-panel-meta">{orders.length} commandes</span></div>
      <div className="hourly-chart" role="img" aria-label={buckets.map((bucket) => `${bucket.label}: ${bucket.count}`).join(", ")}>
        {buckets.map((bucket) => <div className="hourly-chart-column" key={bucket.hour} title={`${bucket.label} · ${bucket.count} commande${bucket.count === 1 ? "" : "s"}`}>
          <div className="hourly-chart-track"><span style={{ height: `${bucket.count ? Math.max(4, (bucket.count / maxCount) * 100) : 0}%` }} /></div>
          <small className={bucket.hour % 3 === 0 ? "hourly-chart-label hourly-chart-label-quarter" : "hourly-chart-label"}>{String(bucket.hour).padStart(2, "0")}</small>
        </div>)}
      </div>
      {!orders.length && <p className="ops-empty-inline">Aucune commande enregistrée pour cette date.</p>}
    </section>
  )
}
