import { toNextJsHandler } from "better-auth/next-js"
import { auth } from "@/lib/auth"

const authHandler = toNextJsHandler(auth)

export const GET = authHandler.GET

export async function POST(request: Request) {
  if (new URL(request.url).pathname.endsWith("/sign-up/email")) {
    return Response.json(
      { code: "SIGNUP_NOT_ALLOWED", message: "Le compte partagé de l’équipe est le seul compte autorisé." },
      { status: 403 },
    )
  }

  return authHandler.POST(request)
}
