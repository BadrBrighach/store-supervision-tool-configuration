"use client"

import { useState } from "react"
import useSWR from "swr"
import { APIProvider, AdvancedMarker, Map } from "@vis.gl/react-google-maps"
import { ArrowUpRight, Archive, MapPin, PackageSearch, Search } from "lucide-react"
import type { OpsOrder, OrderSearchResponse, RedashSearchOrder } from "@/lib/types"

const fetcher = async (url: string) => {
  const response = await fetch(url)
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error ?? "Recherche indisponible")
  return payload as OrderSearchResponse
}

function isRedashOrder(order: OpsOrder | RedashSearchOrder): order is RedashSearchOrder {
  return "orderDate" in order
}

function formatMoney(amount: number) {
  return amount.toLocaleString("fr-MA", { style: "currency", currency: "MAD" })
}

function formatDateTime(value: string) {
  if (!value) return "Non renseigné par Redash"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("fr-MA", { dateStyle: "medium", timeStyle: "short" })
}

function OrderLocationMap({ apiKey, coordinates, storeCoordinates }: {
  apiKey: string
  coordinates: { lat: number; lng: number }
  storeCoordinates: { lat: number; lng: number } | null
}) {
  return (
    <div className="order-location-map" aria-label="Carte des coordonnées Redash de la commande">
      <APIProvider apiKey={apiKey}>
        <Map center={coordinates} defaultZoom={13} mapId="DEMO_MAP_ID" gestureHandling="cooperative" clickableIcons={false}>
          <AdvancedMarker position={coordinates} title="Coordonnées de livraison Redash"><span className="map-client-marker" role="img" aria-label="Position de la commande"><MapPin aria-hidden="true" /></span></AdvancedMarker>
          {storeCoordinates && <AdvancedMarker position={storeCoordinates} title="Coordonnées du magasin Redash"><span className="map-store-marker" role="img" aria-label="Magasin"><MapPin aria-hidden="true" /></span></AdvancedMarker>}
        </Map>
      </APIProvider>
    </div>
  )
}

