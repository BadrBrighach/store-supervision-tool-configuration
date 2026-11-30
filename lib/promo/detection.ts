import { distanceKm, normalizeAddress } from "@/lib/ops-domain"
import type {
  PromoDetectionOptions,
  PromoGroup,
  PromoOrder,
  PromoRiskLevel,
  PromoSignalDetail,
  PromoSignalId,
  PromoSignalWeights,
  PromoWatchlistEntry,
} from "./types"

export const DEFAULT_PROMO_WEIGHTS: PromoSignalWeights = {
  gpsCluster: 40,
  addressMatch: 15,
  firstOrderCoupon: 25,
  samePhone: 30,
  nearPhone: 20,
  emailPattern: 15,
  nameSimilarity: 15,
  paymentCard: 25,
  deviceId: 25,
  recentAccount: 10,
  closeOrders: 10,
  watchlist: 50,
}

export const DEFAULT_PROMO_DETECTION_OPTIONS: PromoDetectionOptions = {
  radiusMeters: 50,
  minimumAccounts: 2,
  weights: DEFAULT_PROMO_WEIGHTS,
  thresholds: { medium: 35, high: 65 },
  firstOrderCouponCodes: ["OFFRE 1ÈRE COMMANDE"],
  watchlist: [],
}

const signalLabels: Record<PromoSignalId, string> = {
  gpsCluster: "Groupe GPS",
  addressMatch: "Adresse similaire",
  firstOrderCoupon: "Coupon première commande partagé",
  samePhone: "Même téléphone",
  nearPhone: "Téléphones proches",
  emailPattern: "Motif d’e-mails similaire",
  nameSimilarity: "Noms proches",
  paymentCard: "Même carte (4 derniers chiffres)",
  deviceId: "Même appareil",
  recentAccount: "Compte récent",
  closeOrders: "Commandes rapprochées dans le temps",
  watchlist: "Correspondance avec la surveillance",
}

const strongSignals = new Set<PromoSignalId>([
  "gpsCluster",
  "firstOrderCoupon",
  "samePhone",
  "nearPhone",
  "paymentCard",
  "deviceId",
  "watchlist",
])

const PHONE_EDIT_DISTANCE = 2
const MIN_PHONE_LENGTH = 8
const CLOSE_ORDER_WINDOW_MS = 48 * 60 * 60 * 1000
const RECENT_ACCOUNT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

function normalizeIdentity(value: string): string {
  return normalizeAddress(value)
}

function normalizePhone(value: string): string {
  let digits = value.replace(/\D/g, "")
  if (digits.startsWith("00")) digits = digits.slice(2)
  if (digits.startsWith("212") && digits.length >= 11) digits = digits.slice(3)
  if (digits.startsWith("0") && digits.length >= 10) digits = digits.slice(1)
  return digits
}

function phoneDistanceWithin(first: string, second: string, maximum: number): boolean {
  if (first.length !== second.length || first.length < MIN_PHONE_LENGTH) return false
  let previous = Array.from({ length: second.length + 1 }, (_, index) => index)
  for (let row = 1; row <= first.length; row += 1) {
    const current = [row]
    let rowMinimum = row
    for (let column = 1; column <= second.length; column += 1) {
      const cost = first[row - 1] === second[column - 1] ? 0 : 1
      const value = Math.min(current[column - 1] + 1, previous[column] + 1, previous[column - 1] + cost)
      current.push(value)
      rowMinimum = Math.min(rowMinimum, value)
    }
    if (rowMinimum > maximum) return false
    previous = current
  }
  return previous[second.length] <= maximum
}

function emailPatternMatches(first: string, second: string): boolean {
  const [firstLocal, firstDomain, extraFirst] = first.trim().toLocaleLowerCase("fr").split("@")
  const [secondLocal, secondDomain, extraSecond] = second.trim().toLocaleLowerCase("fr").split("@")
  if (!firstLocal || !secondLocal || !firstDomain || firstDomain !== secondDomain || extraFirst || extraSecond) return false
  const firstMatch = firstLocal.match(/^(.{3,}?)\d+$/u)
  const secondMatch = secondLocal.match(/^(.{3,}?)\d+$/u)
  return Boolean(firstMatch && secondMatch && firstMatch[1] === secondMatch[1])
}

