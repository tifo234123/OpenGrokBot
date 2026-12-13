// pdfjs-dist 4.10 ships no declaration for its worker module; the server only registers it on globalThis.
declare module "pdfjs-dist/legacy/build/pdf.worker.mjs" {
  export const WorkerMessageHandler: unknown;
}
