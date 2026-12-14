/** A link in a chat line that opens one of the bot's skills: `openmausbot://skill/<name>`. */
export const SKILL_LINK_PREFIX = "openmausbot://skill/";

export const skillLink = (name: string): string => `${SKILL_LINK_PREFIX}${name}`;

/** The skill name a skill link names, or null for any other address. */
export function skillLinkName(href: string): string | null {
  const value = href.trim();
  if (!value.toLowerCase().startsWith(SKILL_LINK_PREFIX)) return null;
  const name = value.slice(SKILL_LINK_PREFIX.length).replace(/\/$/, "");
  return /^[a-z0-9][a-z0-9-]{0,63}$/.test(name) ? name : null;
}
