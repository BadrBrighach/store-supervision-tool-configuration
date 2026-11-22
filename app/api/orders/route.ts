import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { getRedashOrders } from "@/lib/backoffice/redash"
import { mockOrders } from "@/lib/backoffice/mock"
import { parseCoordinates } from "@/lib/ops-domain"

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim()
  if (!query || query.length < 3 || query.length > 160) {
    return NextResponse.json({ error: "Saisissez au moins 3 caractères." }, { status: 400 })
  }

  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    const normalized = query.toLocaleLowerCase("fr")
    const orders = mockOrders.filter((order) => [order.orderNumber, order.email, order.phone].some((value) => value.toLocaleLowerCase("fr").includes(normalized)))
    return NextResponse.json({ mode: "demo", orders })
  }

  try {
    const { orders: allOrders } = await getRedashOrders()
    const normalized = query.toLocaleLowerCase("fr")
    const firstValue = (raw: Record<string, string>, keys: string[]) => keys.map((key) => raw[key]?.trim()).find(Boolean) ?? ""
    const orders = allOrders
      .filter((order) => {
        const fullName = firstValue(order.raw, ["Customer Name", "Customer name", "Customer Full Name", "Client Name", "Customer"])
          || [firstValue(order.raw, ["Customer First Name", "First Name"]), firstValue(order.raw, ["Customer Last Name", "Last Name"])].filter(Boolean).join(" ")
        const searchable = [order.orderNumber, order.customerId, fullName, firstValue(order.raw, ["Customer Phone", "Customer Phone Number", "Phone Number", "Phone", "Customer phone"]), firstValue(order.raw, ["Customer Email", "Email", "Customer email"])]
        return searchable.some((value) => value.toLocaleLowerCase("fr").includes(normalized))
      })
      .map(({ raw, ...order }) => ({
        ...order,
        details: {
          customerName: firstValue(raw, ["Customer Name", "Customer name", "Customer Full Name", "Client Name", "Customer"]) || [firstValue(raw, ["Customer First Name", "First Name"]), firstValue(raw, ["Customer Last Name", "Last Name"])].filter(Boolean).join(" "),
          customerPhone: firstValue(raw, ["Customer Phone", "Customer Phone Number", "Phone Number", "Phone", "Customer phone"]),
          customerEmail: firstValue(raw, ["Customer Email", "Email", "Customer email"]),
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
