import { readFileSync } from "node:fs";
import { createServer, type Server, type ServerResponse } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProviderInstance } from "../contracts.ts";
import { recordEvents } from "../testing/events.ts";
import { nimModelList, nimThinkingBody, NIM_FALLBACK_MODELS, NvidiaNimDriver } from "./nvidia-nim.ts";

// GET https://integrate.api.nvidia.com/v1/models, recorded 2026-12-12.
const RECORDED = JSON.parse(readFileSync(new URL("../fixtures/nvidia-nim-models.json", import.meta.url), "utf8"));

type ChatBody = Record<string, unknown> & { model: string; tools?: unknown[] };
const fixtureKey = `nvapi-fixture-${"a".repeat(40)}`;
const stream = (res: ServerResponse, chunks: unknown[]) => {
  res.writeHead(200, { "content-type": "text/event-stream" });
  res.end(chunks.map(chunk => `data: ${JSON.stringify(chunk)}\n\n`).join("") + "data: [DONE]\n\n");
};

describe("the NIM model list", () => {
  it("keeps only the recorded chat models known to call tools: the bundled ones and those the catalog marks", () => {
    const listed = nimModelList(RECORDED)!;
    expect(listed.options.map(option => option.id)).toEqual([
      "mistralai/mistral-large-4-1t-a52b",
      "moonshotai/kimi-k3.1-pro",
      "nvidia/nemotron-3-ultra-550b-a55b",
      "nvidia/nemotron-3.5-lightning-30b-a3b",
      "nvidia/nemotron-3.5-super-vl-120b-a12b",
      "z-ai/glm-5.3-flash",
    ]);
    expect(listed.options.find(option => option.id === "moonshotai/kimi-k3.1-pro")).toEqual({ id: "moonshotai/kimi-k3.1-pro", label: "Kimi K3.1 Pro", contextWindow: 1048576 });
    expect([...listed.images].sort()).toEqual(["moonshotai/kimi-k3.1-pro", "nvidia/nemotron-3.5-super-vl-120b-a12b"]);
  });

  it("drops a chat model listed by id alone, and keeps one the catalog says calls tools", () => {
    const listed = nimModelList({ data: [
      { id: "google/gemma-3-4b-it" },
      { id: "stepfun-ai/step-5-preview", supports_tools: true },
      { id: "z-ai/glm-5.3-flash", supports_tools: false },
    ] });
    expect(listed?.options).toEqual([{ id: "stepfun-ai/step-5-preview", label: "Step 5 Preview" }]);
  });

  it("drops a model the catalog marks as no chat, no tools or another endpoint, and ignores malformed rows", () => {
    const mixed = nimModelList({ data: [
      { id: "acme/chat-llm", model_type: "llm", supports_tools: true },
      { id: "acme/vision", model_type: "vlm", supports_tools: true },
      { id: "acme/speech", model_type: "asr", supports_tools: true },
      { id: "acme/no-tools", supports_tools: false },
      { id: "acme/decider", supported_endpoints: ["/v1/decisions"], supports_tools: true },
      { id: "acme/chat-llm", model_type: "llm", supports_tools: true },
      null, { id: " " }, { id: "acme/bad-window", context_window: -1, supports_tools: true },
    ] });
    expect(mixed?.options).toEqual([{ id: "acme/chat-llm", label: "Chat Llm" }, { id: "acme/vision", label: "Vision" }]);
    expect([...mixed!.images]).toEqual(["acme/vision"]);
    expect(nimModelList({ data: [{ id: "nvidia/nv-embedqa-e5-v5" }] })).toBeNull();
    expect(nimModelList({ data: "wrong" })).toBeNull();
    expect(nimModelList(null)).toBeNull();
  });
});

