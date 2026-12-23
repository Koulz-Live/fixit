// Temporary: renders signed-in layouts with a placeholder user so the new sidebar can be checked on a preview. Removed before merge.
import React, { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "../app/globals.css";
import "./furniture.css";
import "./furniture-work.css";
import "./design.css";
import "./theme.css";
import "./refresh.css";
import AccessConsole from "../app/access/AccessConsole";
import MarketplaceApp from "../app/marketplace/MarketplaceApp";
import TenantAssistant from "./TenantAssistant";
import AdminPortal from "./AdminPortal";
import FurnitureWorkStudio from "./FurnitureWorkStudio";
import SecurityConsole from "./SecurityConsole";
import FinanceConsole from "./FinanceConsole";
import DesignStudio from "./DesignStudio";

sessionStorage.setItem("fixit.sidebar.admin", "1");
const user = { id: "preview", name: "Sample User", email: "sample@example.com" };
const p = { user, signOutPath: "#" };
const pages: Record<string, React.ReactElement> = {
  marketplace: <MarketplaceApp {...p} />, kitchen: <DesignStudio category="kitchen" {...p} />, suits: <DesignStudio category="suit" {...p} />,
  furniture: <FurnitureWorkStudio {...p} />, assistant: <TenantAssistant {...p} />, finance: <FinanceConsole {...p} />,
  admin: <AdminPortal {...p} />, access: <AccessConsole {...p} />, security: <SecurityConsole {...p} />,
};
const page = new URLSearchParams(location.search).get("page") ?? "marketplace";
createRoot(document.getElementById("root")!).render(<StrictMode><BrowserRouter>{pages[page] ?? pages.marketplace}</BrowserRouter></StrictMode>);
