import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { AuthForm } from "@/components/auth-form"

export default async function SignUpPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (session?.user) redirect("/")
  const allowedSignUp = Boolean(process.env.OPS_ALLOWED_EMAIL_DOMAINS?.split(",").some((domain) => domain.trim()))
  return <AuthForm mode="sign-up" allowedSignUp={allowedSignUp} />
}
