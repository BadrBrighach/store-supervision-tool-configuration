import { DEFAULT_PROMO_CODE, SLOTS } from "@/lib/constants"
import type { OpsOrder, Store } from "@/lib/types"

const slotCounts = [
  [42, 31, 38, 18, 10, 6], [36, 30, 26, 15, 9, 4], [40, 35, 29, 24, 13, 8],
  [48, 40, 34, 28, 15, 8], [34, 25, 20, 16, 9, 4], [30, 24, 22, 15, 8, 3],
  [38, 34, 28, 20, 12, 6], [44, 35, 28, 19, 10, 5], [32, 26, 18, 12, 6, 2],
  [38, 30, 24, 16, 8, 4], [30, 25, 18, 12, 7, 3], [26, 22, 17, 11, 6, 2],
  [34, 28, 24, 16, 9, 4],
]

const directory = [
  ["agadir", "Agadir", "Agadir", "open"], ["el-mazar", "El Mazar", "Marrakech", "open"],
  ["targa", "Targa", "Marrakech", "open"], ["sidi-maarouf", "Sidi Maarouf", "Casablanca", "open"],
  ["ain-sebaa", "Ain Sebaa", "Casablanca", "temp_closed"], ["borj-fes", "Borj Fès", "Fès", "open"],
  ["dar-bouazza", "Dar Bouazza", "Casablanca", "open"], ["sale", "Salé", "Salé", "open"],
  ["tanger", "Tanger", "Tanger", "open"], ["temara", "Témara", "Rabat", "open"],
  ["zenata", "Zenata", "Casablanca", "closed"], ["tetouan", "Tétouan", "Tétouan", "open"],
  ["gourmet-zaers", "Gourmet Zaers", "Rabat", "open"],
] as const

const storeCoordinates: Record<string, { lat: number; lng: number }> = {
  agadir: { lat: 30.38959467045232, lng: -9.509896627643082 },
  targa: { lat: 31.650803540685526, lng: -8.061696923876319 },
  "el-mazar": { lat: 31.61045949545037, lng: -8.018055721586641 },
  "dar-bouazza": { lat: 33.51718037712549, lng: -7.804338912344012 },
  "sidi-maarouf": { lat: 33.536062444808536, lng: -7.644549923818315 },
  "ain-sebaa": { lat: 33.58983014200455, lng: -7.547889423816487 },
  "borj-fes": { lat: 34.03211831702998, lng: -5.041457369400024 },
  zenata: { lat: 33.62759994003318, lng: -7.482857223815779 },
  temara: { lat: 33.908423425310545, lng: -6.941353923806584 },
  sale: { lat: 34.05888841737859, lng: -6.804525923801825 },
  tetouan: { lat: 35.57843833561273, lng: -5.336442923751889 },
  tanger: { lat: 35.78155732445511, lng: -5.8434959237450235 },
  "gourmet-zaers": { lat: 33.974429, lng: -6.829157 },
}

export const mockStores: Store[] = directory.map(([id, name, city, status], storeIndex) => ({
  id,
  name,
  city,
  status,
  ...(storeCoordinates[id] ? { coordinates: storeCoordinates[id] } : {}),
  ...(status === "temp_closed" ? { reason: "Maintenance technique" } : {}),
  slots: SLOTS.map((label, slotIndex) => {
    const capacity = slotCounts[storeIndex][slotIndex]
    const reservations = Math.round(capacity * (0.24 + ((storeIndex * 7 + slotIndex * 11) % 69) / 100))
    return { label, capacity, reservations }
  }),
}))

export const mockOrders: OpsOrder[] = [
  {
    orderNumber: "DEMO-2026-001", status: "En préparation", customerId: "demo-customer-1", customerName: "Client de démonstration A",
    email: "demo-a@example.test", phone: "+212 600 000 001", storeName: "Sidi Maarouf", storeCity: "Casablanca",
    deliveryAddress: "12 rue exemple, Casablanca", slot: "12-14", total: 684.5, currency: "MAD",
    items: [{ name: "Panier de démonstration", quantity: 2, unitPrice: 250 }, { name: "Produit de démonstration", quantity: 1, unitPrice: 184.5 }],
    promoCode: DEFAULT_PROMO_CODE, createdAt: "2026-11-21T09:15:00.000Z",
  },
  {
    orderNumber: "DEMO-2026-002", status: "Livrée", customerId: "demo-customer-2", customerName: "Client de démonstration B",
    email: "demo-b@example.test", phone: "+212 600 000 002", storeName: "Sidi Maarouf", storeCity: "Casablanca",
    deliveryAddress: "12 Rue Exemple, Casablanca", slot: "16-18", total: 329, currency: "MAD",
    items: [{ name: "Article de démonstration", quantity: 1, unitPrice: 329 }],
    promoCode: DEFAULT_PROMO_CODE, createdAt: "2026-11-20T16:40:00.000Z",
  },
  {
    orderNumber: "DEMO-2026-003", status: "Prête au retrait", customerId: "demo-customer-3", customerName: "Client de démonstration C",
    email: "demo-c@example.test", phone: "+212 600 000 003", storeName: "El Mazar", storeCity: "Marrakech",
    deliveryAddress: "8 avenue démo, Marrakech", slot: "10-12", total: 415, currency: "MAD",
    items: [{ name: "Commande de démonstration", quantity: 1, unitPrice: 415 }],
    promoCode: null, createdAt: "2026-11-21T11:20:00.000Z",
  },
]

export const demoPromotionOrders = mockOrders
  .filter((order) => Boolean(order.promoCode))
  .map((order) => ({
    orderNumber: order.orderNumber,
    customerId: order.customerId,
    customerName: order.customerName,
    phone: order.phone,
    status: order.status,
    promoCode: order.promoCode ?? DEFAULT_PROMO_CODE,
    deliveryAddress: order.deliveryAddress,
    createdAt: order.createdAt,
  }))
