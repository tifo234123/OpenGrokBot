import { FileSearch, FileText, Globe, PencilLine, Search, SquareTerminal, Wrench, type LucideIcon } from "lucide-react";
import type { TurnProgressActivity } from "../../shared/turn-progress";

const GLYPHS: Record<TurnProgressActivity, LucideIcon> = {
  web: Search,
  fetch: Globe,
  read: FileText,
  write: PencilLine,
  edit: PencilLine,
  command: SquareTerminal,
  search: FileSearch,
  tool: Wrench,
};

/** The tool glyph leading the live status line; thinking, replying and anything unknown have none. */
export function turnGlyph(activity: string | undefined): LucideIcon | null {
  return activity && Object.hasOwn(GLYPHS, activity) ? GLYPHS[activity as TurnProgressActivity] : null;
}
