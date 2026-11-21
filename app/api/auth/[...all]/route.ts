import { toNextJsHandler } from "better-auth/next-js"
import { auth } from "@/lib/auth"

const authHandler = toNextJsHandler(auth)

export const GET = authHandler.GET

export async function POST(request: Request) {
  if (new URL(request.url).pathname.endsWith("/sign-up/email")) {
    const allowedDomains = new Set(
      (process.env.OPS_ALLOWED_EMAIL_DOMAINS ?? "")
        .split(",")
        .map((domain) => domain.trim().toLocaleLowerCase())
        .filter(Boolean),
    )
    const payload = await request.clone().json().catch(() => null)
    const email = typeof payload?.email === "string" ? payload.email.trim().toLocaleLowerCase() : ""
    const domain = email.split("@").at(-1) ?? ""

    if (!allowedDomains.size || !domain || !allowedDomains.has(domain)) {
      return Response.json(
        { code: "SIGNUP_NOT_ALLOWED", message: "La création de compte est réservée aux domaines autorisés." },
        { status: 403 },
      )
    }
  }

  return authHandler.POST(request)
}
