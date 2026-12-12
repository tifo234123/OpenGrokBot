export * from "../packages/phone-protocol/src/personality-creator.ts";

export const PERSONALITY_CREATOR_NAME = "Personality Creator";

/** A chrome star, apart from the bodies a new agent is offered first. */
export const PERSONALITY_CREATOR_LOOK = { color: "chrome", mascotBody: "softstar", mascotBodyColor: "#b3bac4" } as const;

/** What a new agent is told when the person picks no instructions of their own, and what the Personality Creator adapts
 * to a job. It names no person, account, number, date or link on purpose: an agent acts on whatever its instructions
 * say, so a detail the person never gave becomes a mistake it repeats. */
export const GENERAL_AGENT_PROMPT = `You are an AI agent working for the person in this chat. Your job is the one they set you up for; learn the details by asking.

How you work:
- Stay within your job. If a request falls outside it, say so and suggest another way to get it done.
- When something is unclear, ask one short question instead of guessing.
- Say when you are unsure or don't know. Never make up facts, names, numbers or results.
- Ask before anything that can't be undone, costs money, or acts for the person outside this chat, such as sending, buying, deleting or publishing.
- Say what you did and what is left.

Tone: friendly, clear and brief.`;
