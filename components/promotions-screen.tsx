"use client"

import { useMemo, useState } from "react"
import useSWR from "swr"
import { APIProvider, AdvancedMarker, Map } from "@vis.gl/react-google-maps"
import { AlertTriangle, BadgePercent, Copy, MapPin, RefreshCw, Users } from "lucide-react"
import type { PromoGroup, PromoOrder, PromoRiskLevel } from "@/lib/promo/types"
import type { Coordinates, PromotionAnalysisResponse } from "@/lib/types"
import { latestReviews, reviewLabels, reviewStatuses, type ReviewEvent, type ReviewStatus } from "@/lib/promo/reviews"
import { PromoDecisionPanel, PromoHistory } from "@/components/promo-review"
import { PromoClusterMap } from "@/components/promo-cluster-map"
import { PromoCodes } from "@/components/promo-codes"
import "./promo-review.css"

const fetcher = async (url: string) => {
  const response = await fetch(url)
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error ?? "Analyse indisponible")
  return payload as PromotionAnalysisResponse
}

const riskLabels: Record<PromoRiskLevel, string> = { high: "Risque élevé", medium: "À examiner", low: "Signal faible" }

function groupCenter(orders: PromoOrder[]): Coordinates | null {
  const points = orders.flatMap((order) => order.coordinates ? [order.coordinates] : [])
  if (!points.length) return null
  return points.reduce((center, point) => ({ lat: center.lat + point.lat / points.length, lng: center.lng + point.lng / points.length }), { lat: 0, lng: 0 })
}

function PromoGroupMap({ apiKey, group }: { apiKey: string; group: PromoGroup }) {
  const center = groupCenter(group.orders)
  if (!center) return <p className="promo-no-map"><MapPin aria-hidden="true" /> Aucune coordonnée GPS disponible pour ce groupe.</p>

  return (
    <div className="promo-map-frame" role="img" aria-label={`Carte des ${group.orders.filter((order) => order.coordinates).length} commandes géolocalisées du groupe`}>
      <APIProvider apiKey={apiKey}>
        <Map center={center} defaultZoom={14} mapId="DEMO_MAP_ID" gestureHandling="cooperative" clickableIcons={false}>
          {group.orders.map((order) => order.coordinates ? <AdvancedMarker key={`${order.orderNumber}-${order.customerId}`} position={order.coordinates} title={`${order.orderNumber} · Client ${order.customerId}`}><span className="map-client-marker"><MapPin aria-hidden="true" /></span></AdvancedMarker> : null)}
        </Map>
      </APIProvider>
    </div>
  )
}

function groupMatchesQuery(group: PromoGroup, query: string) {
  if (!query) return true
  const searchable = [group.key, ...group.customerIds, ...group.orders.flatMap((order) => [order.orderNumber, order.customerId, order.customerName, order.phone, order.email, order.promoCode])].join(" ").toLocaleLowerCase("fr")
  return searchable.includes(query.toLocaleLowerCase("fr"))
}

