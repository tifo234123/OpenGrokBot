import { useState } from "react";
import { Box, Calculator, Check, Code2, Handshake, Headphones, ListChecks, Megaphone, Palette, Search, Users } from "lucide-react";
import { AppMark } from "@/components/ServiceIcon";
import { Switch } from "@/components/SettingsPrimitives";
import { APP_LOGOS } from "@/lib/app-logos";
import { PRIVACY_DOCS_URL } from "@/lib/app-links";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import { DAILY_APPS, ROLES, type Role } from "@/lib/onboarding-picks";

const ROLE_ICON: Record<Role, typeof Code2> = {
  engineering: Code2, design: Palette, marketing: Megaphone, support: Headphones, product: Box,
  operations: Calculator, people: Users, sales: Handshake, productivity: ListChecks,
};

const TILE = "onboarding-tile relative flex h-[76px] flex-col justify-between rounded-lg bg-ink/[0.06] p-2.5 text-start outline-none transition-colors duration-[120ms] hover:bg-ink/[0.1] focus-visible:outline-2 focus-visible:outline-focus motion-reduce:transition-none";

function Picked() {
  return (
    <span aria-hidden="true" className="absolute end-2 top-2 flex size-4 items-center justify-center rounded-[4px] bg-ink text-app">
      <Check size={12} strokeWidth={3} />
    </span>
  );
}

/** What the person works on most: one of nine. */
export function RoleTiles({ value, onChange }: { value: Role | null; onChange: (role: Role) => void }) {
  return (
    <div role="radiogroup" aria-label={t("onboarding.beat.role.title")} className="grid w-full grid-cols-3 gap-2">
      {ROLES.map((role) => {
        const Icon = ROLE_ICON[role];
        const on = value === role;
        return (
          <button key={role} type="button" role="radio" aria-checked={on} data-role-tile={role} onClick={() => onChange(role)}
            className={cn(TILE, "h-auto min-h-[76px] gap-1.5", on && "onboarding-tile-on")}>
            <span className="flex size-6 items-center justify-center rounded-md bg-ink/[0.08] text-ink-secondary"><Icon size={14} aria-hidden="true" /></span>
            <span className="text-[13px] font-medium leading-[18px] text-ink">{t(`onboarding.beat.role.${role}`)}</span>
            {on && <Picked />}
          </button>
        );
      })}
    </div>
  );
}

/** The apps the person uses every day: any number, found by name. */
export function AppTiles({ value, onChange }: { value: readonly string[]; onChange: (apps: string[]) => void }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = DAILY_APPS.filter((app) => !q || app.label.toLowerCase().includes(q));
  const toggle = (slug: string) => onChange(value.includes(slug) ? value.filter((entry) => entry !== slug) : [...value, slug]);
  return (
    <div className="flex w-full flex-col gap-2">
      <label className="flex h-9 items-center gap-2 rounded-lg border border-hairline bg-inset px-3 text-ink-tertiary focus-within:border-focus">
        <Search size={16} aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("onboarding.beat.apps.search")} aria-label={t("onboarding.beat.apps.search")}
          className="min-w-0 flex-1 bg-transparent text-[14px] text-ink placeholder:text-ink-tertiary focus:outline-none" />
      </label>
      <div className="-mx-1 h-[252px] overflow-y-auto px-1 py-0.5">
        {shown.length === 0 ? <p className="py-6 text-center text-[13px] text-ink-tertiary">{t("onboarding.beat.apps.none", { query: query.trim() })}</p> : (
          <div role="group" aria-label={t("onboarding.beat.apps.title")} className="grid grid-cols-3 gap-2">
            {shown.map((app) => {
              const on = value.includes(app.slug);
              const logo = APP_LOGOS[app.slug];
              return (
                <button key={app.slug} type="button" role="checkbox" aria-checked={on} data-app-tile={app.slug} onClick={() => toggle(app.slug)}
                  className={cn(TILE, on && "onboarding-tile-on")}>
                  {logo ? <AppMark logo={logo} className="size-6 rounded-md bg-white text-neutral-900" /> : <span className="size-6" />}
                  <span className="truncate text-[13px] font-medium leading-[18px] text-ink">{app.label}</span>
                  {on && <Picked />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/** Usage data, asked as a switch on a card. */
export function DataSharing({ on, onChange, app }: { on: boolean; onChange: (on: boolean) => void; app: string }) {
  return (
    <div className="w-full rounded-xl bg-ink/[0.06] p-4 text-start">
      <div className="flex items-center justify-between gap-3">
        <span id="welcome-share-data" className="text-[14px] font-medium leading-5 text-ink">{t("onboarding.beat.data.switch")}</span>
        <Switch checked={on} onClick={() => onChange(!on)} aria-labelledby="welcome-share-data" data-welcome-usage-data="" />
      </div>
      <p className="mt-2 text-[13px] leading-[18px] text-ink-secondary">{t("onboarding.beat.data.body", { app })}</p>
      <a href={PRIVACY_DOCS_URL} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-[13px] leading-[18px] text-ink-secondary underline underline-offset-2 hover:text-ink">
        {t("onboarding.welcome.usageDataLink")}
      </a>
    </div>
  );
}
