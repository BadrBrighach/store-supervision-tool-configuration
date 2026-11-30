import { parseCoordinates } from "@/lib/ops-domain"
import type { PromoOrder } from "./types"

export type PromoSourceOrder = {
  orderDate: string
  orderTimestamp: number
  orderNumber: string
  customerId: string
  initialAmount: number
  totalPaid: number
  raw: Record<string, string>
}

function normalizedKey(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr").replace(/[^a-z0-9]/g, "")
}

function firstValue(raw: Record<string, string>, keys: string[]): string {
  const normalizedKeys = new Set(keys.map(normalizedKey))
  const match = Object.entries(raw).find(([key, value]) => normalizedKeys.has(normalizedKey(key)) && value.trim())
  return match?.[1].trim() ?? ""
}

function firstMatchingValue(raw: Record<string, string>, headers: string[], pattern: RegExp): string {
  const matchingHeaders = headers.filter((header) => pattern.test(header))
  for (const header of matchingHeaders) {
    const value = raw[header]?.trim()
    if (value) return value
  }
  return ""
}

const nameFields = ["Customer Name", "Customer Full Name", "Customer FullName", "Client Name", "Client Full Name", "Full Name", "Nom Client", "Nom du client", "Nom", "Customer", "Client"]
const phoneFields = ["Customer Phone", "Customer Phone Number", "Customer Mobile", "Client Phone", "Client Telephone", "Phone Number", "Phone_Number", "Phone", "Customer phone", "Téléphone", "Telephone", "Numéro de téléphone", "Mobile"]
const emailFields = ["Customer Email", "Client Email", "Email", "Customer email", "E-mail"]

export function mapRedashPromoOrder(
  source: PromoSourceOrder,
  headers: string[],
  firstOrderCouponCodes: string[] = [],
): PromoOrder {
  const raw = source.raw
  const promoCode = firstValue(raw, ["Promo Code", "Coupon Code", "Voucher Code", "Promo", "Coupon", "Voucher"])
    || firstMatchingValue(raw, headers, /promo|coupon|voucher/i)
  const couponKey = normalizedKey(promoCode)
  const firstOrderCodes = new Set(firstOrderCouponCodes.map(normalizedKey))
  const coordinates = parseCoordinates(raw.LatLong ?? "")
    ?? parseCoordinates(`${raw.Latitude ?? ""}, ${raw.Longitude ?? ""}`)

  return {
    orderNumber: source.orderNumber,
    orderTimestamp: source.orderTimestamp,
    orderDate: source.orderDate,
    customerId: source.customerId,
    customerName: firstValue(raw, nameFields) || [
      firstValue(raw, ["Customer First Name", "Client First Name", "First Name", "First_Name", "Prénom", "Prenom"]),
      firstValue(raw, ["Customer Last Name", "Client Last Name", "Last Name", "Last_Name", "Nom de famille"]),
    ].filter(Boolean).join(" "),
    phone: firstValue(raw, phoneFields),
    email: firstValue(raw, emailFields),
    coordinates,
    promoCode: promoCode || undefined,
    firstOrderCoupon: Boolean(couponKey && firstOrderCodes.has(couponKey)),
    totalPaid: source.totalPaid,
    estimatedDiscount: Math.max(0, source.initialAmount - source.totalPaid),
  }
}

export function mapRedashPromoOrders(
  orders: PromoSourceOrder[],
  headers: string[],
  firstOrderCouponCodes: string[] = [],
): PromoOrder[] {
  return orders.map((order) => mapRedashPromoOrder(order, headers, firstOrderCouponCodes))
}
