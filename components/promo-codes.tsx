"use client"

import { useMemo, useState } from "react"
import { flaggedCouponMetrics, type CouponTotal } from "@/lib/promo/coupons"
import type { PromoGroup } from "@/lib/promo/types"

const money = (amount: number) => amount.toLocaleString("fr-MA", { style: "currency", currency: "MAD" })

export function PromoCodes({ totals, groups, from, to, onOpen }: { totals: CouponTotal[]; groups: PromoGroup[]; from: string; to: string; onOpen: (code: string) => void }) {
  const [sort, setSort] = useState("rate")
  const [page, setPage] = useState(0)
  const rows = useMemo(() => totals.map((total) => {
    const flagged = flaggedCouponMetrics(total.code, groups, from, to)
    return { ...total, flagged, rate: total.orders ? flagged.orders / total.orders : 0 }
  }).sort((a, b) => (sort === "cost" ? b.flagged.discount - a.flagged.discount : b.rate - a.rate) || a.code.localeCompare(b.code, "fr")), [totals, groups, from, to, sort])
  const pageCount = Math.max(1, Math.ceil(rows.length / 20))
  const currentPage = Math.min(page, pageCount - 1)
  return <section className="feature-card promo-codes" aria-labelledby="promo-codes-title">
    <div className="promo-section-heading"><div><h2 id="promo-codes-title">Performance des codes promo</h2><p>Commandes non annulées disponibles dans Redash · {rows.length} code{rows.length === 1 ? "" : "s"}</p></div><label className="promo-filter"><span>Trier par</span><select value={sort} onChange={(event) => { setSort(event.target.value); setPage(0) }}><option value="rate">Taux signalé</option><option value="cost">Coût estimé</option></select></label></div>
    <p className="promo-review-muted">Le taux correspond aux commandes dans les groupes correspondant aux filtres, divisé par toutes les commandes du code sur la période. Les remises sont estimées par différence entre montant initial et montant payé, pas une preuve de fraude.</p>
    <div className="promo-table-scroll"><table className="promo-code-table"><thead><tr><th>Code promo</th><th>Commandes</th><th>Comptes distincts</th><th>Groupes signalés</th><th>Taux signalé</th><th>Remises estimées</th><th>Coût signalé estimé</th><th>7 derniers jours actifs</th></tr></thead><tbody>{rows.slice(currentPage * 20, (currentPage + 1) * 20).map((row) => <tr key={row.code}><td><button type="button" className="promo-code-link" onClick={() => onOpen(row.code)}>{row.code}</button></td><td>{row.orders}</td><td>{row.accounts}</td><td>{row.flagged.groupCount}</td><td>{(row.rate * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %</td><td>{row.estimatedDiscount === null ? "Indisponible" : money(row.estimatedDiscount)}</td><td>{row.estimatedDiscount === null ? "Indisponible" : money(row.flagged.discount)}</td><td>{row.trend.length ? row.trend.slice(-7).map((day) => `${day.date.split("-").slice(1).reverse().join("/")} : ${day.orders}`).join(" · ") : "—"}</td></tr>)}</tbody></table></div>
    {!rows.length && <div className="promo-map-empty">Aucun code promo disponible pour cette période.</div>}
    {rows.length > 20 && <div className="promo-pagination"><button type="button" className="feature-secondary" disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>Précédent</button><span>Page {currentPage + 1} / {pageCount}</span><button type="button" className="feature-secondary" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Suivant</button></div>}
  </section>
}