function jaroWinkler(firstValue: string, secondValue: string): number {
  const first = firstValue.replace(/\s+/g, "")
  const second = secondValue.replace(/\s+/g, "")
  if (!first || !second) return 0
  if (first === second) return 1
  if (first.length < 4 || second.length < 4) return 0
  const matchDistance = Math.max(0, Math.floor(Math.max(first.length, second.length) / 2) - 1)
  const firstMatches = new Array(first.length).fill(false)
  const secondMatches = new Array(second.length).fill(false)
  let matches = 0

  for (let firstIndex = 0; firstIndex < first.length; firstIndex += 1) {
    const start = Math.max(0, firstIndex - matchDistance)
    const end = Math.min(firstIndex + matchDistance + 1, second.length)
    for (let secondIndex = start; secondIndex < end; secondIndex += 1) {
      if (secondMatches[secondIndex] || first[firstIndex] !== second[secondIndex]) continue
      firstMatches[firstIndex] = true
      secondMatches[secondIndex] = true
      matches += 1
      break
    }
  }
  if (matches === 0) return 0

  let transpositions = 0
  let secondIndex = 0
  for (let firstIndex = 0; firstIndex < first.length; firstIndex += 1) {
    if (!firstMatches[firstIndex]) continue
    while (!secondMatches[secondIndex]) secondIndex += 1
    if (first[firstIndex] !== second[secondIndex]) transpositions += 1
    secondIndex += 1
  }
  const jaro = (matches / first.length + matches / second.length + (matches - transpositions / 2) / matches) / 3
  let prefix = 0
  while (prefix < Math.min(4, first.length, second.length) && first[prefix] === second[prefix]) prefix += 1
  return jaro + prefix * 0.1 * (1 - jaro)
}

function sameCoupon(first: PromoOrder, second: PromoOrder, options: PromoDetectionOptions): boolean {
  const codes = new Set(options.firstOrderCouponCodes.map(normalizeIdentity))
  const firstCode = normalizeIdentity(first.promoCode ?? "")
  const secondCode = normalizeIdentity(second.promoCode ?? "")
  const firstIsFirstOrder = first.firstOrderCoupon ?? (firstCode !== "" && codes.has(firstCode))
  const secondIsFirstOrder = second.firstOrderCoupon ?? (secondCode !== "" && codes.has(secondCode))
  return firstIsFirstOrder && secondIsFirstOrder && firstCode !== "" && firstCode === secondCode
}

function watchlistMatches(order: PromoOrder, entry: PromoWatchlistEntry): boolean {
  const expected = normalizeIdentity(entry.value)
  if (!expected) return false
  switch (entry.type) {
    case "phone": {
      const phone = normalizePhone(order.phone ?? "")
      return phone !== "" && phone === normalizePhone(entry.value)
    }
    case "email":
      return normalizeIdentity(order.email ?? "") === expected
    case "address":
      return normalizeIdentity(order.address ?? "") === expected
    case "customerId":
      return normalizeIdentity(order.customerId) === expected
    case "name":
      return normalizeIdentity(order.customerName ?? "") === expected
    case "gps":
      return Boolean(order.coordinates && entry.coordinates && distanceKm(order.coordinates, entry.coordinates) * 1000 <= (entry.radiusMeters ?? 50))
  }
}

function matchedWatchlistEntry(first: PromoOrder, second: PromoOrder, watchlist: PromoWatchlistEntry[]): PromoWatchlistEntry | undefined {
  return watchlist.find((entry) => watchlistMatches(first, entry) && watchlistMatches(second, entry))
}

function getRecentAccountSignal(order: PromoOrder): boolean {
  if (!order.accountCreatedAt) return false
  const createdAt = Date.parse(order.accountCreatedAt)
  return Number.isFinite(createdAt) && order.orderTimestamp >= createdAt && order.orderTimestamp - createdAt < RECENT_ACCOUNT_WINDOW_MS
}

function addIndexPairs(indexes: Map<string, number[]>, orderIndex: number, key: string): void {
  if (!key) return
  const bucket = indexes.get(key)
  if (bucket) bucket.push(orderIndex)
  else indexes.set(key, [orderIndex])
}

function createWildcardSignatures(value: string, maximumWildcards = PHONE_EDIT_DISTANCE): string[] {
  const signatures = new Set([value])
  const addWithWildcards = (positions: number[]) => {
    const characters = [...value]
    positions.forEach((position) => { characters[position] = "*" })
    signatures.add(characters.join(""))
  }
  for (let first = 0; first < value.length; first += 1) {
    addWithWildcards([first])
    if (maximumWildcards < 2) continue
    for (let second = first + 1; second < value.length; second += 1) addWithWildcards([first, second])
  }
  return [...signatures]
}

