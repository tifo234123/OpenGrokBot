import { useEffect, useState } from "react";
import { api } from "@/state/store";

export interface ConnectorTool {
  name: string;
  description?: string;
}

let cached: { at: number; services: Record<string, ConnectorTool[]> } | null = null;
let request: Promise<Record<string, ConnectorTool[]>> | null = null;
const CACHE_MS = 60_000;

export function loadConnectorTools(): Promise<Record<string, ConnectorTool[]>> {
  if (cached && Date.now() - cached.at < CACHE_MS) return Promise.resolve(cached.services);
  request ??= api<{ configured?: boolean; services?: Record<string, ConnectorTool[]> }>("/api/connectors/tools")
    .then((answer) => {
      const services = answer.services ?? {};
      if (answer.configured) cached = { at: Date.now(), services };
      return services;
    })
    .catch(() => ({}))
    .finally(() => { request = null; });
  return request;
}

/** Every app's tools, or null while they load; an app missing from the answer has none listed. */
export function useConnectorTools(): Record<string, ConnectorTool[]> | null {
  const [services, setServices] = useState(() => cached?.services ?? null);
  useEffect(() => {
    let alive = true;
    void loadConnectorTools().then((answer) => { if (alive) setServices(answer); });
    return () => { alive = false; };
  }, []);
  return services;
}

/** A tool id as a person reads it: `STRIPE_CREATE_CUSTOMER` on Stripe is "Create customer". */
export function toolTitle(name: string, slug: string): string {
  const app = slug.replace(/[^a-z0-9]/gi, "").toLowerCase();
  const words = name.split(/[_\s-]+/).filter(Boolean);
  const rest = words.length > 1 && words[0]!.replace(/[^a-z0-9]/gi, "").toLowerCase() === app ? words.slice(1) : words;
  const text = rest.join(" ").toLowerCase();
  return text ? text[0]!.toUpperCase() + text.slice(1) : name;
}

/** The tools' descriptions without the tail every one of them repeats, and without a line that only says the title
 * again; null where nothing is left. */
export function toolLines(tools: readonly ConnectorTool[], slug: string): (string | null)[] {
  const split = tools.map((tool) => (tool.description ?? "").trim().split(/\s+/).filter(Boolean));
  let shared = 0;
  if (tools.length > 1 && split.every((words) => words.length > 0)) {
    const shortest = Math.min(...split.map((words) => words.length));
    while (shared < shortest && split.every((words) => words.at(-1 - shared) === split[0]!.at(-1 - shared))) shared += 1;
    if (shared < 3) shared = 0;
  }
  return split.map((words, index) => {
    const line = words.slice(0, words.length - shared).join(" ");
    const bare = line.replace(/[\s,;:.–—-]+$/, "");
    if (!bare || bare.toLowerCase() === toolTitle(tools[index]!.name, slug).toLowerCase()) return null;
    return shared > 0 ? `${bare}.` : line;
  });
}
