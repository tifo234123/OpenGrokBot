// A PDF's text a page at a time, through pdf.js. Nothing here can take a page out: a PDF keeps a removed page's
// objects unless it is rewritten whole, so its findings are never offered to "Send without it".
import type { ReadLimits, Source, TextUnit } from "./source.ts";

/** Pages read per file. */
export const MAX_PDF_PAGES = 300;

export class PdfEncrypted extends Error {}

type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let loading: Promise<PdfJs> | undefined;

/** pdf.js 4.10 looks for a canvas package when it loads in Node and logs three "Cannot polyfill" warnings without one;
 * text extraction draws nothing, so those lines are dropped. Its worker is registered on globalThis, which keeps it in
 * the bundled server rather than at a path beside the module. */
function pdfjs(): Promise<PdfJs> {
  loading ??= (async () => {
    const log = console.log;
    console.log = (...args: unknown[]) => {
      if (typeof args[0] === "string" && /^Warning: Cannot (?:load "@napi-rs\/canvas"|polyfill)/.test(args[0])) return;
      log(...args);
    };
    try {
      (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker ??= await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
      return await import("pdfjs-dist/legacy/build/pdf.mjs");
    } finally {
      console.log = log;
    }
  })();
  return loading;
}

export async function pdfSource(bytes: Uint8Array, file: string, limits: ReadLimits): Promise<Source> {
  const lib = await pdfjs();
  const task = lib.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0, stopAtErrors: false });
  let document;
  try {
    document = await task.promise;
  } catch (error) {
    await task.destroy().catch(() => undefined);
    if ((error as { name?: unknown } | null)?.name === "PasswordException") throw new PdfEncrypted("the PDF is password-protected");
    throw error;
  }
  const units: TextUnit[] = [];
  let capped = document.numPages > MAX_PDF_PAGES;
  let chars = 0;
  try {
    for (let number = 1; number <= Math.min(document.numPages, MAX_PDF_PAGES); number += 1) {
      if (chars > limits.maxChars || Date.now() > limits.deadline) {
        capped = true;
        break;
      }
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      const text = content.items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "")).join("");
      page.cleanup();
      chars += text.length;
      if (text.trim()) units.push({ text, spotAt: () => ({ file, page: number }), part: null, group: `page:${number}`, scope: file });
    }
  } finally {
    await document.destroy().catch(() => undefined);
  }
  return { units, capped, partCount: document.numPages, partSpot: (part) => ({ file, page: Number(part) }) };
}
