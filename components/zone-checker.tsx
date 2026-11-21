"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import useSWRMutation from "swr/mutation"
import { APIProvider, AdvancedMarker, Circle, Map, Polygon, Polyline, useMapsLibrary } from "@vis.gl/react-google-maps"
import { Crosshair, MapPin, Navigation, Search } from "lucide-react"
import { DEFAULT_ZONE_RADIUS_KM } from "@/lib/constants"
import { parseCoordinates } from "@/lib/ops-domain"
import type { Coordinates, Store, ZoneCheckResponse, ZoneCoverageResult, ZoneMode } from "@/lib/types"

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
  mode,
  onSelect,
}: {
  apiKey: string
  location: Coordinates | null
  stores: Store[]
  results: ZoneCoverageResult[]
  mode: ZoneMode
  onSelect: (coordinates: Coordinates, address?: string) => void
}) {
  const geometry = useMapsLibrary("geometry")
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
          {location && <AdvancedMarker position={location} title="Adresse client">
            <span className="map-client-marker" aria-label="Adresse du client" />
          </AdvancedMarker>}
          {stores.filter((store) => store.coordinates).map((store) => {
            const result = results.find((candidate) => candidate.store.id === store.id)
            const tone = store.status !== "open" ? "closed" : result?.withinZone ? "covered" : "outside"
            return <AdvancedMarker key={store.id} position={store.coordinates!} title={`${store.name} · ${store.city}`}>
              <span className={`map-store-marker map-store-marker-${tone}`}>{store.name.charAt(0)}</span>
            </AdvancedMarker>
          })}
          {mode === "circle" && stores.filter((store) => store.coordinates).map((store) => {
            const result = results.find((candidate) => candidate.store.id === store.id)
            const color = store.status !== "open" ? "#d58b5e" : result?.withinZone ? "#5e9d72" : "#9da5a0"
            return <Circle key={`circle-${store.id}`} center={store.coordinates!} radius={DEFAULT_ZONE_RADIUS_KM * 1000} options={{ fillColor: color, fillOpacity: 0.08, strokeColor: color, strokeOpacity: 0.45, strokeWeight: 1 }} />
          })}
          {stores.filter((store) => store.coveragePolygon).map((store) => {
            const result = results.find((candidate) => candidate.store.id === store.id)
            const color = store.status !== "open" ? "#d58b5e" : result?.withinZone ? "#5e9d72" : "#9da5a0"
            return <Polygon key={`polygon-${store.id}`} paths={store.coveragePolygon} options={{ fillColor: color, fillOpacity: 0.12, strokeColor: color, strokeWeight: 1 }} />
          })}
          {geometry && results.filter((result) => result.withinZone && result.encodedPolyline).map((result) => (
            <Polyline key={`route-${result.store.id}`} path={geometry.encoding.decodePath(result.encodedPolyline!)} options={{ strokeColor: "#4b7fd1", strokeOpacity: 0.85, strokeWeight: 4 }} />
          ))}
        </Map>
      </div>
    </APIProvider>
  )
}

