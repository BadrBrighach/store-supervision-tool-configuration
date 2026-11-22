"use client"

import { useState } from "react"
import useSWR from "swr"
import { Check, Clock3, RefreshCw, Save, Store as StoreIcon } from "lucide-react"

 type CapacitySlot = { label: string; capacity: number; reservations: number }
type CapacityStore = { id: string; name: string; city: string; slots: CapacitySlot[] }
type CapacityResponse = { stores: CapacityStore[]; selectedDate: string | null; usageAvailable: boolean }

const fetcher = async (url: string): Promise<CapacityResponse> => {
  const response = await fetch(url)
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error ?? "Impossible de charger les capacités.")
  return payload
}

export function CapacityScreen() {
  const { data, error, isLoading, mutate } = useSWR("/api/capacity", fetcher)
  const [selectedStoreId, setSelectedStoreId] = useState("")
  const [drafts, setDrafts] = useState<Record<string, Record<string, number>>>({})
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")
  const selectedStore = data?.stores.find((store) => store.id === selectedStoreId) ?? data?.stores[0]
  const storeDraft = selectedStore ? drafts[selectedStore.id] ?? {} : {}
  const totalCapacity = selectedStore?.slots.reduce((total, slot) => total + (storeDraft[slot.label] ?? slot.capacity), 0) ?? 0
  const totalReservations = selectedStore?.slots.reduce((total, slot) => total + slot.reservations, 0) ?? 0

  function updateCapacity(storeId: string, label: string, value: number) {
    setDrafts((current) => ({ ...current, [storeId]: { ...current[storeId], [label]: value } }))
    setMessage("")
  }

  async function saveCapacities() {
    if (!selectedStore) return
    setSaving(true)
    setMessage("")
    try {
      const response = await fetch("/api/capacity", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: selectedStore.id,
          slots: selectedStore.slots.map((slot) => ({ label: slot.label, capacity: storeDraft[slot.label] ?? slot.capacity })),
        }),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error ?? "Enregistrement impossible.")
      await mutate()
      setDrafts((current) => { const next = { ...current }; delete next[selectedStore.id]; return next })
      setMessage("Capacités enregistrées pour ce magasin.")
    } catch (saveError) {
      setMessage(saveError instanceof Error ? saveError.message : "Enregistrement impossible.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="feature-page" aria-labelledby="capacity-title">
      <div className="feature-heading">
        <div><span className="eyebrow">PILOTAGE DES MAGASINS</span><h1 id="capacity-title">Capacité magasin</h1><p>Définissez la capacité de chaque créneau et comparez-la aux commandes du jour.</p></div>
        <button className="feature-secondary" type="button" onClick={() => void mutate()} disabled={isLoading}><RefreshCw /> Actualiser</button>
      </div>
      {error && <div className="feature-alert" role="alert">{error.message}</div>}
      {isLoading && !data && <div className="feature-card empty-state" role="status">Chargement des capacités…</div>}
      {selectedStore && <>
        <div className="capacity-overview-grid">
          <article className="feature-card capacity-overview-card"><span className="feature-icon feature-icon-green"><StoreIcon /></span><small>MAGASIN SÉLECTIONNÉ</small><strong>{selectedStore.name}</strong><span>{selectedStore.city}</span></article>
          <article className="feature-card capacity-overview-card"><span className="feature-icon feature-icon-blue"><Clock3 /></span><small>CAPACITÉ JOURNALIÈRE</small><strong>{totalCapacity.toLocaleString("fr-FR")}</strong><span>Places configurées · tous les créneaux</span></article>
          <article className="feature-card capacity-overview-card"><span className="feature-icon feature-icon-amber"><Check /></span><small>COMMANDES DU JOUR</small><strong>{totalReservations.toLocaleString("fr-FR")}</strong><span>{data?.selectedDate ?? (data?.usageAvailable ? "Aucune commande" : "Usage Redash indisponible")}</span></article>
        </div>
        <section className="feature-card capacity-panel">
          <div className="capacity-panel-heading">
            <div><span className="eyebrow">CONFIGURATION DES CRÉNEAUX</span><h2>{selectedStore.name}</h2><p>Les commandes Redash sont comptées séparément de la capacité que vous configurez.</p></div>
            <label className="capacity-store-select"><span className="sr-only">Choisir un magasin</span><StoreIcon aria-hidden="true" /><select value={selectedStore.id} onChange={(event) => { setSelectedStoreId(event.target.value); setMessage("") }}>{data?.stores.map((store) => <option key={store.id} value={store.id}>{store.name} · {store.city}</option>)}</select></label>
          </div>
          <div className="capacity-slot-list">
            {selectedStore.slots.map((slot) => {
              const capacity = storeDraft[slot.label] ?? slot.capacity
              const percent = capacity ? Math.min(100, Math.round(slot.reservations / capacity * 100)) : 0
              return <div className="capacity-slot-row" key={slot.label}>
                <div className="capacity-slot-name"><Clock3 aria-hidden="true" /><strong>{slot.label}</strong><small>{slot.reservations} réservée{slot.reservations === 1 ? "" : "s"}</small></div>
                <div className="capacity-meter" role="img" aria-label={`${slot.label}: ${slot.reservations} réservations sur ${capacity} places`}><span style={{ width: `${percent}%` }} /></div>
                <div className="capacity-slot-input"><label htmlFor={`capacity-${slot.label}`}>Places max.</label><input id={`capacity-${slot.label}`} type="number" min="0" max="10000" step="1" value={capacity} onChange={(event) => updateCapacity(selectedStore.id, slot.label, Math.max(0, Math.min(10000, Number(event.target.value))))} inputMode="numeric" /></div>
                <span className={`capacity-percent ${capacity > 0 && percent >= 90 ? "capacity-percent-high" : ""}`}>{capacity ? `${percent}%` : "À configurer"}</span>
              </div>
            })}
          </div>
          {!data?.usageAvailable && <p className="feature-message" role="status">Les capacités peuvent être configurées, mais la consommation du jour n’est pas disponible depuis Redash.</p>}
          {message && <p className="feature-message" role="status">{message}</p>}
          <div className="capacity-panel-footer"><span>{data?.selectedDate ? `Réservations mesurées le ${data.selectedDate}` : "Réservations mesurées depuis Redash"}</span><button className="feature-primary" type="button" onClick={() => void saveCapacities()} disabled={saving || !data}><Save />{saving ? "Enregistrement…" : "Enregistrer les capacités"}</button></div>
        </section>
      </>}
    </section>
  )
}
