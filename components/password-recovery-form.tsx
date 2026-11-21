"use client"

import { useState } from "react"

const DEFAULT_ACCOUNT_EMAIL = "badrbrighach12@gmail.com"

export function PasswordRecoveryForm() {
  const [recoverySecret, setRecoverySecret] = useState("")
  const [email, setEmail] = useState(DEFAULT_ACCOUNT_EMAIL)
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [complete, setComplete] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (newPassword !== confirmPassword) {
      setError("Les mots de passe ne correspondent pas.")
      return
    }

    setLoading(true)
    try {
      const response = await fetch("/api/admin/recover-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recoverySecret, email, newPassword }),
      })
      const result = await response.json().catch(() => null)

      if (!response.ok) {
        setError(result?.message ?? "La récupération du compte a échoué.")
        return
      }

      setRecoverySecret("")
      setNewPassword("")
      setConfirmPassword("")
      setComplete(true)
    } catch {
      setError("Une erreur est survenue. Réessayez dans un instant.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="recovery-heading">
        <a className="auth-brand" href="/sign-in" aria-label="Carrefour Hyper Ops">
          <span className="brand-mark auth-mark"><span>c</span></span>
          <span>Carrefour Hyper <small>OPS · MAROC</small></span>
        </a>
        <span className="eyebrow">RÉCUPÉRATION SÉCURISÉE</span>
        <h1 id="recovery-heading">Réinitialiser le compte</h1>

        {complete ? (
          <>
            <p className="auth-success" role="status">
              Le mot de passe a été réinitialisé et l’adresse du compte a été mise à jour. Toutes les sessions précédentes ont été fermées.
            </p>
            <div className="auth-notice">
              L’adresse n’a pas été vérifiée par e-mail. Après votre reconnexion, retirez ou remplacez la clé OPS_ADMIN_RECOVERY_SECRET dans les variables du projet.
            </div>
            <a className="feature-primary auth-submit auth-return" href="/sign-in">Retour à la connexion</a>
          </>
        ) : (
          <>
            <p className="auth-intro">
              Saisissez la clé secrète ajoutée aux variables du projet, votre adresse e-mail et un nouveau mot de passe.
            </p>
            <div className="auth-notice">
              Cette clé ne fonctionne qu’une fois. Conservez-la privée et retirez-la des variables du projet après la récupération.
            </div>
            <form className="auth-form" onSubmit={handleSubmit}>
              <label htmlFor="recovery-secret">
                Clé de récupération
                <input
                  id="recovery-secret"
                  type="password"
                  autoComplete="off"
                  value={recoverySecret}
                  onChange={(event) => setRecoverySecret(event.target.value)}
                  minLength={24}
                  maxLength={256}
                  required
                />
              </label>
              <label htmlFor="recovery-email">
                Adresse e-mail du compte
                <input
                  id="recovery-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  maxLength={254}
                  required
                />
              </label>
              <label htmlFor="new-password">
                Nouveau mot de passe
                <input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  minLength={12}
                  maxLength={128}
                  required
                />
              </label>
              <label htmlFor="confirm-password">
                Confirmer le mot de passe
                <input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  minLength={12}
                  maxLength={128}
                  required
                />
              </label>
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button className="feature-primary auth-submit" type="submit" disabled={loading}>
                {loading ? "Réinitialisation…" : "Réinitialiser le mot de passe"}
              </button>
            </form>
            <p className="auth-switch"><a href="/sign-in">Retour à la connexion</a></p>
          </>
        )}
      </section>
    </main>
  )
}
