/** What the content check found in a send: card numbers, bank accounts, keys and government ids are never written
 * whole, only masked (•••• 4242). */
export type SensitiveKind = "financial" | "card-number" | "bank-account" | "credential" | "government-id" | "contact-list";

/** Where a finding sits. `file` is absent for the message's own text, which names its argument in `field` instead.
 * Numbers count from 1, as a person reads them. */
export interface SensitiveSpot {
  file?: string;
  field?: string;
  slide?: number;
  page?: number;
  sheet?: string;
  /** A1 notation: B5. */
  cell?: string;
  paragraph?: number;
  line?: number;
  /** Text outside a file's body: a slide's speaker notes, a document's header, footer, footnotes or comments. */
  region?: "notes" | "header" | "footer" | "footnotes" | "comments";
}

export interface SensitiveFinding {
  kind: SensitiveKind;
  spot: SensitiveSpot;
  excerpt: string;
  /** More places in the same slide, sheet, page or file with a finding of this kind. */
  more?: number;
  /** "Send without it" can take this finding's part out: a slide, a sheet, a paragraph or a row. */
  removable: boolean;
}

/** unsupported: a kind of file the check cannot read (a picture, an archive). unreadable: it could not be parsed.
 * too-large: over the size the check reads. */
export type UncheckedReason = "unsupported" | "unreadable" | "encrypted" | "too-large";

export interface SensitiveCheck {
  findings: SensitiveFinding[];
  /** Findings past those listed. */
  more?: number;
  unchecked: Array<{ file: string; reason: UncheckedReason }>;
  /** Parts the check stopped short of (its size or time limit): the rest of each was sent unchecked. */
  capped: Array<{ file?: string; field?: string }>;
  /** Every finding can be taken out cleanly, so the card offers "Send without it". */
  removable: boolean;
  /** The parts "Send without it" takes out, one per slide, sheet, paragraph or row. */
  removes: SensitiveSpot[];
  /** How the person sent it, once they have. */
  sent?: "anyway" | "without";
}

export interface SensitiveCheckCardField {
  /** The content check of an outbound send; the card waits on the person whenever it is present. */
  sensitiveCheck?: SensitiveCheck;
}
