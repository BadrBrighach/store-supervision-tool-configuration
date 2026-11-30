import type { Coordinates } from "@/lib/types"

export type PromoSignalId =
  | "gpsCluster"
  | "addressMatch"
  | "firstOrderCoupon"
  | "samePhone"
  | "nearPhone"
  | "emailPattern"
  | "nameSimilarity"
  | "paymentCard"
  | "deviceId"
  | "recentAccount"
  | "closeOrders"
  | "watchlist"

export type PromoRiskLevel = "low" | "medium" | "high"

export type PromoOrder = {
  orderNumber: string
  orderTimestamp: number
  orderDate: string
  customerId: string
  customerName?: string
  phone?: string
  email?: string
  address?: string
  coordinates?: Coordinates | null
  promoCode?: string
  firstOrderCoupon?: boolean
  totalPaid?: number
  estimatedDiscount?: number
  accountCreatedAt?: string
  cardLast4?: string
  deviceId?: string
}

export type PromoWatchlistEntry = {
  id: string
  type: "phone" | "email" | "address" | "customerId" | "name" | "gps"
  value: string
  coordinates?: Coordinates
  radiusMeters?: number
}

export type PromoSignalWeights = Record<PromoSignalId, number>

export type PromoDetectionOptions = {
  radiusMeters: number
  minimumAccounts: number
  weights: PromoSignalWeights
  thresholds: { medium: number; high: number }
  firstOrderCouponCodes: string[]
  watchlist: PromoWatchlistEntry[]
}

export type PromoSignalDetail = {
  id: PromoSignalId
  label: string
  points: number
}

export type PromoGroup = {
  key: string
  clusterKey: string
  customerIds: string[]
  customerCount: number
  orders: PromoOrder[]
  riskScore: number
  riskLevel: PromoRiskLevel
  signals: PromoSignalDetail[]
}
