import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isDemo } from "./demo";

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!url || !publishableKey) {
  throw new Error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY");
}

// The real client. Only sign-in and the admin check may use it directly; pages use `supabase` below.
export const liveSupabase = createClient(url, publishableKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

const demoRpc = (name: string, args?: Record<string, unknown>) => import("../demo/backend").then((demo) => demo.rpc(name, args ?? {}));
const demoStorage = {
  from: () => ({
    upload: (path: string, file: Blob) => import("../demo/backend").then((demo) => demo.upload(path, file)),
    createSignedUrls: (paths: string[]) => import("../demo/backend").then((demo) => demo.signedUrls(paths)),
  }),
};
const blocked = () => { throw new Error("Not available in demo mode."); };

// In demo mode every way to read or change data is answered in the browser. Anything the demo has no answer
// for fails here rather than reaching the database. Sign-in (`auth`) stays real.
export const supabase = new Proxy(liveSupabase, {
  get(client, key) {
    if (isDemo()) {
      if (key === "rpc") return demoRpc;
      if (key === "storage") return demoStorage;
      if (key !== "auth") return blocked;
    }
    const value = Reflect.get(client, key, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
}) as SupabaseClient;
