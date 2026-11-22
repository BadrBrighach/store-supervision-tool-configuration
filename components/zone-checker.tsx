"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import useSWRMutation from "swr/mutation"
import { APIProvider, AdvancedMarker, Circle, Map, useMapsLibrary } from "@vis.gl/react-google-maps"
import { Crosshair, MapPin, Search } from "lucide-react"
import { DEFAULT_ZONE_RADIUS_KM } from "@/lib/constants"
import { parseCoordinates } from "@/lib/ops-domain"
import type { Coordinates, Store, ZoneCheckResponse, ZoneCoverageResult } from "@/lib/types"

const defaultCenter: Coordinates = { lat: 33.5731, lng: -7.5898 }

type PlaceSelectEvent = Event & {
  placePrediction?: {
    toPlace: () => {
      fetchFields: (options: { fields: string[] }) => Promise<void>
      formattedAddress?: string | null
      location?: { lat: () => number; lng: () => number } | null
    }
  }
}

function PlaceSearch({ onSelect }: { onSelect: (coordinates: Coordinates, address: string) => void }) {
  const places = useMapsLibrary("places")
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!places || !hostRef.current) return
    const autocomplete = new places.PlaceAutocompleteElement({ includedRegionCodes: ["ma"] })
    autocomplete.placeholder = "Saisir une adresse au Maroc"
    autocomplete.includedRegionCodes = ["ma"]
    const handleSelect = async (event: Event) => {
      const prediction = (event as PlaceSelectEvent).placePrediction
      if (!prediction) return
      const place = prediction.toPlace()
      await place.fetchFields({ fields: ["formattedAddress", "location"] })
      if (!place.location) return
      onSelect({ lat: place.location.lat(), lng: place.location.lng() }, place.formattedAddress ?? "Adresse sélectionnée")
    }
    autocomplete.addEventListener("gmp-select", handleSelect)
    hostRef.current.replaceChildren(autocomplete)
    return () => {
      autocomplete.removeEventListener("gmp-select", handleSelect)
      autocomplete.remove()
    }
  }, [places, onSelect])

  return <div className="places-host" ref={hostRef} aria-label="Rechercher une adresse" />
}

function ZoneMap({
  apiKey,
  location,
  stores,
  results,
  onSelect,
}: {
  apiKey: string
  location: Coordinates | null
  stores: Store[]
  results: ZoneCoverageResult[]
  onSelect: (coordinates: Coordinates, address?: string) => void
}) {
  const center = location ?? defaultCenter

  return (
    <APIProvider apiKey={apiKey}>
      <div className="zone-map-frame">
        <div className="zone-map-search"><PlaceSearch onSelect={onSelect} /></div>
        <Map
          center={center}
          defaultZoom={11}
          mapId="DEMO_MAP_ID"
          gestureHandling="greedy"
          clickableIcons={false}
          onClick={(event) => {
            const position = event.detail.latLng
            if (position) onSelect({ lat: position.lat, lng: position.lng }, "Point choisi sur la carte")
          }}
        >
          {location && <AdvancedMarker position={location} title="Localisation du client">
            <span className="map-client-marker" role="img" aria-label="Localisation du client">🧍</span>
          </AdvancedMarker>}
          {stores.filter((store) => store.coordinates).map((store) => {
            const result = results.find((candidate) => candidate.store.id === store.id)
            const tone = store.status !== "open" ? "closed" : result?.withinZone ? "covered" : "outside"
            return <AdvancedMarker key={store.id} position={store.coordinates!} title={`${store.name} · ${store.city}`}>
              <span className={`map-store-marker map-store-marker-${tone}`} role="img" aria-label={`${store.name} · magasin Carrefour`}>🏬</span>
            </AdvancedMarker>
          })}
          {stores.filter((store) => store.status === "open" && store.coordinates).map((store) => {
            const result = results.find((candidate) => candidate.store.id === store.id)
            const zoneColor = result?.withinZone ? "#5e9d72" : "#8b9a90"
            return <Circle key={`zone-${store.id}`} center={store.coordinates!} radius={DEFAULT_ZONE_RADIUS_KM * 1000} options={{ fillColor: zoneColor, fillOpacity: result?.withinZone ? 0.14 : 0.06, strokeColor: zoneColor, strokeOpacity: result?.withinZone ? 0.65 : 0.3, strokeWeight: result?.withinZone ? 2 : 1 }} />
          })}
        </Map>
      </div>
    </APIProvider>
  )
}