export function ZoneChecker({ mapsBrowserKey, preferredMode }: { mapsBrowserKey: string; preferredMode: ZoneMode }) {
  const [input, setInput] = useState("")
  const [addressQuery, setAddressQuery] = useState("")
  const [address, setAddress] = useState("")
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null)
  const [mode, setMode] = useState<ZoneMode>(preferredMode)
  const [message, setMessage] = useState("")
  const { data, error, isMutating, trigger } = useSWRMutation("/api/zone-check", async (url, { arg }: { arg: { customer: Coordinates; mode: ZoneMode } }) => {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(arg) })
    const payload = await response.json()
    if (!response.ok) throw new Error(payload.error ?? "La vérification a échoué.")
    return payload as ZoneCheckResponse
  })

  const checkLocation = useCallback(async (next: Coordinates, nextMode: ZoneMode, label = "") => {
    setCoordinates(next)
    setInput(`${next.lat.toFixed(6)}, ${next.lng.toFixed(6)}`)
    setAddress(label)
    setMessage("Calcul des magasins desservis…")
    try {
      const result = await trigger({ customer: next, mode: nextMode })
      setMessage(result.status === "unavailable"
        ? result.reason ?? "Les données de couverture ne sont pas disponibles."
        : result.coveredStores
          ? `${result.coveredStores} magasin${result.coveredStores === 1 ? "" : "s"} ouvert${result.coveredStores === 1 ? "" : "s"} desservent cette adresse.`
          : result.unavailableRoutes
            ? "La distance par la route n’a pas pu être calculée. Réessayez avant de conclure sur la desserte."
            : "Hors zone : aucun magasin ouvert ne livre ici.")
    } catch (checkError) {
      setMessage(checkError instanceof Error ? checkError.message : "La vérification a échoué.")
    }
  }, [trigger])

  function useCoordinates(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = parseCoordinates(input)
    if (!parsed) {
      setMessage("Saisissez des coordonnées valides (latitude, longitude) ou collez un lien Google Maps.")
      return
    }
    void checkLocation(parsed, mode)
  }

  async function geocode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      const response = await fetch("/api/maps/geocode", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address: addressQuery }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? "Adresse introuvable.")
      await checkLocation(result.coordinates as Coordinates, mode, result.address as string)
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
      (position) => void checkLocation({ lat: position.coords.latitude, lng: position.coords.longitude }, mode, "Position actuelle"),
      () => setMessage("Autorisez la géolocalisation dans votre navigateur ou saisissez une adresse."),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  function changeMode(nextMode: ZoneMode) {
    setMode(nextMode)
    if (coordinates) void checkLocation(coordinates, nextMode, address)
  }

  const stores = data?.stores ?? []
  const results = data?.results ?? []
  const handleMapSelect = useCallback((point: Coordinates, label?: string) => {
    void checkLocation(point, mode, label)
  }, [checkLocation, mode])

  return (
    <section className="feature-page" aria-labelledby="zones-title">
      <div className="feature-heading">
        <div><span className="eyebrow">COUVERTURE DE LIVRAISON</span><h1 id="zones-title">Vérifier une zone client</h1><p>Confirmez la desserte d’une adresse avec le réseau de magasins.</p></div>
        <span className="data-badge data-badge-muted"><i /> API backoffice à connecter</span>
      </div>
      <div className="zone-layout">
        <section className="feature-card zone-controls" aria-label="Adresse à vérifier">
          <div className="feature-card-heading"><div className="feature-icon feature-icon-green"><MapPin /></div><div><h2>Adresse du client</h2><p>Recherchez ou sélectionnez un point sur la carte.</p></div></div>
          {mapsBrowserKey ? <ZoneMap apiKey={mapsBrowserKey} location={coordinates} stores={stores} results={results} mode={mode} onSelect={handleMapSelect} /> : <div className="map-unavailable"><MapPin /><strong>Carte non configurée</strong><span>La clé Google Maps navigateur est nécessaire pour charger la carte.</span></div>}
          <form className="coordinate-form" onSubmit={useCoordinates}>
            <label htmlFor="zone-coordinates">Coordonnées ou lien Google Maps</label>
            <div className="input-with-action"><input id="zone-coordinates" value={input} onChange={(event) => setInput(event.target.value)} placeholder="33.5731, -7.5898 ou lien Maps" /><button type="submit" className="icon-button" aria-label="Charger les coordonnées"><Search /></button></div>
          </form>
          <form className="geocode-form" onSubmit={geocode}>
            <label htmlFor="zone-address">Adresse à géocoder</label>
            <div className="input-with-action"><input id="zone-address" value={addressQuery} onChange={(event) => setAddressQuery(event.target.value)} placeholder="Adresse, quartier ou ville" minLength={3} /><button type="submit" className="icon-button" aria-label="Géocoder l’adresse" disabled={!addressQuery.trim()}><Search /></button></div>
          </form>
          <div className="zone-form-actions"><button type="button" className="feature-secondary" onClick={useCurrentLocation}><Crosshair /> Utiliser ma position</button><span>Les adresses Places sont limitées au Maroc.</span></div>
          <div className="zone-mode-picker" role="group" aria-label="Mode de calcul de zone">
            <span>Mode de couverture</span>
            <button type="button" className={mode === "route" ? "mode-option mode-option-active" : "mode-option"} onClick={() => changeMode("route")}><Navigation /> Trajet routier</button>
            <button type="button" className={mode === "circle" ? "mode-option mode-option-active" : "mode-option"} onClick={() => changeMode("circle")}><span className="mode-circle" /> Rayon direct</button>
          </div>
          {(message || error) && <p className="feature-message" role="status">{error?.message ?? message}</p>}
          {coordinates && <div className="location-summary"><MapPin /><div><strong>{address || "Point sélectionné"}</strong><small>{coordinates.lat.toFixed(5)}, {coordinates.lng.toFixed(5)}</small></div></div>}
        </section>
        <aside className="feature-card zone-results" aria-live="polite">
          <span className="eyebrow">RÉSULTAT DE DESSERTE</span>
          <div className="zone-empty-icon"><MapPin /></div>
          <h2>{isMutating ? "Calcul en cours…" : coordinates ? data?.status === "unavailable" ? "Données de couverture manquantes" : "Résultats de desserte" : "Choisissez une adresse"}</h2>
          <p>{data?.status === "unavailable" ? data.reason : coordinates ? data?.unavailableRoutes ? "Itinéraire indisponible : réessayez avant de conclure sur la desserte." : results.length ? `${data?.coveredStores ?? 0} magasin(s) ouvert(s) dans la zone.` : "Hors zone : aucun magasin ne livre ici." : "La carte, l’adresse et le lien Google Maps utilisent la même position pour lancer la vérification."}</p>
          <div className="zone-result-rule"><span>Règle demandée</span><strong>{mode === "route" ? `Trajet routier ≤ ${DEFAULT_ZONE_RADIUS_KM} km` : `Rayon direct ≤ ${DEFAULT_ZONE_RADIUS_KM} km`}</strong></div>
          {results.length > 0 && <div className="zone-result-list">{results.map((result) => <article className="zone-store-result" key={result.store.id}><div className={`zone-store-status zone-store-status-${result.store.status}`} /><div className="zone-store-copy"><strong>{result.store.name}</strong><small>{result.routeError ? "Itinéraire indisponible" : result.store.status === "open" ? result.withinZone ? "Dans la zone" : "Hors zone" : result.store.status === "closed" ? "Fermé par le responsable" : `Fermé temporairement${result.store.reason ? ` · ${result.store.reason}` : ""}`}</small></div><span>{result.distanceRouteKm !== null ? `${result.distanceRouteKm.toFixed(1)} km · ${result.durationMinutes} min` : result.distanceStraightKm !== null ? `${result.distanceStraightKm.toFixed(1)} km direct` : "Polygone"}</span></article>)}</div>}
          <div className="zone-data-note"><i />{isMutating ? "Calcul Google Maps en cours" : "Les résultats réels attendent les coordonnées du backoffice."}</div>
        </aside>
      </div>
    </section>
  )
}
