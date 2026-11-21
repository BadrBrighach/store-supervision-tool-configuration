import type { Metadata } from "next"
import { PasswordRecoveryForm } from "@/components/password-recovery-form"

export const metadata: Metadata = {
  title: "Récupération du compte | Carrefour Hyper Ops",
  description: "Réinitialisez de façon sécurisée l’accès au compte Carrefour Hyper Ops.",
  robots: { index: false, follow: false },
}

export default function RecoverPasswordPage() {
  return <PasswordRecoveryForm />
}