function candidatePairs(orders: PromoOrder[], radiusMeters: number): Set<string> {
  const pairs = new Set<string>()
  const addPair = (first: number, second: number) => {
    if (first === second || orders[first].customerId === orders[second].customerId) return
    const low = Math.min(first, second)
    const high = Math.max(first, second)
    pairs.add(`${low}:${high}`)
  }
  const indexes = new Map<string, number[]>()
  const addBucket = (index: number, key: string) => addIndexPairs(indexes, index, key)

  orders.forEach((order, index) => {
    const phone = normalizePhone(order.phone ?? "")
    if (phone.length >= MIN_PHONE_LENGTH) {
      for (const signature of createWildcardSignatures(phone)) addBucket(index, `phone:${signature}`)
    }
    const email = order.email?.trim().toLocaleLowerCase("fr") ?? ""
    const local = email.split("@")[0] ?? ""
    const domain = email.split("@")[1] ?? ""
    const emailBase = local.match(/^(.{3,}?)\d+$/u)?.[1]
    if (emailBase && domain) addBucket(index, `email:${domain}:${emailBase}`)
    const address = normalizeIdentity(order.address ?? "")
    if (address.length >= 6) addBucket(index, `address:${address}`)
    const name = normalizeIdentity(order.customerName ?? "").replace(/\s+/g, "")
    if (name.length >= 4) {
      for (const signature of createWildcardSignatures(name)) addBucket(index, `name:${signature}`)
    }
    const coupon = normalizeIdentity(order.promoCode ?? "")
    if (coupon) addBucket(index, `coupon:${coupon}`)
    const card = (order.cardLast4 ?? "").replace(/\D/g, "")
    if (card.length === 4) addBucket(index, `card:${card}`)
    const device = normalizeIdentity(order.deviceId ?? "")
    if (device) addBucket(index, `device:${device}`)
  })

  for (const bucket of indexes.values()) {
    for (let first = 0; first < bucket.length; first += 1) {
      for (let second = first + 1; second < bucket.length; second += 1) addPair(bucket[first], bucket[second])
    }
  }

  const latitudeCellSize = Math.max(radiusMeters, 1) / 111_320
  const latitudeBuckets = new Map<number, number[]>()
  orders.forEach((order, index) => {
    if (!order.coordinates) return
    const cell = Math.floor(order.coordinates.lat / latitudeCellSize)
    for (const nearbyCell of [cell - 1, cell, cell + 1]) {
      for (const candidateIndex of latitudeBuckets.get(nearbyCell) ?? []) {
        if (distanceKm(order.coordinates, orders[candidateIndex].coordinates!) * 1000 <= radiusMeters) addPair(index, candidateIndex)
      }
    }
    const bucket = latitudeBuckets.get(cell)
    if (bucket) bucket.push(index)
    else latitudeBuckets.set(cell, [index])
  })

  return pairs
}

function getPairSignals(first: PromoOrder, second: PromoOrder, options: PromoDetectionOptions): Set<PromoSignalId> {
  const signals = new Set<PromoSignalId>()
  const normalizedPhone = [normalizePhone(first.phone ?? ""), normalizePhone(second.phone ?? "")]
  const coordinatesMatch = Boolean(first.coordinates && second.coordinates && distanceKm(first.coordinates, second.coordinates) * 1000 <= options.radiusMeters)

  if (coordinatesMatch) signals.add("gpsCluster")
  const firstAddress = normalizeIdentity(first.address ?? "")
  if (firstAddress.length >= 6 && firstAddress === normalizeIdentity(second.address ?? "")) signals.add("addressMatch")
  if (sameCoupon(first, second, options)) signals.add("firstOrderCoupon")
  if (normalizedPhone[0] && normalizedPhone[0] === normalizedPhone[1]) signals.add("samePhone")
  else if (phoneDistanceWithin(normalizedPhone[0], normalizedPhone[1], PHONE_EDIT_DISTANCE)) signals.add("nearPhone")
  if (emailPatternMatches(first.email ?? "", second.email ?? "")) signals.add("emailPattern")
  const firstName = normalizeIdentity(first.customerName ?? "")
  const secondName = normalizeIdentity(second.customerName ?? "")
  if (jaroWinkler(firstName, secondName) >= 0.92) signals.add("nameSimilarity")
  const firstCard = (first.cardLast4 ?? "").replace(/\D/g, "")
  if (firstCard.length === 4 && firstCard === (second.cardLast4 ?? "").replace(/\D/g, "")) signals.add("paymentCard")
  const firstDevice = normalizeIdentity(first.deviceId ?? "")
  if (firstDevice && firstDevice === normalizeIdentity(second.deviceId ?? "")) signals.add("deviceId")
  if (matchedWatchlistEntry(first, second, options.watchlist)) signals.add("watchlist")
  if (coordinatesMatch && Math.abs(first.orderTimestamp - second.orderTimestamp) <= CLOSE_ORDER_WINDOW_MS) signals.add("closeOrders")
  return signals
}

function stableHash(value: string): string {
  let hash = 2166136261
  for (const character of value) {
    hash ^= character.codePointAt(0) ?? 0
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, "0")
}

function getRiskLevel(score: number, thresholds: PromoDetectionOptions["thresholds"]): PromoRiskLevel {
  if (score >= thresholds.high) return "high"
  if (score >= thresholds.medium) return "medium"
  return "low"
}

