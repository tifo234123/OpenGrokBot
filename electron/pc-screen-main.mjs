// Frames of this computer for the server this app launched, over that child's private utility-process port only.
// Captured here, in main, so macOS attributes Screen Recording to the app and not to the server.
import { createHash } from "node:crypto";

export const PC_FRAME_REQUEST = "openmausbot:pc-frame-request";
export const PC_FRAME = "openmausbot:pc-frame";
export const PC_CURSOR_REQUEST = "openmausbot:pc-cursor-request";
export const PC_CURSOR = "openmausbot:pc-cursor";
const MAX_WIDTH = 1280;
const JPEG_QUALITY = 70;

const rect = (r) => ({ x: r.x, y: r.y, width: r.width, height: r.height });

/** `screen.dipToScreenRect` is Windows only; elsewhere the driver acts in points, the same units as `bounds`. */
export function nativeBounds(screen, display, platform = process.platform) {
  return platform === "win32" && typeof screen.dipToScreenRect === "function" ? rect(screen.dipToScreenRect(null, display.bounds)) : rect(display.bounds);
}

/** The cursor as fractions of `display`, or null while it is on another display. */
export function cursorOn(display, point) {
  const { x, y, width, height } = display.bounds;
  const fx = (point.x - x) / width, fy = (point.y - y) / height;
  return fx < 0 || fy < 0 || fx > 1 || fy > 1 ? null : { x: fx, y: fy };
}

/** The display the driver last acted on, else the one under the cursor. */
export function pickDisplay(screen, hint, platform = process.platform) {
  if (hint && Number.isFinite(hint.x) && Number.isFinite(hint.y)) {
    const point = platform === "win32" && typeof screen.screenToDipPoint === "function" ? screen.screenToDipPoint(hint) : hint;
    return screen.getDisplayNearestPoint(point);
  }
  return screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
}

export function createPcScreenMain({ desktopCapturer, screen, platform = process.platform, log = () => {} }) {
  let lastHash = null;
  let shown = null;
  const capture = async (hint) => {
    if (platform !== "darwin" && platform !== "win32") return null;
    const display = pickDisplay(screen, hint, platform);
    const scale = Math.min(1, MAX_WIDTH / display.bounds.width);
    const size = { width: Math.round(display.bounds.width * scale), height: Math.round(display.bounds.height * scale) };
    const sources = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: size });
    const source = sources.find((one) => String(one.display_id) === String(display.id)) ?? sources[0];
    if (!source || source.thumbnail.isEmpty()) return null;
    const jpeg = source.thumbnail.toJPEG(JPEG_QUALITY);
    const hash = createHash("sha1").update(jpeg).digest("hex");
    shown = display;
    const cursor = cursorOn(display, screen.getCursorScreenPoint());
    if (hash === lastHash) return { unchanged: true, cursor };
    lastHash = hash;
    return {
      png: jpeg.toString("base64"), format: "jpeg", cursor,
      display: { id: display.id, bounds: rect(display.bounds), nativeBounds: nativeBounds(screen, display, platform) },
    };
  };
  return Object.freeze({
    /** True when the message was a request this module answered. */
    receive(proc, message) {
      if (!message || typeof message !== "object" || typeof message.requestId !== "string") return false;
      if (message.type === PC_CURSOR_REQUEST) {
        const point = screen.getCursorScreenPoint();
        proc.postMessage({ type: PC_CURSOR, requestId: message.requestId, cursor: cursorOn(shown ?? screen.getDisplayNearestPoint(point), point) });
        return true;
      }
      if (message.type !== PC_FRAME_REQUEST) return false;
      void capture(message.hint).then(
        (frame) => proc.postMessage({ type: PC_FRAME, requestId: message.requestId, ...(frame ?? {}) }),
        (error) => { log(`pc screen capture failed: ${error?.message ?? error}`); proc.postMessage({ type: PC_FRAME, requestId: message.requestId }); },
      );
      return true;
    },
  });
}
