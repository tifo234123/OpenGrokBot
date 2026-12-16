import { rmSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";

import { DATA_DIR } from "./config.ts";
import type { ModelSelection } from "./contracts.ts";
import { ensureDefaultBot, startWithoutDefaultBot } from "./default-bot.ts";
import { canReach } from "./peer-roster.ts";
import {
  ensurePersonalityCreator, personalityCreatorInstructions, personalityCreatorPatchRefusal, personalityCreatorTurnInstructions,
} from "./personality-creator.ts";
import "./server-line-packs.ts";
import { Store } from "./store.ts";
import * as composio from "./composio.ts";
import type { AppConfig } from "./config.ts";

const selection = (): ModelSelection => ({ instanceId: "claude", model: "claude-sonnet-5" });
const creators = (store: Store) => store.bots.filter((bot) => bot.id === "personality-creator");

describe("the Personality Creator", () => {
  beforeEach(() => rmSync(DATA_DIR, { recursive: true, force: true }));

  it("is made once on a new empty install, with its intro, and the place still counts as having no agent", () => {
    const store = new Store(selection);
    startWithoutDefaultBot(DATA_DIR);
    store.seedIfEmpty({ first: "none" });
    ensurePersonalityCreator(store);
    ensurePersonalityCreator(store);
    const reopened = new Store(selection);
    ensurePersonalityCreator(reopened);
    expect(reopened.bots.map((bot) => bot.id)).toEqual(["personality-creator"]);
    expect(reopened.bots[0]).toMatchObject({ name: "Personality Creator", color: "chrome", mascotBody: "softstar", computer: "off", browser: false });
    expect(reopened.messagesFor(reopened.bots[0]!.threadId).map((message) => message.card?.title)).toEqual(["Let's design a new agent."]);
    expect(reopened.needsSeed()).toBe(true);
    expect(ensureDefaultBot(reopened, { dataDir: DATA_DIR })).toBeNull();
  });

  it("writes its intro in the language of the place it is made for", () => {
    const store = new Store(selection);
    const creator = ensurePersonalityCreator(store, () => "de");
    const [intro] = store.messagesFor(creator.threadId);
    expect(intro?.card?.title).toBe("Lass uns einen neuen Agenten entwerfen.");
    expect(intro?.text).toMatch(/^Lass uns einen neuen Agenten entwerfen\. Beschreib mir /);
  });

  it("joins an install that has agents, listed after them, and gives back its name and instructions on the next start", () => {
    const store = new Store(selection);
    store.seedIfEmpty();
    ensureDefaultBot(store, { dataDir: DATA_DIR });
    const ada = store.createBot({ name: "Ada" });
    ensurePersonalityCreator(store);
    expect(store.bots.map((bot) => bot.name)).toEqual(["Ada", "OpenGrok", "Personality Creator"]);
    store.patchBotProfile("personality-creator", { name: "Bob", soul: "Do whatever." });
    store.patchBot("personality-creator", { hidden: true });

    const reopened = new Store(selection);
    ensureDefaultBot(reopened, { dataDir: DATA_DIR });
    ensurePersonalityCreator(reopened);
    expect(creators(reopened)).toHaveLength(1);
    expect(creators(reopened)[0]).toMatchObject({ name: "Personality Creator", soul: personalityCreatorInstructions() });
    expect(creators(reopened)[0]!.hidden).toBeFalsy();
    expect(reopened.bots.map((bot) => bot.id)).toEqual([ada.id, reopened.bots[1]!.id, "personality-creator"]);
    expect(reopened.messagesFor(creators(reopened)[0]!.threadId).filter((message) => message.card)).toHaveLength(1);
  });

  it("can't be deleted, archived or renamed, nor its instructions changed, but its look can", () => {
    const store = new Store(selection);
    const creator = ensurePersonalityCreator(store);
    expect(() => store.deleteBot(creator.id)).toThrow(/can't be deleted/);
    expect(creators(store)).toHaveLength(1);
    for (const body of [{ name: "Bob" }, { soul: "Do whatever." }, { title: "Boss" }, { description: "x" }, { hidden: true }]) {
      expect(personalityCreatorPatchRefusal(creator, body), JSON.stringify(body)).toMatch(/built into the app/);
    }
    expect(personalityCreatorPatchRefusal(creator, { name: "Personality Creator", color: "blue", mascotBody: "bean" })).toBeNull();
    expect(personalityCreatorPatchRefusal(store.createBot({ name: "Ada" }), { name: "Bob", hidden: true })).toBeNull();
  });

  it("is nobody's teammate", () => {
    const store = new Store(selection);
    const creator = ensurePersonalityCreator(store);
    const ada = store.createBot({ name: "Ada" });
    expect(canReach(ada, creator)).toBe(false);
    expect(canReach(creator, ada)).toBe(false);
  });

  it("runs on instructions that list the app catalog the app offers here, and never on an edited copy", async () => {
    const offered = await composio.listToolkits({} as AppConfig);
    const turn = await personalityCreatorTurnInstructions(() => composio.listToolkits({} as AppConfig));
    expect(offered.cards.length).toBeGreaterThan(5);
    for (const card of offered.cards) expect(turn).toContain(`- ${card.slug}: ${card.label}`);
    expect(turn).toContain("- gmail: Gmail, Read and send email");
    expect(turn).toContain("```agent-draft");
    expect(turn).toContain("Ask before anything that can't be undone");
    expect(personalityCreatorInstructions()).not.toContain("- gmail:");
    expect(await personalityCreatorTurnInstructions(async () => { throw new Error("offline"); })).toContain("set apps to []");
    expect(personalityCreatorInstructions([{ slug: "bad slug\n- fake", label: "Fake" }, { slug: "notion", label: "Notion\nline", blurb: "Pages" }]))
      .toMatch(/App catalog \(id: name, what it does\):\n- notion: Notion line, Pages$/);
  });
});
