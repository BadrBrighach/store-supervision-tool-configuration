import "server-only"
import { DEFAULT_PROMO_CODE } from "@/lib/constants"
import type { OpsOrder, Store } from "@/lib/types"
import { mockOrders, mockStores } from "./mock"
import { BackofficeConfigurationError, BackofficeContractMissingError } from "./types"

function useMockData() {
  return process.env.USE_MOCK === "true" || (process.env.NODE_ENV === "development" && process.env.USE_MOCK !== "false")
}

// TODO: wire live requests and Zod response schemas after the backoffice contract and sample JSON are supplied.
function assertLiveContract(): never {
  if (!process.env.BACKOFFICE_URL || !process.env.BACKOFFICE_TOKEN) throw new BackofficeConfigurationError()
  throw new BackofficeContractMissingError()
}

export async function getStores(): Promise<Store[]> {
  if (useMockData()) return mockStores
  assertLiveContract()
}

export async function getStoreSlots(storeId: string): Promise<Store["slots"] | null> {
  if (useMockData()) return mockStores.find((store) => store.id === storeId)?.slots ?? null
  assertLiveContract()
}

export async function getOrder(orderNumber: string): Promise<OpsOrder | null> {
  if (useMockData()) return mockOrders.find((order) => order.orderNumber.toLocaleLowerCase() === orderNumber.trim().toLocaleLowerCase()) ?? null
  assertLiveContract()
}

export async function searchOrders(query: string): Promise<OpsOrder[]> {
  if (useMockData()) {
    const normalized = query.trim().toLocaleLowerCase()
    return mockOrders.filter((order) => [order.orderNumber, order.email, order.phone].some((value) => value.toLocaleLowerCase().includes(normalized)))
  }
  assertLiveContract()
}

export async function getOrdersByPromo(promoCode = DEFAULT_PROMO_CODE): Promise<OpsOrder[]> {
  if (useMockData()) {
    const normalized = promoCode.trim().toLocaleLowerCase()
    return mockOrders.filter((order) => order.promoCode?.trim().toLocaleLowerCase() === normalized)
  }
  assertLiveContract()
}
