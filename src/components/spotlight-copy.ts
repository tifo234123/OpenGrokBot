import { MESSAGE_ROW } from "@/components/MessageActions";

const EDGE = 12;
const GAP = 8;
const MIN_COPY = 72;
const MIN_MENU = 96;
export const PHONE_COLUMN = 480;

type Size = { width: number; height: number };
export type Box = { left: number; top: number; width: number };
type Column = { left: number; width: number };

export function copyColumn(origin: Box, row: Box): Column {
  if (row.width > PHONE_COLUMN) return { left: origin.left, width: origin.width };
  return { left: Math.min(origin.left, row.left), width: Math.max(origin.width, row.width) };
}

export function spotlightFit({ view, originTop, column, copyHeight, bar, menu, alignLeft }: {
  view: Size; originTop: number; column: Column; copyHeight: number; bar: Size | null; menu: Size; alignLeft: boolean;
}) {
  const room = view.height - 2 * EDGE;
  const above = bar ? bar.height + GAP : 0;
  const copy = Math.min(copyHeight, Math.max(MIN_COPY, room - above - GAP - menu.height));
  const menuMax = Math.max(MIN_MENU, room - above - copy - GAP);
  const top = Math.max(EDGE + above, Math.min(originTop, view.height - EDGE - Math.min(menu.height, menuMax) - GAP - copy));
  const across = (width: number) =>
    Math.max(EDGE, Math.min(alignLeft ? column.left : column.left + column.width - width, view.width - EDGE - width));
  return {
    top,
    copy,
    clipped: copyHeight > copy + 1,
    barLeft: bar ? across(bar.width) : 0,
    barBottom: view.height - top + GAP,
    menuLeft: across(menu.width),
    menuTop: top + copy + GAP,
    menuMax,
  };
}

export const shift = (from: Box, to: Box) => `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${to.width ? from.width / to.width : 1})`;

/** Puts a still copy of the bubble in `holder` and hides the bubble; the returned function shows it again and
 * resumes the media this paused. */
export function liftCopy(bubble: HTMLElement, holder: HTMLElement): () => void {
  const copy = bubble.cloneNode(true) as HTMLElement;
  for (const node of [copy, ...copy.querySelectorAll("[id]")]) node.removeAttribute("id");
  copyCanvases(bubble, copy);
  const resume = stillMedia(bubble, copy);
  carryScope(bubble, holder);
  for (const [name, value] of [["max-width", "none"], ["width", "100%"], ["margin", "0"], ["scale", "none"], ["visibility", "visible"]] as const) {
    copy.style.setProperty(name, value);
  }
  holder.replaceChildren(copy);
  const hidden = bubble.style.visibility;
  bubble.style.visibility = "hidden";
  return () => {
    bubble.style.visibility = hidden;
    resume();
  };
}

function carryScope(bubble: HTMLElement, holder: HTMLElement) {
  const computed = getComputedStyle(bubble);
  for (let index = 0; index < computed.length; index++) {
    const name = computed[index]!;
    if (name.startsWith("--")) holder.style.setProperty(name, computed.getPropertyValue(name));
  }
  const scope = bubble.closest<HTMLElement>("[data-simple-rows], .chat-column");
  for (const attribute of scope?.attributes ?? []) {
    if (attribute.name.startsWith("data-")) holder.setAttribute(attribute.name, attribute.value);
  }
  const look = bubble.closest<HTMLElement>(`[${MESSAGE_ROW}]`)?.dataset.look;
  if (look) holder.dataset.look = look;
}

function copyCanvases(from: HTMLElement, to: HTMLElement) {
  const sources = from.querySelectorAll("canvas");
  to.querySelectorAll("canvas").forEach((canvas, index) => {
    const source = sources[index];
    if (!source) return;
    try {
      canvas.getContext("2d")?.drawImage(source, 0, 0);
    } catch {
      // A canvas drawn from another origin is tainted and cannot be read; its copy stays blank.
    }
  });
}

const EMBEDDED = "video, audio, iframe";

function stillMedia(bubble: HTMLElement, copy: HTMLElement): () => void {
  const originals = bubble.querySelectorAll<HTMLElement>(EMBEDDED);
  copy.querySelectorAll(EMBEDDED).forEach((node, index) => {
    const original = originals[index];
    const size = original?.getBoundingClientRect();
    const still = document.createElement("div");
    still.className = "message-spotlight-still";
    still.style.width = `${size?.width ?? 0}px`;
    still.style.height = `${size?.height ?? 0}px`;
    const frame = original instanceof HTMLVideoElement ? frameOf(original) : null;
    if (frame) still.append(frame);
    node.replaceWith(still);
  });
  const playing = [...bubble.querySelectorAll<HTMLMediaElement>("video, audio")].filter((media) => !media.paused && !media.ended);
  for (const media of playing) media.pause();
  return () => {
    for (const media of playing) void Promise.resolve(media.play()).catch(() => {});
  };
}

function frameOf(video: HTMLVideoElement): HTMLElement | null {
  if (video.readyState >= 2 && video.videoWidth) {
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    return canvas;
  }
  if (!video.poster) return null;
  const poster = new Image();
  poster.alt = "";
  poster.src = video.poster;
  return poster;
}
