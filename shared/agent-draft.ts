import type { GlossBodyId } from "./gloss-bodies.ts";
import { isMausColor, type MausColor } from "./wire.ts";

/** The info string of the fenced block in which the Personality Creator writes a new agent's draft as one JSON object:
 * `{ name, body, color, summary, systemPrompt, apps }`. */
export const AGENT_DRAFT_FENCE = "agent-draft";

export const AGENT_DRAFT_BODIES: readonly GlossBodyId[] = ["pebble", "droplet", "softcube", "bean", "softstar", "cursor"];

export const AGENT_DRAFT_LIMITS = { name: 60, summary: 240, systemPrompt: 6000, apps: 8 } as const;

export const AGENT_DRAFT_DEFAULTS = { body: "pebble", color: "green" } as const satisfies { body: GlossBodyId; color: MausColor };

export interface AgentDraft {
  name: string;
  body: GlossBodyId;
  color: MausColor;
  summary: string;
  systemPrompt: string;
  /** App catalog slugs, each one the catalog lists. */
  apps: string[];
}

const BODY_ALIASES: Record<string, GlossBodyId> = { mark: "cursor", round: "pebble", cube: "softcube", star: "softstar" };

const oneLine = (value: unknown, max: number): string => typeof value === "string" ? [...value.replace(/\s+/g, " ").trim()].slice(0, max).join("").trim() : "";

function bodyOf(value: unknown): GlossBodyId {
  const key = typeof value === "string" ? value.toLowerCase().replace(/[\s_-]+/g, "") : "";
  return AGENT_DRAFT_BODIES.find((id) => id === key) ?? BODY_ALIASES[key] ?? AGENT_DRAFT_DEFAULTS.body;
}

function colorOf(value: unknown): MausColor {
  const key = typeof value === "string" ? value.trim().toLowerCase() : "";
  return isMausColor(key) ? key : AGENT_DRAFT_DEFAULTS.color;
}

/** The draft in a block's text, made safe to prefill a new agent with: a body or colour the app doesn't have falls back to
 * the defaults, an app the catalog doesn't list is dropped (all of them while `catalog` is unknown), and the text fields
 * are cut to size. Null when the text is not a JSON object or holds no instructions. */
export function parseAgentDraft(code: string, catalog: ReadonlySet<string> | null): AgentDraft | null {
  let raw: unknown;
  try {
    raw = JSON.parse(code);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const draft = raw as Record<string, unknown>;
  const systemPrompt = typeof draft.systemPrompt === "string" ? [...draft.systemPrompt.trim()].slice(0, AGENT_DRAFT_LIMITS.systemPrompt).join("").trim() : "";
  if (!systemPrompt) return null;
  const apps = Array.isArray(draft.apps) ? draft.apps : [];
  const slugs = [...new Set(apps.filter((app): app is string => typeof app === "string").map((app) => app.trim().toLowerCase()))]
    .filter((slug) => catalog?.has(slug))
    .slice(0, AGENT_DRAFT_LIMITS.apps);
  return {
    name: oneLine(draft.name, AGENT_DRAFT_LIMITS.name),
    body: bodyOf(draft.body),
    color: colorOf(draft.color),
    summary: oneLine(draft.summary, AGENT_DRAFT_LIMITS.summary),
    systemPrompt,
    apps: slugs,
  };
}