type PromoDetectionInput = Omit<Partial<PromoDetectionOptions>, "weights" | "thresholds"> & {
  weights?: Partial<PromoSignalWeights>
  thresholds?: Partial<PromoDetectionOptions["thresholds"]>
}

function normalizeOptions(options: PromoDetectionInput): PromoDetectionOptions {
  return {
    ...DEFAULT_PROMO_DETECTION_OPTIONS,
    ...options,
    weights: { ...DEFAULT_PROMO_WEIGHTS, ...options.weights },
    thresholds: { ...DEFAULT_PROMO_DETECTION_OPTIONS.thresholds, ...options.thresholds },
    firstOrderCouponCodes: options.firstOrderCouponCodes ?? DEFAULT_PROMO_DETECTION_OPTIONS.firstOrderCouponCodes,
    watchlist: options.watchlist ?? [],
  }
}

export function detectPromoGroups(inputOrders: PromoOrder[], inputOptions: PromoDetectionInput = {}): PromoGroup[] {
  const options = normalizeOptions(inputOptions)
  const orders = inputOrders.filter((order) => order.customerId.trim() !== "")
  const pairs = candidatePairs(orders, options.radiusMeters)
  const pairSignals = new Map<string, Set<PromoSignalId>>()
  const adjacency = new Map<number, Set<number>>()

  for (const key of pairs) {
    const [firstIndex, secondIndex] = key.split(":").map(Number)
    const signals = getPairSignals(orders[firstIndex], orders[secondIndex], options)
    pairSignals.set(key, signals)
    if (![...signals].some((signal) => strongSignals.has(signal))) continue
    const firstNeighbors = adjacency.get(firstIndex) ?? new Set<number>()
    const secondNeighbors = adjacency.get(secondIndex) ?? new Set<number>()
    firstNeighbors.add(secondIndex)
    secondNeighbors.add(firstIndex)
    adjacency.set(firstIndex, firstNeighbors)
    adjacency.set(secondIndex, secondNeighbors)
  }

  const visited = new Set<number>()
  const groups: PromoGroup[] = []
  for (const start of adjacency.keys()) {
    if (visited.has(start)) continue
    const stack = [start]
    const orderIndexes: number[] = []
    visited.add(start)
    while (stack.length) {
      const current = stack.pop()!
      orderIndexes.push(current)
      for (const neighbor of adjacency.get(current) ?? []) {
        if (visited.has(neighbor)) continue
        visited.add(neighbor)
        stack.push(neighbor)
      }
    }

    const groupOrders = orderIndexes.map((index) => orders[index])
    const customerIds = [...new Set(groupOrders.map((order) => order.customerId))].sort((first, second) => first.localeCompare(second))
    if (customerIds.length < options.minimumAccounts) continue

    const groupIndexes = new Set(orderIndexes)
    const signalIds = new Set<PromoSignalId>()
    for (const [key, signals] of pairSignals) {
      const [firstIndex, secondIndex] = key.split(":").map(Number)
      if (groupIndexes.has(firstIndex) && groupIndexes.has(secondIndex)) signals.forEach((signal) => signalIds.add(signal))
    }
    if (groupOrders.some(getRecentAccountSignal)) signalIds.add("recentAccount")
    if (groupOrders.some((order) => options.watchlist.some((entry) => watchlistMatches(order, entry)))) signalIds.add("watchlist")

    const signals: PromoSignalDetail[] = [...signalIds]
      .map((id) => ({ id, label: signalLabels[id], points: options.weights[id] }))
      .sort((first, second) => second.points - first.points || first.id.localeCompare(second.id))
    const riskScore = Math.min(100, signals.reduce((total, signal) => total + signal.points, 0))
    const gpsCells = groupOrders
      .filter((order) => order.coordinates)
      .map((order) => {
        const step = Math.max(options.radiusMeters, 1) / 111_320
        return `${Math.floor(order.coordinates!.lat / step)}:${Math.floor(order.coordinates!.lng / step)}`
      })
      .sort()
    const clusterKey = gpsCells.length ? `gps:${[...new Set(gpsCells)].join("|")}` : `accounts:${customerIds.join("|")}`
    const stableKey = stableHash(`${clusterKey}\u0000${customerIds.join("\u0000")}`)

    groups.push({
      key: stableKey,
      clusterKey,
      customerIds,
      customerCount: customerIds.length,
      orders: groupOrders.sort((first, second) => second.orderTimestamp - first.orderTimestamp),
      riskScore,
      riskLevel: getRiskLevel(riskScore, options.thresholds),
      signals,
    })
  }

  return groups.sort((first, second) => second.riskScore - first.riskScore || second.customerCount - first.customerCount || first.key.localeCompare(second.key))
}
