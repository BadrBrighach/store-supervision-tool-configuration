import { normalizeStoreName } from "@/lib/ops-domain"

export const STORE_CITIES: Record<string, string> = {
  "Agadir": "Agadir",
  "Al Mazar": "Marrakech",
  "Targa": "Marrakech",
  "Sidi Maarouf": "Casablanca",
  "Ain Sebaa": "Casablanca",
  "Borj Fès": "Fès",
  "Dar Bouazza": "Casablanca",
  "Salé": "Salé",
  "Tanger": "Tanger",
  "Témara": "Rabat",
  "Zenata": "Casablanca",
  "Tétouan": "Tétouan",
  "Gourmet Zaers": "Rabat",
}

export function storeLookupKey(name: string): string {
  return normalizeStoreName(name.replace(/^\s*(?:carrefour\s+)?(?:hyper|market|express|gourmet)\s+/i, ""))
}

const citiesByName = new Map(Object.entries(STORE_CITIES).map(([name, city]) => [storeLookupKey(name), city]))
export function getStoreCity(name: string): string | null {
  return citiesByName.get(storeLookupKey(name)) ?? null
}

export function getStoreFormat(name: string): string | null {
  const match = name.trim().match(/^(?:carrefour\s+)?(hyper|market|express|gourmet)(?:\s|$)/i)
  return match ? match[1][0].toUpperCase() + match[1].slice(1).toLowerCase() : null
}
