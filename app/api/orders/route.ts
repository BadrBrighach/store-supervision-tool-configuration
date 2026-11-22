import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { getRedashOrders } from "@/lib/backoffice/redash"
import { mockOrders } from "@/lib/backoffice/mock"
import { parseCoordinates } from "@/lib/ops-domain"

function todayInMorocco(): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date())
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`
}

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams
  const query = searchParams.get("q")?.trim()
  const period = searchParams.get("period") === "history" ? "history" : "recent"
  const today = todayInMorocco()
  if (!query || query.length < 3 || query.length > 160) {
    return NextResponse.json({ error: "Saisissez au moins 3 caractères." }, { status: 400 })
  }

  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    const normalized = query.toLocaleLowerCase("fr")
    const orders = mockOrders.filter((order) => {
      const orderDay = order.createdAt.slice(0, 10)
      return (period === "history" ? orderDay < today : orderDay === today)
        && [order.orderNumber, order.customerId, order.customerName, order.email, order.phone].some((value) => value.toLocaleLowerCase("fr").includes(normalized))
    })
    return NextResponse.json({ mode: "demo", orders })
  }

  try {
    const { orders: allOrders } = await getRedashOrders()
    const normalized = query.toLocaleLowerCase("fr")
    const firstValue = (raw: Record<string, string>, keys: string[]) => {
      const direct = keys.map((key) => raw[key]?.trim()).find(Boolean)
      if (direct) return direct
      const normalizedKeys = keys.map((key) => key.toLocaleLowerCase("fr").replace(/[^a-z0-9]/g, ""))
      return Object.entries(raw).find(([key, value]) => value?.trim() && normalizedKeys.includes(key.toLocaleLowerCase("fr").replace(/[^a-z0-9]/g, "")))?.[1]?.trim() ?? ""
    }
    const customerFields = (raw: Record<string, string>) => {
      const customerName = firstValue(raw, ["Customer Name", "Customer Full Name", "Customer FullName", "Client Name", "Client Full Name", "Full Name", "Nom Client", "Nom du client", "Nom", "Customer", "Client"])
        || [firstValue(raw, ["Customer First Name", "Client First Name", "First Name", "First_Name", "Prénom", "Prenom"]), firstValue(raw, ["Customer Last Name", "Client Last Name", "Last Name", "Last_Name", "Nom de famille"])].filter(Boolean).join(" ")
      const customerPhone = firstValue(raw, ["Customer Phone", "Customer Phone Number", "Customer Mobile", "Client Phone", "Client Telephone", "Phone Number", "Phone_Number", "Phone", "Customer phone", "Téléphone", "Telephone", "Numéro de téléphone", "Mobile"])
      const customerEmail = firstValue(raw, ["Customer Email", "Client Email", "Email", "Customer email", "E-mail"])
      return { customerName, customerPhone, customerEmail }
    }
    const orders = allOrders
      .filter((order) => {
        const inPeriod = period === "history" ? order.orderDate < today : order.orderDate === today
        if (!inPeriod) return false
        const customer = customerFields(order.raw)
        const searchable = [order.orderNumber, order.customerId, customer.customerName, customer.customerPhone, customer.customerEmail]
        return searchable.some((value) => value.toLocaleLowerCase("fr").includes(normalized))
      })
      .sort((first, second) => second.orderTimestamp - first.orderTimestamp)
      .slice(0, 100)
      .map(({ raw, ...order }) => ({
        ...order,
        details: {
          ...customerFields(raw),
          chargedAt: raw["Chargement date"] ?? "",
          closedAt: raw["Date de cloture"] ?? "",
          pickerName: raw["Picker Name"] ?? "",
          shopperName: raw["Shopper Name"] ?? "",
          deliveryInstructions: raw["Instructions Au Livreur"] ?? "",
          checkoutCompletedAt: raw.checkout_completed_at ?? "",
          prepAcceptedAt: raw["Date d'acceptation prep"] ?? "",
          preparationEndedAt: raw["Order Preparation End"] ?? "",
          organization: raw.Organization ?? "",
          fraudMarked: raw.Fraudeur ?? "",
          coordinates: parseCoordinates(raw.LatLong ?? "") ?? parseCoordinates(`${raw.Latitude ?? ""}, ${raw.Longitude ?? ""}`),
          storeCoordinates: parseCoordinates(`${raw.Latitude_store ?? ""}, ${raw.Longitude_store ?? ""}`),
          finalProductCount: Number(raw["Number Of Final Products"] ?? 0) || 0,
          shopperStatus: raw["Etat Shopper"] ?? "",
          pickerStatus: raw["Etat Picker"] ?? "",
          assignedAt: raw["Date d'assignation"] ?? "",
          cancelReason: raw.Cancel_reason ?? "",
        },
      }))
    return NextResponse.json({ mode: "live", orders }, { headers: { "Cache-Control": "private, no-store" } })
  } catch (error) {
    console.error("[v0] Redash order search failed:", error instanceof Error ? error.message : "Unknown error")
    return NextResponse.json({ error: "Impossible de rechercher les commandes Redash. Réessayez dans un instant." }, { status: 502 })
  }
}
