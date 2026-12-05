"use client"

import { useMemo, useState } from "react"
import { reviewLabels, reviewStatuses, type ReviewEvent, type ReviewStatus } from "@/lib/promo/reviews"

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "Date inconnue" : date.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })
}

function downloadHistory(events: ReviewEvent[]) {
  const rows = [["Date", "Groupe", "Statut précédent", "Nouveau statut", "Note", "Auteur", "Codes promo"], ...events.map((event) => [formatDate(event.createdAt), event.groupKey, reviewLabels[event.previousStatus], reviewLabels[event.newStatus], event.note, event.authorName, event.couponCodes.join("; ")])]
  const csv = rows.map((row) => row.map((value) => `"${(/^[\s]*[=+\-@\t\r]/.test(value) ? "'" : "") + value.replace(/"/g, '""')}"`).join(",")).join("\r\n")
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }))
  const link = document.createElement("a")
  link.href = url
  link.download = "historique-revues-promo.csv"
  link.click()
  URL.revokeObjectURL(url)
}

function EventList({ events }: { events: ReviewEvent[] }) {
  if (!events.length) return <p className="promo-review-muted">Aucune décision enregistrée.</p>
  return <ol className="promo-history-list">{events.map((event) => <li key={event.id}><div><strong>{reviewLabels[event.previousStatus]} → {reviewLabels[event.newStatus]}</strong><time dateTime={event.createdAt}>{formatDate(event.createdAt)}</time></div><p>{event.authorName} · Groupe {event.groupKey}</p>{event.note && <p>{event.note}</p>}</li>)}</ol>
}

export function PromoDecisionPanel({ groupKey, status, events, disabled, onSave }: { groupKey: string; status: ReviewStatus; events: ReviewEvent[]; disabled: boolean; onSave: (groupKey: string, status: ReviewStatus, note: string) => Promise<void> }) {
  const [nextStatus, setNextStatus] = useState<ReviewStatus>(status)
  const [note, setNote] = useState("")
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState("")
  const groupEvents = events.filter((event) => event.groupKey === groupKey).slice(0, 20)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage("")
    setPending(true)
    try {
      await onSave(groupKey, nextStatus, note)
      setNote("")
      setMessage("Décision enregistrée.")
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Enregistrement impossible.")
    } finally { setPending(false) }
  }

  return <section className="promo-decision" aria-labelledby="promo-decision-title">
    <div><h3 id="promo-decision-title">Décision de revue</h3><p className="promo-review-muted">Statut actuel : <strong>{reviewLabels[status]}</strong></p></div>
    <form onSubmit={submit} className="promo-decision-form">
      <label className="promo-filter"><span>Statut</span><select value={nextStatus} onChange={(event) => setNextStatus(event.target.value as ReviewStatus)} disabled={disabled || pending}>{reviewStatuses.map((item) => <option key={item} value={item}>{reviewLabels[item]}</option>)}</select></label>
      <label className="promo-filter"><span>Note facultative</span><textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} rows={3} placeholder="Ajoutez le contexte de votre décision" disabled={disabled || pending} /></label>
      <button className="feature-secondary promo-save" disabled={disabled || pending} type="submit">{pending ? "Enregistrement…" : "Enregistrer la décision"}</button>
      {message && <p role="status" className="promo-review-muted">{message}</p>}
    </form>
    <h3>Historique du groupe</h3><EventList events={groupEvents} />
    {events.filter((event) => event.groupKey === groupKey).length > 20 && <p className="promo-review-muted">Les 20 événements les plus récents sont affichés. Consultez l’onglet Historique pour la suite.</p>}
  </section>
}

export function PromoHistory({ events }: { events: ReviewEvent[] }) {
  const [author, setAuthor] = useState("")
  const [status, setStatus] = useState("all")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [coupon, setCoupon] = useState("")
  const [page, setPage] = useState(0)
  const filtered = useMemo(() => events.filter((event) => {
    const day = event.createdAt.slice(0, 10)
    return event.authorName.toLocaleLowerCase("fr").includes(author.trim().toLocaleLowerCase("fr")) && (status === "all" || event.newStatus === status) && (!from || day >= from) && (!to || day <= to) && event.couponCodes.join(" ").toLocaleLowerCase("fr").includes(coupon.trim().toLocaleLowerCase("fr"))
  }), [events, author, status, from, to, coupon])
  const pageCount = Math.max(1, Math.ceil(filtered.length / 20))
  const currentPage = Math.min(page, pageCount - 1)
  return <section className="feature-card promo-history" aria-labelledby="promo-history-title">
    <div className="promo-group-list-heading"><div><h2 id="promo-history-title">Historique des décisions</h2><p className="promo-review-muted">Journal de revue du compte partagé, en lecture seule · {filtered.length} événement{filtered.length === 1 ? "" : "s"}</p></div><button type="button" className="feature-secondary" onClick={() => downloadHistory(filtered)} disabled={!filtered.length}>Exporter CSV</button></div>
    <div className="promo-history-filters">
      <label className="promo-filter"><span>Auteur</span><input value={author} onChange={(event) => { setAuthor(event.target.value); setPage(0) }} /></label>
      <label className="promo-filter"><span>Statut</span><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(0) }}><option value="all">Tous</option>{reviewStatuses.map((item) => <option key={item} value={item}>{reviewLabels[item]}</option>)}</select></label>
      <label className="promo-filter"><span>Du</span><input type="date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(0) }} /></label>
      <label className="promo-filter"><span>Au</span><input type="date" value={to} onChange={(event) => { setTo(event.target.value); setPage(0) }} /></label>
      <label className="promo-filter"><span>Code promo</span><input value={coupon} onChange={(event) => { setCoupon(event.target.value); setPage(0) }} /></label>
    </div>
    <EventList events={filtered.slice(currentPage * 20, (currentPage + 1) * 20)} />
    <div className="promo-pagination"><button type="button" className="feature-secondary" disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>Précédent</button><span>Page {currentPage + 1} / {pageCount}</span><button type="button" className="feature-secondary" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Suivant</button></div>
  </section>
}
