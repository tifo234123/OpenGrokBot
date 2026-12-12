/** The Personality Creator: the agent every install has built in, which helps the person design a new agent. Its id is
 * the same on every install, so there is never a second one, and it is not one of the person's own agents: it is not
 * counted, listed among them, deleted, renamed or archived. */
export const PERSONALITY_CREATOR_ID = "personality-creator";

export const isPersonalityCreator = (bot: { id?: string } | null | undefined): boolean => bot?.id === PERSONALITY_CREATOR_ID;
