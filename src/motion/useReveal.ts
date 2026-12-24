import { useLayoutEffect, type RefObject } from "react";
import { motionOff } from "./KitchenCanvas";

/**
 * Lets elements marked data-reveal arrive as they scroll into view. Nothing is hidden in the page itself:
 * an element is only held back once this code is running, motion is wanted and the element is still below the fold.
 */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    if (!root.current || motionOff() || !("IntersectionObserver" in window)) return;
    const watch = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add("mo-in"); watch.unobserve(entry.target); }
    }), { rootMargin: "0px 0px -12% 0px", threshold: 0.12 });
    const items = [...root.current.querySelectorAll<HTMLElement>("[data-reveal]")].filter((item) => item.getBoundingClientRect().top > window.innerHeight * 0.88);
    items.forEach((item) => { item.classList.add("mo-pre"); watch.observe(item); });
    return () => { watch.disconnect(); items.forEach((item) => item.classList.remove("mo-pre")); };
  }, [root]);
}
