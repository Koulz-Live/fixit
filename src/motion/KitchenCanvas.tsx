import { useEffect, useRef } from "react";
import { drawKitchen, type Scene } from "./kitchenScene";

export const motionOff = () => typeof window === "undefined" || !window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Draws a kitchen scene. `frame` is asked for the scene on every animation frame while the drawing is on screen,
 * and returns null when nothing has changed, so a still drawing costs nothing. With motion turned off, `still`
 * is drawn once, and again only when `redraw` changes.
 */
export default function KitchenCanvas({ frame, still, label, className, redraw }: { frame: (time: number, delta: number) => Scene | null; still: () => Scene; label: string; className?: string; redraw?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ frame, still });
  latest.current = { frame, still };
  const paint = useRef<(scene: Scene) => void>(() => {});

  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const layer = document.createElement("canvas"), layerCtx = layer.getContext("2d") ?? undefined;
    let width = 0, height = 0, last: Scene | null = null, handle = 0, before = 0, seen = false, slow = 0, sharp = 2;
    const off = motionOff();
    paint.current = (scene) => { last = scene; if (width && height) drawKitchen(ctx, width, height, scene, layerCtx); };
    const size = () => {
      const box = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, box.width > 900 ? 1.75 : 2, sharp);
      width = box.width; height = box.height;
      for (const target of [canvas, layer]) { target.width = Math.round(width * dpr); target.height = Math.round(height * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); layerCtx?.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint.current(last ?? latest.current.still());
    };
    const loop = (now: number) => {
      handle = 0;
      if (!seen) return;
      const gap = before ? now - before : 16;
      // On a device that can't keep up, draw fewer pixels rather than fewer frames.
      slow = gap > 34 && gap < 250 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 24 && sharp > 1) { sharp = 1; slow = 0; size(); }
      const scene = latest.current.frame(now / 1000, Math.min(0.2, gap / 1000));
      before = now;
      if (scene) paint.current(scene);
      handle = requestAnimationFrame(loop);
    };
    const resize = new ResizeObserver(size); resize.observe(canvas); size();
    if (off) return () => resize.disconnect();
    const watch = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; before = 0; if (seen && !handle) handle = requestAnimationFrame(loop); }, { rootMargin: "80px" });
    watch.observe(canvas);
    return () => { seen = false; cancelAnimationFrame(handle); watch.disconnect(); resize.disconnect(); };
  }, []);
  useEffect(() => { if (motionOff()) paint.current(latest.current.still()); }, [redraw]);

  return <canvas ref={ref} className={className} role="img" aria-label={label} />;
}
