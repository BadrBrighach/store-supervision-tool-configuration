import "server-only"
import { z } from "zod"
import type { Coordinates } from "@/lib/types"

const geocodeResponseSchema = z.object({
  status: z.string(),
  results: z.array(z.object({
    formatted_address: z.string(),
    address_components: z.array(z.object({ short_name: z.string(), types: z.array(z.string()) })).optional(),
    geometry: z.object({ location: z.object({ lat: z.number(), lng: z.number() }) }),
  })),
})

const routeResponseSchema = z.object({
  routes: z.array(z.object({
    distanceMeters: z.number(),
    duration: z.string(),
    polyline: z.object({ encodedPolyline: z.string() }),
  })),
})

export type DrivingRoute = { distanceKm: number; durationMinutes: number; encodedPolyline: string }

const cache = new Map<string, { expiresAt: number; value: unknown }>()
const cacheTtlMs = 15 * 60 * 1000

function getCached<T>(key: string): T | undefined {
  const item = cache.get(key)
  if (!item || item.expiresAt <= Date.now()) {
    cache.delete(key)
    return undefined
  }
  return item.value as T
}

function setCached<T>(key: string, value: T) {
  if (cache.size > 500) {
    for (const [entryKey, entry] of cache) if (entry.expiresAt <= Date.now()) cache.delete(entryKey)
    if (cache.size > 500) cache.delete(cache.keys().next().value as string)
  }
  cache.set(key, { expiresAt: Date.now() + cacheTtlMs, value })
}

async function requestGoogle(url: string, init?: RequestInit): Promise<unknown> {
  let lastError: unknown
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) })
      if (response.ok) return await response.json()
      if (![429, 500, 502, 503, 504].includes(response.status) || attempt === 1) {
        throw new Error(`Google Maps request failed with status ${response.status}`)
      }
      lastError = new Error(`Google Maps temporary status ${response.status}`)
    } catch (error) {
      lastError = error
      if (attempt === 1) break
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Google Maps request failed")
}

export async function geocodeAddress(address: string): Promise<{ address: string; coordinates: Coordinates } | null> {
  const normalized = address.trim().toLocaleLowerCase()
  const key = `geocode:${normalized}`
  const cached = getCached<{ address: string; coordinates: Coordinates } | null>(key)
  if (cached !== undefined) return cached

  const apiKey = process.env.GOOGLE_MAPS_SERVER_KEY
  if (!apiKey) throw new Error("Google Maps server key is not configured")
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json")
  url.searchParams.set("address", address.trim())
  url.searchParams.set("region", "ma")
  url.searchParams.set("key", apiKey)
  const parsed = geocodeResponseSchema.parse(await requestGoogle(url.toString()))
  if (parsed.status === "ZERO_RESULTS") {
    setCached(key, null)
    return null
  }
  if (parsed.status !== "OK") throw new Error(`Google Geocoding returned ${parsed.status}`)
  const moroccoResult = parsed.results.find((result) => result.address_components?.some((component) => component.types.includes("country") && component.short_name === "MA"))
  if (!moroccoResult) return null
  const result = { address: moroccoResult.formatted_address, coordinates: moroccoResult.geometry.location }
  setCached(key, result)
  return result
}

export async function geocodeStoreLocations<T extends { name: string; city: string; coordinates?: Coordinates }>(stores: T[]): Promise<T[]> {
  if (!process.env.GOOGLE_MAPS_SERVER_KEY) return stores
  const resolved: T[] = []
  for (let index = 0; index < stores.length; index += 3) {
    const batch = stores.slice(index, index + 3)
    resolved.push(...await Promise.all(batch.map(async (store) => {
      if (store.coordinates) return store
      try {
        const result = await geocodeAddress(`${store.name}, ${store.city}, Maroc`)
        return result ? { ...store, coordinates: result.coordinates } : store
      } catch {
        return store
      }
    })))
  }
  return resolved
}

export async function computeDrivingRoute(origin: Coordinates, destination: Coordinates): Promise<DrivingRoute> {
  const key = `route:${origin.lat},${origin.lng}:${destination.lat},${destination.lng}`
  const cached = getCached<DrivingRoute>(key)
  if (cached !== undefined) return cached

  const apiKey = process.env.GOOGLE_MAPS_SERVER_KEY
  if (!apiKey) throw new Error("Google Maps server key is not configured")
  const payload = {
    origin: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } },
    destination: { location: { latLng: { latitude: destination.lat, longitude: destination.lng } } },
    travelMode: "DRIVE",
    routingPreference: "TRAFFIC_AWARE",
    computeAlternativeRoutes: false,
    languageCode: "fr",
    units: "METRIC",
  }
  const parsed = routeResponseSchema.parse(await requestGoogle("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
    },
    body: JSON.stringify(payload),
  }))
  const route = parsed.routes[0]
  if (!route) throw new Error("Google Routes returned no route")
  const durationSeconds = Number.parseFloat(route.duration.replace(/s$/, ""))
  if (!Number.isFinite(durationSeconds)) throw new Error("Google Routes returned an invalid duration")
  const result = { distanceKm: route.distanceMeters / 1000, durationMinutes: Math.ceil(durationSeconds / 60), encodedPolyline: route.polyline.encodedPolyline }
  setCached(key, result)
  return result
}
