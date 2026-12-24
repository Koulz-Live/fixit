// Temporary, on this branch only: shows the merged pages with sample data at 1440 x 900 so pictures can be taken for the presentation. Never merged.
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import "../app/globals.css"; import "./furniture.css"; import "./furniture-work.css"; import "./design.css"; import "./theme.css"; import "./refresh.css"; import "./ops.css"; import "./demo.css"; import "./motion/motion.css";
import Home from "../app/page"; import MarketplaceApp from "../app/marketplace/MarketplaceApp"; import FurnitureWorkStudio from "./FurnitureWorkStudio"; import DesignStudio from "./DesignStudio"; import AdminPortal from "./AdminPortal"; import FinanceConsole from "./FinanceConsole"; import DemoBar from "./DemoBar"; import { supabase } from "./lib/supabase";
window.requestAnimationFrame = ((f: FrameRequestCallback) => window.setTimeout(() => f(performance.now()), 16)) as any; window.cancelAnimationFrame = (n) => clearTimeout(n);
const user = { id: "check", name: "Test Admin", email: "Demo mode, sample data" }, out = "/logout", page = (window as any).__page as string | undefined;
const first = new URLSearchParams(location.search).get("p") ?? "kitchen";
if (!page) {
  if (first !== "home") sessionStorage.setItem("fixit.demo", "1"); else sessionStorage.removeItem("fixit.demo");
  document.body.style.cssText = "margin:0;overflow:hidden;background:#fff";
  const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map((l) => `<link rel="stylesheet" href="${l.href}">`).join(""), src = document.querySelector<HTMLScriptElement>('script[type="module"]')!.src;
  const frame = document.createElement("iframe"); frame.id = "f"; frame.style.cssText = "width:1440px;height:900px;border:0;position:absolute;left:0;top:0;transform-origin:0 0";
  frame.srcdoc = `<!doctype html><html><head><base href="${location.origin}/"><meta name="viewport" content="width=device-width">${links}<style>::-webkit-scrollbar{display:none}</style></head><body><div id="root"></div></body></html>`;
  frame.onload = () => { const w = frame.contentWindow as any; w.__page = first; const s = w.document.createElement("script"); s.type = "module"; s.src = src; w.document.body.append(s); };
  document.body.append(frame);
} else {
  (supabase.auth as any).getUser = async () => ({ data: { user }, error: null });
  const view = page === "home" ? <Home /> : page === "marketplace" ? <MarketplaceApp user={user} signOutPath={out} /> : page === "admin" ? <AdminPortal user={user} signOutPath={out} /> : page === "finance" ? <FinanceConsole user={user} signOutPath={out} /> : page === "furniture" ? <FurnitureWorkStudio user={user} signOutPath={out} /> : <DesignStudio category="kitchen" user={user} signOutPath={out} />;
  createRoot(document.getElementById("root")!).render(<MemoryRouter initialEntries={["/" + (page === "home" ? "" : page)]}>{page !== "home" && <DemoBar />}{view}</MemoryRouter>);
}
