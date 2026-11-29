"use client"

import { useEffect, useRef } from "react"
import { MapPin, X } from "lucide-react"
import type { Store } from "@/lib/types"
import type { CapacityStore, DashboardOrder } from "@/lib/dashboard-analytics"
import { getSlotLoadPercent, getStatusLabel, isCancelledStatus } from "@/lib/dashboard-analytics"
import { normalizeStoreName } from "@/lib/ops-domain"

export function StoreDetailDrawer({ store, capacity, orders, onClose, onSelectOrder }: {
  store: Store | null
  capacity?: CapacityStore
  orders: DashboardOrder[]
  onClose: () => void
  onSelectOrder: (order: DashboardOrder) => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (store && !dialog.open) dialog.showModal()
    if (!store && dialog.open) dialog.close()
  }, [store])
  if (!store) return null

  const storeOrders = orders.filter((order) => normalizeStoreName(order.store) === normalizeStoreName(store.name))
  const cancelled = storeOrders.filter((order) => isCancelledStatus(order.status)).length
  const slots = capacity?.slots ?? store.slots
  const recentOrders = storeOrders.slice().sort((a, b) => b.orderTimestamp - a.orderTimestamp).slice(0, 5)
  const status = store.status === "open" ? "Ouvert" : store.status === "temp_closed" ? "Fermeture temporaire" : "Fermé"

  return (
    <dialog ref={dialogRef} className="ops-drawer" aria-labelledby="store-drawer-title" onCancel={(event) => { event.preventDefault(); onClose() }} onClick={(event) => { if (event.target === dialogRef.current) onClose() }}>
      <div className="ops-drawer-content">
        <div className="ops-drawer-heading"><div><span className="ops-eyebrow">FICHE MAGASIN</span><h2 id="store-drawer-title">{store.name}</h2><p><MapPin aria-hidden="true" />{store.city}</p></div><button className="ops-icon-button" type="button" onClick={onClose} aria-label="Fermer la fiche magasin"><X aria-hidden="true" /></button></div>
        <span className={`ops-status-pill ops-store-status-${store.status}`}>{status}</span>
        {store.reason && <p className="ops-store-reason">Motif communiqué : {store.reason}</p>}
        <div className="ops-store-summary"><article><small>COMMANDES</small><strong>{storeOrders.length}</strong></article><article><small>ANNULÉES</small><strong>{cancelled}</strong></article><article><small>TAUX D’ANNULATION</small><strong>{storeOrders.length ? Math.round(cancelled / storeOrders.length * 100) : 0} %</strong></article></div>
        <section className="ops-drawer-section"><div className="ops-section-title"><h3>Capacité par créneau</h3><span>{slots.length} créneaux</span></div>{slots.map((slot) => {
          const percent = getSlotLoadPercent(slot.reservations, slot.capacity)
          return <div className="ops-store-slot" key={slot.label}><div><strong>{slot.label}</strong><span>{slot.reservations} / {slot.capacity || "—"}</span></div><div className="ops-mini-track"><span className={percent !== null && percent >= 90 ? "is-high" : ""} style={{ width: `${percent ?? 0}%` }} /></div>{percent === null ? <small>Capacité non configurée</small> : <small>{percent} %</small>}</div>
        })}</section>
        <section className="ops-drawer-section"><div className="ops-section-title"><h3>Commandes récentes</h3><span>{recentOrders.length}</span></div>{recentOrders.length ? recentOrders.map((order) => <button className="ops-recent-order" type="button" key={order.orderNumber} onClick={() => onSelectOrder(order)}><span><strong>#{order.orderNumber}</strong><small>{getStatusLabel(order.status)} · {order.deliveryStart ? `${order.deliveryStart.slice(0, 5)}–${order.deliveryEnd.slice(0, 5)}` : "Sans créneau"}</small></span><b>{order.totalPaid.toLocaleString("fr-MA")} MAD</b></button>) : <p className="ops-empty-inline">Aucune commande pour cette date.</p>}</section>
      </div>
    </dialog>
  )
}
