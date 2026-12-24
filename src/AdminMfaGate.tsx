import { useCallback, useEffect, useState, type ReactNode } from "react";
import { liveSupabase as supabase } from "./lib/supabase";

// Platform admins must finish a second sign-in step (a code from an authenticator app)
// before the admin pages load. The database enforces the same rule (aal2) on every admin
// check, so this screen is the way in, not the only lock.

type Stage =
  | { kind: "checking" }
  | { kind: "open" }
  | { kind: "enrol"; factorId: string; qr: string; secret: string }
  | { kind: "challenge"; factorId: string }
  | { kind: "error"; message: string };

export default function AdminMfaGate({ userId, children }: { userId: string; children: ReactNode }) {
  const [stage, setStage] = useState<Stage>({ kind: "checking" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const check = useCallback(async () => {
    setNote("");
    // People without an admin role go straight through; the page itself tells them they have no access.
    const { data: assignment } = await supabase.from("platform_admin_assignments").select("role").eq("user_id", userId).eq("status", "active").maybeSingle();
    if (!assignment) { setStage({ kind: "open" }); return; }
    const { data: level, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) { setStage({ kind: "error", message: error.message }); return; }
    if (level.currentLevel === "aal2") { setStage({ kind: "open" }); return; }
    const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
    if (listError) { setStage({ kind: "error", message: listError.message }); return; }
    const verified = factors.totp.find((f) => f.status === "verified");
    if (verified) { setStage({ kind: "challenge", factorId: verified.id }); return; }
    // Clear any half-finished set-up before starting a new one.
    for (const f of factors.all.filter((f) => f.status !== "verified")) await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data: enrolled, error: enrolError } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Fixit admin ${new Date().toISOString().slice(0, 10)}` });
    if (enrolError) { setStage({ kind: "error", message: enrolError.message }); return; }
    setStage({ kind: "enrol", factorId: enrolled.id, qr: enrolled.totp.qr_code, secret: enrolled.totp.secret });
  }, [userId]);

  useEffect(() => { check().catch((e) => setStage({ kind: "error", message: String(e?.message ?? e) })); }, [check]);

  async function verify(factorId: string) {
    setBusy(true); setNote("");
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
      if (error) { setNote("That code didn't work. Check the time on your phone and try the newest code."); return; }
      setCode("");
      setStage({ kind: "open" });
    } finally { setBusy(false); }
  }

  if (stage.kind === "open") return <>{children}</>;
  if (stage.kind === "checking") return <main className="fx-mfa" aria-busy="true"><div className="fx-mfa-card"><p>Checking your sign-in…</p></div></main>;

  return <main className="fx-mfa">
    <div className="fx-mfa-card">
      <a href="/marketplace" className="fx-side-brand">FIXIT</a>
      <span className="fx-mfa-eyebrow">Admin sign-in, step 2</span>
      {stage.kind === "error" && <>
        <h1>We couldn't start the second step</h1>
        <p>{stage.message}</p>
        <button className="fx-mfa-primary" onClick={() => { setStage({ kind: "checking" }); check(); }}>Try again</button>
      </>}
      {stage.kind === "enrol" && <>
        <h1>Set up your authenticator app</h1>
        <p>Admin pages need a code from an app like Google Authenticator or Microsoft Authenticator. You do this once on this account.</p>
        <ol className="fx-mfa-steps">
          <li>Open your authenticator app and add a new account.</li>
          <li>Scan this code, or type the key below it.</li>
          <li>Enter the 6-digit code the app shows.</li>
        </ol>
        <img className="fx-mfa-qr" src={stage.qr} alt="QR code to add Fixit to your authenticator app" width={180} height={180} />
        <code className="fx-mfa-secret" aria-label="Set-up key">{stage.secret}</code>
      </>}
      {stage.kind === "challenge" && <>
        <h1>Enter your authenticator code</h1>
        <p>Open your authenticator app and enter the 6-digit code for Fixit.</p>
      </>}
      {(stage.kind === "enrol" || stage.kind === "challenge") && <form onSubmit={(e) => { e.preventDefault(); verify(stage.factorId); }}>
        <label className="fx-mfa-label">6-digit code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus required /></label>
        {note && <p className="fx-mfa-note" role="alert">{note}</p>}
        <button className="fx-mfa-primary" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Continue"}</button>
      </form>}
      <p className="fx-mfa-help">Lost your phone? The project owner can remove the old authenticator in Supabase (Authentication, Users) so you can set up a new one.</p>
      <a className="fx-mfa-back" href="/marketplace">Back to your workspace</a>
    </div>
  </main>;
}
