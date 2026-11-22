"use client"

import { useState } from "react"
import useSWR from "swr"
import { ArrowUpRight, PackageSearch, Search } from "lucide-react"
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

export function OrdersScreen() {
  const [input, setInput] = useState("")
  const [search, setSearch] = useState("")
  const { data, error, isLoading, mutate } = useSWR(search ? `/api/orders?q=${encodeURIComponent(search)}` : null, fetcher)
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
          <label className="sr-only" htmlFor="order-query">Numéro de commande ou identifiant client</label>
          <Search aria-hidden="true" />
          <input id="order-query" value={input} onChange={(event) => setInput(event.target.value)} placeholder="N° de commande ou ID client" autoComplete="off" />
          <button className="feature-primary" type="submit" disabled={input.trim().length < 3 || isLoading}>{isLoading ? "Recherche…" : "Rechercher"}</button>
        </form>
        {isDemo && <div className="search-hints"><span>Exemple de démonstration</span><button type="button" onClick={() => { setInput("DEMO-2026-001"); setSearch("DEMO-2026-001") }}>DEMO-2026-001 <ArrowUpRight /></button></div>}
      </section>
      <div className="feature-result-header"><div><span className="eyebrow">RÉSULTATS</span><h2>{search ? `${data?.orders?.length ?? 0} commande${data?.orders?.length === 1 ? "" : "s"}` : "Saisissez un numéro de commande"}</h2></div>{isDemo && <span className="data-badge data-badge-demo"><i /> Données fictives</span>}</div>
      {error && <div className="feature-alert" role="alert">{error.message}</div>}
      {search && data?.orders?.length === 0 && <div className="feature-card empty-state"><PackageSearch /><strong>Aucune commande trouvée</strong><p>Vérifiez le numéro ou l’identifiant client saisi.</p></div>}
      {data?.orders?.map((order) => isRedashOrder(order) ? (
        <article className="feature-card order-card" key={order.orderNumber}>
          <div className="order-card-top"><div><span className="eyebrow">COMMANDE</span><h3>{order.orderNumber}</h3></div><span className="order-status"><i />{order.status}</span></div>
          <div className="order-details-grid order-redash-details">
            <div><small>CLIENT</small><strong>{order.customerId ? `ID ${order.customerId}` : "Identifiant non renseigné"}</strong><span>{order.productCount} article{order.productCount === 1 ? "" : "s"}</span></div>
            <div><small>MAGASIN & CRÉNEAU</small><strong>{order.store}</strong><span>{order.deliveryDay || "Jour non renseigné"}{order.deliveryStart ? ` · ${order.deliveryStart.slice(0, 5)}${order.deliveryEnd ? `–${order.deliveryEnd.slice(0, 5)}` : ""}` : ""}</span><span>{order.deliveryType || "Type de livraison non renseigné"}</span></div>
            <div><small>DATE & TOTAL</small><strong>{formatMoney(order.totalPaid || order.initialAmount)}</strong><span>{new Intl.DateTimeFormat("fr-MA", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${order.orderDate}T12:00:00Z`))}</span></div>
          </div>
        </article>
      ) : (
        <article className="feature-card order-card" key={order.orderNumber}>
          <div className="order-card-top"><div><span className="eyebrow">COMMANDE DE DÉMONSTRATION</span><h3>{order.orderNumber}</h3></div><span className="order-status"><i />{order.status}</span></div>
          <div className="order-details-grid"><div><small>CLIENT</small><strong>{order.customerName}</strong><span>ID {order.customerId}</span></div><div><small>MAGASIN & CRÉNEAU</small><strong>{order.storeName}</strong><span>{order.storeCity} · {order.slot}</span><span>{order.deliveryAddress}</span></div><div><small>DATE & TOTAL</small><strong>{order.total.toLocaleString("fr-MA", { style: "currency", currency: order.currency })}</strong><span>{new Date(order.createdAt).toLocaleString("fr-MA", { dateStyle: "medium", timeStyle: "short" })}</span></div></div>
        </article>
      ))}
      {!search && <div className="feature-card empty-state"><PackageSearch /><strong>Recherche reliée aux commandes Redash</strong><p>Collez le numéro de commande ou l’identifiant client pour afficher les informations disponibles.</p></div>}
      <p className="feature-footnote">Les résultats live affichent uniquement les champs présents dans la source Redash ; les coordonnées client ne sont pas exposées ici.</p>
    </section>
  )
}
