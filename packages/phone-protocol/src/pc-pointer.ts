/** A stroke a bot draws over the picture of the person's computer, in fractions of the frame (0 to 1, from the top
 * left). `circle` rings and `box` outlines a rect; `underline` and `arrow` run from (x, y) to (toX, toY), the arrow's
 * head at (toX, toY). Drawn over the picture by the viewer, never into the frame itself. */
export type PcMark =
  | { kind: "circle" | "box"; x: number; y: number; width: number; height: number }
  | { kind: "underline" | "arrow"; x: number; y: number; toX: number; toY: number };

/** Where a pointer is on the person's own computer, as fractions of the shown frame: theirs (`you`) or the bot's,
 * where it acted. Fields after `at` ride on the bot's pointer only, and a client that does not
 * know them draws the plain pointer: `click` when the call there was a click; `say` the bot's words for this step,
 * shown beside its pointer; `speaking` while those words are read aloud; `marks` strokes drawn on the picture. */
export type PcPointerFrame = {
  kind: "pointer"; botId: string; threadId: string; who: "you" | "bot"; x: number; y: number; at: number;
  click?: boolean; say?: string; speaking?: boolean; marks?: PcMark[];
};
