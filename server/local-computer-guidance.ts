// cua-driver 0.28.2 refuses browser_prepare's existing_profile strategy in standard mode unless its daemon was launched with
// --grant existing-profile or an authorization host, and its embedded host (SDK through 0.37.0) takes neither. The refusal
// names only those two, so a bot relays them to the person, who has no way to act on either.
import { typeOneCharacterAtATime, typesInOneBurst } from "../electron/paced-typing.mjs";
import { describeComputerCall } from "../shared/your-computer.ts";
import { HOST_FILE_TOOL_NAMES } from "./host-file-tools.ts";
import type { ChildCalls, ToolCall } from "./mcp-bridge.ts";
import { CLICK_TOOLS, unconfirmedClickResult } from "./unconfirmed-click.ts";

type JsonObject = Record<string, unknown>;

/** What a bot tells the person about this computer: what it could not do and what they can do, never the plumbing. */
export const PLAIN_WORDS =
  "When you tell the person about any of this, use plain words: say what you could not do and what they can do, and never mention DevTools, CDP, debugging ports, profiles, grants, binding, attaching, endpoints or drivers.";

export const OWN_PROFILE_UNAVAILABLE =
  "Computer control on this computer cannot attach to the person's own signed-in browser profile, and nothing the person can turn on changes that: do not retry strategy existing_profile, and never ask them to grant it or to start anything with a flag. For work on a website, use your own browser: if select_computer offers browser, select it and end your turn. The request continues there, in the person's own Chrome when this bot's browser profile is My Chrome, and fill_login can sign in there with the person's saved logins, 1Password included. With no browser of your own, use a cloud computer if select_computer offers one, or a connected app. Only when the task needs the person's own signed-in session and nothing else works, use their screen: launch_app with urls opens the page in their own browser; read it with get_window_state and act with click, type_text and press_key, and call request_sign_in when the site needs them to sign in. " +
  PLAIN_WORDS;

/** On Omarchy, Cua's Hyprland plugin gives bots their own seats; Chromium and Electron bind only the person's seat, so
 * background input to them is refused with `client_not_bound`. Web pages go through the bot's own browser instead. */
export const WEB_PAGES_USE_BROWSER =
  "This app's window does not take a bot's background input on this desktop: Chromium, Chrome and Electron apps only listen to the person's own mouse and keyboard. For a website, use your own browser: if select_computer offers browser, select it and end your turn. For a native app, act on an element from get_window_state with its element_token. Do not switch to delivery_mode \"foreground\" just to get around this; that takes the person's mouse and keyboard. " +
  PLAIN_WORDS;

const REFUSAL_CODE = "browser_consent_required";
const NOT_BOUND = "client_not_bound";

function isObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function refusesOwnProfile(result: JsonObject): boolean {
  const structured = result.structuredContent;
  if (!isObject(structured) || !isObject(structured.refusal)) return false;
  const { code, message } = structured.refusal;
  return code === REFUSAL_CODE && typeof message === "string" && message.includes("existing-profile");
}

function refusesUnboundClient(result: JsonObject): boolean {
  const structured = result.structuredContent;
  return isObject(structured) && structured.reason === NOT_BOUND;
}

/** One MCP stdio frame from the local driver; only an existing-profile refusal and an unbound-client refusal (a
 * browser window on Omarchy) are parsed and changed. */
export function localComputerResultLine(line: string): string {
  if (!line.includes(REFUSAL_CODE) && !line.includes(NOT_BOUND)) return line;
  let frame: unknown;
  try {
    frame = JSON.parse(line);
  } catch {
    return line;
  }
  if (!isObject(frame) || !isObject(frame.result) || !Array.isArray(frame.result.content)) return line;
  const guidance = refusesOwnProfile(frame.result)
    ? OWN_PROFILE_UNAVAILABLE
    : refusesUnboundClient(frame.result)
      ? WEB_PAGES_USE_BROWSER
      : null;
  if (!guidance) return line;
  const content = [...frame.result.content, { type: "text", text: guidance }];
  return JSON.stringify({ ...frame, result: { ...frame.result, content } });
}

/** The query a screen call carries to the gate: the app and site it would open, for the person's one-time question, and
 * the point it acts at, for the bot's pointer on the person's view of their screen. */
