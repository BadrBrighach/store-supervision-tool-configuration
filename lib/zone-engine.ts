import booleanPointInPolygon from "@turf/boolean-point-in-polygon"
import { point, polygon } from "@turf/helpers"
import { DEFAULT_ZONE_RADIUS_KM } from "@/lib/constants"
import { distanceKm } from "@/lib/ops-domain"
import type { Coordinates, Store, ZoneCoverageResult, ZoneMode } from "@/lib/types"
import { computeDrivingRoute } from "@/lib/google-maps"

type Candidate = {
  store: Store
  coverageSource: ZoneCoverageResult["coverageSource"]
  directDistance: number | null
}

function isCoveredByPolygon(customer: Coordinates, vertices: NonNullable<Store["coveragePolygon"]>) {
  if (vertices.length < 3) return false
  const ring: [number, number][] = vertices.map(({ lng, lat }) => [lng, lat])
  const first = ring[0]
  const last = ring[ring.length - 1]
  if (first[0] !== last[0] || first[1] !== last[1]) ring.push(first)
  return booleanPointInPolygon(point([customer.lng, customer.lat]), polygon([ring]))
}

export async function checkStoreCoverage(customer: Coordinates, stores: Store[], mode: ZoneMode): Promise<ZoneCoverageResult[]> {
  const candidates: Candidate[] = []
  for (const store of stores) {
    if (store.coveragePolygon) {
      if (isCoveredByPolygon(customer, store.coveragePolygon)) {
        candidates.push({ store, coverageSource: "polygon", directDistance: store.coordinates ? distanceKm(customer, store.coordinates) : null })
      }
      continue
    }
    if (!store.coordinates) continue
    const directDistance = distanceKm(customer, store.coordinates)
    if (directDistance <= DEFAULT_ZONE_RADIUS_KM) {
      candidates.push({ store, coverageSource: mode === "circle" ? "circle" : "route", directDistance })
    }
  }

  const results = await Promise.all(candidates.map(async ({ store, coverageSource, directDistance }): Promise<ZoneCoverageResult> => {
    let route: Awaited<ReturnType<typeof computeDrivingRoute>> | null = null
    let routeError: string | null = null
    if (store.coordinates) {
      try {
        route = await computeDrivingRoute(store.coordinates, customer)
      } catch {
        routeError = "Itinéraire momentanément indisponible"
      }
    }
    const withinZone = coverageSource === "polygon"
      ? true
      : coverageSource === "circle"
        ? directDistance !== null && directDistance <= DEFAULT_ZONE_RADIUS_KM
        : route !== null && route.distanceKm <= DEFAULT_ZONE_RADIUS_KM

    return {
      store,
      withinZone,
      distanceStraightKm: directDistance,
      distanceRouteKm: route?.distanceKm ?? null,
      durationMinutes: route?.durationMinutes ?? null,
      encodedPolyline: route?.encodedPolyline ?? null,
      routeError,
      coverageSource,
    }
  }))

  return results.sort((a, b) => Number(b.withinZone) - Number(a.withinZone) || (a.distanceRouteKm ?? a.distanceStraightKm ?? Infinity) - (b.distanceRouteKm ?? b.distanceStraightKm ?? Infinity))
}
