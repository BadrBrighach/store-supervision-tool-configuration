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

export const mockStores: Store[] = directory.map(([id, name, city, status], storeIndex) => ({
  id,
  name,
  city,
  status,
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
