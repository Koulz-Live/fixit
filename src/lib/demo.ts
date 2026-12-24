// Demo mode switch. The flag and the sample data live in this browser tab only (sessionStorage):
// closing the tab or leaving demo mode clears both, and other tabs and people are not affected.
// While it is on, src/lib/api.ts and src/lib/supabase.ts answer every data request from src/demo,
// so no request reaches the Fixit database, OpenAI or email.

const FLAG = "fixit.demo", DATA = "fixit.demo.data", SIDEBAR = "fixit.sidebar.admin";

export const isDemo = () => typeof sessionStorage !== "undefined" && sessionStorage.getItem(FLAG) === "1";

export function clearDemo() { for (const key of [FLAG, DATA, SIDEBAR]) sessionStorage.removeItem(key); }

// Both reload the page, so nothing loaded in one mode is still on screen in the other.
export function startDemo() { clearDemo(); sessionStorage.setItem(FLAG, "1"); window.location.assign("/admin"); }
export function leaveDemo() { clearDemo(); window.location.assign("/admin"); }

export const readDemoData = () => sessionStorage.getItem(DATA);
export function writeDemoData(value: string) { if (!isDemo()) return true; try { sessionStorage.setItem(DATA, value); return true; } catch { return false; } }

// The sample year: the current month and the eleven before it.
export function demoPeriodStart(now = new Date()) { const d = new Date(now.getFullYear(), now.getMonth() - 11, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; }
