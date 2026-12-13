import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { launchVerificationServer, type VerificationServer } from "../scripts/control-omb.ts";

describe("History off and a chat's own reply style through an isolated HTTP fixture", () => {
  let fixture: VerificationServer;
  const api = async (method: string, path: string, body?: unknown) => {
    const response = await fetch(`${fixture.info.url}${path}`, {
      method,
      headers: { "content-type": "application/json", origin: fixture.info.url },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json() as any };
  };
  const threadIds = async (botId: string): Promise<string[]> =>
    (await api("GET", "/api/bots?messages=0")).body.bots.find((bot: any) => bot.id === botId).tasks.map((task: any) => task.threadId);
  const newThread = async (botId: string): Promise<string> => (await api("POST", `/api/bots/${botId}/tasks`, {})).body.task.threadId;

  beforeAll(async () => {
    fixture = await launchVerificationServer();
  });
  afterAll(async () => {
    await fixture?.close();
  });

  it("keeps a temporary chat out of the paged lists and deletes it when the person switches away", async () => {
    const { bot } = (await api("POST", "/api/bots", { name: "Ghost probe" })).body;
    const kept = await newThread(bot.id);
    const temporary = await newThread(bot.id);
    const patched = await api("PATCH", `/api/bots/${bot.id}/tasks/${temporary}`, { temporary: true, replyStyle: "conversational" });
    expect(patched.status).toBe(200);
    expect(patched.body.task).toMatchObject({ threadId: temporary, temporary: true, replyStyle: "conversational" });
    const listed = (await api("GET", `/api/bots/${bot.id}/threads?state=open`)).body.threads.map((task: any) => task.threadId);
    expect(listed).toContain(kept);
    expect(listed).not.toContain(temporary);

    expect((await api("POST", `/api/bots/${bot.id}/tasks/${kept}?messages=0`)).status).toBe(200);
    expect(await threadIds(bot.id)).not.toContain(temporary);
  });

  it("deletes a temporary chat the person left for another bot, and only a temporary one", async () => {
    const { bot } = (await api("POST", "/api/bots", { name: "Leave probe" })).body;
    const temporary = await newThread(bot.id);
    expect((await api("PATCH", `/api/bots/${bot.id}/tasks/${temporary}`, { temporary: true })).status).toBe(200);
    const kept = await newThread(bot.id);
    expect((await api("DELETE", `/api/bots/${bot.id}/tasks/${kept}?left=1`)).body.left).toBe("kept");
    expect((await api("DELETE", `/api/bots/${bot.id}/tasks/${temporary}?left=1`)).body.left).toBe("gone");
    const left = await threadIds(bot.id);
    expect(left).toContain(kept);
    expect(left).not.toContain(temporary);
  });

  it("turns history on again and follows the bot's reply style again with null", async () => {
    const { bot } = (await api("POST", "/api/bots", { name: "Style probe" })).body;
    const thread = await newThread(bot.id);
    await api("PATCH", `/api/bots/${bot.id}/tasks/${thread}`, { temporary: true, replyStyle: "default" });
    const back = await api("PATCH", `/api/bots/${bot.id}/tasks/${thread}`, { temporary: false, replyStyle: null });
    expect(back.status).toBe(200);
    expect(back.body.task.temporary).toBeUndefined();
    expect(back.body.task.replyStyle).toBeUndefined();
    expect((await api("PATCH", `/api/bots/${bot.id}/tasks/${thread}`, { replyStyle: "terse" })).status).toBe(400);
  });
});