export function OrdersScreen({ mapsBrowserKey }: { mapsBrowserKey: string }) {
  const [input, setInput] = useState("")
  const [search, setSearch] = useState("")
  const [period, setPeriod] = useState<"recent" | "history">("recent")
  const { data, error, isLoading, mutate } = useSWR(search ? `/api/orders?q=${encodeURIComponent(search)}&period=${period}` : null, fetcher)
  const isDemo = data?.mode === "demo"

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = input.trim()
    if (query.length < 3) return
    if (query === search) void mutate()
    else setSearch(query)
  }

  return (
    <section className="feature-page" aria-labelledby="orders-title">
      <div className="feature-heading">
        <div><span className="eyebrow">SERVICE CLIENT · RECHERCHE</span><h1 id="orders-title">Recherche de commande</h1><p>Retrouvez une commande par numéro ou identifiant client.</p></div>
        <span className={isDemo ? "data-badge data-badge-demo" : "data-badge data-badge-muted"}><i /> {isDemo ? "Démonstration" : "Redash · données réelles"}</span>
      </div>
      <section className="feature-card order-search-card">
        <form className="order-search-form" onSubmit={submit}>
          <label className="sr-only" htmlFor="order-query">Numéro de commande, identifiant, nom ou téléphone du client</label>
          <Search aria-hidden="true" />
          <input id="order-query" value={input} onChange={(event) => setInput(event.target.value)} placeholder="N° de commande, ID, nom ou téléphone client" autoComplete="off" />
          <button className="feature-primary" type="submit" disabled={input.trim().length < 3 || isLoading}>{isLoading ? "Recherche…" : "Rechercher"}</button>
        </form>
        <div className="order-period-tabs" role="group" aria-label="Période des commandes à rechercher">
          <button type="button" className={period === "recent" ? "order-period-tab order-period-tab-active" : "order-period-tab"} aria-pressed={period === "recent"} onClick={() => setPeriod("recent")}>Commandes du jour</button>
          <button type="button" className={period === "history" ? "order-period-tab order-period-tab-active" : "order-period-tab"} aria-pressed={period === "history"} onClick={() => setPeriod("history")}><Archive aria-hidden="true" /> Anciennes commandes</button>
        </div>
        {isDemo && <div className="search-hints"><span>Exemple de démonstration</span><button type="button" onClick={() => { setInput("DEMO-2026-001"); setSearch("DEMO-2026-001") }}>DEMO-2026-001 <ArrowUpRight /></button></div>}
      </section>
      <div className="feature-result-header"><div><span className="eyebrow">RÉSULTATS</span><h2>{search ? `${data?.orders?.length ?? 0} commande${data?.orders?.length === 1 ? "" : "s"}` : "Saisissez un numéro de commande"}</h2></div>{isDemo && <span className="data-badge data-badge-demo"><i /> Données fictives</span>}</div>
      {error && <div className="feature-alert" role="alert">{error.message}</div>}
      {search && data?.orders?.length === 0 && <div className="feature-card empty-state"><PackageSearch /><strong>Aucune commande trouvée</strong><p>Vérifiez le numéro ou l’identifiant client saisi.</p></div>}
      {data?.orders?.map((order) => isRedashOrder(order) ? (
        <article className="feature-card order-card" key={order.orderNumber}>
          <div className="order-card-top"><div><span className="eyebrow">COMMANDE</span><h3>{order.orderNumber}</h3></div><span className="order-status"><i />{order.status}</span></div>
          <div className="order-details-grid order-redash-details">
            <div><small>CLIENT</small><strong>{order.details.customerName || (order.customerId ? `Client · ID ${order.customerId}` : "Client non renseigné")}</strong><span>{order.customerId ? `ID ${order.customerId}` : "Identifiant non renseigné"}</span><span>{order.details.customerPhone || "Téléphone non renseigné par Redash"}</span><span>{order.details.customerEmail || "E-mail non renseigné par Redash"}</span></div>
            <div><small>PRÉPARATEUR</small><strong>{order.details.pickerName || "Non renseigné par Redash"}</strong><span>{order.details.pickerStatus || "État non renseigné"}</span><span>Fin de préparation · {formatDateTime(order.details.preparationEndedAt)}</span></div>
            <div><small>LIVREUR</small><strong>{order.details.shopperName || "Non renseigné par Redash"}</strong><span>{order.details.shopperStatus || "État non renseigné"}</span><span>Assignation · {formatDateTime(order.details.assignedAt)}</span></div>
            <div><small>MAGASIN & CRÉNEAU</small><strong>{order.store}</strong><span>{order.deliveryDay || "Jour non renseigné"}{order.deliveryStart ? ` · ${order.deliveryStart.slice(0, 5)}${order.deliveryEnd ? `–${order.deliveryEnd.slice(0, 5)}` : ""}` : ""}</span><span>{order.deliveryType || "Type de livraison non renseigné"}</span></div>
            <div><small>DATE & TOTAL</small><strong>{formatMoney(order.totalPaid || order.initialAmount)}</strong><span>{new Intl.DateTimeFormat("fr-MA", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${order.orderDate}T12:00:00Z`))}</span><span>Montant initial : {formatMoney(order.initialAmount)}</span></div>
          </div>
          <details className="order-extra-details">
            <summary>Afficher tous les champs disponibles dans Redash</summary>
            <div className="order-extra-grid">
              <div><small>DATE DE CHARGEMENT</small><span>{formatDateTime(order.details.chargedAt)}</span></div>
              <div><small>DATE DE CLÔTURE</small><span>{formatDateTime(order.details.closedAt)}</span></div>
              <div><small>ASSIGNATION</small><span>{formatDateTime(order.details.assignedAt)}</span></div>
              <div><small>ACCEPTATION PRÉPARATION</small><span>{formatDateTime(order.details.prepAcceptedAt)}</span></div>
              <div><small>FIN DE PRÉPARATION</small><span>{formatDateTime(order.details.preparationEndedAt)}</span></div>
              <div><small>CHECKOUT TERMINÉ</small><span>{formatDateTime(order.details.checkoutCompletedAt)}</span></div>
              <div><small>ÉTAT DU PRÉPARATEUR</small><span>{order.details.pickerStatus || "Non renseigné par Redash"}</span></div>
              <div><small>ÉTAT DU LIVREUR</small><span>{order.details.shopperStatus || "Non renseigné par Redash"}</span></div>
              <div><small>ORGANISATION</small><span>{order.details.organization || "Non renseignée par Redash"}</span></div>
              <div><small>MARQUEUR FRAUDEUR</small><span>{order.details.fraudMarked || "Aucun marqueur fourni"}</span></div>
              <div className="order-extra-wide"><small>INSTRUCTIONS DE LIVRAISON</small><span>{order.details.deliveryInstructions || "Non renseignées par Redash"}</span></div>
              <div className="order-extra-wide"><small>MOTIF D’ANNULATION</small><span>{order.details.cancelReason || "Aucun motif fourni"}</span></div>
              <div className="order-extra-wide"><small>OFFRE 1ÈRE COMMANDE</small><span>Code promo absent de la source Redash</span></div>
            </div>
            {order.details.coordinates ? <>
              <div className="order-coordinate-row"><span><MapPin aria-hidden="true" /> Commande : {order.details.coordinates.lat.toFixed(6)}, {order.details.coordinates.lng.toFixed(6)}</span><a href={`https://www.google.com/maps/search/?api=1&query=${order.details.coordinates.lat},${order.details.coordinates.lng}`} target="_blank" rel="noreferrer">Ouvrir dans Maps <ArrowUpRight aria-hidden="true" /></a></div>
              {mapsBrowserKey && <OrderLocationMap apiKey={mapsBrowserKey} coordinates={order.details.coordinates} storeCoordinates={order.details.storeCoordinates} />}
            </> : <p className="order-location-missing">Aucune coordonnée client n’est fournie pour cette commande.</p>}
          </details>
        </article>
      ) : (
        <article className="feature-card order-card" key={order.orderNumber}>
          <div className="order-card-top"><div><span className="eyebrow">COMMANDE DE DÉMONSTRATION</span><h3>{order.orderNumber}</h3></div><span className="order-status"><i />{order.status}</span></div>
          <div className="order-details-grid"><div><small>CLIENT</small><strong>{order.customerName}</strong><span>ID {order.customerId}</span><span>{order.phone} · {order.email}</span></div><div><small>MAGASIN & CRÉNEAU</small><strong>{order.storeName}</strong><span>{order.storeCity} · {order.slot}</span><span>{order.deliveryAddress}</span></div><div><small>DATE & TOTAL</small><strong>{order.total.toLocaleString("fr-MA", { style: "currency", currency: order.currency })}</strong><span>{new Date(order.createdAt).toLocaleString("fr-MA", { dateStyle: "medium", timeStyle: "short" })}</span><span>Code promo : {order.promoCode ?? "Aucun"}</span></div></div>
          <div className="order-items-list"><strong>Articles de démonstration</strong>{order.items.map((item) => <span key={item.name}>{item.name} · {item.quantity} × {formatMoney(item.unitPrice)}</span>)}</div>
        </article>
      ))}
      {!search && <div className="feature-card empty-state"><PackageSearch /><strong>Recherche reliée aux commandes Redash</strong><p>Collez le numéro de commande ou l’identifiant client pour afficher les informations disponibles.</p></div>}
      <p className="feature-footnote">Les détails live affichent uniquement les champs présents dans Redash. Les coordonnées GPS sont disponibles, mais l’adresse complète, les coordonnées client, les articles et le code promo ne figurent pas dans cette source.</p>
    </section>
  )
}
