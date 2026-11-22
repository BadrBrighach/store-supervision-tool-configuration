import { timingSafeEqual, randomUUID } from "node:crypto"
import { and, eq } from "drizzle-orm"
import { hashPassword, verifyPassword } from "better-auth/crypto"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { account, session, user } from "@/lib/db/schema"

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
    const [admin] = await db.select({ id: user.id }).from(user).where(eq(user.username, "admin")).limit(1)
    const expectedPassword = process.env.OPS_ADMIN_BOOTSTRAP_PASSWORD

    if (!admin) {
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
    }

    if (!expectedPassword || !matchesBootstrapPassword(password, expectedPassword)) {
      return Response.json({ ready: true })
    }

    const [credential] = await db
      .select({ userId: account.userId, password: account.password })
      .from(account)
      .where(and(eq(account.userId, admin.id), eq(account.providerId, "credential")))
      .limit(1)

    if (credential?.password && await verifyPassword({ hash: credential.password, password })) {
      return Response.json({ ready: true })
    }

    const passwordHash = await hashPassword(password)
    await db.transaction(async (transaction) => {
      if (credential) {
        await transaction
          .update(account)
          .set({ password: passwordHash, updatedAt: new Date() })
          .where(and(eq(account.userId, admin.id), eq(account.providerId, "credential")))
      } else {
        await transaction.insert(account).values({
          id: randomUUID(),
          accountId: admin.id,
          providerId: "credential",
          userId: admin.id,
          password: passwordHash,
        })
      }
      await transaction.delete(session).where(eq(session.userId, admin.id))
    })

    return Response.json({ ready: true })
  } catch {
    return Response.json({ message: "Création du compte impossible." }, { status: 400 })
  }
}
