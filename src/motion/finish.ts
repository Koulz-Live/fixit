import type { Finish } from "./kitchenScene";

// A finish picked on the home page is kept in this tab, so a kitchen request can start with it.
const KEY = "fixit.finish";
export function saveFinish(finish: Finish) { try { sessionStorage.setItem(KEY, JSON.stringify(finish)); } catch { /* private mode: the pick is simply not carried over */ } }
export function savedFinish(): Partial<Finish> {
  try { const value = JSON.parse(sessionStorage.getItem(KEY) ?? "{}"); return value && typeof value === "object" ? value : {}; } catch { return {}; }
}
