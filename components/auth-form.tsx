"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { authClient } from "@/lib/auth-client"

export function AuthForm() {
  const router = useRouter()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (username.trim().toLowerCase() === "admin") {
        const bootstrap = await fetch("/api/admin/bootstrap", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password }),
        })
        if (!bootstrap.ok) {
          setError(bootstrap.status === 401
            ? "Le mot de passe d’initialisation ne correspond pas à l’environnement Preview."
            : "Impossible d’initialiser le compte dans cette version. Vérifiez la base de données de l’environnement Preview.")
          return
        }
      }

      const result = await authClient.signIn.username({ username, password })
      if (result.error) {
        setError("Nom d’utilisateur ou mot de passe invalide.")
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
        <h1 id="auth-heading">Connexion de l’équipe</h1>
        <p className="auth-intro">Utilisez le nom d’utilisateur et le mot de passe partagés pour accéder à la supervision des magasins.</p>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label>Nom d’utilisateur<input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required /></label>
          <label>Mot de passe<input type="password" autoComplete="current-password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="feature-primary auth-submit" type="submit" disabled={loading}>
            {loading ? "Connexion…" : "Se connecter"}
          </button>
        </form>

        <p className="auth-switch"><a href="/recover-password">Mot de passe oublié ?</a></p>
        <p className="auth-security">Compte partagé de l’équipe · accès sécurisé</p>
      </section>
    </main>
  )
}
