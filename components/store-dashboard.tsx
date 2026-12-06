"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import useSWR from "swr"
import { authClient } from "@/lib/auth-client"
import { OrdersOverview } from "@/components/orders-overview"
import { ZoneChecker } from "@/components/zone-checker"
import { OrdersScreen } from "@/components/orders-screen"
import { PromotionsScreen } from "@/components/promotions-screen"
import { CapacityScreen } from "@/components/capacity-screen"
import { SettingsScreen } from "@/components/settings-screen"
import { StoresScreen } from "@/components/stores-screen"
import { SlotsHeatmapScreen } from "@/components/slots-heatmap-screen"
import { LiveOrdersScreen } from "@/components/live-orders-screen"
import { AlertsScreen } from "@/components/alerts-screen"
import type { StoreListResponse } from "@/lib/types"
import { STORE_CITIES } from "@/lib/store-cities"
import {
  AlertTriangle,
  Bell,
  BookmarkPlus,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Command,
  Download,
  FileText,
  LogOut,
  MapPin,
  Moon,
  RotateCw,
  Search,
  Sun,
  Trash2,
  Gauge,
  Settings2,
  Store as StoreIcon,
} from "lucide-react"

const dashboardTabs = [
  { id: "overview", label: "Vue d’ensemble" },
  { id: "stores", label: "Magasins" },
  { id: "slots", label: "Créneaux" },
  { id: "orders", label: "Commandes" },
  { id: "alerts", label: "Alertes" },
] as const

type DashboardTab = (typeof dashboardTabs)[number]["id"]
type GlobalFilters = { format: string; city: string; status: string }
type OverviewMeta = { date: string; generatedAt: string }
type SavedDashboardView = { id: string; name: string; tab: DashboardTab; date: string; query: string; filters: GlobalFilters }

const fetchStores = async (url: string): Promise<StoreListResponse> => {
  const response = await fetch(url)
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error ?? "Impossible de charger les magasins.")
  return payload as StoreListResponse
}

function formatDashboardDate(value: string) {
  if (!value) return "Aujourd’hui"
  const [year, month, day] = value.split("-").map(Number)
  return new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)))
}

function isValidDashboardDate(value: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return false
  const [, year, month, day] = match.map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day
}

