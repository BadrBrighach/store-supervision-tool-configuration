"use client"

import { useEffect, useRef } from "react"
import { X } from "lucide-react"
import type { DashboardOrder } from "@/lib/dashboard-analytics"
import { getStatusLabel } from "@/lib/dashboard-analytics"

function money(value: number) {
  return new Intl.NumberFormat("fr-MA", { style: "currency", currency: "MAD", maximumFractionDigits: 0 }).format(value)
}

export function OrderDetailDrawer({ order, onClose }: { order: DashboardOrder | null; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (order && !dialog.open) dialog.showModal()
    if (!order && dialog.open) dialog.close()
  }, [order])

  if (!order) return null

  const createdAt = new Date(order.orderTimestamp)
  const createdLabel = Number.isNaN(createdAt.getTime()) ? "Non renseignée" : new Intl.DateTimeFormat("fr-MA", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Casablanca" }).format(createdAt)
  const slot = order.deliveryStart ? `${order.deliveryStart.slice(0, 5)}${order.deliveryEnd ? `–${order.deliveryEnd.slice(0, 5)}` : ""}` : "Non renseigné"

  return (
    <dialog ref={dialogRef} className="ops-drawer" aria-labelledby="order-drawer-title" onCancel={(event) => { event.preventDefault(); onClose() }} onClick={(event) => { if (event.target === dialogRef.current) onClose() }}>
      <div className="ops-drawer-content">
        <div className="ops-drawer-heading"><div><span className="ops-eyebrow">DÉTAIL DE COMMANDE</span><h2 id="order-drawer-title">#{order.orderNumber || "—"}</h2></div><button className="ops-icon-button" type="button" onClick={onClose} aria-label="Fermer le détail de commande"><X aria-hidden="true" /></button></div>
        <span className={`ops-status-pill ops-status-${getStatusLabel(order.status).toLocaleLowerCase("fr").replaceAll(" ", "-")}`}>{getStatusLabel(order.status)}</span>
        <dl className="ops-detail-grid">
          <div><dt>Magasin</dt><dd>{order.store || "Non renseigné"}</dd></div>
          <div><dt>Identifiant client</dt><dd>{order.customerId || "Non renseigné par Redash"}</dd></div>
          <div><dt>Créneau de livraison</dt><dd>{slot}</dd></div>
          <div><dt>Date de commande</dt><dd>{createdLabel}</dd></div>
          <div><dt>Montant payé</dt><dd>{money(order.totalPaid)}</dd></div>
          <div><dt>Montant initial</dt><dd>{money(order.initialAmount)}</dd></div>
          <div><dt>Articles</dt><dd>{order.productCount} article{order.productCount === 1 ? "" : "s"}</dd></div>
          <div><dt>Type de livraison</dt><dd>{order.deliveryType || "Non renseigné par Redash"}</dd></div>
          <div><dt>Organisation</dt><dd>{order.organization || "Non renseignée par Redash"}</dd></div>
          {order.cancelReason && <div className="ops-detail-wide"><dt>Motif d’annulation</dt><dd>{order.cancelReason}</dd></div>}
        </dl>
        <div className="ops-data-note"><strong>Limite des données disponibles</strong><p>La source de cette vue ne fournit pas le nom, le téléphone, l’adresse complète, le code promo ni le détail des articles. Seul le nombre d’articles est disponible.</p></div>
      </div>
    </dialog>
  )
}
