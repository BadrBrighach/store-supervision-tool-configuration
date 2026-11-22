"use client"

import useSWR from "swr"
import { AlertTriangle, BadgePercent, MapPin, RefreshCw } from "lucide-react"
import { distanceKm } from "@/lib/ops-domain"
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
  const nearbyClusters = data?.nearbyClusters ?? []

  return (
    <section className="feature-page" aria-labelledby="promos-title">
      <div className="feature-heading">
        <div><span className="eyebrow">CONTRÔLE DES OFFRES</span><h1 id="promos-title">Chasseurs de promo</h1><p>Repérez les commandes proches et contrôlez les marqueurs issus de Redash.</p></div>
        <button className="feature-secondary" type="button" onClick={() => void mutate()} disabled={isLoading}><RefreshCw /> Actualiser</button>
      </div>
      {error && <div className="feature-alert" role="alert">{error.message}</div>}
      <div className="promo-summary-grid">
        <article className="feature-card promo-summary"><span className="feature-icon feature-icon-amber"><BadgePercent /></span><small>OFFRE 1ÈRE COMMANDE</small><strong className="promo-summary-code">{data?.firstOrderPromoAvailable ? data.promoCode : "Non vérifiable"}</strong><span>{data?.firstOrderPromoAvailable ? "Code présent dans la source" : "Code promo absent de Redash"}</span></article>
        <article className="feature-card promo-summary"><span className="feature-icon feature-icon-green"><MapPin /></span><small>COMMANDES AVEC GPS</small><strong>{isLoading ? "…" : data?.nearbyOrderCount ?? 0}</strong><span>Commandes non annulées avec coordonnées</span></article>
        <article className="feature-card promo-summary"><span className="feature-icon feature-icon-red"><AlertTriangle /></span><small>GROUPES MULTI-COMPTES PROCHES</small><strong>{isLoading ? "…" : nearbyClusters.length}</strong><span>Rayon de {data?.nearbyRadiusMeters ?? 500} m · piste à vérifier</span></article>
      </div>
      <div className="review-note"><AlertTriangle /><p>{data?.firstOrderPromoAvailable ? "Le code promo est disponible dans Redash ; les rapprochements géographiques restent des signaux à vérifier manuellement." : "Redash ne contient pas le code promo de première commande. Les groupes ci-dessous reposent uniquement sur des coordonnées proches et ne prouvent pas une réutilisation d’offre."}</p></div>

      <div className="feature-result-header"><div><span className="eyebrow">ANALYSE GÉOGRAPHIQUE</span><h2>Commandes dans le même secteur</h2></div>{isDemo && <span className="data-badge data-badge-demo"><i /> Données de démonstration</span>}</div>
      {nearbyClusters.map((cluster, index) => (
        <article className="feature-card nearby-cluster" key={`${cluster.center.lat}-${cluster.center.lng}-${index}`}>
          <div className="nearby-cluster-heading">
            <span className="promo-cluster-icon"><MapPin aria-hidden="true" /></span>
            <div><span className="eyebrow">GROUPE {index + 1} · {cluster.radiusMeters} M</span><h3>{cluster.customerCount} comptes · {cluster.orders.length} commandes</h3><p>Autour de {cluster.center.lat.toFixed(5)}, {cluster.center.lng.toFixed(5)}</p></div>
            <a href={`https://www.google.com/maps/search/?api=1&query=${cluster.center.lat},${cluster.center.lng}`} target="_blank" rel="noreferrer">Voir le point <MapPin aria-hidden="true" /></a>
          </div>
          <div className="nearby-order-list">{cluster.orders.map((order) => (
            <div className="nearby-order-row" key={order.orderNumber}>
              <div><strong>{order.orderNumber || "Numéro non renseigné"}</strong><small>{order.orderDate} · {order.store} · {order.status}</small></div>
              <span>{order.customerId ? `Client ${order.customerId}` : "Client non renseigné"}</span>
              <small>{(distanceKm(cluster.center, order.coordinates) * 1000).toFixed(0)} m</small>
            </div>
          ))}</div>
        </article>
      ))}
      {!isLoading && !nearbyClusters.length && <div className="feature-card empty-state"><MapPin /><strong>Aucun rapprochement GPS multi-comptes</strong><p>{data?.nearbyOrderCount ? `Aucune paire de comptes distincts dans un rayon de ${data.nearbyRadiusMeters} m.` : "Aucune coordonnée GPS exploitable dans les commandes Redash."}</p></div>}

      <div className="feature-result-header"><div><span className="eyebrow">SIGNAL EXPLICITE REDASH</span><h2>Commandes marquées « Fraudeur »</h2></div></div>
      {!isLoading && taggedOrders.length > 0 && taggedOrders.map((order) => (
        <article className="feature-card fraud-order-row" key={`${order.orderNumber}-${order.orderDate}`}>
          <span className="fraud-order-icon"><AlertTriangle aria-hidden="true" /></span>
          <div><span className="eyebrow">COMMANDE · {order.orderDate}</span><strong>{order.orderNumber || "Numéro non renseigné"}</strong><small>{order.customerId ? `Client ${order.customerId} · ` : ""}{order.store} · {order.status}</small></div>
        </article>
      ))}
      {!isLoading && !taggedOrders.length && <div className="feature-card empty-state"><BadgePercent /><strong>Aucun marqueur « Fraudeur » dans les résultats</strong><p>La source est chargée, mais aucune commande n’est explicitement marquée pour examen.</p></div>}
      {!isDemo && <p className="feature-footnote">Les rapprochements sont calculés à vol d’oiseau autour d’un point de référence (500 m), sans géocodage d’adresse. Les commandes annulées ou sans coordonnées sont exclues.</p>}
    </section>
  )
}
