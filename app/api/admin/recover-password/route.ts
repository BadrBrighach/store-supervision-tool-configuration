import "server-only"
import { createHmac, timingSafeEqual } from "node:crypto"
import { and, eq, ne } from "drizzle-orm"
import { z } from "zod"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { account, session, user, verification } from "@/lib/db/schema"

export const runtime = "nodejs"

const RECOVERY_STATE_ID = "internal:ops-admin-password-recovery:v1"
const MAX_ATTEMPTS = 5
const WINDOW_MS = 15 * 60 * 1000
const attemptsByAddress = new Map<string, { count: number; resetAt: number }>()
const payloadSchema = z.object({
  recoverySecret: z.string().min(24).max(256),
  email: z.string().trim().email().max(254),
  newPassword: z.string().min(12).max(128),
})

class RecoveryKeyAlreadyUsedError extends Error {}

function getRetryAfter(request: Request) {
  const address =
    request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  const now = Date.now()
  const current = attemptsByAddress.get(address)

  if (current && current.resetAt > now && current.count >= MAX_ATTEMPTS) {
    return Math.ceil((current.resetAt - now) / 1000)
  }

  if (!current || current.resetAt <= now) {
    attemptsByAddress.set(address, { count: 1, resetAt: now + WINDOW_MS })
  } else {
    current.count += 1
  }

  if (attemptsByAddress.size > 1000) {
    for (const [key, value] of attemptsByAddress) {
      if (value.resetAt <= now) attemptsByAddress.delete(key)
    }
  }

  return 0
}

function secretsMatch(provided: string, expected: string) {
  const providedBuffer = Buffer.from(provided)
  const expectedBuffer = Buffer.from(expected)
  return (
    expected.length >= 24 &&
    providedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(providedBuffer, expectedBuffer)
  )
}

function isUniqueConstraintError(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505"
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin")
  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")

  try {
    if (!origin || !host || new URL(origin).host.toLowerCase() !== host.toLowerCase()) {
      return Response.json({ message: "Requête refusée." }, { status: 403 })
    }
  } catch {
    return Response.json({ message: "Requête refusée." }, { status: 403 })
  }

  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return Response.json({ message: "Format de requête invalide." }, { status: 415 })
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0)
  if (Number.isFinite(contentLength) && contentLength > 16_384) {
    return Response.json({ message: "Requête trop volumineuse." }, { status: 413 })
  }

  const retryAfter = getRetryAfter(request)
  if (retryAfter > 0) {
    return Response.json(
      { message: "Trop de tentatives. Réessayez plus tard." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    )
  }

  const parsed = payloadSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return Response.json({ message: "Vérifiez les champs et réessayez." }, { status: 400 })
  }

  const { recoverySecret, newPassword } = parsed.data
  const email = parsed.data.email.toLowerCase()
  const expectedSecret = process.env.OPS_ADMIN_RECOVERY_SECRET
  const authSecret = process.env.BETTER_AUTH_SECRET

  if (!expectedSecret || expectedSecret.length < 24 || !authSecret) {
    return Response.json(
      { message: "La récupération sécurisée n’est pas configurée." },
      { status: 503 },
    )
  }

  if (!secretsMatch(recoverySecret, expectedSecret)) {
    return Response.json({ message: "Clé de récupération invalide ou déjà utilisée." }, { status: 401 })
  }

  try {
    const [admin] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.username, "admin"))
      .limit(1)

    if (!admin) {
      return Response.json({ message: "La récupération du compte a échoué." }, { status: 400 })
    }

    const authContext = await auth.$context
    const passwordHash = await authContext.password.hash(newPassword)
    const recoveryFingerprint = createHmac("sha256", authSecret).update(expectedSecret).digest("hex")
    const now = new Date()
    const recoveryMarkerExpiry = new Date("9999-12-31T23:59:59.999Z")

    await db.transaction(async (transaction) => {
      const claimedRecoveryKey = await transaction
        .insert(verification)
        .values({
          id: RECOVERY_STATE_ID,
          identifier: RECOVERY_STATE_ID,
          value: recoveryFingerprint,
          expiresAt: recoveryMarkerExpiry,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: verification.id,
          set: {
            identifier: RECOVERY_STATE_ID,
            value: recoveryFingerprint,
            expiresAt: recoveryMarkerExpiry,
            updatedAt: now,
          },
          setWhere: ne(verification.value, recoveryFingerprint),
        })
        .returning({ id: verification.id })

      if (claimedRecoveryKey.length === 0) {
        throw new RecoveryKeyAlreadyUsedError()
      }

      await transaction
        .update(user)
        .set({ email, emailVerified: false, updatedAt: now })
        .where(eq(user.id, admin.id))

      const updatedAccounts = await transaction
        .update(account)
        .set({ password: passwordHash, updatedAt: now })
        .where(and(eq(account.userId, admin.id), eq(account.providerId, "credential")))
        .returning({ id: account.id })

      if (updatedAccounts.length === 0) {
        throw new Error("Admin credential account not found")
      }

      await transaction.delete(session).where(eq(session.userId, admin.id))
    })

    return Response.json({ success: true })
  } catch (error) {
    if (error instanceof RecoveryKeyAlreadyUsedError) {
      return Response.json({ message: "Clé de récupération invalide ou déjà utilisée." }, { status: 401 })
    }

    if (isUniqueConstraintError(error)) {
      return Response.json(
        { message: "Cette adresse e-mail ne peut pas être associée au compte." },
        { status: 409 },
      )
    }

    return Response.json({ message: "La récupération du compte a échoué." }, { status: 500 })
  }
}
