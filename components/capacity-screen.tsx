"use client"

import { useState } from "react"
import useSWR from "swr"
import { AlertTriangle, CalendarDays, Check, Clock3, RefreshCw } from "lucide-react"

type CapacitySlot = { label: string; capacity: number; reservations: number }
type CapacityStore = { id: string; name: string; city: string; slots: CapacitySlot[] }
type CapacityResponse = { stores: CapacityStore[]; selectedDate: string | null; availableDates: string[]; usageAvailable: boolean }

const fetcher = async (url: string): Promise<CapacityResponse> => {
  const response = await fetch(url)
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error ?? "Impossible de charger les capacités.")
  return payload
}

function formatCapacityDate(value: string): string {
  return new Intl.DateTimeFormat("fr-MA", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${value}T12:00:00Z`))
}

export function CapacityScreen() {
  const [selectedDate, setSelectedDate] = useState("")
  const { data, error, isLoading, mutate } = useSWR(selectedDate ? `/api/capacity?date=${encodeURIComponent(selectedDate)}` : "/api/capacity", fetcher)

  return (
    <section className="feature-page" aria-labelledby="capacity-title">
      <div className="feature-heading">
        <div><span className="eyebrow">PILOTAGE DES MAGASINS</span><h1 id="capacity-title">Capacité magasin</h1><p>Comparez les commandes prévues et les limites enregistrées pour chaque magasin.</p></div>
        <button className="feature-secondary" type="button" onClick={() => void mutate()} disabled={isLoading}><RefreshCw /> Actualiser</button>
      </div>
      <div className="capacity-date-toolbar">
        <label className="capacity-store-select capacity-date-select"><span className="sr-only">Choisir la date de livraison</span><CalendarDays aria-hidden="true" /><select aria-label="Choisir la date de livraison" value={selectedDate || data?.selectedDate || ""} onChange={(event) => setSelectedDate(event.target.value)} disabled={!data?.availableDates.length}>{data?.availableDates.map((date) => <option key={date} value={date}>{formatCapacityDate(date)}</option>)}</select></label>
      </div>
      {error && <div className="feature-alert" role="alert">{error.message}</div>}
      {isLoading && !data && <div className="feature-card empty-state" role="status">Chargement des capacités…</div>}
      {data && <>
        <div className="capacity-source-note" role="note">Les commandes sont regroupées par date de livraison. Redash ne fournit pas les limites maximales : une limite affichée comme configurée vient d’un réglage enregistré, et « — » signifie qu’aucune limite n’est disponible.</div>
        {!data.usageAvailable && <p className="feature-message" role="status">Le nombre de commandes n’est pas disponible depuis Redash.</p>}
        <div className="capacity-store-list">
          {data.stores.map((store) => {
            const totalCapacity = store.slots.reduce((total, slot) => total + slot.capacity, 0)
            const totalReservations = store.slots.reduce((total, slot) => total + slot.reservations, 0)
            return <section className="feature-card capacity-panel" key={store.id} aria-label={`Capacité et commandes de ${store.name}`}>
              <div className="capacity-panel-heading">
                <div><span className="eyebrow">{store.city}</span><h2>{store.name}</h2><p>{totalReservations.toLocaleString("fr-FR")} commandes prévues · {totalCapacity > 0 ? `${totalCapacity.toLocaleString("fr-FR")} places enregistrées` : "capacité maximale non renseignée"}</p></div>
                <span className="capacity-store-date">{data.selectedDate ? formatCapacityDate(data.selectedDate) : "Date indisponible"}</span>
              </div>
              <div className="capacity-slot-list">
                {store.slots.map((slot) => {
                  const hasCapacity = slot.capacity > 0
                  const percent = hasCapacity ? Math.round(slot.reservations / slot.capacity * 100) : null
                  const status = percent === null
                    ? { label: "Limite inconnue", tone: "capacity-status-unknown", icon: <Clock3 aria-hidden="true" /> }
                    : slot.reservations >= slot.capacity
                      ? { label: "Créneau plein", tone: "capacity-status-full", icon: <AlertTriangle aria-hidden="true" /> }
                      : percent >= 80
                        ? { label: "Presque plein", tone: "capacity-status-near", icon: <AlertTriangle aria-hidden="true" /> }
                        : { label: "Disponible", tone: "capacity-status-open", icon: <Check aria-hidden="true" /> }
                  return <div className="capacity-slot-row" key={slot.label}>
                    <div className="capacity-slot-name"><Clock3 aria-hidden="true" /><strong>{slot.label}</strong><small>{slot.reservations.toLocaleString("fr-FR")} commande{slot.reservations === 1 ? "" : "s"}</small></div>
                    <div className={`capacity-meter ${status.tone}`} role="img" aria-label={`${slot.label}: ${slot.reservations} commandes${hasCapacity ? ` sur ${slot.capacity} places configurées` : ", capacité maximale inconnue"}`}><span style={{ width: `${percent === null ? 0 : Math.min(100, percent)}%` }} /><b>{slot.reservations.toLocaleString("fr-FR")} / {hasCapacity ? slot.capacity.toLocaleString("fr-FR") : "—"}</b></div>
                    <span className={`capacity-percent ${status.tone}`}>{status.icon}{status.label}</span>
                  </div>
                })}
              </div>
              <div className="capacity-panel-footer"><span>Limites affichées : valeurs enregistrées, non fournies par Redash.</span><span>{data.selectedDate ? `Livraison prévue le ${formatCapacityDate(data.selectedDate)}` : "Date de livraison indisponible"}</span></div>
            </section>
          })}
          {!data.stores.length && <div className="feature-card empty-state"><strong>Aucun magasin disponible</strong></div>}
        </div>
      </>}
    </section>
  )
}
