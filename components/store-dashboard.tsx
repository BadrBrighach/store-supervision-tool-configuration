"use client"

import { useEffect, useMemo, useState } from "react"
import { authClient } from "@/lib/auth-client"
import useSWR from "swr"
import { ZoneChecker } from "@/components/zone-checker"
import { OrdersScreen } from "@/components/orders-screen"
import { PromotionsScreen } from "@/components/promotions-screen"
import { SettingsScreen } from "@/components/settings-screen"
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  Bell,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Command,
  MapPin,
  LogOut,
  MoreHorizontal,
  Search,
  Settings2,
  SlidersHorizontal,
  Store as StoreIcon,
  Sun,
  TrendingUp,
  X,
} from "lucide-react"
import { SLOTS } from "@/lib/constants"
import type { Store, StoreStatus } from "@/lib/types"

const statusCopy: Record<StoreStatus, string> = {
  open: "Ouvert",
  closed: "Fermé par le responsable",
  temp_closed: "Fermé temporairement",
}

function getSlotState(occupancy: number) {
  if (occupancy >= 100) return { label: "Complet", tone: "full" }
  if (occupancy >= 80) return { label: "Presque complet", tone: "busy" }
  return { label: "Disponible", tone: "available" }
}

function occupancyFor(store: Store) {
  const totals = store.slots.reduce(
    (acc, slot) => ({ capacity: acc.capacity + slot.capacity, reservations: acc.reservations + slot.reservations }),
    { capacity: 0, reservations: 0 },
  )
  return totals.capacity ? Math.round((totals.reservations / totals.capacity) * 100) : 0
}

