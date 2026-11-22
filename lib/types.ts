export type Coordinates = { lat: number; lng: number }
export type ZoneMode = "route" | "circle"
export type StoreStatus = "open" | "closed" | "temp_closed"

export type DeliverySlot = {
  label: string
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
  coordinates?: Coordinates
  coveragePolygon?: Coordinates[]
}

export type StoreListResponse = { mode: "demo" | "live"; stores: Store[] }

export type OrderItem = {
  name: string
  quantity: number
  unitPrice: number
}

export type OpsOrder = {
  orderNumber: string
  status: "En préparation" | "Prête au retrait" | "Livrée" | "Annulée"
  customerId: string
  customerName: string
  email: string
  phone: string
  storeName: string
  storeCity: string
  deliveryAddress: string
  slot: string
  total: number
  currency: "MAD"
  items: OrderItem[]
  promoCode: string | null
  createdAt: string
}

export type RedashOrderDetails = {
  customerName: string
  customerPhone: string
  customerEmail: string
  chargedAt: string
  closedAt: string
  pickerName: string
  shopperName: string
  deliveryInstructions: string
  checkoutCompletedAt: string
  prepAcceptedAt: string
  preparationEndedAt: string
  organization: string
  fraudMarked: string
  coordinates: Coordinates | null
  storeCoordinates: Coordinates | null
  finalProductCount: number
  shopperStatus: string
  pickerStatus: string
  assignedAt: string
  cancelReason: string
}

export type RedashSearchOrder = {
  orderDate: string
  orderNumber: string
  customerId: string
  store: string
  status: string
  totalPaid: number
  initialAmount: number
  deliveryDay: string
  deliveryStart: string
  deliveryEnd: string
  productCount: number
  deliveryType: string
  details: RedashOrderDetails
}
export type OrderSearchResponse = { mode: "demo" | "live"; orders: Array<OpsOrder | RedashSearchOrder> }
export type NearbyOrder = { orderNumber: string; orderDate: string; customerId: string; store: string; status: string; coordinates: Coordinates }
export type NearbyOrderCluster = { center: Coordinates; radiusMeters: number; customerCount: number; orders: NearbyOrder[] }
export type PromotionOrder = Omit<Pick<OpsOrder, "orderNumber" | "customerId" | "customerName" | "phone" | "status" | "promoCode" | "deliveryAddress" | "createdAt">, "promoCode"> & { promoCode: string }
export type FraudTaggedOrder = { orderNumber: string; customerId: string; store: string; status: string; orderDate: string }
export type PromotionAnalysisResponse = {
  mode: "demo" | "live"
  promoCode: string
  promoOrderCount: number
  implicatedAccounts: number
  promotions: PromotionCluster[]
  promoDataAvailable?: boolean
  firstOrderPromoAvailable: boolean
  nearbyRadiusMeters: number
  nearbyOrderCount: number
  nearbyClusters: NearbyOrderCluster[]
  customerActivity?: { customerId: string; customerName: string; customerPhone: string; orderCount: number; promoOrderCount: number; latestOrderDate: string }[]
  fraudTaggedOrders?: FraudTaggedOrder[]
  missingPromoFields?: string[]
}

export type PromotionCluster = {
  address: string
  promoCode: string
  customerCount: number
  orders: PromotionOrder[]
}

export type OperationsPreferences = {
  promoCode: string
  refreshSeconds: 15 | 30 | 60 | 300
  zoneMode: ZoneMode
}

export type IntegrationStatus = { backofficeConfigured: boolean; mapsConfigured: boolean }
export type PreferencesResponse = { preferences: OperationsPreferences; integrations: IntegrationStatus }

export type ZoneCoverageResult = {
  store: Store
  withinZone: boolean
  distanceStraightKm: number | null
  distanceRouteKm: number | null
  durationMinutes: number | null
  encodedPolyline: string | null
  routeError: string | null
  coverageSource: "polygon" | "circle" | "route" | "unavailable"
}

export type ZoneCheckResponse = {
  status: "ready" | "unavailable"
  mode?: "demo" | "live"
  reason?: string
  customer?: Coordinates
  stores: Store[]
  results: ZoneCoverageResult[]
  coveredStores?: number
  unavailableRoutes?: number
}
