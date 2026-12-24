import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import type { User } from "@supabase/supabase-js";
import Home from "../app/page";
import AccessConsole from "../app/access/AccessConsole";
import MarketplaceApp from "../app/marketplace/MarketplaceApp";
import TenantAssistant from "./TenantAssistant";
import AdminPortal from "./AdminPortal";
import FurnitureWorkStudio from "./FurnitureWorkStudio";
import LoginPage from "./LoginPage";
import AuthCallback from "./AuthCallback";
import SecurityConsole from "./SecurityConsole";
import FinanceConsole from "./FinanceConsole";
import DesignStudio from "./DesignStudio";
import AdminMfaGate from "./AdminMfaGate";
import { DataDeletion, PrivacyPolicy } from "./LegalPages";
import DemoBar from "./DemoBar";
import { clearDemo, isDemo } from "./lib/demo";
import { liveSupabase, supabase } from "./lib/supabase";

function Protected({ user, children }: { user: User | null; children: React.ReactNode }) {
  return user ? children : <Navigate to={`/login?return_to=${encodeURIComponent(location.pathname)}`} replace />;
}

function Logout() {
  const navigate = useNavigate();
  useEffect(() => { clearDemo(); supabase.auth.signOut().finally(() => navigate("/", { replace: true })); }, [navigate]);
  return <main className="login-shell" aria-busy="true" />;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => { setUser(data.user); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  // Demo mode is for signed-in admins. The sample data holds nothing real, but the server still confirms the role on each page load.
  useEffect(() => {
    if (!ready || !isDemo()) return;
    if (!user) { clearDemo(); window.location.reload(); return; }
    liveSupabase.rpc("current_platform_role").then(({ data, error }) => { if (!error && !data) { clearDemo(); window.location.replace("/admin"); } });
  }, [ready, user]);
  if (!ready) return <main className="login-shell" aria-busy="true" />;
  const identity = user ? { id: user.id, name: String(user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "User"), email: isDemo() ? "Demo mode, sample data" : user.email ?? "" } : null;
  return <>{isDemo() && <DemoBar />}<Routes>
    <Route path="/" element={<Home />} />
    <Route path="/login" element={user ? <Navigate to="/marketplace" replace /> : <LoginPage />} />
    <Route path="/logout" element={<Logout />} />
    <Route path="/auth/callback" element={<AuthCallback />} />
    <Route path="/privacy" element={<PrivacyPolicy />} />
    <Route path="/data-deletion" element={<DataDeletion />} />
    <Route path="/access" element={<Protected user={user}>{identity && <AdminMfaGate userId={identity.id}><AccessConsole user={identity} signOutPath="/logout" /></AdminMfaGate>}</Protected>} />
    <Route path="/admin" element={<Protected user={user}>{identity && <AdminMfaGate userId={identity.id}><AdminPortal user={identity} signOutPath="/logout" /></AdminMfaGate>}</Protected>} />
    <Route path="/security" element={<Protected user={user}>{identity && <AdminMfaGate userId={identity.id}><SecurityConsole user={identity} signOutPath="/logout" /></AdminMfaGate>}</Protected>} />
    <Route path="/finance" element={<Protected user={user}>{identity && <FinanceConsole user={identity} signOutPath="/logout" />}</Protected>} />
    <Route path="/assistant" element={<Protected user={user}>{identity && <TenantAssistant user={identity} signOutPath="/logout" />}</Protected>} />
    <Route path="/furniture" element={<Protected user={user}>{identity && <FurnitureWorkStudio user={identity} signOutPath="/logout" />}</Protected>} />
    <Route path="/kitchen" element={<Protected user={user}>{identity && <DesignStudio key="kitchen" category="kitchen" user={identity} signOutPath="/logout" />}</Protected>} />
    <Route path="/suits" element={<Protected user={user}>{identity && <DesignStudio key="suit" category="suit" user={identity} signOutPath="/logout" />}</Protected>} />
    <Route path="/marketplace" element={<Protected user={user}>{identity && <MarketplaceApp user={identity} signOutPath="/logout" />}</Protected>} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></>;
}
