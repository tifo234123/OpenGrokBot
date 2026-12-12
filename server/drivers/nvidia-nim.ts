import { z } from "zod";
import { titleCaseModelId, type ModelCatalog, type ModelVariantOption, type ProviderDriver } from "../contracts.ts";
import { createOpenAIChatRuntime } from "./openai-chat.ts";

// NVIDIA's hosted NIM API: https://docs.api.nvidia.com/nim/reference/llm-apis
export const NVIDIA_NIM_URL = "https://integrate.api.nvidia.com/v1";

const SWITCH: readonly ModelVariantOption[] = [{ id: "off", label: "No thinking" }, { id: "on", label: "Thinking" }];
const EFFORT = (ids: readonly string[]): ModelVariantOption[] =>
  ids.map((id) => ({ id, label: id === "off" || id === "none" ? "No thinking" : titleCaseModelId(id, /[-_ ]+/) }));

interface Thinking { pattern: RegExp; variants: readonly ModelVariantOption[]; body(variant: string): Record<string, unknown> }

/** The thinking controls each model's NIM reference documents; a model matching none gets no thinking row.
 * Nemotron 3.5 Super VL: https://docs.nvidia.com/nim/large-language-models/latest/get-started/advanced/get-started-nemotron-3.5-super-vl.html
 * Nemotron 3 Ultra: https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-ultra-550b-a55b-infer
 * Nemotron 3.5 Lightning: https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-5-lightning-30b-a3b-infer
 * Nemotron 3 Nano Omni: https://docs.api.nvidia.com/nim/reference/nvidia-nemotron-3-nano-omni-30b-a3b-reasoning-infer */
const THINKING: readonly Thinking[] = [
  {
    pattern: /^nvidia\/nemotron-3\.5-super-vl-/,
    variants: EFFORT(["off", "low", "medium", "high"]),
    body: (variant) => variant === "off" ? { chat_template_kwargs: { enable_thinking: false } } : { reasoning_effort: variant },
  },
  {
    pattern: /^nvidia\/nemotron-3-ultra-/,
    variants: EFFORT(["none", "medium", "high"]),
    body: (variant) => ({ reasoning_effort: variant }),
  },
  {
    pattern: /^nvidia\/nemotron-3(?:\.5-lightning|-nano-omni|-nano-30b|-super-120b)-/,
    variants: SWITCH,
    body: (variant) => ({ chat_template_kwargs: { enable_thinking: variant === "on" } }),
  },
];

const thinkingFor = (model: string) => THINKING.find((entry) => entry.pattern.test(model));

/** The request fields that set `variant` on `model`; nothing for a model or variant NIM does not document. */
export function nimThinkingBody(model: string, variant: string | undefined): Record<string, unknown> {
  const thinking = variant ? thinkingFor(model) : undefined;
  return thinking?.variants.some((option) => option.id === variant) ? thinking.body(variant!) : {};
}

const withThinking = (option: ModelCatalog["options"][number]): ModelCatalog["options"][number] => {
  const thinking = thinkingFor(option.id);
  return thinking ? { ...option, variants: [...thinking.variants] } : option;
};

/** Chat models with tool calling on the public GET /v1/models on 2026-12-12. */
export const NIM_FALLBACK_MODELS: ModelCatalog = {
  default: "nvidia/nemotron-3.5-super-vl-120b-a12b",
  options: [
    { id: "nvidia/nemotron-3.5-super-vl-120b-a12b", label: "Nemotron 3.5 Super VL 120B", contextWindow: 1_048_576 },
    { id: "nvidia/nemotron-3-ultra-550b-a55b", label: "Nemotron 3 Ultra 550B" },
    { id: "nvidia/nemotron-3.5-lightning-30b-a3b", label: "Nemotron 3.5 Lightning 30B" },
    { id: "moonshotai/kimi-k3.1-pro", label: "Kimi K3.1 Pro", contextWindow: 1_048_576 },
    { id: "z-ai/glm-5.3-flash", label: "GLM 5.3 Flash" },
    { id: "mistralai/mistral-large-4-1t-a52b", label: "Mistral Large 4" },
  ].map(withThinking),
};
const FALLBACK_IMAGE_MODELS = ["nvidia/nemotron-3.5-super-vl-120b-a12b", "moonshotai/kimi-k3.1-pro"];
const BUNDLED_IDS = [NIM_FALLBACK_MODELS.default, ...NIM_FALLBACK_MODELS.options.map((option) => option.id)];

const modelCard = z.object({
  id: z.string().trim().min(1),
  context_window: z.number().int().positive().optional(),
  model_type: z.string().optional(),
  supports_tools: z.boolean().optional(),
  supported_endpoints: z.array(z.string()).optional(),
});
type ModelCard = z.output<typeof modelCard>;

// The list also carries embedders, rerankers, guard and safety classifiers, detectors and other task models that
// cannot answer a chat turn, mostly with nothing but an id to tell them by.
const NON_CHAT = /embed|rerank|retriever|guard|safety|clip|gliner|pii|detector|translate|calibration|starcoder|parse|ocr|reward|asr|tts/i;
const answersChat = (model: ModelCard) => !NON_CHAT.test(model.id) &&
  (!model.supported_endpoints || model.supported_endpoints.some((endpoint) => endpoint.endsWith("/chat/completions"))) &&
  (!model.model_type || model.model_type === "llm" || model.model_type === "vlm");
