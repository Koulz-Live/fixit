import { useEffect } from "react";
import { leaveDemo } from "./lib/demo";

// Shown on every page while demo mode is on, so nobody takes a sample figure for a real one.
export default function DemoBar() {
  useEffect(() => {
    document.documentElement.classList.add("fx-demo");
    const title = document.title;
    document.title = `Sample data · ${title}`;
    return () => { document.documentElement.classList.remove("fx-demo"); document.title = title; };
  }, []);
  return <div className="fx-demo-bar" role="status">
    <b>Demo mode</b>
    <span>Sample data only. <em>The people, businesses and figures are invented, and nothing you do here is saved or sent.</em></span>
    <button type="button" onClick={leaveDemo}>Leave demo</button>
  </div>;
}
