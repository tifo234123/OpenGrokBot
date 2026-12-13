import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { prepareConnectorFiles, type FileStagingDeps } from "../connector-files.ts";
import { presentationSource } from "./office.ts";
import { checkRelayFrame, prepareWithout, withSentNote } from "./relay.ts";
import { pptx } from "./testing/fixtures.ts";

type Tools = { tools: Array<{ tool_slug: string; arguments: Record<string, unknown> }> };
const multi = (...tools: Tools["tools"]) => ({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "COMPOSIO_MULTI_EXECUTE_TOOL", arguments: { tools } as Tools } });
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const OPEN = { deadline: Number.POSITIVE_INFINITY, maxChars: 1_000_000 };

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
const folder = () => {
  const dir = mkdtempSync(join(tmpdir(), "sensitive-relay-"));
  dirs.push(dir);
  return dir;
};

function onDisk() {
  const home = folder();
  const path = join(home, "deck.pptx");
  writeFileSync(path, pptx([{ texts: ["Spring campaign"] }, { texts: ["Q3 Financials", "Revenue $4.2M"] }, { texts: ["Next steps"] }]));
  const puts: Uint8Array[] = [];
  const deps: FileStagingDeps = {
    open: async (asked) => (asked === path ? { name: basename(asked), mime: "application/octet-stream", bytes: await readFile(asked) } : null),
    requestUpload: async () => ({ key: `staged/${puts.length + 1}`, url: "https://upload.invalid/1" }),
    put: async (_url, bytes) => { puts.push(bytes); },
    toolkitFor: (tool) => tool.split("_")[0]!.toLowerCase(),
    appFor: () => "Gmail",
  };
  return { path, deps, puts };
}

describe("a relayed send with something to leave out", () => {
  it("sends the copy without the slide and the paragraph, writes the copy apart, and leaves the person's file byte-identical", async () => {
    const { path, deps, puts } = onDisk();
    const original = sha(readFileSync(path));
    const body = "Hi Ana,\n\nThe deck is attached.\n\nThe portal password: Spring2025xyz\n\nBest";
    const frame = multi({ tool_slug: "GMAIL_SEND_EMAIL", arguments: { recipient_email: "ana@agency.example", subject: "Deck", body, attachment: path } });
    const prepared = await prepareConnectorFiles(frame, deps);
    if ("refusal" in prepared) throw new Error(prepared.refusal);

    const checked = await checkRelayFrame(frame, prepared);
    expect(checked?.tool).toBe("GMAIL_SEND_EMAIL");
    expect(checked!.result.check.removes).toEqual([{ field: "body", paragraph: 3 }, { file: "deck.pptx", slide: 2 }]);

    const copies = folder();
    const made = await prepareWithout(checked!.result, prepared, copies);
    expect(made.paths).toHaveLength(1);
    expect(made.paths[0]!.startsWith(copies)).toBe(true);
    expect(basename(made.paths[0]!)).toBe("deck.pptx");
    expect(readdirSync(copies)).toHaveLength(1);

    const sent = made.frame(await prepared.upload!()) as ReturnType<typeof multi>;
    expect(sent.params.arguments.tools[0]!.arguments.body).toBe("Hi Ana,\n\nThe deck is attached.\n\nBest");
    expect(frame.params.arguments.tools[0]!.arguments.body).toBe(body);
    expect(puts).toHaveLength(1);
    expect(sha(puts[0]!)).toBe(sha(readFileSync(made.paths[0]!)));
    expect(presentationSource(puts[0]!, "deck.pptx", OPEN).units.map((unit) => unit.text)).toEqual(["Spring campaign", "Next steps"]);
    expect(sha(readFileSync(path))).toBe(original);
  });

  it("checks an upload that carries a file, and lets a call that sends nothing through unchecked", async () => {
    const { path, deps } = onDisk();
    const upload = multi({ tool_slug: "GOOGLEDRIVE_UPLOAD_FILE", arguments: { file_to_upload: path } });
    const prepared = await prepareConnectorFiles(upload, deps);
    if ("refusal" in prepared) throw new Error(prepared.refusal);
    const checked = await checkRelayFrame(upload, prepared);
    expect(checked?.tool).toBe("GOOGLEDRIVE_UPLOAD_FILE");
    expect(checked!.result.check.findings.map((finding) => finding.spot)).toEqual([{ file: "deck.pptx", slide: 2 }]);

    const fetch = multi({ tool_slug: "GMAIL_FETCH_EMAILS", arguments: { query: "from:ana" } });
    const none = await prepareConnectorFiles(fetch, deps);
    if ("refusal" in none) throw new Error(none.refusal);
    expect(await checkRelayFrame(fetch, none)).toBeNull();
  });
});

describe("withSentNote", () => {
  const check = {
    check: {
      findings: [{ kind: "financial" as const, spot: { file: "deck.pptx", slide: 2 }, excerpt: "Revenue $4.2M", removable: true }],
      unchecked: [], capped: [], removable: true, removes: [{ file: "deck.pptx", slide: 2 }],
    },
    mustAsk: true,
  };
  const result = { jsonrpc: "2.0", id: 7, result: { content: [{ type: "text", text: "sent" }] } };
  const encode = (text: string) => new TextEncoder().encode(text);
  const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

  it("tells the bot what was left out and where the copy is, in a JSON answer and in a stream", () => {
    const json = JSON.parse(decode(withSentNote(encode(JSON.stringify(result)), "application/json", check, { ok: true, approved: true, without: true }, ["/tmp/x/deck.pptx"])));
    expect(json.result.content).toEqual([{ type: "text", text: "sent" }, { type: "text", text: "OpenMausBot note: the person chose to send this without slide 2 of deck.pptx, because "
      + "the content check found: financial figures in slide 2 of deck.pptx (Revenue $4.2M). The copy that was sent is at /tmp/x/deck.pptx; the original is unchanged. Tell the person what was left out." }]);

    const stream = decode(withSentNote(encode(`event: message\ndata: ${JSON.stringify(result)}\n\n`), "text/event-stream", check, { ok: true, approved: true }, []));
    const frame = JSON.parse(stream.split("\n")[1]!.slice(5));
    expect(frame.result.content[1].text).toBe("OpenMausBot note: the person chose to send this as it was, after the content check found: financial figures in slide 2 of deck.pptx (Revenue $4.2M).");
  });

  it("leaves the answer as it was when nothing was flagged", () => {
    const bytes = encode(JSON.stringify(result));
    expect(withSentNote(bytes, "application/json", { ...check, mustAsk: false }, { ok: true, approved: true }, [])).toBe(bytes);
  });
});
