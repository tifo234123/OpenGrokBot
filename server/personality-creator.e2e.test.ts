// The Personality Creator on a real server in an isolated fixture: there on an empty install, refusing deletion and
// edits over HTTP, and handed the app catalog with its instructions on every turn.
import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { launchVerificationServer, runControlOmb } from "../scripts/control-omb.ts";

it("puts only the Personality Creator on an empty install, refuses to delete or rename it, and gives its turns the app catalog", async () => {
  const fixture = await launchVerificationServer({ ...process.env, FAKE_CLAUDE_TOOL_CALLS: "[]", FAKE_CLAUDE_REPLIES: JSON.stringify(["What should it do?"]) },
    undefined, undefined, undefined, undefined, undefined, [], undefined, undefined, undefined, { startEmpty: true });
  const api = async (method: string, path: string, body?: unknown) => {
    const response = await fetch(`${fixture.info.url}${path}`, { method, headers: { "content-type": "application/json", origin: fixture.info.url },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(10_000) });
    return { status: response.status, body: await response.json() as any };
  };
  try {
    const { bots } = (await api("GET", "/api/bots")).body;
    expect(bots.map((bot: { id: string; name: string }) => [bot.id, bot.name])).toEqual([["personality-creator", "Personality Creator"]]);
    expect((await api("DELETE", "/api/bots/personality-creator")).status).toBe(409);
    expect((await api("PATCH", "/api/bots/personality-creator", { name: "Pat" })).status).toBe(400);
    expect((await api("GET", "/api/bots")).body.bots[0].name).toBe("Personality Creator");

    await runControlOmb(["send", "--bot", "personality-creator", "--text", "I want an agent for my email.", "--url", fixture.info.url]);
    await expect.poll(() => existsSync(fixture.fixtureDumpPath), { timeout: 30_000 }).toBe(true);
    const prompt = JSON.stringify(JSON.parse(readFileSync(fixture.fixtureDumpPath, "utf8")).systemPrompt);
    expect(prompt).toContain("App catalog (id: name, what it does):");
    expect(prompt).toContain("- gmail: Gmail, Read and send email");
    expect(prompt).toContain("```agent-draft");
  } finally {
    await fixture.close();
  }
}, 120_000);
