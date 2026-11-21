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

export function SettingsScreen() {
  const { data, error, mutate } = useSWR("/api/preferences", fetcher)
  const [promoCode, setPromoCode] = useState<string | null>(null)
  const [refreshSeconds, setRefreshSeconds] = useState<number | null>(null)
  const [zoneMode, setZoneMode] = useState<"route" | "circle" | null>(null)
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle")
  const preferences = data?.preferences
  const selectedPromo = promoCode ?? preferences?.promoCode ?? "OFFRE 1ÈRE COMMANDE"
  const selectedRefresh = refreshSeconds ?? preferences?.refreshSeconds ?? 30
  const selectedZoneMode = zoneMode ?? preferences?.zoneMode ?? "route"

  async function save() {
    setSaveState("saving")
    try {
      const response = await fetch("/api/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promoCode: selectedPromo, refreshSeconds: selectedRefresh, zoneMode: selectedZoneMode }),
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
      <div className="feature-heading"><div><span className="eyebrow">CONFIGURATION ÉQUIPE</span><h1 id="settings-title">Paramètres</h1><p>Réglez les seuils et consultez l’état des intégrations.</p></div><button className="feature-primary" type="button" onClick={save} disabled={!data || saveState === "saving"}><Save />{saveState === "saving" ? "Enregistrement…" : "Enregistrer"}</button></div>
      {error && <div className="feature-alert" role="alert">{error.message}</div>}
      {saveState === "saved" && <div className="save-confirmation" role="status"><Check /> Paramètres enregistrés pour votre compte.</div>}
      {saveState === "error" && <div className="feature-alert" role="alert">L’enregistrement a échoué. Réessayez.</div>}
      <div className="settings-layout">
        <div className="settings-main">
          <section className="feature-card settings-card"><div className="feature-card-heading"><div className="feature-icon feature-icon-amber"><KeyRound /></div><div><h2>Détection des codes promo</h2><p>Le code suivi est comparé aux commandes rattachées à une même adresse.</p></div></div><label className="field-label" htmlFor="promo-code">Code de première commande</label><input className="feature-input" id="promo-code" maxLength={80} value={selectedPromo} onChange={(event) => setPromoCode(event.target.value)} placeholder="OFFRE 1ÈRE COMMANDE" /><p className="field-help">Les rapprochements sont des signaux à examiner, jamais une décision automatique.</p></section>
          <section className="feature-card settings-card"><div className="feature-card-heading"><div className="feature-icon feature-icon-blue"><Timer /></div><div><h2>Actualisation</h2><p>Fréquence des rafraîchissements automatiques du tableau.</p></div></div><div className="choice-row" role="group" aria-label="Fréquence d’actualisation">{[15, 30, 60, 300].map((seconds) => <button type="button" key={seconds} className={selectedRefresh === seconds ? "choice-button choice-button-selected" : "choice-button"} onClick={() => setRefreshSeconds(seconds)}>{seconds < 60 ? `${seconds} s` : `${seconds / 60} min`}</button>)}</div></section>
          <section className="feature-card settings-card"><div className="feature-card-heading"><div className="feature-icon feature-icon-green"><Map /></div><div><h2>Mode des zones</h2><p>Le seuil et les limites proviennent de la règle d’équipe.</p></div></div><div className="choice-row" role="group" aria-label="Mode de calcul des zones"><button type="button" className={selectedZoneMode === "route" ? "choice-button choice-button-selected" : "choice-button"} onClick={() => setZoneMode("route")}>Trajet routier ≤ 21 km</button><button type="button" className={selectedZoneMode === "circle" ? "choice-button choice-button-selected" : "choice-button"} onClick={() => setZoneMode("circle")}>Rayon direct ≤ 21 km</button></div></section>
        </div>
        <aside className="settings-aside">
          <section className="feature-card integration-card"><span className="eyebrow">CONNEXIONS</span><h2>État des services</h2><div className="integration-row"><span className="integration-icon"><Server /></span><div><strong>API backoffice</strong><small>{data?.integrations.backofficeConfigured ? "URL et jeton présents · contrat non confirmé" : "Non configurée"}</small></div><i className={data?.integrations.backofficeConfigured ? "integration-dot integration-dot-warn" : "integration-dot"} /></div><div className="integration-row"><span className="integration-icon"><Map /></span><div><strong>Google Maps</strong><small>{data?.integrations.mapsConfigured ? "Clés configurées" : "Configuration incomplète"}</small></div><i className={data?.integrations.mapsConfigured ? "integration-dot integration-dot-ok" : "integration-dot"} /></div><p className="integration-footnote">L’URL et le jeton restent des variables serveur. Ils ne sont jamais renvoyés au navigateur.</p></section>
          <section className="feature-card integration-card"><span className="eyebrow">SÉCURITÉ</span><h2>Accès équipe uniquement</h2><div className="security-note"><KeyRound /><p>Les sessions sont gérées côté serveur. L’inscription est désactivée tant qu’aucun domaine d’équipe n’est autorisé.</p></div></section>
        </aside>
      </div>
      <div className="settings-help"><CircleHelp /><p>Les paramètres sont enregistrés dans Neon et isolés par compte. Les secrets d’API se gèrent dans les variables du projet, jamais dans cette page.</p></div>
    </section>
  )
}
