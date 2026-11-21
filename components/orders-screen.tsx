"use client"

import { useState } from "react"
import useSWR from "swr"
import { ArrowUpRight, PackageSearch, Search } from "lucide-react"
import type { OrderSearchResponse } from "@/lib/types"

const fetcher = async (url: string) => {
  const response = await fetch(url)
  if (!response.ok) throw new Error("Recherche indisponible")
  return response.json() as Promise<OrderSearchResponse>
}

export function OrdersScreen() {
  const [input, setInput] = useState("")
  const [search, setSearch] = useState("")
  const { data, error, isLoading } = useSWR(search ? `/api/orders?q=${encodeURIComponent(search)}` : null, fetcher)
  const isDemo = data?.mode === "demo"

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (input.trim().length < 3) return
    setSearch(input.trim())
  }

  return (
    <section className="feature-page" aria-labelledby="orders-title">
      <div className="feature-heading">
        <div><span className="eyebrow">SERVICE CLIENT · RECHERCHE</span><h1 id="orders-title">Recherche de commande</h1><p>Retrouvez une commande par numéro, e-mail ou téléphone.</p></div>
        <span className="data-badge data-badge-demo"><i /> Démonstration</span>
      </div>
      <section className="feature-card order-search-card">
        <form className="order-search-form" onSubmit={submit}>
          <label className="sr-only" htmlFor="order-query">Numéro de commande, e-mail ou téléphone</label>
          <Search aria-hidden="true" />
          <input id="order-query" value={input} onChange={(event) => setInput(event.target.value)} placeholder="N° de commande, e-mail ou téléphone" autoComplete="off" />
          <button className="feature-primary" type="submit" disabled={input.trim().length < 3 || isLoading}>{isLoading ? "Recherche…" : "Rechercher"}</button>
        </form>
        <div className="search-hints"><span>Exemple de démonstration</span><button type="button" onClick={() => { setInput("DEMO-2026-001"); setSearch("DEMO-2026-001") }}>DEMO-2026-001 <ArrowUpRight /></button></div>
      </section>
      <div className="feature-result-header"><div><span className="eyebrow">RÉSULTATS</span><h2>{search ? `${data?.orders?.length ?? 0} commande${data?.orders?.length === 1 ? "" : "s"}` : "Vos commandes apparaîtront ici"}</h2></div>{isDemo && <span className="data-badge data-badge-demo"><i /> Données fictives</span>}</div>
      {error && <div className="feature-alert" role="alert">{error.message}</div>}
      {search && data?.orders?.length === 0 && <div className="feature-card empty-state"><PackageSearch /><strong>Aucune commande trouvée</strong><p>Vérifiez le numéro, l’adresse e-mail ou le téléphone saisi.</p></div>}
      {data?.orders?.map((order) => (
        <article className="feature-card order-card" key={order.orderNumber}>
          <div className="order-card-top"><div><span className="eyebrow">COMMANDE</span><h3>{order.orderNumber}</h3></div><span className="order-status"><i />{order.status}</span></div>
          <div className="order-details-grid">
            <div><small>CLIENT</small><strong>{order.customerName}</strong><span>ID {order.customerId}</span><span>{order.email}</span><span>{order.phone}</span><span>{order.deliveryAddress}</span></div>
            <div><small>MAGASIN & CRÉNEAU</small><strong>{order.storeName}</strong><span>{order.storeCity} · {order.slot}</span><span>Livraison : {order.deliveryAddress}</span></div>
            <div><small>DATE & TOTAL</small><strong>{order.total.toLocaleString("fr-MA", { style: "currency", currency: order.currency })}</strong><span>{new Date(order.createdAt).toLocaleString("fr-MA", { dateStyle: "medium", timeStyle: "short" })}</span><span>{order.promoCode ?? "Sans code promo"}</span><span>{order.items.map((item) => `${item.quantity} × ${item.name}`).join(" · ")}</span></div>
          </div>
        </article>
      ))}
      {!search && <div className="feature-card empty-state"><PackageSearch /><strong>Une recherche ciblée, sans exposer les données en trop</strong><p>Les résultats réels nécessitent le schéma et les routes de l’API commandes du backoffice.</p></div>}
      <p className="feature-footnote">Le jeu affiché en démonstration est synthétique. Aucun résultat de démonstration ne représente une vraie commande.</p>
    </section>
  )
}
