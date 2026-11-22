"use client"

import { useEffect, useRef, useState } from "react"
import { authClient } from "@/lib/auth-client"
import { OrdersOverview } from "@/components/orders-overview"
import { ZoneChecker } from "@/components/zone-checker"
import { OrdersScreen } from "@/components/orders-screen"
import { PromotionsScreen } from "@/components/promotions-screen"
import { CapacityScreen } from "@/components/capacity-screen"
import { SettingsScreen } from "@/components/settings-screen"
import {
  AlertTriangle,
  Bell,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Command,
  LogOut,
  MapPin,
  Search,
  Gauge,
  Settings2,
  Store as StoreIcon,
} from "lucide-react"

function Sidebar({ activeTab, onTabChange, demoMode }: { activeTab: string; onTabChange: (tab: string) => void; demoMode: boolean }) {
  const navItems = [
    { id: "stores", label: "Vue d’ensemble", icon: StoreIcon },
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
  const [activeTab, setActiveTab] = useState("stores")
  const [searchQuery, setSearchQuery] = useState("")
  const [openMenu, setOpenMenu] = useState<"notifications" | "profile" | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const navLabels: Record<string, string> = { stores: "Vue d’ensemble", zones: "Zone client", orders: "Commandes", promos: "Chasseurs de promo", capacity: "Capacité magasin", settings: "Paramètres" }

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

  return (
    <div className="app-shell">
      <Sidebar activeTab={activeTab} onTabChange={setActiveTab} demoMode={demoMode} />
      <main className="workspace" id="accueil">
        <header className="topbar">
          <div className="breadcrumb"><span>Opérations</span><ChevronRight aria-hidden="true" /><strong>{navLabels[activeTab]}</strong></div>
          <div className="topbar-actions">
            <label className="top-search"><Search aria-hidden="true" /><span className="sr-only">Rechercher une commande</span><input ref={searchRef} type="search" value={searchQuery} onChange={(event) => { setSearchQuery(event.target.value); if (activeTab !== "stores") setActiveTab("stores") }} placeholder="Rechercher une commande" aria-label="Rechercher une commande" /><kbd>⌘ K</kbd></label>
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
        {activeTab === "stores" ? <OrdersOverview searchQuery={searchQuery} /> : (
          <div className="feature-content">
            {activeTab === "zones" && <ZoneChecker mapsBrowserKey={mapsBrowserKey} demoMode={demoMode} />}
            {activeTab === "orders" && <OrdersScreen mapsBrowserKey={mapsBrowserKey} />}
            {activeTab === "promos" && <PromotionsScreen />}
            {activeTab === "capacity" && <CapacityScreen />}
            {activeTab === "settings" && <SettingsScreen demoMode={demoMode} />}
          </div>
        )}
      </main>
    </div>
  )
}
