import { intlLocale, t } from "@/lib/i18n";
import { webSource, webSources, type WebSource } from "@/lib/web-sources";
import { visibleMessages, type Bot, type Message } from "@/state/store";
import type { StarredLink } from "./library-favourites.local";

/** `threadId` and `messageId` name the reply a link came from; a link known only by its star has neither. */
export interface LibraryLink extends WebSource { at: number; threadId?: string; messageId?: string }

export type LinkSortBy = "date" | "name";
export type LinkWhen = "any" | "today" | "week" | "older" | "starred";
export interface LinkView { by: LinkSortBy; descending: boolean; when: LinkWhen; query: string }
export const DEFAULT_LINK_VIEW: LinkView = { by: "date", descending: true, when: "any", query: "" };

const DAY = 24 * 60 * 60 * 1000;

/** The web pages the bot's written replies link to in the messages given, newest first, each once. The client holds
 * only the open conversation's loaded messages, so those and the starred links are all the Library can list. */
export function libraryLinks(bot: Pick<Bot, "threadId">, messages: readonly Message[]): LibraryLink[] {
  const links: LibraryLink[] = [];
  const seen = new Set<string>();
  for (const message of [...messages].sort((a, b) => b.at - a.at)) {
    if (message.role !== "bot" || message.kind !== "text" || !message.text) continue;
    for (const source of webSources(message.text)) {
      if (seen.has(source.page)) continue;
      seen.add(source.page);
      links.push({ ...source, threadId: bot.threadId, messageId: message.id, at: message.at });
    }
  }
  return links;
}

export const botLibraryLinks = (bot: Bot): LibraryLink[] => libraryLinks(bot, visibleMessages(bot));

/** `links` with the bot's starred pages that are not among them, each under the day it was starred. */
export function withStarredLinks(links: readonly LibraryLink[], stars: readonly StarredLink[]): LibraryLink[] {
  const listed = new Set(links.map((link) => link.page));
  const elsewhere: LibraryLink[] = [];
  for (const star of stars) {
    const source = listed.has(star.page) ? null : webSource(star.page, star.title);
    if (!source || listed.has(source.page)) continue;
    listed.add(source.page);
    elsewhere.push({ ...source, at: star.at });
  }
  return elsewhere.length ? [...links, ...elsewhere].sort((a, b) => b.at - a.at) : [...links];
}

export const startOfDay = (at: number): number => {
  const day = new Date(at);
  day.setHours(0, 0, 0, 0);
  return day.getTime();
};

function inWindow(link: LibraryLink, when: LinkWhen, now: number, starred: ReadonlySet<string>): boolean {
  const today = startOfDay(now);
  if (when === "today") return link.at >= today;
  if (when === "week") return link.at >= today - 6 * DAY;
  if (when === "older") return link.at < today - 6 * DAY;
  if (when === "starred") return starred.has(link.page);
  return true;
}

export function arrangeLinks(links: readonly LibraryLink[], view: LinkView, now: number, starred: ReadonlySet<string>): LibraryLink[] {
  const query = view.query.trim().toLocaleLowerCase();
  const sign = view.descending ? -1 : 1;
  const collator = new Intl.Collator(intlLocale(), { sensitivity: "base", numeric: true });
  return links
    .filter((link) => inWindow(link, view.when, now, starred))
    .filter((link) => !query || `${link.title} ${link.address}`.toLocaleLowerCase().includes(query))
    .sort((a, b) => sign * (view.by === "name" ? collator.compare(a.address, b.address) : a.at - b.at));
}

export interface LinkDay { key: string; label: string | null; links: LibraryLink[] }

export function linkDays(links: readonly LibraryLink[], by: LinkSortBy, now: number): LinkDay[] {
  if (by === "name") return links.length ? [{ key: "all", label: null, links: [...links] }] : [];
  const days: LinkDay[] = [];
  const today = startOfDay(now);
  for (const link of links) {
    const day = startOfDay(link.at);
    const key = String(day);
    const last = days.at(-1);
    if (last?.key === key) last.links.push(link);
    else days.push({ key, label: dayLabel(day, today), links: [link] });
  }
  return days;
}

function dayLabel(day: number, today: number): string {
  if (day === today) return t("botPanel.library.links.today");
  if (day === startOfDay(today - DAY / 2)) return t("botPanel.library.links.yesterday");
  const sameYear = new Date(day).getFullYear() === new Date(today).getFullYear();
  return new Intl.DateTimeFormat(intlLocale(), sameYear ? { weekday: "long", day: "numeric", month: "long" } : { day: "numeric", month: "long", year: "numeric" }).format(day);
}
