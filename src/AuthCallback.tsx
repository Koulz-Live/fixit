import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "./lib/supabase";
import { RETURN_KEY } from "./LoginPage";

// Where Google, Microsoft and Facebook send people back after sign-in. Supabase reads the session from the URL.
export default function AuthCallback() {
  const navigate = useNavigate();
  const [problem, setProblem] = useState("");
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const failure = query.get("error_description") ?? hash.get("error_description");
    if (failure) { setProblem(failure.replaceAll("+", " ")); return; }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      const target = sessionStorage.getItem(RETURN_KEY);
      sessionStorage.removeItem(RETURN_KEY);
      navigate(target?.startsWith("/") && !target.startsWith("//") ? target : "/marketplace", { replace: true });
    };
    supabase.auth.getSession().then(({ data }) => { if (data.session) finish(); });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => { if (session) finish(); });
    const timer = window.setTimeout(() => { if (!done) setProblem("Sign-in didn't finish. Please try again."); }, 15_000);
    return () => { data.subscription.unsubscribe(); window.clearTimeout(timer); };
  }, [navigate]);
  return <main className="login-shell login-callback">
    <section className="login-form"><div>{problem ? <><h2>Sign-in didn't work</h2><p>{problem}</p><a href="/login">Back to sign in</a></> : <><h2>Signing you in…</h2><p>One moment.</p></>}</div></section>
  </main>;
}
