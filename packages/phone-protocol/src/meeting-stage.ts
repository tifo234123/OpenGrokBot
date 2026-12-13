/** A meeting's live card as a stage: the bot's own tile and the people it sees there. Only the server writes it, from
 * its meeting record; a client without a stage view shows the card alone. */
export interface MeetingStage {
  meetingId: string;
  platform: "meet" | "teams" | "jitsi";
  phase: "starting" | "joining" | "lobby" | "in_meeting" | "ended";
  /** The name the bot shows in the meeting, as the host sees it in the lobby. */
  shownAs: string;
  /** Display names seen in the meeting, at most 12. */
  people: string[];
  /** Others in the meeting right now. */
  others: number;
  /** Epoch milliseconds the host let the bot in. */
  joinedAt?: number;
  /** Epoch milliseconds the bot left. */
  endedAt?: number;
}
