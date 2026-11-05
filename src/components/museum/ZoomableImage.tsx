// A painting shown whole (with a margin), that can be zoomed with pinch, mouse wheel or double tap,
// and panned by dragging while zoomed.
import { useCallback, useRef, useState } from "react";

const MAX_SCALE = 4; // the reproductions are ~1600 px wide; beyond this they just get blurry
const DOUBLE_TAP_SCALE = 2.5;

type View = { scale: number; x: number; y: number };

export function ZoomableImage({ src, alt }: { src: string; alt: string }) {
  const box = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 });
  const [animate, setAnimate] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    dist: number;
    scale: number;
    mid: { x: number; y: number };
    view: View;
  } | null>(null);
  const lastTap = useRef(0);

  // Keep the zoomed image covering the screen where it can, so it can't be dragged away.
  const clamp = useCallback((v: View): View => {
    const b = box.current,
      i = img.current;
    if (!b || !i) return v;
    const scale = Math.min(MAX_SCALE, Math.max(1, v.scale));
    const maxX = Math.max(0, (i.offsetWidth * scale - b.clientWidth) / 2);
    const maxY = Math.max(0, (i.offsetHeight * scale - b.clientHeight) / 2);
    return {
      scale,
      x: Math.min(maxX, Math.max(-maxX, v.x)),
      y: Math.min(maxY, Math.max(-maxY, v.y)),
    };
  }, []);

  // Point relative to the centre of the box (where the image's transform origin sits).
  const local = (cx: number, cy: number) => {
    const r = box.current!.getBoundingClientRect();
    return { x: cx - r.left - r.width / 2, y: cy - r.top - r.height / 2 };
  };

  // Zoom to `scale` keeping the point `p` (box-centred coordinates) where it is on screen.
  const zoomAt = (from: View, scale: number, p: { x: number; y: number }) => {
    const s = Math.min(MAX_SCALE, Math.max(1, scale));
    const k = s / from.scale;
    return clamp({ scale: s, x: p.x - (p.x - from.x) * k, y: p.y - (p.y - from.y) * k });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setAnimate(false);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()] as [
        { x: number; y: number },
        { x: number; y: number },
      ];
      gesture.current = {
        dist: Math.hypot(a.x - b.x, a.y - b.y),
        scale: view.scale,
        mid: local((a.x + b.x) / 2, (a.y + b.y) / 2),
        view,
      };
    } else if (pointers.current.size === 1) {
      const now = Date.now();
      if (now - lastTap.current < 300) {
        // double tap / double click: zoom in on that spot, or back out
        setAnimate(true);
        setView((v) =>
          v.scale > 1.05
            ? { scale: 1, x: 0, y: 0 }
            : zoomAt(v, DOUBLE_TAP_SCALE, local(e.clientX, e.clientY)),
        );
        lastTap.current = 0;
      } else {
        lastTap.current = now;
      }
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, cur);
    if (pointers.current.size >= 2 && gesture.current) {
      const [a, b] = [...pointers.current.values()] as [
        { x: number; y: number },
        { x: number; y: number },
      ];
      const g = gesture.current;
      const mid = local((a.x + b.x) / 2, (a.y + b.y) / 2);
      const zoomed = zoomAt(g.view, g.scale * (Math.hypot(a.x - b.x, a.y - b.y) / g.dist), g.mid);
      setView(clamp({ ...zoomed, x: zoomed.x + mid.x - g.mid.x, y: zoomed.y + mid.y - g.mid.y }));
    } else if (pointers.current.size === 1) {
      setView((v) =>
        v.scale > 1 ? clamp({ ...v, x: v.x + cur.x - prev.x, y: v.y + cur.y - prev.y }) : v,
      );
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) gesture.current = null;
  };

  const onWheel = (e: React.WheelEvent) => {
    setAnimate(false);
    const p = local(e.clientX, e.clientY);
    setView((v) => zoomAt(v, v.scale * Math.exp(-e.deltaY * 0.0015), p));
  };

  return (
    <div
      ref={box}
      className={`relative h-full w-full touch-none select-none overflow-hidden ${view.scale > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={onWheel}
    >
      <div className="absolute inset-0 grid grid-cols-1 grid-rows-1 place-items-center p-[4%]">
        <img
          ref={img}
          src={src}
          alt={alt}
          draggable={false}
          className="min-h-0 min-w-0 max-h-full max-w-full object-contain shadow-2xl"
          style={{
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
            transition: animate ? "transform 260ms cubic-bezier(.2,.7,.2,1)" : "none",
          }}
        />
      </div>
    </div>
  );
}
