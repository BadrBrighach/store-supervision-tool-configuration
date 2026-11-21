"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { authClient } from "@/lib/auth-client"

export function AuthForm({ mode, allowedSignUp = false }: { mode: "sign-in" | "sign-up"; allowedSignUp?: boolean }) {
  const router = useRouter()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const isSignUp = mode === "sign-up"

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (!isSignUp && username.trim().toLowerCase() === "admin") {
        const bootstrap = await fetch("/api/admin/bootstrap", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        })
        if (!bootstrap.ok) {
          setError("Impossible de valider ces informations. Vérifiez votre saisie ou contactez l’administrateur de l’équipe.")
          return
        }
      }

      const result = isSignUp
        ? await authClient.signUp.email({ email, password, name, username })
        : await authClient.signIn.username({ username, password })
      if (result.error) {
        setError("Impossible de valider ces informations. Vérifiez votre saisie ou contactez l’administrateur de l’équipe.")
        return
      }
      router.replace("/")
      router.refresh()
    } catch {
      setError("Une erreur est survenue. Réessayez dans un instant.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="auth-heading">
        <a className="auth-brand" href="/sign-in" aria-label="Carrefour Hyper Ops">
          <span className="brand-mark auth-mark"><span>c</span></span>
          <span>Carrefour Hyper <small>OPS · MAROC</small></span>
        </a>
        <span className="eyebrow">ESPACE OPÉRATIONS</span>
        <h1 id="auth-heading">{isSignUp ? "Créer un accès équipe" : "Ravi de vous revoir"}</h1>
        <p className="auth-intro">{isSignUp ? "Accès réservé aux domaines d’e-mail autorisés." : "Connectez-vous pour accéder à la supervision des magasins."}</p>

        {isSignUp && !allowedSignUp ? (
          <div className="auth-notice" role="status">Les inscriptions sont temporairement désactivées. Aucun domaine d’équipe n’a été autorisé.</div>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit}>
            {isSignUp && <label>Nom complet<input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required /></label>}
            {isSignUp && <label>Nom d’utilisateur<input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required /></label>}
            {isSignUp ? (
              <label>Adresse e-mail<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
            ) : (
              <label>Nom d’utilisateur<input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required /></label>
            )}
            <label>Mot de passe<input type="password" autoComplete={isSignUp ? "new-password" : "current-password"} minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="feature-primary auth-submit" type="submit" disabled={loading}>
              {loading ? "Connexion…" : isSignUp ? "Créer mon accès" : "Se connecter"}
            </button>
          </form>
        )}

        <p className="auth-switch">{isSignUp ? "Déjà membre ?" : "Pas encore d’accès ?"} <Link href={isSignUp ? "/sign-in" : "/sign-up"}>{isSignUp ? "Se connecter" : "Demander un compte"}</Link></p>
        <p className="auth-security">Authentification sécurisée · sessions chiffrées</p>
      </section>
    </main>
  )
}
