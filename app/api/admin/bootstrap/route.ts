import { timingSafeEqual } from "node:crypto"
import { auth } from "@/lib/auth"

const ADMIN_EMAIL = "admin@carrefour-ops.local"

function matchesBootstrapPassword(password: string, expected: string) {
  const passwordBuffer = Buffer.from(password)
  const expectedBuffer = Buffer.from(expected)
  return passwordBuffer.length === expectedBuffer.length && timingSafeEqual(passwordBuffer, expectedBuffer)
}

export async function POST(request: Request) {
  const payload = await request.json().catch(() => null)
  const password = typeof payload?.password === "string" ? payload.password : ""

  try {
    const availability = await auth.api.isUsernameAvailable({ body: { username: "admin" } })
    if (!availability.available) return Response.json({ ready: true })

    const expectedPassword = process.env.OPS_ADMIN_BOOTSTRAP_PASSWORD
    if (!expectedPassword || !matchesBootstrapPassword(password, expectedPassword)) {
      return Response.json({ message: "Identifiants invalides." }, { status: 401 })
    }

    await auth.api.signUpEmail({
      body: {
        email: ADMIN_EMAIL,
        name: "Équipe opérations",
        password,
        username: "admin",
      },
    })

    return Response.json({ ready: true })
  } catch {
    return Response.json({ message: "Création du compte impossible." }, { status: 400 })
  }
}
