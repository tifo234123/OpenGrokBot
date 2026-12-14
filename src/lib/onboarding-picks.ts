import type { GlossBodyId } from "../../shared/gloss-bodies";
import type { PaletteId } from "./bot-look";

export const ROLES = ["engineering", "design", "marketing", "support", "product", "operations", "people", "sales", "productivity"] as const;
export type Role = (typeof ROLES)[number];

/** The apps the welcome offers, by the connected-app catalogue's slug; each has a mark that ships with the app. */
export const DAILY_APPS: ReadonlyArray<{ slug: string; label: string }> = [
  { slug: "gmail", label: "Gmail" }, { slug: "googlecalendar", label: "Google Calendar" }, { slug: "googledrive", label: "Google Drive" },
  { slug: "notion", label: "Notion" }, { slug: "zoom", label: "Zoom" }, { slug: "trello", label: "Trello" },
  { slug: "clickup", label: "ClickUp" }, { slug: "asana", label: "Asana" }, { slug: "dropbox", label: "Dropbox" },
  { slug: "box", label: "Box" }, { slug: "github", label: "GitHub" }, { slug: "linear", label: "Linear" },
  { slug: "jira", label: "Jira" }, { slug: "figma", label: "Figma" }, { slug: "hubspot", label: "HubSpot" },
  { slug: "airtable", label: "Airtable" }, { slug: "discord", label: "Discord" }, { slug: "todoist", label: "Todoist" },
];

export const SUGGESTIONS = ["chief", "briefing", "inbox", "deck", "research", "codeReview", "bugTriage", "spec", "designReview", "writer",
  "social", "supportReply", "recruiting", "expenses", "prospector", "meetingNotes"] as const;
export type Suggestion = (typeof SUGGESTIONS)[number];

/** What each suggestion looks like on the create-bot card. */
export const SUGGESTION_LOOK: Record<Suggestion, { swatch: PaletteId; body: GlossBodyId }> = {
  chief: { swatch: "blue", body: "pebble" }, briefing: { swatch: "amber", body: "softcube" }, inbox: { swatch: "teal", body: "droplet" },
  deck: { swatch: "orange", body: "softstar" }, research: { swatch: "brown", body: "quad" }, codeReview: { swatch: "green", body: "gem" },
  bugTriage: { swatch: "red", body: "bean" }, spec: { swatch: "purple", body: "lozenge" }, designReview: { swatch: "pink", body: "bloom" },
  writer: { swatch: "yellow", body: "puff" }, social: { swatch: "teal", body: "glint" }, supportReply: { swatch: "blue", body: "mound" },
  recruiting: { swatch: "purple", body: "puff" }, expenses: { swatch: "green", body: "softcube" }, prospector: { swatch: "orange", body: "gem" },
  meetingNotes: { swatch: "gray", body: "pebble" },
};

const FIRST_FIVE: readonly Suggestion[] = ["chief", "briefing", "inbox", "deck", "research"];

const BY_ROLE: Record<Role, readonly Suggestion[]> = {
  engineering: ["codeReview", "bugTriage", "spec", "research", "meetingNotes"],
  design: ["designReview", "deck", "research", "spec", "meetingNotes"],
  marketing: ["writer", "social", "research", "briefing", "deck"],
  support: ["supportReply", "inbox", "bugTriage", "meetingNotes", "briefing"],
  product: ["spec", "research", "meetingNotes", "bugTriage", "deck"],
  operations: ["expenses", "chief", "inbox", "meetingNotes", "briefing"],
  people: ["recruiting", "inbox", "meetingNotes", "chief", "writer"],
  sales: ["prospector", "inbox", "meetingNotes", "research", "deck"],
  productivity: FIRST_FIVE,
};

/** The five bots the create-bot card suggests: the ones for the person's work, else a general five. */
export function suggestionsFor(role: Role | null): readonly Suggestion[] {
  return role ? BY_ROLE[role] : FIRST_FIVE;
}

export interface OnboardingPicks { role: Role | null; apps: string[] }

const KEY = "omb-onboarding-picks";

/** What the person picked in the welcome on this device: their work and the apps they use every day. */
export function onboardingPicks(): OnboardingPicks {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<OnboardingPicks> | null;
    const role = (ROLES as readonly string[]).includes(raw?.role ?? "") ? raw!.role! : null;
    const known = new Set(DAILY_APPS.map((app) => app.slug));
    return { role, apps: Array.isArray(raw?.apps) ? raw.apps.filter((slug) => known.has(slug)) : [] };
  } catch {
    return { role: null, apps: [] };
  }
}

export function saveOnboardingPicks(picks: OnboardingPicks): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(picks));
  } catch {
  }
}
