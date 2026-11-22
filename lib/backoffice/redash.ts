import "server-only"

export type RedashOrder = {
  orderDate: string
  orderTimestamp: number
  orderNumber: string
  customerId: string
  store: string
  status: string
  initialAmount: number
  totalPaid: number
  deliveryDay: string
  deliveryStart: string
  deliveryEnd: string
  productCount: number
  deliveryType: string
  organization: string
  cancelReason: string
  raw: Record<string, string>
}

type RedashTable = { headers: string[]; rows: Record<string, string>[] }

let cachedTable: { expiresAt: number; table: RedashTable } | null = null

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ""
  let quoted = false

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"'
        index += 1
      } else if (char === '"') {
        quoted = false
      } else {
        field += char
      }
    } else if (char === '"') {
      quoted = true
    } else if (char === ",") {
      row.push(field)
      field = ""
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1
      row.push(field)
      if (row.some((value) => value.length > 0)) rows.push(row)
      row = []
      field = ""
    } else {
      field += char
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    if (row.some((value) => value.length > 0)) rows.push(row)
  }

  return rows
}

function parseAmount(value: string | undefined): number {
  if (!value?.trim()) return 0
  const normalized = value.trim().replace(/\s/g, "").replace(/,/g, ".")
  const amount = Number(normalized)
  return Number.isFinite(amount) ? amount : 0
}

function parseDate(value: string | undefined): { date: string; timestamp: number } | null {
  const match = value?.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/)
  if (!match) return null
  const [, day, month, rawYear, hour = "0", minute = "0", second = "0"] = match
  const year = rawYear.length === 2 ? 2000 + Number(rawYear) : Number(rawYear)
  const date = `${year.toString().padStart(4, "0")}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`
  const timestamp = Date.UTC(year, Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second))
  const parsed = new Date(timestamp)
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== Number(month) - 1 || parsed.getUTCDate() !== Number(day)) return null
  return { date, timestamp }
}

async function getRedashTable(): Promise<RedashTable> {
  if (cachedTable && cachedTable.expiresAt > Date.now()) return cachedTable.table

  const apiKey = process.env.api_key
  if (!apiKey) throw new Error("La clé serveur Redash n’est pas configurée.")

  const url = new URL("https://redash-ro-live.bringo.ro/api/queries/4441/results.csv")
  url.searchParams.set("api_key", apiKey)

  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20_000) })
  if (!response.ok) throw new Error(`Redash a répondu avec le statut ${response.status}.`)

  const parsed = parseCsv(await response.text())
  const headers = parsed.shift()?.map((header, index) => index === 0 ? header.replace(/^\uFEFF/, "") : header) ?? []
  if (!headers.includes("Order Date") || !headers.includes("Order Number") || !headers.includes("Store") || !headers.includes("Status")) {
    throw new Error("Le format de la requête Redash ne contient pas les colonnes de commandes attendues.")
  }

  const table = {
    headers,
    rows: parsed.map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]))),
  }
  cachedTable = { table, expiresAt: Date.now() + 15_000 }
  return table
}

export async function getRedashOrders(): Promise<{ headers: string[]; orders: RedashOrder[] }> {
  const table = await getRedashTable()
  const orders = table.rows.flatMap((raw): RedashOrder[] => {
    const parsedDate = parseDate(raw["Order Date"])
    if (!parsedDate) return []
    return [{
      orderDate: parsedDate.date,
      orderTimestamp: parsedDate.timestamp,
      orderNumber: raw["Order Number"]?.trim() ?? "",
      customerId: raw["Customer id"]?.trim() ?? "",
      store: raw.Store?.trim() || "Magasin non renseigné",
      status: raw.Status?.trim() || "unknown",
      initialAmount: parseAmount(raw["Initial Amount"]),
      totalPaid: parseAmount(raw["Total Amount Paid"]),
      deliveryDay: raw["Day Of Delivery"]?.trim() ?? "",
      deliveryStart: raw["Debut De Creneau"]?.trim() ?? "",
      deliveryEnd: raw["Fin De Creneau"]?.trim() ?? "",
      productCount: parseAmount(raw["Number Of Products"]),
      deliveryType: raw["Delivery Type"]?.trim() ?? "",
      organization: raw.Organization?.trim() ?? "",
      cancelReason: raw.Cancel_reason?.trim() ?? "",
      raw,
    }]
  })

  return { headers: table.headers, orders }
}

export function isCancelledStatus(status: string): boolean {
  const normalized = status.trim().toLocaleLowerCase("fr")
  return normalized.includes("cancel") || normalized.includes("annul")
}

export function serializeCsv(headers: string[], rows: Record<string, string>[]): string {
  const safeCell = (value: string) => {
    const protectedValue = /^[\s]*[=+@\-]/.test(value) ? `'${value}` : value
    return `"${protectedValue.replace(/"/g, '""')}"`
  }
  return [headers, ...rows.map((row) => headers.map((header) => row[header] ?? ""))]
    .map((values) => values.map((value) => safeCell(String(value))).join(","))
    .join("\r\n")
}
