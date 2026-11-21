import { DEFAULT_ZONE_RADIUS_KM } from "@/lib/constants"
import { distanceKm } from "@/lib/ops-domain"
import type { Coordinates, Store, ZoneCoverageResult } from "@/lib/types"

export function checkStoreCoverage(customer: Coordinates, stores: Store[]): ZoneCoverageResult[] {
  const results = stores.flatMap((store): ZoneCoverageResult[] => {
    if (!store.coordinates) return []

    const directDistance = distanceKm(customer, store.coordinates)
    return [{
      store,
      withinZone: directDistance <= DEFAULT_ZONE_RADIUS_KM,
      distanceStraightKm: directDistance,
      distanceRouteKm: null,
      durationMinutes: null,
      encodedPolyline: null,
      routeError: null,
      coverageSource: "circle",
    }]
  })

  return results.sort((a, b) => Number(b.withinZone) - Number(a.withinZone) || (a.distanceStraightKm ?? Infinity) - (b.distanceStraightKm ?? Infinity))
}