describe("NIM thinking levels", () => {
  const variants = (id: string) => NIM_FALLBACK_MODELS.options.find(option => option.id === id)?.variants?.map(variant => variant.id);

  it("offers a row only on the models whose NIM reference documents a thinking control", () => {
    expect(variants("nvidia/nemotron-3.5-super-vl-120b-a12b")).toEqual(["off", "low", "medium", "high"]);
    expect(variants("nvidia/nemotron-3-ultra-550b-a55b")).toEqual(["none", "medium", "high"]);
    expect(variants("nvidia/nemotron-3.5-lightning-30b-a3b")).toEqual(["off", "on"]);
    expect(nimModelList({ data: [{ id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning", supports_tools: true }] })!.options[0]?.variants?.map(variant => variant.id)).toEqual(["off", "on"]);
    for (const id of ["moonshotai/kimi-k3.1-pro", "z-ai/glm-5.3-flash", "mistralai/mistral-large-4-1t-a52b"]) expect(variants(id), id).toBeUndefined();
  });

  it("sends each level the way that model takes it, and nothing for a level it does not take", () => {
    expect(nimThinkingBody("nvidia/nemotron-3.5-super-vl-120b-a12b", "off")).toEqual({ chat_template_kwargs: { enable_thinking: false } });
    expect(nimThinkingBody("nvidia/nemotron-3.5-super-vl-120b-a12b", "low")).toEqual({ reasoning_effort: "low" });
    expect(nimThinkingBody("nvidia/nemotron-3-ultra-550b-a55b", "none")).toEqual({ reasoning_effort: "none" });
    expect(nimThinkingBody("nvidia/nemotron-3-ultra-550b-a55b", "low")).toEqual({});
    expect(nimThinkingBody("nvidia/nemotron-3.5-lightning-30b-a3b", "on")).toEqual({ chat_template_kwargs: { enable_thinking: true } });
    expect(nimThinkingBody("nvidia/nemotron-3.5-lightning-30b-a3b", "off")).toEqual({ chat_template_kwargs: { enable_thinking: false } });
    expect(nimThinkingBody("moonshotai/kimi-k3.1-pro", "high")).toEqual({});
    expect(nimThinkingBody("nvidia/nemotron-3.5-lightning-30b-a3b", undefined)).toEqual({});
  });
});

describe("NVIDIA NIM provider", () => {
  let server: Server;
  let base: string;
  let models: unknown;
  let reply: (body: ChatBody, res: ServerResponse) => void;
  let requests: Array<{ path: string; authorization?: string; body?: ChatBody }>;
  let instances: ProviderInstance[];

  beforeEach(async () => {
    vi.stubEnv("NVIDIA_API_KEY", "");
    requests = [];
    instances = [];
    models = RECORDED;
    reply = (_body, res) => stream(res, [{ choices: [{ delta: { content: "Hello." }, finish_reason: "stop" }] }]);
    server = createServer(async (req, res) => {
      const request = { path: req.url ?? "", authorization: req.headers.authorization, body: undefined as ChatBody | undefined };
      requests.push(request);
      if (request.path.endsWith("/models")) {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(models));
        return;
      }
      let text = "";
      for await (const chunk of req) text += chunk;
      request.body = JSON.parse(text) as ChatBody;
      reply(request.body, res);
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("fixture provider address missing");
    base = `http://127.0.0.1:${address.port}/v1`;
  });

  afterEach(async () => {
    await Promise.all(instances.map(instance => instance.dispose()));
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    vi.unstubAllEnvs();
  });

  const create = async (config = {}, environment: Record<string, string> = { NVIDIA_API_KEY: fixtureKey }) => {
    const instance = await NvidiaNimDriver.create({ instanceId: "nim-fixture", displayName: "NVIDIA NIM", enabled: true,
      config: NvidiaNimDriver.decodeConfig(config), environment });
    instances.push(instance);
    return instance;
  };

  it("presets NVIDIA's endpoint, rejects plain http to another host and never sends an unkeyed turn", async () => {
    expect(NvidiaNimDriver.defaultConfig().url).toBe("https://integrate.api.nvidia.com/v1");
    expect(NvidiaNimDriver.metadata.displayName).toBe("NVIDIA NIM (API)");
    expect(() => NvidiaNimDriver.decodeConfig({ url: "http://provider.example.test/v1" })).toThrow("HTTPS");
    const instance = await create({ url: base }, { NVIDIA_API_KEY: "" });
    const recorder = recordEvents(instance.adapter);
    try {
      expect(await instance.snapshot()).toMatchObject({ state: "unavailable", reason: expect.stringContaining("NVIDIA NIM API key") });
      await expect(instance.adapter.sendTurn({ threadId: "missing", text: "Hello" })).rejects.toThrow("NVIDIA NIM API key");
      expect(requests).toHaveLength(0);
    } finally { recorder.stop(); }
  });

  it("does not send the server's NVIDIA key to a custom instance host", async () => {
    vi.stubEnv("NVIDIA_API_KEY", fixtureKey);
    const instance = await create({ url: base }, {});
    await instance.refreshModels?.();
    expect(await instance.snapshot()).toMatchObject({ state: "unavailable" });
    expect(requests).toHaveLength(0);
  });

  it("shows the bundled list until a key's live list arrives, then keeps the last good list after a bad refresh", async () => {
    const unkeyed = await create({ url: base }, { NVIDIA_API_KEY: "" });
    expect(unkeyed.models.default).toBe("nvidia/nemotron-3.5-super-vl-120b-a12b");
    expect(unkeyed.models.options.map(option => option.id)).toEqual([
      "nvidia/nemotron-3.5-super-vl-120b-a12b", "nvidia/nemotron-3-ultra-550b-a55b", "nvidia/nemotron-3.5-lightning-30b-a3b",
      "moonshotai/kimi-k3.1-pro", "z-ai/glm-5.3-flash", "mistralai/mistral-large-4-1t-a52b",
    ]);
    for (const id of unkeyed.models.options.map(option => option.id)) expect(nimModelList(RECORDED)!.options.some(option => option.id === id), id).toBe(true);
    models = { data: [{ id: "nvidia/nemotron-3.5-lightning-30b-a3b" }, { id: "nvidia/nemotron-3.5-embed-1b" }] };
    const instance = await create({ url: base });
    await instance.refreshModels?.();
    expect(instance.models).toEqual({ default: "nvidia/nemotron-3.5-lightning-30b-a3b", options: [
      { id: "nvidia/nemotron-3.5-lightning-30b-a3b", label: "Nemotron 3.5 Lightning 30B", variants: [{ id: "off", label: "No thinking" }, { id: "on", label: "Thinking" }] },
    ] });
    expect(requests.every(request => request.path === "/v1/models" && request.authorization === `Bearer ${fixtureKey}`)).toBe(true);
    const previous = instance.models;
    for (const malformed of [null, { data: "wrong" }, { data: [] }, { data: [{ id: "nvidia/nemotron-3.5-embed-1b" }] }]) {
      models = malformed;
      await instance.refreshModels?.();
      expect(instance.models).toEqual(previous);
    }
  });

  it("follows the bundled default, else the first bundled model the live list still has, before an unrelated one", async () => {
    const instance = await create({ url: base });
    models = { data: [{ id: "acme/new-model", supports_tools: true }, { id: "z-ai/glm-5.3-flash" }, { id: "nvidia/nemotron-3-ultra-550b-a55b" }] };
    await instance.refreshModels?.();
    expect(instance.models.default).toBe("nvidia/nemotron-3-ultra-550b-a55b");
    models = { data: [{ id: "acme/new-model", supports_tools: true }, { id: "nvidia/nemotron-3.5-super-vl-120b-a12b" }] };
    await instance.refreshModels?.();
    expect(instance.models.default).toBe("nvidia/nemotron-3.5-super-vl-120b-a12b");
    models = { data: [{ id: "acme/new-model", supports_tools: true }] };
    await instance.refreshModels?.();
    expect(instance.models.default).toBe("acme/new-model");
  });

  it("sends a model not known to call tools its turns without tools, rather than have them refused", async () => {
    const instance = await create({ url: base });
    await instance.refreshModels?.();
    const recorder = recordEvents(instance.adapter);
    try {
      await instance.adapter.sendTurn({ threadId: "unknown", text: "Hello", model: "google/gemma-3-4b-it" });
      expect(await recorder.until(event => event.type === "turn.completed")).toMatchObject({ ok: true });
      const request = requests.find(request => request.path === "/v1/chat/completions")!;
      expect(request.body).toMatchObject({ model: "google/gemma-3-4b-it" });
      expect(request.body).not.toHaveProperty("tools");
    } finally { recorder.stop(); }
  });

  it("streams the selected model with its thinking level, tools and the key as a bearer token", async () => {
    reply = (_body, res) => stream(res, [
      { choices: [{ delta: { reasoning_content: "Thinking." } }] },
      { choices: [{ delta: { content: "Hello." }, finish_reason: "stop" }] },
      { choices: [], usage: { prompt_tokens: 14, completion_tokens: 4 } },
    ]);
    const instance = await create({ url: base });
    expect(instance.adapter.capabilities.modelVariants).toBe(true);
    const recorder = recordEvents(instance.adapter);
    try {
      await instance.adapter.sendTurn({ threadId: "stream", text: "Hello", model: "nvidia/nemotron-3.5-lightning-30b-a3b", variant: "off" });
      expect(await recorder.until(event => event.type === "turn.completed")).toMatchObject({ ok: true, usage: { input: 14, output: 4 } });
      expect(recorder.events.some(event => event.type === "content.delta" && event.streamKind === "reasoning_text" && event.delta === "Thinking.")).toBe(true);
      expect(instance.adapter.provider).toBe("nvidiaNim");
      const request = requests.find(request => request.path === "/v1/chat/completions")!;
      expect(request.authorization).toBe(`Bearer ${fixtureKey}`);
      expect(request.body).toMatchObject({ model: "nvidia/nemotron-3.5-lightning-30b-a3b", stream: true, tools: expect.any(Array),
        chat_template_kwargs: { enable_thinking: false } });
      expect(request.body).not.toHaveProperty("reasoning_effort");
    } finally { recorder.stop(); }
  });

  it("reports a rejected key without exposing it in canonical errors", async () => {
    reply = (_body, res) => {
      res.writeHead(403, { "content-type": "application/json" });
      res.end(JSON.stringify({ status: 403, title: "Forbidden", detail: `Authorization failed ${fixtureKey}` }));
    };
    const instance = await create({ url: base });
    const recorder = recordEvents(instance.adapter);
    try {
      await instance.adapter.sendTurn({ threadId: "rejected", text: "Hello" });
      expect(await recorder.until(event => event.type === "turn.completed")).toMatchObject({ ok: false });
      expect(JSON.stringify(recorder.events)).not.toContain(fixtureKey);
    } finally { recorder.stop(); }
  });
});
