"use client"

import { useEffect } from "react"
import { APIProvider, Map, useMap, useMapsLibrary } from "@vis.gl/react-google-maps"
import { MarkerClusterer } from "@googlemaps/markerclusterer"
import type { PromoGroup, PromoOrder } from "@/lib/promo/types"
import type { Coordinates } from "@/lib/types"

export function groupCenter(orders: PromoOrder[]): Coordinates | null {
  const points = orders.flatMap((order) => order.coordinates ? [order.coordinates] : [])
  if (!points.length) return null
  return points.reduce((center, point) => ({ lat: center.lat + point.lat / points.length, lng: center.lng + point.lng / points.length }), { lat: 0, lng: 0 })
}

function ClusterMarkers({ groups, onOpen }: { groups: PromoGroup[]; onOpen: (key: string) => void }) {
  const map = useMap()
  const maps = useMapsLibrary("maps")
  useEffect(() => {
    if (!map || !maps) return
    const colors = { high: "#a0473e", medium: "#987039", low: "#577a5e" }
    const markers = groups.flatMap((group) => {
      const position = groupCenter(group.orders)
      if (!position) return []
      const marker = new google.maps.Marker({ position, title: `${group.customerCount} comptes · score ${group.riskScore}/100`, icon: { path: google.maps.SymbolPath.CIRCLE, scale: 9, fillColor: colors[group.riskLevel], fillOpacity: 1, strokeColor: "#ffffff", strokeWeight: 2 } })
      marker.addListener("click", () => onOpen(group.key))
      return [marker]
    })
    const clusterer = new MarkerClusterer({ map, markers })
    return () => { clusterer.clearMarkers(); markers.forEach((marker) => google.maps.event.clearInstanceListeners(marker)) }
  }, [map, maps, groups, onOpen])
  return null
}

export function PromoClusterMap({ apiKey, groups, onOpen }: { apiKey: string; groups: PromoGroup[]; onOpen: (key: string) => void }) {
  const center = groups.map((group) => groupCenter(group.orders)).find(Boolean)
  if (!groups.length) return <div className="promo-map-empty">Aucun groupe ne correspond à ces filtres.</div>
  if (!center) return <div className="promo-map-empty">Aucun groupe ne dispose de coordonnées GPS. Les résultats restent accessibles dans Analyse.</div>
  if (!apiKey) return <div className="promo-map-empty">La carte Google Maps n’est pas configurée. Les résultats restent accessibles dans Analyse.</div>
  return <div className="promo-global-map" aria-label="Carte des groupes géolocalisés"><APIProvider apiKey={apiKey}><Map defaultCenter={center} defaultZoom={10} gestureHandling="cooperative" clickableIcons={false}><ClusterMarkers groups={groups} onOpen={onOpen} /></Map></APIProvider></div>
}