export function ZoneChecker({ mapsBrowserKey, demoMode = false }: { mapsBrowserKey: string; demoMode?: boolean }) {
  const [input, setInput] = useState("")
  const [addressQuery, setAddressQuery] = useState("")
  const [address, setAddress] = useState("")
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null)
  const [message, setMessage] = useState("")
  const { data, error, isMutating, trigger } = useSWRMutation("/api/zone-check", async (url, { arg }: { arg: { customer: Coordinates } }) => {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(arg) })
    const payload = await response.json()
    if (!response.ok) throw new Error(payload.error ?? "La vérification a échoué.")
    return payload as ZoneCheckResponse
  })

  const checkLocation = useCallback(async (next: Coordinates, label = "") => {
    setCoordinates(next)
    setInput(`${next.lat.toFixed(6)}, ${next.lng.toFixed(6)}`)
    setAddress(label)
    setMessage("Calcul des distances directes entre les points…")
    try {
      const result = await trigger({ customer: next })
      setMessage(result.status === "unavailable"
        ? result.reason ?? "Les données de couverture ne sont pas disponibles."
        : result.coveredStores
          ? `${result.coveredStores} magasin${result.coveredStores === 1 ? "" : "s"} ouvert${result.coveredStores === 1 ? "" : "s"} à moins de ${DEFAULT_ZONE_RADIUS_KM} km.`
          : `Aucun magasin ouvert dans le rayon direct de ${DEFAULT_ZONE_RADIUS_KM} km.`)
    } catch (checkError) {
      setMessage(checkError instanceof Error ? checkError.message : "La vérification a échoué.")
    }
  }, [trigger])

  async function useCoordinates(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = parseCoordinates(input)
    if (parsed) {
      void checkLocation(parsed)
      return
    }

    let shortMapsLink: URL
    try {
      shortMapsLink = new URL(input.trim())
    } catch {
      setMessage("Saisissez des coordonnées valides, un lien Google Maps ou un lien maps.app.goo.gl.")
      return
    }
    if (shortMapsLink.protocol !== "https:" || !["maps.app.goo.gl", "goo.gl"].includes(shortMapsLink.hostname) || (shortMapsLink.hostname === "goo.gl" && !shortMapsLink.pathname.startsWith("/maps"))) {
      setMessage("Collez un lien Google Maps complet ou un lien maps.app.goo.gl.")
      return
    }

    setMessage("Lecture du lien Google Maps…")
    try {
      const response = await fetch("/api/maps/resolve-link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: shortMapsLink.toString() }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? "Impossible de lire ce lien Google Maps.")
      await checkLocation(result.coordinates as Coordinates, result.address as string)
    } catch (linkError) {
      setMessage(linkError instanceof Error ? linkError.message : "Impossible de lire ce lien Google Maps.")
    }
  }

  async function geocode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      const response = await fetch("/api/maps/geocode", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address: addressQuery }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? "Adresse introuvable.")
      await checkLocation(result.coordinates as Coordinates, result.address as string)
    } catch (geocodeError) {
      setMessage(geocodeError instanceof Error ? geocodeError.message : "Le géocodage a échoué.")
    }
  }

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      setMessage("La géolocalisation n’est pas disponible sur cet appareil.")
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => void checkLocation({ lat: position.coords.latitude, lng: position.coords.longitude }, "Position actuelle"),
      () => setMessage("Autorisez la géolocalisation dans votre navigateur ou saisissez une adresse."),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const stores = data?.stores ?? []
  const results = data?.results ?? []
  const localStoreDirectory = data?.mode === "demo"
  const handleMapSelect = useCallback((point: Coordinates, label?: string) => {
    void checkLocation(point, label)
  }, [checkLocation])

  return (
    <section className="feature-page" aria-labelledby="zones-title">
      <div className="feature-heading">
        <div><span className="eyebrow">COUVERTURE DE LIVRAISON</span><h1 id="zones-title">Vérifier une zone client</h1><p>Chaque magasin possède sa zone de couverture ; vérifiez si le client se trouve à l’intérieur.</p></div>
        <span className={demoMode || localStoreDirectory ? "data-badge data-badge-demo" : "data-badge data-badge-muted"}><i /> {localStoreDirectory ? "Répertoire local · indicatif" : demoMode ? "Démonstration" : "API backoffice à connecter"}</span>
      </div>
      <div className="zone-layout">
        <section className="feature-card zone-controls" aria-label="Adresse à vérifier">
          <div className="feature-card-heading"><div className="feature-icon feature-icon-green"><MapPin /></div><div><h2>Adresse du client</h2><p>Le point client est testé dans la zone définie autour de chaque magasin ouvert.</p></div></div>
          {mapsBrowserKey ? <ZoneMap apiKey={mapsBrowserKey} location={coordinates} stores={stores} results={results} onSelect={handleMapSelect} /> : <div className="map-unavailable"><MapPin /><strong>Carte non configurée</strong><span>La clé Google Maps navigateur est nécessaire pour charger la carte.</span></div>}
          <form className="coordinate-form" onSubmit={useCoordinates}>
            <label htmlFor="zone-coordinates">Coordonnées ou lien Google Maps</label>
            <div className="input-with-action"><input id="zone-coordinates" value={input} onChange={(event) => setInput(event.target.value)} placeholder="33.5731, -7.5898 ou lien Maps" /><button type="submit" className="icon-button" aria-label="Charger les coordonnées"><Search /></button></div>
          </form>
          {!demoMode && <form className="geocode-form" onSubmit={geocode}>
            <label htmlFor="zone-address">Adresse à géocoder</label>
            <div className="input-with-action"><input id="zone-address" value={addressQuery} onChange={(event) => setAddressQuery(event.target.value)} placeholder="Adresse, quartier ou ville" minLength={3} /><button type="submit" className="icon-button" aria-label="Géocoder l’adresse" disabled={!addressQuery.trim()}><Search /></button></div>
          </form>}
          {demoMode && <p className="field-help">Le géocodage et les coordonnées réelles sont désactivés en mode démo.</p>}
          <div className="zone-form-actions"><button type="button" className="feature-secondary" onClick={useCurrentLocation}><Crosshair /> Utiliser ma position</button><span>Les adresses Places sont limitées au Maroc.</span></div>
          {(message || error) && <p className="feature-message" role="status">{error?.message ?? message}</p>}
          {coordinates && <div className="location-summary"><MapPin /><div><strong>{address || "Point sélectionné"}</strong><small>{coordinates.lat.toFixed(5)}, {coordinates.lng.toFixed(5)}</small></div></div>}
        </section>
        <aside className="feature-card zone-results" aria-live="polite">
          <span className="eyebrow">RÉSULTAT DE DESSERTE</span>
          <div className="zone-empty-icon"><MapPin /></div>
          <h2>{isMutating ? "Calcul en cours…" : coordinates ? data?.status === "unavailable" ? "Données de couverture manquantes" : results.length ? "Magasins dans la zone" : "Aucun magasin dans la zone" : "Choisissez une adresse"}</h2>
          <p>{data?.status === "unavailable" ? data.reason : coordinates ? results.length ? `${results.length} magasin${results.length === 1 ? "" : "s"} ouvert${results.length === 1 ? "" : "s"} dans un rayon direct de ${DEFAULT_ZONE_RADIUS_KM} km.` : `Aucun magasin ouvert dans le rayon direct de ${DEFAULT_ZONE_RADIUS_KM} km.` : "Choisissez un point sur Google Maps, recherchez une adresse ou collez des coordonnées."}</p>
          <div className="zone-result-rule"><span>Règle de calcul</span><strong>Client dans un rayon de {DEFAULT_ZONE_RADIUS_KM} km autour du magasin</strong></div>
          {results.length > 0 && <div className="zone-result-list">{results.map((result) => <article className="zone-store-result" key={result.store.id}><div className={`zone-store-status zone-store-status-${result.store.status}`} /><div className="zone-store-copy"><strong>{result.store.name}</strong><small>{result.store.status === "open" ? result.withinZone ? "Dans le rayon" : "Hors rayon" : result.store.status === "closed" ? "Fermé par le responsable" : `Fermé temporairement${result.store.reason ? ` · ${result.store.reason}` : ""}`}</small></div><span>{result.distanceStraightKm?.toFixed(1)} km direct</span></article>)}</div>}
          <div className="zone-data-note"><i />{isMutating ? "Calcul des distances en cours" : localStoreDirectory ? "Résultat indicatif : coordonnées locales; statut réel du magasin à confirmer dans le backoffice." : "Le calcul utilise les points GPS client et magasin."}</div>
        </aside>
      </div>
    </section>
  )
}
