export const DELIVERY_SLOTS = ["10-12", "12-14", "14-16", "16-18", "18-20", "20-22"] as const

export type StoreStatus = "open" | "closed" | "temp_closed"

export type DeliverySlot = {
  label: (typeof DELIVERY_SLOTS)[number]
  capacity: number
  reservations: number
}

export type Store = {
  id: string
  name: string
  city: string
  status: StoreStatus
  reason?: string
  slots: DeliverySlot[]
}

const slotCounts = [
  [42, 31, 38, 18, 10, 6],
  [36, 30, 26, 15, 9, 4],
  [40, 35, 29, 24, 13, 8],
  [48, 40, 34, 28, 15, 8],
  [34, 25, 20, 16, 9, 4],
  [30, 24, 22, 15, 8, 3],
  [38, 34, 28, 20, 12, 6],
  [44, 35, 28, 19, 10, 5],
  [32, 26, 18, 12, 6, 2],
  [38, 30, 24, 16, 8, 4],
  [30, 25, 18, 12, 7, 3],
  [26, 22, 17, 11, 6, 2],
  [34, 28, 24, 16, 9, 4],
]

const storeDirectory = [
  ["agadir", "Agadir", "Agadir", "open"],
  ["el-mazar", "El Mazar", "Marrakech", "open"],
  ["targa", "Targa", "Marrakech", "open"],
  ["sidi-maarouf", "Sidi Maarouf", "Casablanca", "open"],
  ["ain-sebaa", "Ain Sebaa", "Casablanca", "temp_closed"],
  ["borj-fes", "Borj Fès", "Fès", "open"],
  ["dar-bouazza", "Dar Bouazza", "Casablanca", "open"],
  ["sale", "Salé", "Salé", "open"],
  ["tanger", "Tanger", "Tanger", "open"],
  ["temara", "Témara", "Rabat", "open"],
  ["zenata", "Zenata", "Casablanca", "closed"],
  ["tetouan", "Tétouan", "Tétouan", "open"],
  ["gourmet-zaers", "Gourmet Zaers", "Rabat", "open"],
] as const

// Temporary sample data only. Replace this adapter when the backoffice API contract is available.
export const mockStores: Store[] = storeDirectory.map(([id, name, city, status], storeIndex) => ({
  id,
  name,
  city,
  status,
  ...(status === "temp_closed" ? { reason: "Maintenance technique" } : {}),
  slots: DELIVERY_SLOTS.map((label, slotIndex) => {
    const capacity = slotCounts[storeIndex][slotIndex]
    const reservations = Math.round(capacity * (0.24 + ((storeIndex * 7 + slotIndex * 11) % 69) / 100))
    return { label, capacity, reservations }
  }),
}))

export const isMockData = true
