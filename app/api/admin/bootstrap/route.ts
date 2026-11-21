import { timingSafeEqual } from "node:crypto"
import { auth } from "@/lib/auth"

const ADMIN_EMAIL = "admin@carrefour-ops.local"

function matchesBootstrapPassword(password: string, expected: string) {
  const passwordBuffer = Buffer.from(password)
  const expectedBuffer = Buffer.from(expected)
  return passwordBuffer.length === expectedBuffer.length && timingSafeEqual(passwordBuffer, expectedBuffer)
}

export async function POST(request: Request) {
  const expectedPassword = process.env.OPS_ADMIN_BOOTSTRAP_PASSWORD
  if (!expectedPassword) {
    return Response.json({ message: "Configuration indisponible." }, { status: 503 })
  }

  const payload = await request.json().catch(() => null)
  const password = typeof payload?.password === "string" ? payload.password : ""
  if (!matchesBootstrapPassword(password, expectedPassword)) {
    return Response.json({ message: "Identifiants invalides." }, { status: 401 })
  }

  try {
    const availability = await auth.api.isUsernameAvailable({ body: { username: "admin" } })
    if (!availability.available) return Response.json({ ready: true })

    const result = await auth.api.signUpEmail({
      body: {
        email: ADMIN_EMAIL,
        name: "Administrateur",
        password,
        username: "admin",
      },
    })

    if (!result) return Response.json({ message: "Création du compte impossible." }, { status: 400 })
    return Response.json({ ready: true })
  } catch {
    return Response.json({ message: "Création du compte impossible." }, { status: 400 })
  }
}
