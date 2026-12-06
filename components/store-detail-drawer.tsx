"use client"

import { useEffect, useRef } from "react"
import { APIProvider, AdvancedMarker, Map as GoogleMap } from "@vis.gl/react-google-maps"
import { MapPin, X } from "lucide-react"
import { getStatusLabel, isCancelledStatus, type DashboardOrder } from "@/lib/dashboard-analytics"
import type { StorePerformance } from "@/lib/store-performance"

export function StoreDetailDrawer({ store, mapsBrowserKey, onClose, onSelectOrder }: { store: StorePerformance | null; mapsBrowserKey: string; onClose: () => void; onSelectOrder: (order: DashboardOrder) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (store && !dialog.open) dialog.showModal()
    if (!store && dialog.open) dialog.close()
  }, [store])
  if (!store) return null
  const recentOrders = store.orders.slice().sort((a, b) => b.orderTimestamp - a.orderTimestamp).slice(0, 8)
  const reasons = new Map<string, number>()
  for (const order of store.orders) if (isCancelledStatus(order.status) && order.cancelReason.trim()) reasons.set(order.cancelReason.trim(), (reasons.get(order.cancelReason.trim()) ?? 0) + 1)
  const maxSlot = Math.max(1, ...store.slots.map((slot) => slot.count))
  const status = store.status === "open" ? "Ouvert" : store.status === "temp_closed" ? "Fermé temporairement" : store.status === "closed" ? "Fermé" : "—"
  const money = (value: number | null) => value === null ? "—" : `${value.toLocaleString("fr-MA", { maximumFractionDigits: 2 })} MAD`
  return <dialog ref={dialogRef} className="ops-drawer" aria-labelledby="store-drawer-title" onCancel={(event) => { event.preventDefault(); onClose() }} onClick={(event) => { if (event.target === dialogRef.current) onClose() }}>
    <div className="ops-drawer-content">
      <div className="ops-drawer-heading"><div><span className="ops-eyebrow">FICHE MAGASIN</span><h2 id="store-drawer-title">{store.name || "—"}</h2><p><MapPin aria-hidden="true" />{store.city ?? "—"}</p></div><button className="ops-icon-button" type="button" onClick={onClose} aria-label="Fermer la fiche magasin"><X aria-hidden="true" /></button></div>
      <span className={`ops-status-pill ${store.status ? `ops-store-status-${store.status}` : "ops-missing"}`}>{status}</span>{store.reason && <p className="ops-store-reason">Motif communiqué : {store.reason}</p>}
      <div className="ops-store-summary"><article><small>COMMANDES</small><strong>{store.orders.length}</strong></article><article><small>ANNULÉES</small><strong>{store.cancelled}</strong></article><article><small>TAUX D’ANNULATION</small><strong>{Math.round(store.cancelled / store.orders.length * 100)} %</strong></article><article><small>CHIFFRE D’AFFAIRES</small><strong>{money(store.revenue)}</strong></article><article><small>PANIER MOYEN</small><strong>{money(store.basket)}</strong></article><article><small>PRÉPARATION / LIVRAISON</small><strong>{store.preparation === null ? "—" : `${Math.round(store.preparation)} min`} / {store.delivery === null ? "—" : `${Math.round(store.delivery)} min`}</strong></article></div>
      <section className="ops-drawer-section"><div className="ops-section-title"><h3>Commandes par créneau</h3></div>{store.slots.map((slot) => <div className="ops-store-slot" key={slot.label}><strong>{slot.label}</strong><div className="ops-mini-track"><span style={{ width: `${slot.count / maxSlot * 100}%` }} /></div><small>{slot.count}</small></div>)}</section>
      <section className="ops-drawer-section"><div className="ops-section-title"><h3>Motifs d’annulation</h3></div>{reasons.size ? [...reasons.entries()].sort((a, b) => b[1] - a[1]).map(([reason, count]) => <div className="ops-store-slot" key={reason}><strong>{reason}</strong><span /><small>{count}</small></div>) : <p className="ops-empty-inline">—</p>}</section>
      <section className="ops-drawer-section"><div className="ops-section-title"><h3>Dernières commandes</h3><span>{recentOrders.length}</span></div>{recentOrders.map((order) => <button className="ops-recent-order" type="button" key={order.orderNumber} onClick={() => onSelectOrder(order)}><span><strong>#{order.orderNumber}</strong><small>{getStatusLabel(order.status)} · {order.deliveryStart && order.deliveryEnd ? `${order.deliveryStart.slice(0, 5)}–${order.deliveryEnd.slice(0, 5)}` : "—"}</small></span><b>{order.totalPaidAvailable === false ? "—" : `${order.totalPaid.toLocaleString("fr-MA")} MAD`}</b></button>)}</section>
      {store.coordinates && <section className="ops-drawer-section"><div className="ops-section-title"><h3>Localisation</h3></div>{mapsBrowserKey ? <div className="ops-store-map"><APIProvider apiKey={mapsBrowserKey}><GoogleMap center={store.coordinates} defaultZoom={13} mapId="DEMO_MAP_ID" gestureHandling="cooperative" clickableIcons={false}><AdvancedMarker position={store.coordinates} title={store.name || "Magasin"} /></GoogleMap></APIProvider></div> : <p className="ops-empty-inline">Carte indisponible</p>}</section>}
    </div>
  </dialog>
}
