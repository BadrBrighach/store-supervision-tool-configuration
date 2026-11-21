"use client"

import { useState } from "react"
import useSWR from "swr"
import { Check, CircleHelp, KeyRound, Map, Save, Server, Timer } from "lucide-react"
import type { PreferencesResponse } from "@/lib/types"

const fetcher = async (url: string) => {
  const response = await fetch(url)
  if (!response.ok) throw new Error("Impossible de charger les paramètres.")
  return response.json() as Promise<PreferencesResponse>
}

export function SettingsScreen({ demoMode = false }: { demoMode?: boolean }) {
  const { data, error, mutate } = useSWR("/api/preferences", fetcher)
  const [promoCode, setPromoCode] = useState<string | null>(null)
  const [refreshSeconds, setRefreshSeconds] = useState<number | null>(null)
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle")
  const preferences = data?.preferences
  const selectedPromo = promoCode ?? preferences?.promoCode ?? "OFFRE 1ÈRE COMMANDE"
  const selectedRefresh = refreshSeconds ?? preferences?.refreshSeconds ?? 30

  async function save() {
    setSaveState("saving")
    try {
      const response = await fetch("/api/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promoCode: selectedPromo, refreshSeconds: selectedRefresh, zoneMode: "circle" }),
      })
      if (!response.ok) throw new Error("Save failed")
      await mutate()
      setSaveState("saved")
    } catch {
      setSaveState("error")
    }
  }

  return (
    <section className="feature-page" aria-labelledby="settings-title">
      <div className="feature-heading"><div><span className="eyebrow">CONFIGURATION ÉQUIPE</span><h1 id="settings-title">Paramètres</h1><p>Réglez l’actualisation et consultez l’état des intégrations.</p></div><button className="feature-primary" type="button" onClick={save} disabled={!data || saveState === "saving" || demoMode}><Save />{demoMode ? "Démo non enregistrable" : saveState === "saving" ? "Enregistrement…" : "Enregistrer"}</button></div>
      {error && <div className="feature-alert" role="alert">{error.message}</div>}
      {demoMode && <div className="feature-alert" role="status">Mode démo : les réglages sont fictifs et ne sont pas enregistrés.</div>}
      {saveState === "saved" && <div className="save-confirmation" role="status"><Check /> Paramètres enregistrés pour votre compte.</div>}
      {saveState === "error" && <div className="feature-alert" role="alert">L’enregistrement a échoué. Réessayez.</div>}
      <div className="settings-layout">
        <div className="settings-main">
          <section className="feature-card settings-card"><div className="feature-card-heading"><div className="feature-icon feature-icon-amber"><KeyRound /></div><div><h2>Détection des codes promo</h2><p>Le code suivi est comparé aux commandes rattachées à une même adresse.</p></div></div><label className="field-label" htmlFor="promo-code">Code de première commande</label><input className="feature-input" id="promo-code" maxLength={80} value={selectedPromo} onChange={(event) => setPromoCode(event.target.value)} placeholder="OFFRE 1ÈRE COMMANDE" /><p className="field-help">Les rapprochements sont des signaux à examiner, jamais une décision automatique.</p></section>
          <section className="feature-card settings-card"><div className="feature-card-heading"><div className="feature-icon feature-icon-blue"><Timer /></div><div><h2>Actualisation</h2><p>Fréquence des rafraîchissements automatiques du tableau.</p></div></div><div className="choice-row" role="group" aria-label="Fréquence d’actualisation">{[15, 30, 60, 300].map((seconds) => <button type="button" key={seconds} className={selectedRefresh === seconds ? "choice-button choice-button-selected" : "choice-button"} onClick={() => setRefreshSeconds(seconds)}>{seconds < 60 ? `${seconds} s` : `${seconds / 60} min`}</button>)}</div></section>
          <section className="feature-card settings-card"><div className="feature-card-heading"><div className="feature-icon feature-icon-green"><Map /></div><div><h2>Vérification de zone</h2><p>Distance directe entre les coordonnées Google Maps du client et du magasin, dans un rayon de 21 km.</p></div></div></section>
        </div>
        <aside className="settings-aside">
          <section className="feature-card integration-card"><span className="eyebrow">CONNEXIONS</span><h2>État des services</h2><div className="integration-row"><span className="integration-icon"><Server /></span><div><strong>API backoffice</strong><small>{data?.integrations.backofficeConfigured ? "URL et jeton présents · contrat non confirmé" : "Non configurée"}</small></div><i className={data?.integrations.backofficeConfigured ? "integration-dot integration-dot-warn" : "integration-dot"} /></div><div className="integration-row"><span className="integration-icon"><Map /></span><div><strong>Google Maps</strong><small>{data?.integrations.mapsConfigured ? "Clés configurées" : "Configuration incomplète"}</small></div><i className={data?.integrations.mapsConfigured ? "integration-dot integration-dot-ok" : "integration-dot"} /></div><p className="integration-footnote">L’URL et le jeton restent des variables serveur. Ils ne sont jamais renvoyés au navigateur.</p></section>
          <section className="feature-card integration-card"><span className="eyebrow">SÉCURITÉ</span><h2>{demoMode ? "Mode démonstration" : "Accès équipe uniquement"}</h2><div className="security-note"><KeyRound /><p>{demoMode ? "Sans connexion, seules les données fictives sont accessibles. Les API réelles restent protégées." : "Les sessions sont gérées côté serveur. Un seul compte partagé donne accès aux fonctions de supervision de l’équipe."}</p></div></section>
        </aside>
      </div>
      <div className="settings-help"><CircleHelp /><p>{demoMode ? "Les préférences de démonstration ne sont pas enregistrées. Les secrets d’API se gèrent dans les variables du projet, jamais dans cette page." : "Les paramètres sont enregistrés dans Neon et isolés par compte. Les secrets d’API se gèrent dans les variables du projet, jamais dans cette page."}</p></div>
    </section>
  )
}
