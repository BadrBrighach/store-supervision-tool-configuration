"use client"

import useSWR from "swr"
import { AlertTriangle, ArrowUpRight, BadgePercent, RefreshCw } from "lucide-react"
import type { PromotionAnalysisResponse } from "@/lib/types"

const fetcher = async (url: string) => {
  const response = await fetch(url)
  if (!response.ok) throw new Error("Analyse indisponible")
  return response.json() as Promise<PromotionAnalysisResponse>
}

export function PromotionsScreen() {
  const { data, error, isLoading, mutate } = useSWR("/api/promotions", fetcher)
  const isDemo = data?.mode === "demo"

  return (
    <section className="feature-page" aria-labelledby="promos-title">
      <div className="feature-heading">
        <div><span className="eyebrow">CONTRÔLE DES OFFRES</span><h1 id="promos-title">Chasseurs de promo</h1><p>Repérez les codes de première commande utilisés à une même adresse.</p></div>
        <button className="feature-secondary" type="button" onClick={() => void mutate()} disabled={isLoading}><RefreshCw /> Actualiser</button>
      </div>
      <div className="promo-summary-grid">
        <article className="feature-card promo-summary"><span className="feature-icon feature-icon-amber"><BadgePercent /></span><small>COMMANDES AVEC CE CODE</small><strong>{data?.promoOrderCount ?? "—"}</strong><span>{data?.promoCode ?? "OFFRE 1ÈRE COMMANDE"}</span></article>
        <article className="feature-card promo-summary"><span className="feature-icon feature-icon-red"><AlertTriangle /></span><small>ADRESSES À EXAMINER</small><strong>{data?.promotions?.length ?? "—"}</strong><span>Plusieurs comptes distincts</span></article>
        <article className="feature-card promo-summary"><span className="feature-icon feature-icon-green"><RefreshCw /></span><small>COMPTES IMPLIQUÉS</small><strong>{data?.implicatedAccounts ?? "—"}</strong><span>À vérifier manuellement</span></article>
      </div>
      <div className="feature-result-header"><div><span className="eyebrow">SIGNALEMENTS À VÉRIFIER</span><h2>Adresses avec réutilisation possible</h2></div>{isDemo && <span className="data-badge data-badge-demo"><i /> Fictif</span>}</div>
      {error && <div className="feature-alert" role="alert">{error.message}</div>}
      {data?.promotions?.length ? data.promotions.map((cluster) => (
        <article className="feature-card promo-cluster" key={`${cluster.address}-${cluster.promoCode}`}>
          <div className="promo-cluster-icon"><AlertTriangle /></div>
          <div className="promo-cluster-main"><div><span className="eyebrow">À EXAMINER · {cluster.customerCount} COMPTES</span><h3>{cluster.address}</h3><p>{cluster.promoCode}</p></div>
            <div className="promo-orders">{cluster.orders.map((order) => <span key={order.orderNumber}>{order.orderNumber}<small>{order.customerName ?? order.customerId} · {order.phone ?? "Téléphone inconnu"} · {order.status ?? "Statut inconnu"}</small></span>)}</div>
          </div>
          <button className="icon-button" type="button" aria-label={`Voir la commande ${cluster.orders[0]?.orderNumber}`}><ArrowUpRight /></button>
        </article>
      )) : !isLoading && <div className="feature-card empty-state"><BadgePercent /><strong>Aucun signalement</strong><p>Aucune adresse ne réunit plusieurs comptes utilisant le code suivi.</p></div>}
      <div className="review-note"><AlertTriangle /><p>Un signalement indique une réutilisation potentielle, pas une fraude confirmée. Après validation des champs backoffice disponibles, l’analyse pourra aussi comparer téléphone, e-mail, appareil, similarité d’adresse et coordonnées géocodées.</p></div>
      <p className="feature-footnote">L’analyse présentée ici utilise uniquement des données de démonstration. Les données réelles nécessitent la définition des règles et des champs source du backoffice.</p>
    </section>
  )
}