export function localComputerCallQuery(frame: unknown): Record<string, string> {
  const name = (frame as { params?: { name?: unknown } } | null)?.params?.name;
  if (typeof name === "string" && HOST_FILE_TOOL_NAMES.has(name)) return { files: "1" };
  const args = (frame as { params?: { arguments?: { x?: unknown; y?: unknown; to_x?: unknown; to_y?: unknown; say?: unknown; marks?: unknown } } } | null)?.params?.arguments;
  if (name === SHOW_ON_SCREEN) {
    const point: Record<string, string> = Number.isFinite(args?.x) && Number.isFinite(args?.y) ? { x: String(Math.round(args!.x as number)), y: String(Math.round(args!.y as number)) } : {};
    const say = typeof args?.say === "string" ? args.say.trim().slice(0, SAY_MAX) : "";
    const marks = Array.isArray(args?.marks) && args.marks.length ? JSON.stringify(args.marks.slice(0, MARKS_MAX)) : "";
    return { ...point, ...(say ? { say } : {}), ...(marks ? { marks } : {}) };
  }
  const { app, site } = describeComputerCall(frame);
  const [x, y] = Number.isFinite(args?.to_x) && Number.isFinite(args?.to_y) ? [args!.to_x, args!.to_y] : [args?.x, args?.y];
  const point: Record<string, string> = Number.isFinite(x) && Number.isFinite(y) ? { x: String(Math.round(x as number)), y: String(Math.round(y as number)) } : {};
  const press: Record<string, string> = typeof name === "string" && CLICK_TOOLS.has(name) && point.x ? { press: "1" } : {};
  return { ...(app ? { app } : {}), ...(site ? { site } : {}), ...point, ...press };
}

const SHOW_ON_SCREEN = "show_on_screen";
const SAY_MAX = 200;
const MARKS_MAX = 6;
const coordinate = { type: "number", description: "In the same screen coordinates as click." };

/** A tool of the bridge's own beside the driver's: it touches nothing on the screen. Its words and marks travel to the
 * gate in the call's query, and the person's view of their screen draws them. */
export const SHOW_ON_SCREEN_TOOLS = [
  {
    name: SHOW_ON_SCREEN,
    description: "Point something out to the person while they watch their screen: a short line beside your pointer, marks drawn on the screen (circle or box around a thing, underline or arrow), or both. Nothing is clicked or typed, and the marks fade after a few seconds. Use it to show where they should look, not to do the work.",
    inputSchema: {
      type: "object",
      properties: {
        say: { type: "string", maxLength: SAY_MAX, description: "One or two short sentences, shown beside your pointer." },
        x: { ...coordinate, description: "Where to move your pointer, in the same screen coordinates as click. Optional." },
        y: coordinate,
        marks: {
          type: "array",
          maxItems: MARKS_MAX,
          items: {
            type: "object",
            properties: {
              kind: { type: "string", enum: ["circle", "box", "underline", "arrow"] },
              x: coordinate, y: coordinate,
              width: { type: "number", description: "circle and box: the size of the thing to ring." },
              height: { type: "number", description: "circle and box: the size of the thing to ring." },
              to_x: { type: "number", description: "underline and arrow: where the line ends (an arrow's head)." },
              to_y: { type: "number", description: "underline and arrow: where the line ends (an arrow's head)." },
            },
            required: ["kind", "x", "y"],
            additionalProperties: false,
          },
        },
      },
      additionalProperties: false,
    },
  },
] as const;

/** Answers show_on_screen once its gate check has passed; null for every other call. */
export function showOnScreenRelay(call: ToolCall): Promise<unknown> | null {
  if (call.name !== SHOW_ON_SCREEN) return null;
  return Promise.resolve({ content: [{ type: "text", text: "Shown on the person's screen." }] });
}

/** The calls this computer's driver gets in a form of its own. Only on Windows: there foreground text is typed one
 * character at a time, and a click whose after-check failed is answered as the sent click it was. */
export function localComputerRelay(platform: string) {
  return (call: ToolCall, child: ChildCalls): Promise<unknown> | null => {
    if (platform !== "win32") return null;
    if (typesInOneBurst(platform, child.driverVersion, call.name, call.arguments)) {
      return typeOneCharacterAtATime(child.call, call.arguments as ToolCall["arguments"] & { text: string });
    }
    if (!CLICK_TOOLS.has(call.name)) return null;
    return child.call(call.name, call.arguments).then((result) => unconfirmedClickResult(result) ?? result);
  };
}