// A turn sends `tools`, which a model that cannot call tools may refuse; most rows have nothing but an id, so a row is
// offered only when the catalog says it calls tools or the bundled list vouches for it.
const callsTools = (model: ModelCard) => model.supports_tools === true || (model.supports_tools === undefined && BUNDLED_IDS.includes(model.id));

/** The tool-calling chat models of a GET /v1/models reply and the ones that take images, or null when it lists none. */
export function nimModelList(body: unknown): { options: ModelCatalog["options"]; images: Set<string> } | null {
  const rows = z.object({ data: z.array(z.unknown()) }).safeParse(body);
  if (!rows.success) return null;
  const known = new Map(NIM_FALLBACK_MODELS.options.map((option) => [option.id, option]));
  const options: ModelCatalog["options"] = [];
  const images = new Set<string>();
  for (const row of rows.data.data) {
    const parsed = modelCard.safeParse(row);
    if (!parsed.success || !answersChat(parsed.data) || !callsTools(parsed.data) || options.some((option) => option.id === parsed.data.id)) continue;
    const { id, context_window, model_type } = parsed.data;
    const label = known.get(id)?.label ?? titleCaseModelId(id.slice(id.indexOf("/") + 1), /[-_ ]+/);
    options.push(withThinking({ ...known.get(id), id, label, ...(context_window ? { contextWindow: context_window } : {}) }));
    if (model_type === "vlm" || FALLBACK_IMAGE_MODELS.includes(id)) images.add(id);
  }
  return options.length ? { options, images } : null;
}

const configSchema = z.object({
  url: z.string().trim().url().default(NVIDIA_NIM_URL),
  model: z.string().trim().min(1).optional(),
  tools: z.boolean().optional(),
});
type NvidiaNimConfig = z.output<typeof configSchema>;

function decodeConfig(raw: unknown): NvidiaNimConfig {
  const config = configSchema.parse(raw ?? {});
  config.url = config.url.replace(/\/+$/, "");
  const url = new URL(config.url);
  if (url.protocol !== "https:" && !(url.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) {
    throw new Error("NVIDIA NIM requires HTTPS, except for a local test endpoint.");
  }
  return config;
}

export const NvidiaNimDriver: ProviderDriver<NvidiaNimConfig> = {
  driverKind: "nvidiaNim",
  metadata: { displayName: "NVIDIA NIM (API)", supportsMultipleInstances: true, access: "api" },
  models: NIM_FALLBACK_MODELS,
  install: {
    docsUrl: "https://build.nvidia.com/",
    settings: "connections",
    signInCommand: "Save an NVIDIA NIM API key in Settings → AI → Providers, or set NVIDIA_API_KEY on the server.",
  },
  decodeConfig,
  defaultConfig: () => decodeConfig({}),
  async create(input) {
    const { config } = input;
    // A custom host must bring its own credential; the workspace key goes only to NVIDIA.
    const apiKey = (input.environment.NVIDIA_API_KEY ??
      (config.url === NVIDIA_NIM_URL ? process.env.NVIDIA_API_KEY : undefined) ?? "").trim();
    const withConfiguredModel = (options: ModelCatalog["options"]): ModelCatalog => {
      if (config.model && !options.some((option) => option.id === config.model)) {
        options = [withThinking({ id: config.model, label: config.model }), ...options];
      }
      const listed = new Set(options.map((option) => option.id));
      const preferred = config.model ?? BUNDLED_IDS.find((id) => listed.has(id)) ?? options[0].id;
      return { default: preferred, options };
    };
    let catalog = withConfiguredModel(NIM_FALLBACK_MODELS.options);
    let imageModels = new Set(FALLBACK_IMAGE_MODELS);
    const refreshModels = async () => {
      if (!apiKey) return;
      try {
        const response = await fetch(`${config.url}/models`, {
          headers: { authorization: `Bearer ${apiKey}` }, redirect: "error",
          signal: AbortSignal.timeout(8_000),
        });
        if (!response.ok) return;
        const listed = nimModelList(await response.json());
        if (listed) {
          catalog = withConfiguredModel(listed.options);
          imageModels = listed.images;
        }
      } catch {}
    };
    if (apiKey) void refreshModels();
    return createOpenAIChatRuntime({
      input, driverKind: "nvidiaNim", apiKey, apiUrl: config.url,
      tools: config.tools, models: () => catalog, refreshModels, reasoning: true, modelVariants: true,
      // A bot may keep a model no longer offered (picked from an older list): unless it is known to call tools, its turns
      // go without them rather than be refused.
      toolUse: (model) => model === config.model || BUNDLED_IDS.includes(model) || catalog.options.some((option) => option.id === model),
      computerUse: true, imageInput: (model) => imageModels.has(model),
      nudgeAnnouncedAction: true,
      requestBody: (model, messages, stream, variant) => ({ model, messages, stream, ...nimThinkingBody(model, variant) }),
      httpErrorLabel: "NVIDIA NIM",
      missingKeyError: "Save an NVIDIA NIM API key in Settings → AI → Providers, or set NVIDIA_API_KEY.",
      unavailableReason: "No NVIDIA NIM API key — open Settings → AI → Providers.",
      timeoutMs: 180_000, billing: "metered", includeUsageInCompleted: true,
      nativeLog: {
        source: "nvidia-nim.chat.completions",
        outgoing: (_turn, messages, model) => ({ model, messageCount: messages.length }),
        incoming: ({ text, reasoning, usage }) => ({ textLength: text.length, reasoningLength: reasoning.length, usage }),
      },
    });
  },
};
