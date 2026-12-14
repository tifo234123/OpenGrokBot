/** How the overlay scrollbar of the Carbon and Onyx skins comes and goes: it fades in as scrolling starts, stays while
 * it lasts, and fades out once the pane has been still for LINGER_MS. */
export const OVERLAY_SCROLLBAR = { fadeInMs: 200, fadeOutMs: 200, lingerMs: 600 } as const;

const PROPERTY = "--overlay-thumb";

type Fade = { value: number; frame: number; idle: ReturnType<typeof setTimeout> | null };

const fades = new WeakMap<HTMLElement, Fade>();
let installed = false;

function reducedMotion(): boolean {
  if (document.documentElement.dataset.reducedMotion === "true") return true;
  try {
    return matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** Ease-out cubic, the curve the stylesheet's fades use. */
export function easeOut(t: number): number {
  return 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
}

function fadeTo(element: HTMLElement, fade: Fade, target: number, duration: number): void {
  cancelAnimationFrame(fade.frame);
  const from = fade.value;
  if (from === target) return;
  const paint = (value: number) => {
    fade.value = value;
    if (value === 0) element.style.removeProperty(PROPERTY);
    else element.style.setProperty(PROPERTY, value.toFixed(3));
  };
  if (reducedMotion()) {
    paint(target);
    return;
  }
  const start = performance.now();
  const step = (now: number) => {
    const t = (now - start) / duration;
    paint(t >= 1 ? target : from + (target - from) * easeOut(t));
    if (t < 1) fade.frame = requestAnimationFrame(step);
  };
  fade.frame = requestAnimationFrame(step);
}

function onScroll(event: Event): void {
  const target = event.target === document ? document.scrollingElement : event.target;
  if (!(target instanceof HTMLElement)) return;
  let fade = fades.get(target);
  if (!fade) {
    fade = { value: 0, frame: 0, idle: null };
    fades.set(target, fade);
  }
  if (fade.idle === null) fadeTo(target, fade, 1, OVERLAY_SCROLLBAR.fadeInMs);
  else clearTimeout(fade.idle);
  const current = fade;
  current.idle = setTimeout(() => {
    current.idle = null;
    fadeTo(target, current, 0, OVERLAY_SCROLLBAR.fadeOutMs);
  }, OVERLAY_SCROLLBAR.lingerMs);
}

/** Turns the overlay scrollbar's fade on or off for the whole page. */
export function syncOverlayScrollbars(on: boolean): void {
  if (typeof document === "undefined" || typeof document.addEventListener !== "function" || on === installed) return;
  installed = on;
  if (on) document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  else document.removeEventListener("scroll", onScroll, { capture: true });
}
