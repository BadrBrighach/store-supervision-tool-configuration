"use client"

import useSWR from "swr"
import { AlertTriangle, BadgePercent, RefreshCw } from "lucide-react"
import type { PromotionAnalysisResponse } from "@/lib/types"

const fetcher = async (url: string) => {
  const response = await fetch(url)
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error ?? "Analyse indisponible")
  return payload as PromotionAnalysisResponse
}

export function PromotionsScreen() {
  const { data, error, isLoading, mutate } = useSWR("/api/promotions", fetcher)
  const isDemo = data?.mode === "demo"
  const taggedOrders = data?.fraudTaggedOrders ?? []

  return (
    <section className="feature-page" aria-labelledby="promos-title">
      <div className="feature-heading">
        <div><span className="eyebrow">CONTRÔLE DES OFFRES</span><h1 id="promos-title">Chasseurs de promo</h1><p>Consultez les signaux disponibles avant de conclure à une réutilisation d’offre.</p></div>
        <button className="feature-secondary" type="button" onClick={() => void mutate()} disabled={isLoading}><RefreshCw /> Actualiser</button>
      </div>
      {error && <div className="feature-alert" role="alert">{error.message}</div>}
      <div className="promo-summary-grid">
        <article className="feature-card promo-summary"><span className="feature-icon feature-icon-amber"><BadgePercent /></span><small>CODE CONFIGURÉ</small><strong className="promo-summary-code">{data?.promoCode ?? "—"}</strong><span>Réglé dans les paramètres</span></article>
        <article className="feature-card promo-summary"><span className="feature-icon feature-icon-red"><AlertTriangle /></span><small>COMMANDES MARQUÉES FRAUDEUR</small><strong>{isLoading ? "…" : taggedOrders.length}</strong><span>Signal explicite de la source</span></article>
        <article className="feature-card promo-summary"><span className="feature-icon feature-icon-green"><RefreshCw /></span><small>CLIENTS CONCERNÉS</small><strong>{isLoading ? "…" : data?.implicatedAccounts ?? "—"}</strong><span>À examiner manuellement</span></article>
      </div>
      <div className="feature-result-header"><div><span className="eyebrow">SIGNAUX À VÉRIFIER</span><h2>Commandes signalées par Redash</h2></div>{isDemo && <span className="data-badge data-badge-demo"><i /> Données de démonstration</span>}</div>
      {!isLoading && taggedOrders.length > 0 && taggedOrders.map((order) => (
        <article className="feature-card fraud-order-row" key={`${order.orderNumber}-${order.orderDate}`}>
          <span className="fraud-order-icon"><AlertTriangle aria-hidden="true" /></span>
          <div><span className="eyebrow">COMMANDE · {order.orderDate}</span><strong>{order.orderNumber || "Numéro non renseigné"}</strong><small>{order.customerId ? `Client ${order.customerId} · ` : ""}{order.store} · {order.status}</small></div>
        </article>
      ))}
      {!isLoading && !taggedOrders.length && <div className="feature-card empty-state"><BadgePercent /><strong>Aucun marqueur « Fraudeur » dans les résultats</strong><p>La source est chargée, mais aucune commande n’est explicitement marquée pour examen.</p></div>}
      <div className="review-note"><AlertTriangle /><p>{data?.promoDataAvailable ? "Les colonnes promo nécessaires sont présentes ; les signaux affichés restent à vérifier manuellement." : `La requête Redash ne contient pas ${data?.missingPromoFields?.join(" ni ") || "les champs promo requis"}. Les lignes « Fraudeur » sont montrées comme pistes de contrôle, pas comme détection de réutilisation d’un code.`}</p></div>
      {!isDemo && <p className="feature-footnote">Pour détecter plusieurs comptes partageant une offre, la source doit inclure au minimum le code promo et l’adresse de livraison. Aucun résultat n’est inventé à partir des données manquantes.</p>}
    </section>
  )
}
