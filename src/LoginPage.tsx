import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "./lib/supabase";
import { photos } from "./lib/photos";

type Provider = "google" | "azure" | "facebook";
const providers: { id: Provider; label: string }[] = [
  { id: "google", label: "Continue with Google" },
  { id: "azure", label: "Continue with Microsoft" },
  { id: "facebook", label: "Continue with Facebook" },
];

function ProviderIcon({ id }: { id: Provider }) {
  if (id === "google") return <svg viewBox="0 0 18 18" aria-hidden="true"><path fill="#EA4335" d="M9 3.48c1.69 0 2.83.73 3.48 1.34l2.54-2.48C13.46.89 11.43 0 9 0 5.48 0 2.44 2.02.96 4.96l2.91 2.26C4.6 5.05 6.62 3.48 9 3.48z"/><path fill="#4285F4" d="M17.64 9.2c0-.74-.06-1.28-.19-1.84H9v3.34h4.96c-.1.83-.64 2.08-1.84 2.92l2.84 2.2c1.7-1.57 2.68-3.88 2.68-6.62z"/><path fill="#FBBC05" d="M3.88 10.78A5.54 5.54 0 0 1 3.58 9c0-.62.11-1.22.29-1.78L.96 4.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l2.92-2.26z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.84-2.2c-.76.53-1.78.9-3.12.9-2.38 0-4.4-1.57-5.12-3.74L.97 13.04C2.45 15.98 5.48 18 9 18z"/></svg>;
  if (id === "azure") return <svg viewBox="0 0 18 18" aria-hidden="true"><path fill="#F25022" d="M0 0h8.5v8.5H0z"/><path fill="#7FBA00" d="M9.5 0H18v8.5H9.5z"/><path fill="#00A4EF" d="M0 9.5h8.5V18H0z"/><path fill="#FFB900" d="M9.5 9.5H18V18H9.5z"/></svg>;
  return <svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="9" fill="#1877F2"/><path fill="#fff" d="M12.5 11.6 12.9 9H10.4V7.3c0-.7.35-1.4 1.47-1.4H13V3.7s-1.03-.18-2.01-.18c-2.05 0-3.39 1.24-3.39 3.5V9H5.4v2.6h2.2V18c.44.07.9.1 1.4.1.46 0 .92-.03 1.4-.1v-6.4h2.1z"/></svg>;
}

export const RETURN_KEY = "fixit.auth.return_to";

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const [mode, setMode] = useState<"signin" | "signup">(params.get("mode") === "signup" ? "signup" : "signin");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")); const password = String(form.get("password")); const fullName = String(form.get("fullName") ?? ""); const accountType = String(form.get("accountType") ?? "client");
    const result = mode === "signin"
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName, onboarding_role: accountType } } });
    if (result.error) { setMessage(result.error.message); setBusy(false); return; }
    if (mode === "signup" && !result.data.session) { setMessage("Check your email to confirm your account, then sign in."); setBusy(false); return; }
    const returnTo = new URLSearchParams(location.search).get("return_to");
    navigate(returnTo?.startsWith("/") ? returnTo : "/marketplace", { replace: true });
  }

  async function continueWith(provider: Provider) {
    setBusy(true); setMessage("");
    const returnTo = new URLSearchParams(location.search).get("return_to");
    sessionStorage.setItem(RETURN_KEY, returnTo?.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/marketplace");
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback`, scopes: provider === "google" ? undefined : "email" },
    });
    if (error) { setMessage(error.message.includes("not enabled") ? "That sign-in option isn't switched on yet. Use email for now." : error.message); setBusy(false); }
  }

  return <main className="login-shell"><section className="login-story login-photo" style={{ ["--fx-hero" as string]: `url("${photos.kitchenDark.src}")` }}><a href="/" className="fx-wordmark">FIXIT</a><div><span>TRUSTED LOCAL WORK</span><h1>Find skilled hands.<br />Run better jobs.</h1><p>A governed marketplace connecting clients and artisans through transparent quotes, accountable delivery and verified outcomes.</p></div><small>Kitchens · Suits · Furniture repairs</small></section><section className="login-form"><form onSubmit={submit}><span>SECURE ACCESS</span><h2>{mode === "signin" ? "Welcome back" : "Create your account"}</h2><p>{mode === "signin" ? "Sign in to your client and artisan workspaces." : "Tell us how you want to start. Your identity stays separate from all platform-admin tiers."}</p><div className="login-providers">{providers.map((item) => <button type="button" key={item.id} disabled={busy} onClick={() => continueWith(item.id)}><ProviderIcon id={item.id} />{item.label}</button>)}</div><div className="login-or"><span>or use email</span></div>{mode === "signup" && <><label>I am joining as<select name="accountType" defaultValue={params.get("role") === "artisan" ? "artisan" : "client"}><option value="client">A client — I need work done</option><option value="artisan">An artisan — I provide services</option></select></label><label>Full name<input name="fullName" required autoComplete="name" /></label></>}<label>Email address<input name="email" type="email" required autoComplete="email" /></label><label>Password<input name="password" type="password" minLength={8} required autoComplete={mode === "signin" ? "current-password" : "new-password"} /></label>{message && <div className="form-error" role="status">{message}</div>}<button disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in →" : "Create account →"}</button><div className="login-toggle">{mode === "signin" ? "New to Fixit?" : "Already have an account?"}<button type="button" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setMessage(""); }}>{mode === "signin" ? "Create account" : "Sign in"}</button></div><p className="login-legal">See how Fixit handles your information in our <a href="/privacy">privacy policy</a>.</p></form></section></main>;
}
