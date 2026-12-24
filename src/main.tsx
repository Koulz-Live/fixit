import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "../app/globals.css";
import "./furniture.css";
import "./furniture-work.css";
import "./design.css";
import "./theme.css";
import "./refresh.css";
import "./ops.css";
import "./demo.css";
import "./motion/motion.css";

createRoot(document.getElementById("root")!).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>);
