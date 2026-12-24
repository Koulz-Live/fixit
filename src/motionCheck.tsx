// Temporary: shows the four pages with sample data so the layout can be checked on a preview. Removed before merge.
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import "../app/globals.css"; import "./furniture.css"; import "./furniture-work.css"; import "./design.css"; import "./theme.css"; import "./refresh.css"; import "./ops.css"; import "./demo.css"; import "./motion/motion.css";
import Home from "../app/page"; import MarketplaceApp from "../app/marketplace/MarketplaceApp"; import FurnitureWorkStudio from "./FurnitureWorkStudio"; import DesignStudio from "./DesignStudio"; import DemoBar from "./DemoBar";
import { supabase } from "./lib/supabase"; (supabase.auth as any).getUser = async () => ({ data: { user }, error: null });
window.requestAnimationFrame = ((f: FrameRequestCallback) => window.setTimeout(() => f(performance.now()), 16)) as any; window.cancelAnimationFrame = (n) => clearTimeout(n); // the check runs in a window that may be covered
const query = new URLSearchParams((window as any).__check ?? location.search), page = query.get("p") ?? "home";
const user = { id: "check", name: "Test Admin", email: "Demo mode, sample data" };
if (page !== "home") sessionStorage.setItem("fixit.demo", "1");
if (query.get("still")) { // stands in for a visitor who has motion turned off
  const real = window.matchMedia.bind(window); window.matchMedia = ((q: string) => q.includes("prefers-reduced-motion") ? { matches: true, addEventListener() {}, removeEventListener() {} } : real(q)) as any;
  const flip = (rules: CSSRuleList) => { for (const rule of rules) if (rule instanceof CSSMediaRule) { const t = rule.media.mediaText; if (t.includes("no-preference")) rule.media.mediaText = "not all"; else if (t.includes("prefers-reduced-motion")) rule.media.mediaText = "all"; flip(rule.cssRules); } };
  for (const sheet of document.styleSheets) flip(sheet.cssRules);
}
const narrow = Number(query.get("w"));
if (narrow) {
  document.body.style.cssText = "margin:0;background:#777;display:flex;gap:16px;padding:8px";
  const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((l) => `<link rel="stylesheet" href="${l.href}">`).join(""), src = document.querySelector<HTMLScriptElement>('script[type="module"]')!.src;
  for (const p of page.split(",")) { const frame = document.createElement("iframe"); frame.style.cssText = `width:${narrow}px;height:${query.get("h") ?? 760}px;border:0;background:#fff;flex:none`; frame.srcdoc = `<!doctype html><html><head><base href="${location.origin}/"><meta name="viewport" content="width=device-width">${links}</head><body><div id="root"></div></body></html>`; document.body.append(frame);
    frame.onload = () => { const w = frame.contentWindow as any; w.__check = `?p=${p}`; const s = w.document.createElement("script"); s.type = "module"; s.src = src; w.document.body.append(s); }; }
} else createRoot(document.getElementById("root")!).render(<MemoryRouter>{page !== "home" && <DemoBar />}{page === "home" ? <Home /> : page === "market" ? <MarketplaceApp user={user} signOutPath="/logout" /> : page === "suits" ? <DesignStudio category="suit" user={user} signOutPath="/logout" /> : page === "kitchen" ? <DesignStudio category="kitchen" user={user} signOutPath="/logout" /> : <FurnitureWorkStudio user={user} signOutPath="/logout" />}</MemoryRouter>);