function writeQueryParam(key: string, value: string) {
  const params = new URLSearchParams(window.location.search)
  if (value) params.set(key, value)
  else params.delete(key)
  const query = params.toString()
  window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`)
}

function Sidebar({ activeTab, onTabChange, demoMode }: { activeTab: string; onTabChange: (tab: string) => void; demoMode: boolean }) {
  const navItems = [
    { id: "dashboard", label: "Suivi des commandes", icon: StoreIcon },
    { id: "zones", label: "Zone client", icon: MapPin },
    { id: "orders", label: "Commandes", icon: Command },
    { id: "promos", label: "Chasseurs de promo", icon: AlertTriangle },
    { id: "capacity", label: "Capacité magasin", icon: Gauge },
  ]

  return (
    <aside className="sidebar" aria-label="Navigation principale">
      <a className="brand-mark" href="#accueil" aria-label="Carrefour Hyper Ops, accueil"><span>c</span></a>
      <nav className="sidebar-nav">
        {navItems.map(({ id, label, icon: Icon }) => (
          <button className={`sidebar-link ${activeTab === id ? "sidebar-link-active" : ""}`} key={id} type="button" onClick={() => onTabChange(id)} aria-current={activeTab === id ? "page" : undefined} title={label}>
            <Icon aria-hidden="true" /><span className="sidebar-tooltip">{label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <button className="sidebar-link" type="button" aria-label="Aide"><CircleHelp aria-hidden="true" /><span className="sidebar-tooltip">Aide</span></button>
        {!demoMode && <button className="sidebar-link" type="button" aria-label="Se déconnecter" title="Se déconnecter" onClick={async () => { await authClient.signOut(); window.location.assign("/sign-in") }}><LogOut aria-hidden="true" /><span className="sidebar-tooltip">Se déconnecter</span></button>}
        <button className={`sidebar-link ${activeTab === "settings" ? "sidebar-link-active" : ""}`} type="button" onClick={() => onTabChange("settings")} aria-label="Paramètres" aria-current={activeTab === "settings" ? "page" : undefined}><Settings2 aria-hidden="true" /><span className="sidebar-tooltip">Paramètres</span></button>
        <div className="sidebar-avatar" aria-label="Profil de l’équipe opérations">OP</div>
      </div>
    </aside>
  )
}

export function StoreDashboard({ mapsBrowserKey, userName, demoMode }: { mapsBrowserKey: string; userName: string; demoMode: boolean }) {
  const [activeTab, setActiveTab] = useState("dashboard")
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>("overview")
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedDate, setSelectedDate] = useState("")
  const [filters, setFilters] = useState<GlobalFilters>({ format: "", city: "", status: "" })
  const [refreshSeconds, setRefreshSeconds] = useState(30)
  const [refreshKey, setRefreshKey] = useState(0)
  const [overviewMeta, setOverviewMeta] = useState<OverviewMeta | null>(null)
  const [openMenu, setOpenMenu] = useState<"notifications" | "profile" | null>(null)
  const [theme, setTheme] = useState<"light" | "dark">("light")
  const [savedViews, setSavedViews] = useState<SavedDashboardView[]>([])
  const [showSaveView, setShowSaveView] = useState(false)
  const [viewName, setViewName] = useState("")
  const searchRef = useRef<HTMLInputElement>(null)
  const { data: storeList, error: storesError } = useSWR<StoreListResponse>("/api/stores", fetchStores, { revalidateOnFocus: true })
  const navLabels: Record<string, string> = { dashboard: "Suivi des commandes", zones: "Zone client", orders: "Recherche de commande", promos: "Chasseurs de promo", capacity: "Capacité magasin", settings: "Paramètres" }
  const selectedDashboardLabel = dashboardTabs.find((tab) => tab.id === dashboardTab)?.label ?? "Vue d’ensemble"
  const storeListItems = storeList?.stores ?? []
  const closedStores = storeListItems.filter((store) => store.status === "closed" || store.status === "temp_closed")
  const activeDate = selectedDate || overviewMeta?.date || ""

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const requestedTab = params.get("view")
    if (dashboardTabs.some((tab) => tab.id === requestedTab)) setDashboardTab(requestedTab as DashboardTab)
    const moroccoToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
    const requestedDate = params.get("date") ?? ""
    const resolvedDate = isValidDashboardDate(requestedDate) && requestedDate <= moroccoToday ? requestedDate : moroccoToday
    setSelectedDate(resolvedDate)
    if (requestedDate && requestedDate !== resolvedDate) writeQueryParam("date", resolvedDate)
    setSearchQuery(params.get("q") ?? "")
    setFilters({ format: params.get("format") ?? "", city: params.get("city") ?? "", status: params.get("storeStatus") ?? "" })
    const interval = Number(params.get("refresh"))
    if ([15, 30, 60, 300].includes(interval)) setRefreshSeconds(interval)
    const requestedTheme = params.get("theme")
    if (requestedTheme === "dark" || requestedTheme === "light") setTheme(requestedTheme)
    try {
      const storedViews = JSON.parse(window.sessionStorage.getItem("ops-dashboard-saved-views") ?? "[]") as SavedDashboardView[]
      if (Array.isArray(storedViews)) setSavedViews(storedViews.filter((item) => item && typeof item.id === "string" && typeof item.name === "string"))
    } catch {
      setSavedViews([])
    }
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle("dashboard-dark-mode", theme === "dark")
  }, [theme])

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        searchRef.current?.focus()
      }
      if (event.key === "Escape") {
        setOpenMenu(null)
        searchRef.current?.blur()
      }
    }
    window.addEventListener("keydown", handleShortcut)
    return () => window.removeEventListener("keydown", handleShortcut)
  }, [])

  const handleOverviewMeta = useCallback((date: string, generatedAt: string) => {
    setOverviewMeta((current) => current?.date === date && current.generatedAt === generatedAt ? current : { date, generatedAt })
  }, [])

  function selectDashboardTab(tab: DashboardTab) {
    setDashboardTab(tab)
    writeQueryParam("view", tab === "overview" ? "" : tab)
  }

  function selectDate(date: string) {
    setSelectedDate(date)
    writeQueryParam("date", date)
  }

  function selectFilter(key: keyof GlobalFilters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }))
    writeQueryParam(key === "status" ? "storeStatus" : key, value)
  }

  function selectRefreshInterval(value: number) {
    setRefreshSeconds(value)
    writeQueryParam("refresh", value === 30 ? "" : String(value))
  }

  function setGlobalSearch(value: string) {
    setSearchQuery(value)
    writeQueryParam("q", value.trim())
    if (value.trim()) {
      setActiveTab("dashboard")
      selectDashboardTab("overview")
    }
  }

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark"
    setTheme(nextTheme)
    writeQueryParam("theme", nextTheme === "light" ? "" : nextTheme)
  }

  function saveCurrentView(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = viewName.trim()
    if (!name) return
    const saved: SavedDashboardView = { id: crypto.randomUUID(), name, tab: dashboardTab, date: activeDate, query: searchQuery, filters }
    const nextViews = [saved, ...savedViews].slice(0, 8)
    setSavedViews(nextViews)
    window.sessionStorage.setItem("ops-dashboard-saved-views", JSON.stringify(nextViews))
    setViewName("")
    setShowSaveView(false)
  }

  function openSavedView(view: SavedDashboardView) {
    setActiveTab("dashboard")
    setDashboardTab(view.tab)
    setSelectedDate(view.date)
    setSearchQuery(view.query)
    setFilters(view.filters)
    writeQueryParam("view", view.tab === "overview" ? "" : view.tab)
    writeQueryParam("date", view.date)
    writeQueryParam("q", view.query)
    writeQueryParam("format", view.filters.format)
    writeQueryParam("city", view.filters.city)
    writeQueryParam("storeStatus", view.filters.status)
  }

  function deleteSavedView(id: string) {
    const nextViews = savedViews.filter((view) => view.id !== id)
    setSavedViews(nextViews)
    window.sessionStorage.setItem("ops-dashboard-saved-views", JSON.stringify(nextViews))
  }

  const storeStatusLabel = (status: string) => status === "temp_closed" ? "Fermeture temporaire" : "Fermé"

  return (
    <div className="app-shell">
      <Sidebar activeTab={activeTab} onTabChange={setActiveTab} demoMode={demoMode} />
      <main className="workspace" id="accueil">
        <header className="topbar">
          <div className="breadcrumb">{activeTab === "dashboard" ? <strong>Opérations</strong> : <><span>Opérations</span><ChevronRight aria-hidden="true" /><strong>{navLabels[activeTab]}</strong></>}</div>
          <div className="topbar-actions">
            <label className="top-search"><Search aria-hidden="true" /><span className="sr-only">Rechercher une commande ou un magasin</span><input ref={searchRef} type="search" value={searchQuery} onChange={(event) => setGlobalSearch(event.target.value)} placeholder="Commande ou magasin" aria-label="Rechercher une commande ou un magasin" /><kbd>⌘ K</kbd></label>
            <div className="header-menu-wrap">
              <button className="icon-button notification-button" type="button" aria-label="Notifications" aria-expanded={openMenu === "notifications"} onClick={() => setOpenMenu(openMenu === "notifications" ? null : "notifications")}><Bell aria-hidden="true" /><i /></button>
              {openMenu === "notifications" && <div className="header-popover notification-popover" role="status"><strong>Notifications</strong><p>Vos alertes opérationnelles sont à jour.</p><button type="button" onClick={() => setOpenMenu(null)}>Fermer</button></div>}
            </div>
            <div className="header-menu-wrap">
              <button className="profile-button" type="button" aria-label={demoMode ? "Profil de démonstration" : "Profil de l’équipe opérations"} aria-expanded={openMenu === "profile"} onClick={() => setOpenMenu(openMenu === "profile" ? null : "profile")}><span className="profile-avatar">OP</span><span className="profile-copy"><strong>{userName || "Opérations"}</strong><small>{demoMode ? "Données fictives · Démo" : "Équipe opérations"}</small></span><ChevronDown aria-hidden="true" /></button>
              {openMenu === "profile" && <div className="header-popover profile-popover"><strong>{userName || "Opérations"}</strong><span>{demoMode ? "Mode démonstration" : "Équipe opérations"}</span><button type="button" onClick={() => { setActiveTab("settings"); setOpenMenu(null) }}>Paramètres</button>{!demoMode && <button type="button" onClick={async () => { await authClient.signOut(); window.location.assign("/sign-in") }}>Se déconnecter</button>}</div>}
            </div>
          </div>
        </header>
        {activeTab === "dashboard" ? (
          <div className="dashboard-area">
            <section className="dashboard-global-controls" aria-label="Filtres globaux et actions">
              <div className="dashboard-heading-row"><h1>Suivi des commandes <span>· {selectedDashboardLabel} · {formatDashboardDate(activeDate)}</span></h1><details className="dashboard-quality"><summary><i aria-hidden="true" />Qualité des données</summary><div className="dashboard-quality-popover"><strong>Sources à compléter</strong><ul>{dashboardTab === "stores" ? <li>Format déduit du préfixe du nom ; statut et coordonnées selon la source magasins.</li> : <li>Format des magasins : source non connectée</li>}{storesError && <li>Source magasins indisponible</li>}</ul></div></details></div>
              <div className="dashboard-filter-row">
                <label className="dashboard-control dashboard-date-control"><CalendarDays aria-hidden="true" /><span className="sr-only">Date d’activité</span><input className="dashboard-date-input" type="date" value={activeDate} max={new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())} onChange={(event) => { if (isValidDashboardDate(event.target.value)) selectDate(event.target.value) }} aria-label="Date d’activité" /></label>
                <label className="dashboard-control"><span className="sr-only">Filtrer par format</span><select value={filters.format} onChange={(event) => selectFilter("format", event.target.value)} aria-label="Filtrer par format"><option value="">Tous les formats{dashboardTab !== "stores" ? "*" : ""}</option>{["Hyper", "Market", "Express", "Gourmet"].map((format) => <option key={format} value={format}>{format}{dashboardTab !== "stores" ? "*" : ""}</option>)}</select></label>
                <label className="dashboard-control"><span className="sr-only">Filtrer par ville</span><select disabled={dashboardTab !== "stores" && Boolean(storesError)} value={filters.city} onChange={(event) => selectFilter("city", event.target.value)} aria-label="Filtrer par ville"><option value="">Toutes les villes</option>{[...new Set(dashboardTab === "stores" ? [...Object.values(STORE_CITIES), ...storeListItems.map((store) => store.city).filter(Boolean)] : storeListItems.map((store) => store.city).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")).map((city) => <option key={city} value={city}>{city}</option>)}</select></label>
                <label className="dashboard-control"><span className="sr-only">Filtrer par état du magasin</span><select value={filters.status} onChange={(event) => selectFilter("status", event.target.value)} aria-label="Filtrer par état du magasin"><option value="">Tous les états</option><option value="open">Ouvert</option><option value="temp_closed">Fermeture temporaire</option><option value="closed">Fermé</option></select></label>
                <div className="dashboard-export-actions"><a className="dashboard-action-button" href={activeDate ? `/api/overview/export?date=${encodeURIComponent(activeDate)}` : undefined} aria-disabled={!activeDate} aria-label="Exporter les commandes au format CSV"><Download aria-hidden="true" /><span>CSV</span></a><button className="dashboard-action-button" type="button" onClick={() => window.print()} aria-label="Imprimer ou enregistrer en PDF"><FileText aria-hidden="true" /><span>PDF</span></button><button className="dashboard-action-button dashboard-theme-button" type="button" onClick={toggleTheme} aria-label={`Activer le thème ${theme === "dark" ? "clair" : "sombre"}`}>{theme === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}<span>{theme === "dark" ? "Clair" : "Sombre"}</span></button><button className="dashboard-action-button" type="button" onClick={() => setShowSaveView((open) => !open)}><BookmarkPlus aria-hidden="true" /><span>Enregistrer la vue</span></button></div>
              </div>
              <div className="dashboard-control-meta"><div className="dashboard-refresh-controls"><span className="dashboard-updated"><i aria-hidden="true" />{overviewMeta ? `Données à jour · auto ${refreshSeconds} s` : "Actualisation en attente"}</span><label className="dashboard-refresh-select"><span>Auto</span><select value={refreshSeconds} onChange={(event) => selectRefreshInterval(Number(event.target.value))} aria-label="Fréquence d’actualisation automatique"><option value={15}>15 s</option><option value={30}>30 s</option><option value={60}>60 s</option><option value={300}>5 min</option></select></label><button className="dashboard-refresh-button" type="button" aria-label="Actualiser les données" onClick={() => setRefreshKey((key) => key + 1)}><RotateCw aria-hidden="true" /><span>Actualiser</span></button></div></div>
              {(showSaveView || savedViews.length > 0) && <div className="dashboard-saved-views"><div className="dashboard-saved-heading"><strong>Vues enregistrées</strong><small>Disponibles pendant cette session · l’URL conserve les filtres pour un lien durable</small></div>{showSaveView && <form className="dashboard-save-view-form" onSubmit={saveCurrentView}><label><span className="sr-only">Nom de la vue enregistrée</span><input autoFocus value={viewName} onChange={(event) => setViewName(event.target.value)} maxLength={50} placeholder="Nommer cette vue" /></label><button type="submit" disabled={!viewName.trim()}>Enregistrer</button><button type="button" onClick={() => setShowSaveView(false)}>Annuler</button></form>}<div className="dashboard-saved-list">{savedViews.map((view) => <span className="dashboard-saved-item" key={view.id}><button type="button" onClick={() => openSavedView(view)}>{view.name}</button><button type="button" aria-label={`Supprimer la vue ${view.name}`} onClick={() => deleteSavedView(view.id)}><Trash2 aria-hidden="true" /></button></span>)}</div></div>}
            </section>
            {closedStores.length > 0 && <section className="dashboard-store-strip" aria-label="Magasins fermés ou temporairement fermés"><strong>État des magasins</strong><div>{closedStores.map((store) => <span className={`dashboard-store-status dashboard-store-status-${store.status}`} key={store.id}><b>{storeStatusLabel(store.status)}</b> · {store.name}{store.reason ? ` — ${store.reason}` : ""}</span>)}</div></section>}
            <nav className="dashboard-tabs" role="tablist" aria-label="Sections du suivi des commandes" onKeyDown={(event) => {
              if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return
              event.preventDefault()
              const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
              const currentIndex = buttons.indexOf(event.target as HTMLButtonElement)
              const direction = event.key === "ArrowRight" ? 1 : -1
              const nextIndex = (currentIndex + direction + buttons.length) % buttons.length
              buttons[nextIndex]?.focus()
              selectDashboardTab(dashboardTabs[nextIndex].id)
            }}>
              {dashboardTabs.map((tab) => <button key={tab.id} id={`dashboard-tab-${tab.id}`} type="button" role="tab" aria-selected={dashboardTab === tab.id} aria-controls="dashboard-tab-panel" tabIndex={dashboardTab === tab.id ? 0 : -1} className={dashboardTab === tab.id ? "dashboard-tab dashboard-tab-active" : "dashboard-tab"} onClick={() => selectDashboardTab(tab.id)}>{tab.label}</button>)}
            </nav>
            <div className="dashboard-tab-panel" id="dashboard-tab-panel" role="tabpanel" aria-labelledby={`dashboard-tab-${dashboardTab}`}>
              {dashboardTab === "overview" && <OrdersOverview searchQuery={searchQuery} selectedDay={activeDate} filters={filters} stores={storeListItems} refreshKey={refreshKey} refreshInterval={refreshSeconds * 1000} onOverviewMeta={handleOverviewMeta} onViewAll={() => selectDashboardTab("alerts")} />}
              {dashboardTab === "stores" && <StoresScreen stores={storeList?.mode === "live" ? storeListItems : []} storesError={Boolean(storesError) || storeList?.mode === "demo"} mapsBrowserKey={mapsBrowserKey} selectedDate={activeDate} filters={filters} searchQuery={searchQuery} refreshInterval={refreshSeconds * 1000} refreshKey={refreshKey} onOverviewMeta={handleOverviewMeta} />}
              {dashboardTab === "slots" && <SlotsHeatmapScreen stores={storeListItems} selectedDate={activeDate} filters={filters} searchQuery={searchQuery} refreshInterval={refreshSeconds * 1000} refreshKey={refreshKey} onOverviewMeta={handleOverviewMeta} />}
              {dashboardTab === "orders" && <LiveOrdersScreen stores={storeListItems} selectedDate={activeDate} filters={filters} searchQuery={searchQuery} refreshInterval={refreshSeconds * 1000} refreshKey={refreshKey} onOverviewMeta={handleOverviewMeta} />}
              {dashboardTab === "alerts" && <AlertsScreen stores={storeListItems} selectedDate={activeDate} filters={filters} searchQuery={searchQuery} refreshInterval={refreshSeconds * 1000} refreshKey={refreshKey} onOverviewMeta={handleOverviewMeta} />}
            </div>
          </div>
        ) : (
          <div className="feature-content">
            {activeTab === "zones" && <ZoneChecker mapsBrowserKey={mapsBrowserKey} demoMode={demoMode} />}
            {activeTab === "orders" && <OrdersScreen mapsBrowserKey={mapsBrowserKey} />}
            {activeTab === "promos" && <PromotionsScreen mapsBrowserKey={mapsBrowserKey} />}
            {activeTab === "capacity" && <CapacityScreen />}
            {activeTab === "settings" && <SettingsScreen demoMode={demoMode} />}
          </div>
        )}
      </main>
    </div>
  )
}
