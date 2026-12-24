import { useEffect, useState, type ReactNode } from "react";
import { api } from "./lib/api";

// One sidebar for every signed-in page. Each page can add its own controls
// (role switch, sections) under `title`; the main links stay the same everywhere.

type Item = { href: string; label: string; icon: keyof typeof icons; match?: string[] };

const main: Item[] = [
  { href: "/marketplace", label: "Dashboard", icon: "home" },
  { href: "/kitchen", label: "Kitchens", icon: "kitchen" },
  { href: "/suits", label: "Suits", icon: "suit" },
  { href: "/furniture", label: "Repairs", icon: "tool" },
  { href: "/assistant", label: "Digital assistant", icon: "spark" },
  { href: "/finance", label: "Finance", icon: "chart" },
];

const admin: Item[] = [
  { href: "/admin", label: "Admin", icon: "shield" },
  { href: "/access", label: "Access", icon: "people" },
  { href: "/security", label: "Security", icon: "lock" },
];

const icons = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  kitchen: "M4 4h16v7H4zM4 11h16v9H4zM9 7h2M13 7h2M12 11v9M9 15v1M15 15v1",
  suit: "M8 3l4 4 4-4 4 3-2 15H6L4 6zM12 7v14M9.5 3 12 10l2.5-7",
  tool: "M14.5 6.5a4 4 0 0 1-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 1 5.3-5.3l-2.6 2.6-2.4-.6-.6-2.4z",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  shield: "M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14a6.5 6.5 0 0 1 3.5 6",
  lock: "M6 11h12v10H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11",
};

function Icon({ name }: { name: keyof typeof icons }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}

const ADMIN_KEY = "fixit.sidebar.admin";

function useIsAdmin() {
  const [isAdmin, setIsAdmin] = useState(() => sessionStorage.getItem(ADMIN_KEY) === "1");
  useEffect(() => {
    if (sessionStorage.getItem(ADMIN_KEY) !== null) return;
    api.get("/access", { headers: { "Cache-Control": "no-store" } })
      .then(({ data }) => { const yes = Boolean(data?.viewer?.platformRole); sessionStorage.setItem(ADMIN_KEY, yes ? "1" : "0"); setIsAdmin(yes); })
      .catch(() => sessionStorage.setItem(ADMIN_KEY, "0"));
  }, []);
  return isAdmin;
}

export default function AppSidebar({ user, signOutPath, title, children }: { user: { name: string; email: string }; signOutPath: string; title?: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const isAdmin = useIsAdmin();
  const path = typeof window === "undefined" ? "" : window.location.pathname;
  const link = (item: Item) => {
    const active = path === item.href || path.startsWith(`${item.href}/`);
    return <a key={item.href} href={item.href} className={active ? "active" : ""} aria-current={active ? "page" : undefined}><Icon name={item.icon} /><span>{item.label}</span></a>;
  };
  return <aside className={`fx-side${open ? " open" : ""}`}>
    <div className="fx-side-top">
      <a href="/" className="fx-side-brand" aria-label="Fixit home">FIXIT</a>
      <button type="button" className="fx-side-toggle" aria-expanded={open} aria-controls="fx-side-panel" onClick={() => setOpen((v) => !v)}>{open ? "Close" : "Menu"}</button>
    </div>
    <div className="fx-side-panel" id="fx-side-panel" onClick={(e) => { if ((e.target as HTMLElement).closest(".fx-side-sub button")) setOpen(false); }}>
      <nav className="fx-side-nav" aria-label="Fixit">{main.map(link)}</nav>
      {isAdmin && <nav className="fx-side-nav" aria-label="Administration"><small className="fx-side-label">Admin</small>{admin.map(link)}</nav>}
      {children && <div className="fx-side-section">{title && <small className="fx-side-label">{title}</small>}{children}</div>}
      <div className="fx-side-user">
        <i aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</i>
        <span><strong>{user.name}</strong><small>{user.email}</small></span>
        <a href={signOutPath}>Sign out</a>
      </div>
    </div>
  </aside>;
}