function Sidebar({ activeTab, onTabChange, demoMode }: { activeTab: string; onTabChange: (tab: string) => void; demoMode: boolean }) {
  const navItems = [
    { id: "stores", label: "Magasins", icon: StoreIcon },
    { id: "zones", label: "Zone client", icon: MapPin },
    { id: "orders", label: "Commandes", icon: Command },
    { id: "promos", label: "Chasseurs de promo", icon: AlertTriangle },
  ]

  return (
    <aside className="sidebar" aria-label="Navigation principale">
      <a className="brand-mark" href="#accueil" aria-label="Carrefour Hyper Ops, accueil">
        <span>c</span>
      </a>
      <nav className="sidebar-nav">
        {navItems.map(({ id, label, icon: Icon }) => (
          <button
            className={`sidebar-link ${activeTab === id ? "sidebar-link-active" : ""}`}
            key={id}
            type="button"
            onClick={() => onTabChange(id)}
            aria-current={activeTab === id ? "page" : undefined}
            title={label}
          >
            <Icon aria-hidden="true" />
            <span className="sidebar-tooltip">{label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <button className="sidebar-link" type="button" aria-label="Aide">
          <CircleHelp aria-hidden="true" />
          <span className="sidebar-tooltip">Aide</span>
        </button>
        {!demoMode && <button className="sidebar-link" type="button" aria-label="Se déconnecter" title="Se déconnecter" onClick={async () => { await authClient.signOut(); window.location.assign("/sign-in") }}>
          <LogOut aria-hidden="true" />
          <span className="sidebar-tooltip">Se déconnecter</span>
        </button>}
        <button className={`sidebar-link ${activeTab === "settings" ? "sidebar-link-active" : ""}`} type="button" onClick={() => onTabChange("settings")} aria-label="Paramètres" aria-current={activeTab === "settings" ? "page" : undefined}>
          <Settings2 aria-hidden="true" />
          <span className="sidebar-tooltip">Paramètres</span>
        </button>
        <div className="sidebar-avatar" aria-label="Profil de l’équipe opérations">OP</div>
      </div>
    </aside>
  )
}

function StoreRow({ store, selected, onClick }: { store: Store; selected: boolean; onClick: () => void }) {
  const occupancy = occupancyFor(store)
  return (
    <button className={`store-row ${selected ? "store-row-selected" : ""}`} type="button" onClick={onClick}>
      <span className={`store-initial ${store.status !== "open" ? "store-initial-muted" : ""}`} aria-hidden="true">
        {store.name.charAt(0)}
      </span>
      <span className="store-name-cell">
        <strong>{store.name}</strong>
        <small>{store.city}</small>
      </span>
      <span className="store-status-cell">
        <span className={`status-dot status-${store.status}`} />
        <span>{statusCopy[store.status]}</span>
        {store.reason && <small>{store.reason}</small>}
      </span>
      <span className="store-slots-cell">
        <strong>{store.slots.reduce((sum, slot) => sum + slot.reservations, 0)}</strong>
        <small>réservations</small>
      </span>
      <span className="store-occupancy-cell">
        <span className="occupancy-value">{occupancy}%</span>
        <span className="mini-progress" aria-label={`${occupancy}% de remplissage`}>
          <span style={{ width: `${occupancy}%` }} />
        </span>
      </span>
      <span className="row-arrow"><ChevronRight aria-hidden="true" /></span>
    </button>
  )
}

function SlotCard({ store }: { store: Store }) {
  return (
    <div className="slot-list">
      {store.slots.map((slot, index) => {
        const occupancy = slot.capacity ? Math.round((slot.reservations / slot.capacity) * 100) : 0
        const remaining = Math.max(0, slot.capacity - slot.reservations)
        const state = getSlotState(occupancy)
        return (
          <div className="slot-row" key={slot.label}>
            <span className={`slot-icon slot-icon-${index % 4}`}><Clock3 aria-hidden="true" /></span>
            <div className="slot-main">
              <div className="slot-title-line">
                <strong>{slot.label}</strong>
                <span className={`slot-state slot-state-${state.tone}`}><i />{state.label}</span>
              </div>
              <div className="slot-progress"><span className={`progress-${state.tone}`} style={{ width: `${Math.min(occupancy, 100)}%` }} /></div>
              <div className="slot-meta"><span>{slot.reservations} réservations</span><span>{remaining} places restantes</span></div>
            </div>
            <div className="slot-count"><strong>{slot.reservations}<span>/{slot.capacity}</span></strong><small>places</small></div>
          </div>
        )
      })}
    </div>
  )
}

function StoreDetails({ store, onClose }: { store: Store; onClose: () => void }) {
  return (
    <section className="details-panel" aria-label={`Créneaux de ${store.name}`}>
      <div className="details-heading">
        <div className="details-title-wrap">
          <span className="store-initial details-initial">{store.name.charAt(0)}</span>
          <div><span className="eyebrow">DÉTAIL DU MAGASIN</span><h2>{store.name}</h2><p><MapPin aria-hidden="true" />{store.city}, Maroc</p></div>
        </div>
        <button className="icon-button close-details" type="button" onClick={onClose} aria-label="Fermer le détail"><X /></button>
      </div>
      <div className="details-status"><span className={`status-dot status-${store.status}`} /><span>{statusCopy[store.status]}</span>{store.reason && <small>· {store.reason}</small>}</div>
      <div className="details-summary"><span>Créneaux du jour</span><strong>6 <small>créneaux</small></strong></div>
      <SlotCard store={store} />
      <div className="details-footnote"><Check aria-hidden="true" /> Données actualisées automatiquement</div>
    </section>
  )
}

export function StoreDashboard({ mapsBrowserKey, userName, demoMode }: { mapsBrowserKey: string; userName: string; demoMode: boolean }) {
  const [activeTab, setActiveTab] = useState("stores")
  const [selectedId, setSelectedId] = useState<string | null>("sidi-maarouf")
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState("Tous les statuts")
  const [lastRefresh, setLastRefresh] = useState(() => new Date())
  const [refreshCycle, setRefreshCycle] = useState(30)
  const [showRefreshMenu, setShowRefreshMenu] = useState(false)
  const { data: preferenceData, mutate: mutatePreferences } = useSWR<{ preferences: { refreshSeconds: number; zoneMode: "route" | "circle" } }>("/api/preferences", async (url: string) => {
    const response = await fetch(url)
    if (!response.ok) throw new Error("Preferences unavailable")
    return response.json()
  })
  const { data: storeData, error: storeError, isLoading: isStoresLoading, mutate: mutateStores } = useSWR<{ mode: string; stores: Store[] }>("/api/stores", async (url: string) => {
    const response = await fetch(url)
    if (!response.ok) throw new Error("Magasins indisponibles")
    return response.json()
  }, { refreshInterval: refreshCycle * 1000, revalidateOnFocus: true })
  const stores = storeData?.stores ?? []

  useEffect(() => {
    if (preferenceData?.preferences.refreshSeconds) setRefreshCycle(preferenceData.preferences.refreshSeconds)
  }, [preferenceData?.preferences.refreshSeconds])

  useEffect(() => {
    const interval = window.setInterval(() => setLastRefresh(new Date()), refreshCycle * 1000)
    return () => window.clearInterval(interval)
  }, [refreshCycle])

  const selectedStore = stores.find((store) => store.id === selectedId) ?? stores[0] ?? null
  const displayedSelectedId = stores.some((store) => store.id === selectedId) ? selectedId : stores[0]?.id
  const visibleStores = useMemo(() => stores.filter((store) => {
    const matchesQuery = `${store.name} ${store.city}`.toLocaleLowerCase("fr").includes(query.toLocaleLowerCase("fr"))
    const matchesStatus = filter === "Tous les statuts" || (filter === "Ouverts" && store.status === "open") || (filter === "Fermés" && store.status === "closed") || (filter === "Fermeture temporaire" && store.status === "temp_closed")
    return matchesQuery && matchesStatus
  }), [stores, query, filter])

  const openCount = stores.filter((store) => store.status === "open").length
  const tempClosedCount = stores.filter((store) => store.status === "temp_closed").length
  const closedCount = stores.filter((store) => store.status === "closed").length
  const totalSlots = stores.flatMap((store) => store.slots)
  const totalCapacity = totalSlots.reduce((sum, slot) => sum + slot.capacity, 0)
  const occupancy = totalCapacity ? Math.round(totalSlots.reduce((sum, slot) => sum + slot.reservations, 0) / totalCapacity * 100) : 0
  const totalReservations = totalSlots.reduce((sum, slot) => sum + slot.reservations, 0)
  const openStores = stores.filter((store) => store.status === "open")
  const navLabels: Record<string, string> = { stores: "Magasins", zones: "Zone client", orders: "Commandes", promos: "Chasseurs de promo", settings: "Paramètres" }

  return (
    <div className="app-shell">
      <Sidebar activeTab={activeTab} onTabChange={setActiveTab} demoMode={demoMode} />
      <main className="workspace" id="accueil">
        <header className="topbar">
          <div className="breadcrumb"><span>Opérations</span><ChevronRight aria-hidden="true" /><strong>{navLabels[activeTab]}</strong></div>
          <div className="topbar-actions">
            <button className="top-search" type="button" onClick={() => document.getElementById("store-search")?.focus()}><Search aria-hidden="true" /><span>Rechercher un magasin</span><kbd>⌘ K</kbd></button>
            <button className="icon-button notification-button" type="button" aria-label="Notifications"><Bell aria-hidden="true" /><i /></button>
            <button className="profile-button" type="button" aria-label={demoMode ? "Profil de démonstration" : "Profil de l’équipe opérations"}><span className="profile-avatar">OP</span><span className="profile-copy"><strong>{userName || "Opérations"}</strong><small>{demoMode ? "Données fictives · Démo" : "Équipe Maroc"}</small></span><ChevronDown aria-hidden="true" /></button>
          </div>
        </header>

        {activeTab !== "stores" ? (
          <div className="feature-content">
            {activeTab === "zones" && <ZoneChecker mapsBrowserKey={mapsBrowserKey} demoMode={demoMode} />}
            {activeTab === "orders" && <OrdersScreen />}
            {activeTab === "promos" && <PromotionsScreen />}
            {activeTab === "settings" && <SettingsScreen demoMode={demoMode} />}
          </div>
        ) : (
          <div className="dashboard-content">
            <div className="page-heading">
              <div>
                <div className="heading-kicker"><Sun aria-hidden="true" /> VENDREDI 21 NOVEMBRE 2026 <span className="kicker-divider" /> BONJOUR, ÉQUIPE</div>
                <h1>Vue d’ensemble <span className="heading-period">/ Aujourd’hui</span></h1>
                <p>Suivez l’activité de vos magasins en un coup d’œil.</p>
              </div>
              <div className="refresh-wrap">
                <div className="refresh-caption"><span className="live-dot" /> {demoMode || storeData?.mode === "demo" ? "Données fictives" : "Données backoffice"} <span className="caption-dot">·</span> actualisé à {lastRefresh.toLocaleTimeString("fr-MA", { hour: "2-digit", minute: "2-digit" })}</div>
                <div className="refresh-button-group">
                  <button className="refresh-button" type="button" onClick={() => { void mutateStores(); setLastRefresh(new Date()) }}><span className="refresh-icon" aria-hidden="true">↻</span> Actualiser</button>
                  <span className="refresh-separator" aria-hidden="true" />
                  <button className="refresh-frequency" type="button" onClick={() => setShowRefreshMenu((open) => !open)} aria-label="Choisir la fréquence d’actualisation" aria-expanded={showRefreshMenu}>{refreshCycle < 60 ? `${refreshCycle} s` : `${refreshCycle / 60} min`} <ChevronDown aria-hidden="true" /></button>
                </div>
                {showRefreshMenu && <div className="refresh-menu" role="group" aria-label="Fréquence d’actualisation">{[15, 30, 60, 300].map((seconds) => <button type="button" key={seconds} onClick={async () => { if (!demoMode) { const response = await fetch("/api/preferences"); if (response.ok) { const payload = await response.json(); await fetch("/api/preferences", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload.preferences, refreshSeconds: seconds }) }); await mutatePreferences() } } setRefreshCycle(seconds); setShowRefreshMenu(false) }}>{seconds < 60 ? `${seconds} secondes` : `${seconds / 60} min`}{refreshCycle === seconds && <Check aria-hidden="true" />}</button>)}</div>}
              </div>
            </div>

            <div className="stats-grid" aria-label="Indicateurs magasins">
              <article className="stat-card stat-card-blue">
                <div className="stat-card-top"><span className="stat-label">Magasins ouverts</span><span className="stat-icon"><StoreIcon aria-hidden="true" /></span></div>
                <div className="stat-number">{openCount}<span>/{stores.length}</span></div>
                <div className="stat-footer"><span className="status-line status-line-open"><i /> Tous les services actifs</span><span className="stat-trend"><TrendingUp aria-hidden="true" /> +2</span></div>
              </article>
              <article className="stat-card stat-card-mint">
                <div className="stat-card-top"><span className="stat-label">Fermetures temporaires</span><span className="stat-icon"><AlertTriangle aria-hidden="true" /></span></div>
                <div className="stat-number">{tempClosedCount}<span> magasin</span></div>
                <div className="stat-footer"><span className="stat-note">{stores.find((store) => store.status === "temp_closed")?.reason}</span><span className="stat-trend stat-trend-muted"><ArrowDownRight aria-hidden="true" /> 1</span></div>
              </article>
              <article className="stat-card stat-card-lilac">
                <div className="stat-card-top"><span className="stat-label">Fermés par le responsable</span><span className="stat-icon"><X aria-hidden="true" /></span></div>
                <div className="stat-number">{closedCount}<span> magasin</span></div>
                <div className="stat-footer"><span className="stat-note">Aucun incident signalé</span><span className="stat-trend stat-trend-muted">—</span></div>
              </article>
              <article className="stat-card stat-card-cream">
                <div className="stat-card-top"><span className="stat-label">Occupation globale</span><span className="stat-icon"><TrendingUp aria-hidden="true" /></span></div>
                <div className="stat-number">{occupancy}<span>%</span></div>
                <div className="stat-footer"><span className="stat-note">{totalReservations.toLocaleString("fr-FR")} réservations aujourd’hui</span><span className="stat-trend">+8,4%</span></div>
              </article>
            </div>

            <div className="main-grid">
              <section className="stores-panel" aria-labelledby="stores-heading">
                <div className="panel-heading">
                  <div><div className="panel-title-line"><h2 id="stores-heading">Tous les magasins</h2><span className="count-badge">{stores.length}</span></div><p>État des opérations et réservations du jour</p></div>
                  <button className="filter-button" type="button" onClick={() => setFilter((current) => current === "Tous les statuts" ? "Ouverts" : current === "Ouverts" ? "Fermés" : current === "Fermés" ? "Fermeture temporaire" : "Tous les statuts")}><SlidersHorizontal aria-hidden="true" /> Filtrer <ChevronDown aria-hidden="true" /></button>
                </div>
                <div className="table-toolbar">
                  <label className="store-search"><Search aria-hidden="true" /><span className="sr-only">Rechercher un magasin</span><input id="store-search" type="search" placeholder="Rechercher un magasin..." value={query} onChange={(event) => setQuery(event.target.value)} /><kbd>/</kbd></label>
                  <button className="status-filter" type="button" onClick={() => setFilter((current) => current === "Tous les statuts" ? "Ouverts" : "Tous les statuts")}>{filter}<ChevronDown aria-hidden="true" /></button>
                </div>
                <div className="store-table" role="list" aria-label="Liste des magasins">
                  <div className="store-table-header"><span>MAGASIN</span><span>STATUT</span><span>RÉSERVATIONS</span><span>REMPLISSAGE</span><span aria-hidden="true" /></div>
                  {storeError ? <div className="no-results" role="alert">Impossible de charger les magasins. Vérifiez la connexion au backoffice.</div> : isStoresLoading ? <div className="no-results" role="status">Chargement des magasins…</div> : visibleStores.length ? visibleStores.map((store) => <StoreRow key={store.id} store={store} selected={displayedSelectedId === store.id} onClick={() => setSelectedId(store.id)} />) : <div className="no-results">Aucun magasin ne correspond à votre recherche.</div>}
                </div>
                <div className="table-footer"><span>Affichage de <strong>{visibleStores.length}</strong> sur <strong>{stores.length}</strong> magasins</span><div className="pagination"><button type="button" aria-label="Page précédente" disabled><ChevronLeft /></button><button type="button" className="page-current" aria-current="page">1</button><button type="button" aria-label="Page suivante" disabled><ChevronRight /></button></div></div>
              </section>

              <aside className="right-column">
                {selectedStore ? <StoreDetails store={selectedStore} onClose={() => setSelectedId(null)} /> : (
                  <section className="empty-details"><div className="empty-details-icon"><StoreIcon aria-hidden="true" /></div><strong>Sélectionnez un magasin</strong><p>Choisissez un magasin dans la liste pour voir ses créneaux.</p></section>
                )}
                <section className="occupancy-card">
                  <div className="occupancy-header"><div><span className="eyebrow">AUJOURD’HUI</span><h3>Occupation par créneau</h3></div><button className="icon-button small-more" type="button" aria-label="Plus d’options"><MoreHorizontal /></button></div>
                  <div className="occupancy-key"><span><i className="key-reserved" />Réservé</span><span><i className="key-available" />Disponible</span></div>
                  <div className="occupancy-chart" role="img" aria-label={`Taux d’occupation global de ${occupancy} pour cent, réparti sur six créneaux`}>
                    {SLOTS.map((slot, index) => {
                      const slotRows = openStores.flatMap((store) => store.slots.filter((item) => item.label === slot))
                      const ratio = Math.round(slotRows.reduce((sum, item) => sum + item.reservations, 0) / slotRows.reduce((sum, item) => sum + item.capacity, 0) * 100)
                      return <div className="chart-column" key={slot}><div className="chart-bar" title={`${slot} : ${ratio}%`}><span style={{ height: `${ratio}%` }} /></div><small>{slot.slice(0, 2)}h</small>{index === 2 && <b>•</b>}</div>
                    })}
                  </div>
                  <div className="chart-foot"><span><strong>{occupancy}%</strong> de remplissage moyen</span><span className="chart-change"><TrendingUp aria-hidden="true" /> 8,4%</span></div>
                </section>
              </aside>
            </div>

            <section className="cta-card"><div className="cta-sparkle">✳</div><div className="cta-copy"><span>À FAIRE ENSUITE</span><h3>Vérifiez une zone de livraison</h3><p>Confirmez en quelques secondes si une adresse est desservie par l’un de vos magasins.</p></div><button className="cta-button" type="button" onClick={() => setActiveTab("zones")}>Vérifier une adresse <ArrowRight aria-hidden="true" /></button><div className="cta-decoration" aria-hidden="true"><span /><span /><span /></div></section>
            <footer className="page-footer"><span>Carrefour Hyper <b>·</b> Supervision opérations</span><span><span className="footer-live" /> Actualisation automatique toutes les {refreshCycle < 60 ? `${refreshCycle} s` : `${refreshCycle / 60} min`}</span></footer>
          </div>
        )}
      </main>
    </div>
  )
}