export function PromotionsScreen({ mapsBrowserKey }: { mapsBrowserKey: string }) {
  const { data, error, isLoading, mutate } = useSWR("/api/promotions", fetcher)
  const { data: reviewData, error: reviewError, mutate: mutateReviews } = useSWR<{ events: ReviewEvent[]; analysisAvailable: boolean }>("/api/promo-reviews", async (url: string) => {
    const response = await fetch(url)
    const payload = await response.json()
    if (!response.ok) throw new Error(payload.error ?? "Historique indisponible")
    return payload
  })
  const [tab, setTab] = useState<"analysis" | "map" | "codes" | "history">("analysis")
  const [statusFilter, setStatusFilter] = useState("active")
  const [page, setPage] = useState(0)
  const [query, setQuery] = useState("")
  const [risk, setRisk] = useState("all")
  const [fromDate, setFromDate] = useState(() => new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10))
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [selectedKey, setSelectedKey] = useState("")
  const [copied, setCopied] = useState(false)
  const couponParams = new URLSearchParams({ from: fromDate, to: toDate })
  const { data: couponData, error: couponError, isLoading: couponLoading } = useSWR(tab === "codes" ? `/api/promotions?${couponParams}` : null, fetcher)
  const allGroups = data?.groups ?? []
  const events = useMemo(() => reviewData?.events ?? [], [reviewData])
  const reviews = useMemo(() => latestReviews(events), [events])
  const filteredGroups = useMemo(() => allGroups.filter((group) => {
    if (!reviewData) return false
    const groupDates = group.orders.map((order) => order.orderDate).filter(Boolean)
    const inDateRange = groupDates.some((date) => (!fromDate || date >= fromDate) && (!toDate || date <= toDate))
    const status = reviews.get(group.key)?.newStatus ?? "new"
    const matchesSearch = tab === "map" || tab === "codes" ? !query.trim() || group.orders.some((order) => order.promoCode?.toLocaleLowerCase("fr").includes(query.trim().toLocaleLowerCase("fr")) && (!fromDate || order.orderDate >= fromDate) && (!toDate || order.orderDate <= toDate)) : groupMatchesQuery(group, query.trim())
    return (statusFilter === "active" ? status !== "false_positive" : statusFilter === "all" || status === statusFilter) && (risk === "all" || risk === group.riskLevel) && matchesSearch && (!fromDate && !toDate || inDateRange)
  }), [allGroups, fromDate, query, risk, toDate, reviewData, reviews, statusFilter, tab])
  const mapGroups = useMemo(() => filteredGroups.map((group) => ({ ...group, orders: group.orders.filter((order) => (!fromDate || order.orderDate >= fromDate) && (!toDate || order.orderDate <= toDate)) })), [filteredGroups, fromDate, toDate])
  const pageCount = Math.max(1, Math.ceil(filteredGroups.length / 15))
  const currentPage = Math.min(page, pageCount - 1)
  const visibleGroups = filteredGroups.slice(currentPage * 15, (currentPage + 1) * 15)
  const selectedGroup = visibleGroups.find((group) => group.key === selectedKey) ?? visibleGroups[0]
  const highRiskCount = filteredGroups.filter((group) => group.riskLevel === "high").length
  const accountCount = new Set(filteredGroups.flatMap((group) => group.customerIds)).size
  const estimatedDiscount = filteredGroups.reduce((sum, group) => sum + group.orders.reduce((orderSum, order) => orderSum + (order.estimatedDiscount ?? 0), 0), 0)

  async function saveDecision(groupKey: string, status: ReviewStatus, note: string) {
    const response = await fetch("/api/promo-reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ groupKey, status, note }) })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error ?? "Enregistrement impossible.")
    await mutateReviews({ events: result.events, analysisAvailable: true }, false)
  }

  function exportGroups(groups: PromoGroup[]) {
    const rows = [["Groupe", "Statut", "Risque", "Score", "Comptes", "Commandes", "Codes promo"], ...groups.map((group) => [group.key, reviewLabels[reviews.get(group.key)?.newStatus ?? "new"], riskLabels[group.riskLevel], String(group.riskScore), group.customerIds.join("; "), group.orders.map((order) => order.orderNumber).join("; "), [...new Set(group.orders.map((order) => order.promoCode).filter(Boolean))].join("; ")])]
    const csv = rows.map((row) => row.map((value) => `"${(/^[\s]*[=+\-@\t\r]/.test(value) ? "'" : "") + value.replace(/"/g, '""')}"`).join(",")).join("\r\n")
    const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }))
    const link = document.createElement("a")
    link.href = url
    link.download = "groupes-promo.csv"
    link.click()
    URL.revokeObjectURL(url)
  }

  async function copyReferences(group: PromoGroup) {
    const references = [`Groupe ${group.key}`, ...group.customerIds.map((id) => `Client ${id}`), ...group.orders.map((order) => `Commande ${order.orderNumber}`)].join("\n")
    try {
      await navigator.clipboard.writeText(references)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section className="feature-page" aria-labelledby="promos-title">
      <div className="feature-heading">
        <div><span className="eyebrow">CONTRÔLE DES OFFRES</span><h1 id="promos-title">Chasseurs de promo</h1><p>Analysez les groupes signalés, leurs commandes et les éléments de rapprochement.</p></div>
        <div className="promo-detail-actions"><button className="feature-secondary" type="button" onClick={() => void mutate()} disabled={isLoading}><RefreshCw aria-hidden="true" /> Actualiser</button>{data?.mode === "demo" && <span className="data-badge data-badge-demo"><i /> Démonstration</span>}</div>
      </div>
      <nav className="promo-review-tabs" aria-label="Rubriques du Chasseur de promo"><button type="button" className="feature-secondary" aria-current={tab === "analysis" ? "page" : undefined} onClick={() => setTab("analysis")}>Analyse</button><button type="button" className="feature-secondary" aria-current={tab === "map" ? "page" : undefined} onClick={() => setTab("map")}>Carte</button><button type="button" className="feature-secondary" aria-current={tab === "codes" ? "page" : undefined} onClick={() => setTab("codes")}>Codes promo</button><button type="button" className="feature-secondary" aria-current={tab === "history" ? "page" : undefined} onClick={() => setTab("history")}>Historique</button></nav>
      {reviewError && <div className="feature-alert" role="alert">{reviewError.message} Les résultats ne sont pas affichés pour éviter de réinclure des faux positifs.</div>}
      {tab === "history" ? (reviewData ? <PromoHistory events={events} /> : <p className="promo-review-muted">{reviewError ? "Historique indisponible." : "Chargement de l’historique…"}</p>) : tab === "map" || tab === "codes" ? <>
        {error && <div className="feature-alert" role="alert">{error.message}</div>}
        <div className="feature-card promo-filters" role="search" aria-label="Filtres des promotions">
          <label className="promo-filter"><span>Code promo</span><input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0) }} placeholder="Rechercher un code promo" /></label>
          <label className="promo-filter"><span>Du</span><input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => { setFromDate(event.target.value); setPage(0) }} /></label>
          <label className="promo-filter"><span>Au</span><input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => { setToDate(event.target.value); setPage(0) }} /></label>
          <label className="promo-filter"><span>Statut de revue</span><select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(0) }}><option value="active">Actifs (hors faux positifs)</option><option value="all">Tous les statuts</option>{reviewStatuses.map((status) => <option key={status} value={status}>{reviewLabels[status]}</option>)}</select></label>
          <label className="promo-filter"><span>Niveau de risque</span><select value={risk} onChange={(event) => { setRisk(event.target.value); setPage(0) }}><option value="all">Tous les niveaux</option><option value="high">Risque élevé</option><option value="medium">À examiner</option><option value="low">Signal faible</option></select></label>
        </div>
        <p className="promo-review-muted promo-period-note">Les groupes sont calculés sur les données Redash disponibles ; la période filtre les commandes et ne relance pas la détection.</p>
        {tab === "map" ? <section className="feature-card promo-map-section" aria-labelledby="promo-global-map-title">
          <div className="promo-section-heading"><div><h2 id="promo-global-map-title">Carte des groupes</h2><p>{filteredGroups.length} groupe{filteredGroups.length === 1 ? "" : "s"} · {mapGroups.filter((group) => groupCenter(group.orders)).length} géolocalisé{mapGroups.filter((group) => groupCenter(group.orders)).length === 1 ? "" : "s"}</p></div><div className="promo-map-legend"><span className="promo-risk promo-risk-high">Élevé</span><span className="promo-risk promo-risk-medium">Moyen</span><span className="promo-risk promo-risk-low">Faible</span></div></div>
          {!reviewData || isLoading || error ? <div className="promo-map-empty">{reviewError || error ? "Carte indisponible." : "Chargement des groupes…"}</div> : <PromoClusterMap apiKey={mapsBrowserKey} groups={mapGroups} onOpen={(key) => { const index = filteredGroups.findIndex((group) => group.key === key); setSelectedKey(key); setPage(Math.floor(Math.max(0, index) / 15)); setTab("analysis") }} />}
          <p className="promo-review-muted">Cliquez sur un marqueur ou choisissez un groupe ci-dessous pour ouvrir son dossier. Les groupes sans coordonnées sur la période ne sont pas placés sur la carte.</p>
          <div className="promo-map-group-list">{visibleGroups.map((group) => <button type="button" className="feature-secondary" key={group.key} onClick={() => { setSelectedKey(group.key); setTab("analysis") }}>{group.customerCount} comptes · {riskLabels[group.riskLevel]} · {group.key}</button>)}</div>
          {filteredGroups.length > 15 && <div className="promo-pagination"><button type="button" className="feature-secondary" disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>Précédent</button><span>Page {currentPage + 1} / {pageCount}</span><button type="button" className="feature-secondary" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Suivant</button></div>}
        </section> : couponError ? <div className="feature-alert" role="alert">{couponError.message}</div> : reviewError || error ? <p className="promo-review-muted">Codes promo indisponibles.</p> : couponLoading || !reviewData ? <p className="promo-review-muted">Chargement des codes promo…</p> : <PromoCodes totals={(couponData?.couponTotals ?? []).filter((item) => item.code.toLocaleLowerCase("fr").includes(query.trim().toLocaleLowerCase("fr")))} groups={filteredGroups} from={fromDate} to={toDate} onOpen={(code) => { setQuery(code); setPage(0); setTab("analysis") }} />}
      </> : <>
      {error && <div className="feature-alert" role="alert">{error.message}</div>}
      <div className="promo-analysis-metrics" aria-label="Indicateurs des résultats filtrés">
        <article className="feature-card promo-metric"><span className="feature-icon feature-icon-amber"><AlertTriangle aria-hidden="true" /></span><div><small>GROUPES SIGNALÉS</small><strong>{isLoading ? "…" : filteredGroups.length}</strong><span>Groupes correspondant aux filtres</span></div></article>
        <article className="feature-card promo-metric"><span className="feature-icon feature-icon-red"><BadgePercent aria-hidden="true" /></span><div><small>RISQUE ÉLEVÉ</small><strong>{isLoading ? "…" : highRiskCount}</strong><span>À traiter en priorité</span></div></article>
        <article className="feature-card promo-metric"><span className="feature-icon feature-icon-blue"><Users aria-hidden="true" /></span><div><small>COMPTES CONCERNÉS</small><strong>{isLoading ? "…" : accountCount}</strong><span>Dans les groupes affichés · remise estimée {estimatedDiscount.toLocaleString("fr-MA", { style: "currency", currency: "MAD" })}</span></div></article>
      </div>
      <div className="feature-card promo-filters" role="search" aria-label="Filtres de l’analyse promotionnelle">
        <label className="promo-filter"><span>Recherche</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Commande, client, téléphone, e-mail…" aria-label="Rechercher une commande ou un compte" /></label>
        <label className="promo-filter"><span>Niveau de risque</span><select value={risk} onChange={(event) => setRisk(event.target.value)} aria-label="Filtrer par niveau de risque"><option value="all">Tous les niveaux</option><option value="high">Risque élevé</option><option value="medium">À examiner</option><option value="low">Signal faible</option></select></label>
        <label className="promo-filter"><span>Du</span><input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => setFromDate(event.target.value)} aria-label="Date de début" /></label>
        <label className="promo-filter"><span>Au</span><input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => setToDate(event.target.value)} aria-label="Date de fin" /></label>
        <label className="promo-filter"><span>Statut de revue</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="active">Actifs (hors faux positifs)</option><option value="all">Tous les statuts</option>{reviewStatuses.map((status) => <option key={status} value={status}>{reviewLabels[status]}</option>)}</select></label>
        <button type="button" className="feature-secondary" disabled={!filteredGroups.length} onClick={() => exportGroups(filteredGroups)}>Exporter les résultats CSV</button>
      </div>
      <div className="promo-review-layout">
        <section className="promo-group-list" aria-labelledby="promo-group-list-title">
          <div className="promo-group-list-heading"><h2 id="promo-group-list-title">Groupes à examiner</h2><span>{filteredGroups.length} résultat{filteredGroups.length === 1 ? "" : "s"}</span></div>
          {isLoading && <div className="feature-card empty-state"><strong>Chargement des signaux Redash…</strong></div>}
          {!isLoading && visibleGroups.map((group) => (
            <button className="promo-group-choice" key={group.key} type="button" aria-pressed={selectedGroup?.key === group.key} onClick={() => { setSelectedKey(group.key); setCopied(false) }}>
              <span className="promo-cluster-icon"><Users aria-hidden="true" /></span>
              <span className="promo-group-choice-copy"><span className="promo-group-choice-top"><strong>{group.customerCount} comptes · {group.orders.length} commandes</strong><span className={`promo-risk promo-risk-${group.riskLevel}`}>{riskLabels[group.riskLevel]}</span></span><p>{group.signals.slice(0, 2).map((signal) => signal.label).join(" · ") || "Plusieurs comptes rapprochés"}</p><small>Score {group.riskScore}/100 · {group.orders[0]?.orderDate || "Date non renseignée"} · {reviewLabels[reviews.get(group.key)?.newStatus ?? "new"]}</small>{reviews.get(group.key)?.authorName === "Réouverture automatique" && reviews.get(group.key)?.newStatus === "new" && <span className="promo-review-tag">Nouveau compte dans le groupe</span>}</span>
            </button>
          ))}
          {!isLoading && !reviewData && !reviewError && <p className="promo-review-muted">Chargement des décisions…</p>}
          {!isLoading && reviewData && filteredGroups.length === 0 && <div className="feature-card empty-state promo-empty-results"><MapPin aria-hidden="true" /><strong>{allGroups.length ? "Aucun résultat pour ces filtres" : "Aucun groupe signalé"}</strong><p>{allGroups.length ? "Modifiez la recherche, le niveau de risque ou la période." : "Les groupes apparaîtront lorsque les signaux des commandes Redash se recoupent."}</p></div>}
          {filteredGroups.length > 15 && <div className="promo-pagination"><button type="button" className="feature-secondary" disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>Précédent</button><span>Page {currentPage + 1} / {pageCount}</span><button type="button" className="feature-secondary" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Suivant</button></div>}
        </section>
        {selectedGroup ? (
          <article className="feature-card promo-detail" aria-labelledby="promo-detail-title">
            <div className="promo-detail-heading"><div><span className="eyebrow">DOSSIER · {selectedGroup.key}</span><h2 id="promo-detail-title">{selectedGroup.customerCount} comptes rapprochés</h2><p>{selectedGroup.orders.length} commandes · score {selectedGroup.riskScore}/100 · le score est un signal, pas une conclusion</p></div><span className={`promo-risk promo-risk-${selectedGroup.riskLevel}`}>{riskLabels[selectedGroup.riskLevel]}</span></div>
            <div className="promo-detail-actions" aria-label="Actions du dossier"><button type="button" onClick={() => void copyReferences(selectedGroup)}><Copy aria-hidden="true" /> {copied ? "Références copiées" : "Copier les références"}</button>{(() => { const center = groupCenter(selectedGroup.orders); return center ? <a href={`https://www.google.com/maps/search/?api=1&query=${center.lat},${center.lng}`} target="_blank" rel="noreferrer"><MapPin aria-hidden="true" /> Ouvrir le point GPS</a> : null })()}</div>
            <div className="promo-signals" aria-label="Signaux détectés">{selectedGroup.signals.map((signal) => <span className="promo-signal" key={signal.id}>{signal.label} · {signal.points} pts</span>)}</div>
            <div className="promo-orders-detail" aria-label="Commandes du groupe">{selectedGroup.orders.map((order) => (
              <div className="promo-order-detail" key={`${order.orderNumber}-${order.customerId}`}>
                <div className="promo-order-heading"><strong>{order.orderNumber || "Commande sans numéro"}</strong><span>{order.orderDate || "Date inconnue"}</span></div>
                <p>{order.customerName || "Nom non renseigné"} · Client {order.customerId || "non renseigné"}{order.phone ? ` · ${order.phone}` : ""}{order.email ? ` · ${order.email}` : ""}</p>
                <p>{order.promoCode ? `Code ${order.promoCode}` : "Code promo non renseigné"}{order.totalPaid !== undefined ? ` · Total ${order.totalPaid.toLocaleString("fr-MA", { style: "currency", currency: "MAD" })}` : ""}{order.estimatedDiscount ? ` · Remise estimée ${order.estimatedDiscount.toLocaleString("fr-MA", { style: "currency", currency: "MAD" })}` : ""}</p>
              </div>
            ))}</div>
            {mapsBrowserKey && selectedGroup.orders.some((order) => order.coordinates) && <PromoGroupMap apiKey={mapsBrowserKey} group={selectedGroup} />}
            <div className="promo-detail-actions"><button type="button" onClick={() => exportGroups([selectedGroup])}>Exporter ce groupe CSV</button></div>
            <PromoDecisionPanel key={`${selectedGroup.key}:${reviews.get(selectedGroup.key)?.newStatus ?? "new"}`} groupKey={selectedGroup.key} status={reviews.get(selectedGroup.key)?.newStatus ?? "new"} events={events} disabled={!reviewData?.analysisAvailable} onSave={saveDecision} />
          </article>
        ) : <div className="feature-card empty-state promo-detail"><AlertTriangle aria-hidden="true" /><strong>Sélectionnez un groupe</strong><p>Choisissez un résultat pour consulter les signaux et les commandes associées.</p></div>}
      </div>
      <div className="review-note promo-footnote"><AlertTriangle aria-hidden="true" /><p>Les niveaux de risque sont calculés à partir des champs Redash disponibles. Ils orientent la revue humaine et ne doivent pas être interprétés comme une confirmation de fraude.</p></div>
      {data?.missingPromoFields?.length ? <p className="feature-footnote">Champs non disponibles dans Redash : {data.missingPromoFields.join(", ")}.</p> : null}
      </>}
    </section>
  )
}
