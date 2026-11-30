"use client"

import { useState } from "react"
import useSWR from "swr"
import { AlertTriangle, CalendarDays, Check, Clock3, RefreshCw, Save, Store as StoreIcon, XCircle } from "lucide-react"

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
  const [selectedStoreId, setSelectedStoreId] = useState("")
  const [capacityDrafts, setCapacityDrafts] = useState<Record<string, string>>({})
  const [capacitySaveState, setCapacitySaveState] = useState<"idle" | "saving" | "saved" | "error">("idle")
  const selectedStore = data?.stores.find((store) => store.id === selectedStoreId) ?? data?.stores[0]
  const totalCapacity = selectedStore?.slots.reduce((total, slot) => total + slot.capacity, 0) ?? 0
  const totalReservations = selectedStore?.slots.reduce((total, slot) => total + slot.reservations, 0) ?? 0

  async function saveCapacities() {
    if (!selectedStore) return
    setCapacitySaveState("saving")
    try {
      const response = await fetch("/api/capacity", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: selectedStore.id,
          slots: selectedStore.slots.map((slot) => ({
            label: slot.label,
            capacity: Math.max(0, Math.min(10000, Math.trunc(Number(capacityDrafts[`${selectedStore.id}:${slot.label}`] ?? slot.capacity) || 0))),
          })),
        }),
      })
      if (!response.ok) throw new Error("Save failed")
      await mutate()
      setCapacitySaveState("saved")
    } catch {
      setCapacitySaveState("error")
    }
  }

  return (
    <section className="feature-page" aria-labelledby="capacity-title">
      <div className="feature-heading">
        <div><span className="eyebrow">PILOTAGE DES MAGASINS</span><h1 id="capacity-title">Capacité magasin</h1><p>Suivez le nombre de commandes par créneau et repérez ceux qui sont presque pleins ou complets.</p></div>
        <button className="feature-secondary" type="button" onClick={() => void mutate()} disabled={isLoading}><RefreshCw /> Actualiser</button>
      </div>
      {error && <div className="feature-alert" role="alert">{error.message}</div>}
      {isLoading && !data && <div className="feature-card empty-state" role="status">Chargement des capacités…</div>}
      {selectedStore && <>
        <div className="capacity-overview-grid">
          <article className="feature-card capacity-overview-card"><span className="feature-icon feature-icon-green"><StoreIcon /></span><small>MAGASIN SÉLECTIONNÉ</small><strong>{selectedStore.name}</strong><span>{selectedStore.city}</span></article>
          <article className="feature-card capacity-overview-card"><span className="feature-icon feature-icon-blue"><Clock3 /></span><small>CAPACITÉ TOTALE</small><strong>{totalCapacity.toLocaleString("fr-FR")}</strong><span>Places configurées · tous les créneaux</span></article>
          <article className="feature-card capacity-overview-card"><span className="feature-icon feature-icon-amber"><Check /></span><small>COMMANDES À LIVRER</small><strong>{totalReservations.toLocaleString("fr-FR")}</strong><span>{data?.selectedDate ? formatCapacityDate(data.selectedDate) : data?.usageAvailable ? "Aucune commande" : "Usage Redash indisponible"}</span></article>
        </div>
        <section className="feature-card capacity-panel">
          <div className="capacity-panel-heading">
            <div><span className="eyebrow">SUIVI DES CRÉNEAUX</span><h2>{selectedStore.name}</h2><p>Commandes regroupées par jour prévu de livraison et par créneau.</p></div>
            <div className="capacity-panel-controls">
              <label className="capacity-store-select"><span className="sr-only">Choisir un magasin</span><StoreIcon aria-hidden="true" /><select value={selectedStore.id} onChange={(event) => setSelectedStoreId(event.target.value)}>{data?.stores.map((store) => <option key={store.id} value={store.id}>{store.name} · {store.city}</option>)}</select></label>
              <label className="capacity-store-select capacity-date-select"><span className="sr-only">Choisir la date de livraison</span><CalendarDays aria-hidden="true" /><select aria-label="Choisir la date de livraison" value={selectedDate || data?.selectedDate || ""} onChange={(event) => setSelectedDate(event.target.value)} disabled={!data?.availableDates.length}>{data?.availableDates.map((date) => <option key={date} value={date}>{formatCapacityDate(date)}</option>)}</select></label>
            </div>
          </div>
          <div className="capacity-slot-list">
            {selectedStore.slots.map((slot) => {
              const percent = slot.capacity > 0 ? Math.round(slot.reservations / slot.capacity * 100) : null
              const status = percent === null
                ? { label: "Limite à configurer", tone: "capacity-status-unknown", icon: <Clock3 aria-hidden="true" /> }
                : slot.reservations >= slot.capacity
                  ? { label: "Créneau plein", tone: "capacity-status-full", icon: <XCircle aria-hidden="true" /> }
                  : percent >= 80
                    ? { label: "Presque plein", tone: "capacity-status-near", icon: <AlertTriangle aria-hidden="true" /> }
                    : { label: "Disponible", tone: "capacity-status-open", icon: <Check aria-hidden="true" /> }
              const fillPercent = percent === null ? 0 : Math.min(100, percent)
              const draftKey = `${selectedStore.id}:${slot.label}`
              const draftValue = capacityDrafts[draftKey] ?? (slot.capacity > 0 ? String(slot.capacity) : "")
              return <div className="capacity-slot-row" key={slot.label}>
                <div className="capacity-slot-name"><Clock3 aria-hidden="true" /><strong>{slot.label}</strong><small>{slot.reservations.toLocaleString("fr-FR")} commande{slot.reservations === 1 ? "" : "s"}</small></div>
                <div className={`capacity-meter ${status.tone}`} role="img" aria-label={`${slot.label}: ${slot.reservations} commandes sur ${slot.capacity > 0 ? `${slot.capacity} places` : "capacité non configurée"}`}><span style={{ width: `${fillPercent}%` }} /><b>{slot.reservations.toLocaleString("fr-FR")} / {slot.capacity > 0 ? slot.capacity.toLocaleString("fr-FR") : "—"}</b></div>
                <span className={`capacity-percent ${status.tone}`}>{status.icon}{status.label}</span>
                <label className="capacity-slot-limit"><span>Capacité max</span><input aria-label={`Capacité maximale pour ${slot.label}`} inputMode="numeric" type="number" min="0" max="10000" step="1" value={draftValue} placeholder="À définir" onChange={(event) => { setCapacitySaveState("idle"); setCapacityDrafts((current) => ({ ...current, [draftKey]: event.target.value })) }} /></label>
              </div>
            })}
          </div>
          {!data?.usageAvailable && <p className="feature-message" role="status">Le nombre de commandes du jour n’est pas disponible depuis Redash.</p>}
          <div className="capacity-save-row">
            <p>Valeur initiale : 13 commandes par créneau. Ajustez-la selon la capacité réelle du magasin ; vos modifications seront enregistrées.</p>
            <button className="feature-primary" type="button" onClick={() => void saveCapacities()} disabled={capacitySaveState === "saving" || isLoading}><Save aria-hidden="true" />{capacitySaveState === "saving" ? "Enregistrement…" : "Enregistrer les capacités"}</button>
          </div>
          {capacitySaveState === "saved" && <p className="save-confirmation" role="status"><Check aria-hidden="true" /> Capacités enregistrées.</p>}
          {capacitySaveState === "error" && <div className="feature-alert" role="alert">Enregistrement impossible. Réessayez.</div>}
          <div className="capacity-panel-footer"><span>{data?.selectedDate ? `Livraison prévue le ${formatCapacityDate(data.selectedDate)} · commandes actives` : "Date de livraison indisponible"}</span><span>Presque plein à partir de 80 % · capacité maximale définie manuellement</span></div>
        </section>
      </>}
    </section>
  )
}
