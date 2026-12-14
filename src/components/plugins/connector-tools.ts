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
