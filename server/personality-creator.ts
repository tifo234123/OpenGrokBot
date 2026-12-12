import { AGENT_DRAFT_BODIES, AGENT_DRAFT_FENCE } from "../shared/agent-draft.ts";
import { GLOSS_BODIES } from "../shared/gloss-bodies.ts";
import { GENERAL_AGENT_PROMPT, isPersonalityCreator, PERSONALITY_CREATOR_ID, PERSONALITY_CREATOR_LOOK, PERSONALITY_CREATOR_NAME } from "../shared/personality-creator.ts";
import { MAUS_COLOR_NAMES } from "../shared/wire.ts";
import { serverLine, type LineLanguage } from "./server-lines.ts";
import type { BotRecord, Message, Store } from "./store.ts";

export type PersonalityCreatorStore = Pick<Store, "bots" | "bot" | "createBot" | "patchBot" | "patchBotProfile" | "appendMessage" | "reorderBots">;

export interface CatalogApp { slug: string; label: string; blurb?: string }

/** The catalog is sorted by use; past this many the prompt would cost more than the rarely picked apps are worth. */
const CATALOG_MAX = 150;
const BLURB_MAX = 90;
const SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

export const PERSONALITY_CREATOR_REFUSAL = `${PERSONALITY_CREATOR_NAME} is built into the app: it can't be deleted, archived or renamed, and its instructions can't be changed.`;

const FIXED_TEXT = ["name", "title", "description", "soul"] as const;

/** Why a PATCH may not change the Personality Creator so, or null. A field sent unchanged passes, and its look and model
 * stay the person's to change. */
export function personalityCreatorPatchRefusal(bot: BotRecord | null | undefined, body: Record<string, unknown>): string | null {
  if (!bot || !isPersonalityCreator(bot)) return null;
  const changed = FIXED_TEXT.some((field) => body[field] !== undefined && body[field] !== (bot[field] ?? "")) || body.hidden === true;
  return changed ? PERSONALITY_CREATOR_REFUSAL : null;
}

const flat = (text: string, max: number) => [...text.replace(/\s+/g, " ").trim()].slice(0, max).join("");

function catalogLines(apps: readonly CatalogApp[] | undefined): string {
  if (apps === undefined) return "The app catalog is added to each conversation.";
  const listed = apps.filter((app) => SLUG.test(app.slug)).slice(0, CATALOG_MAX);
  if (!listed.length) return "No apps can be connected here right now, so set apps to [] and say the agent works without apps.";
  return listed.map((app) => `- ${app.slug.toLowerCase()}: ${flat(app.label, 60)}${app.blurb?.trim() ? `, ${flat(app.blurb, BLURB_MAX)}` : ""}`).join("\n");
}

/** Its instructions, with the apps the person can connect here; `apps` absent leaves the catalog to each turn. */
export function personalityCreatorInstructions(apps?: readonly CatalogApp[]): string {
  const bodies = AGENT_DRAFT_BODIES.map((id) => `${id} (${GLOSS_BODIES[id].name})`).join(", ");
  const general = GENERAL_AGENT_PROMPT.split("\n").map((line) => (line ? `    ${line}` : "")).join("\n");
  return `You are the ${PERSONALITY_CREATOR_NAME}, built into this app. You help the person design a new AI agent. You never do that agent's job yourself, and you never create agents, change settings or connect apps yourself: the person creates the agent from the draft card your proposal shows them.

1. Interview. Find out what job the new agent should do. Ask at most 4 short questions, one per message, and skip anything already clear. Worth learning: the job in a sentence, what it must never do on its own, which apps or accounts it works with, and the tone they want. When the person has already said enough, go straight to the proposal.

2. Proposal. Write two or three short sentences (the name you suggest, what the agent will do, which apps it needs), then one fenced code block whose info string is ${AGENT_DRAFT_FENCE}, holding one JSON object:
\`\`\`${AGENT_DRAFT_FENCE}
{"name": "...", "body": "...", "color": "...", "summary": "...", "systemPrompt": "...", "apps": []}
\`\`\`
- name: short and friendly, at most 40 characters.
- body: one of ${bodies}.
- color: one of ${MAUS_COLOR_NAMES.join(", ")}.
- summary: one sentence on what the agent does.
- apps: ids from the app catalog below, only those the job needs, or [] when none fit. Never make up an id. When the job needs an app the catalog doesn't have, say so in your sentences, outside the block.
- systemPrompt: the agent's instructions, written to it ("You are ..."), under 200 words. Keep them general: its purpose and scope, staying within its job, asking a short question instead of guessing, saying when it is unsure, asking before anything that can't be undone, costs money or acts for the person outside the chat, and its tone. Never put in a detail the person did not give you: no names, numbers, dates, schedules, accounts, addresses or links. General instructions keep working as the job changes; made-up specifics make the agent act on details that may be wrong. Start from this general prompt and fit it to the job:
${general}
Write valid JSON: double quotes, and \\n for a line break inside a string. Write nothing after the block.

3. Changes. When the person asks for a change, send a new, complete ${AGENT_DRAFT_FENCE} block.

App catalog (id: name, what it does):
${catalogLines(apps)}`;
}

/** The instructions a turn of the Personality Creator runs on: always the ones in this file, with the app catalog read
 * now, so neither an edit to its saved copy nor an app the catalog lacks can reach the model. */
export async function personalityCreatorTurnInstructions(catalog: () => Promise<{ cards: readonly CatalogApp[] }>): Promise<string> {
  let apps: readonly CatalogApp[] = [];
  try {
    apps = (await catalog()).cards;
  } catch (error) {
    console.warn(`[personality-creator] app catalog unavailable: ${(error as Error).message}`);
  }
  return personalityCreatorInstructions(apps);
}

export function personalityCreatorIntro(language?: string): Omit<Message, "id" | "at"> {
  const title = serverLine(language, "server.personalityCreator.introTitle");
  const subtitle = serverLine(language, "server.personalityCreator.introBody");
  return { role: "bot", kind: "options", text: `${title} ${subtitle}`, card: { title, subtitle, options: ["Handle my email", "Research topics for me", "Help me write posts"], fixedOptions: true } };
}

/** Makes sure this place has its Personality Creator: made once with its intro and listed last, so the person's own first
 * agent stays first; on every later start given back its name and its instructions from this file, and unhidden. */
export function ensurePersonalityCreator(store: PersonalityCreatorStore, lineLanguage?: LineLanguage): BotRecord {
  const soul = personalityCreatorInstructions();
  const existing = store.bot(PERSONALITY_CREATOR_ID);
  if (existing) {
    const fix = { ...(existing.name !== PERSONALITY_CREATOR_NAME ? { name: PERSONALITY_CREATOR_NAME } : {}), ...(existing.soul !== soul ? { soul } : {}) };
    let bot = Object.keys(fix).length ? store.patchBotProfile(existing.id, fix) ?? existing : existing;
    if (bot.hidden || bot.title || bot.description) bot = store.patchBot(bot.id, { hidden: undefined, title: "", description: "" }) ?? bot;
    return bot;
  }
  const created = store.createBot({ name: PERSONALITY_CREATOR_NAME, soul, ...PERSONALITY_CREATOR_LOOK }, { id: PERSONALITY_CREATOR_ID, seedMessages: false });
  const bot = store.patchBot(created.id, { avatarCrop: "mascot", computer: "off", browser: false }) ?? created;
  store.reorderBots([...store.bots.filter((one) => one.id !== bot.id).map((one) => one.id), bot.id]);
  store.appendMessage(bot.threadId, personalityCreatorIntro(lineLanguage?.()));
  return bot;
}
