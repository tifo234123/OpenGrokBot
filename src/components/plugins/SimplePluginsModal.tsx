import { useState, type ReactNode } from "react";
import { t } from "@/lib/i18n";
import type { ToolkitCard } from "../ServiceIcon";
import { SkillPanel } from "../skills/SkillPanel";
import { PluginDetail, PluginTools } from "./PluginDetail";
import { PluginsBrowse } from "./PluginsBrowse";
import { PluginsManage } from "./PluginsManage";
import type { PluginsModel } from "./plugins-model";
import { usePrivateSkills } from "./use-private-skills";
import "@/styles/plugins.css";

export type PluginsView =
  | { kind: "browse" }
  | { kind: "manage" }
  | { kind: "detail"; slug: string }
  | { kind: "tools"; slug: string }
  | { kind: "skill"; botId: string; name: string };

/** Simple mode's Apps modal: browse, manage, an app's page and its tools, and a private skill, one view at a time,
 * each pushed over the last and popped back to it. */
export function SimplePluginsModal({ model, children }: { model: PluginsModel; children?: ReactNode }) {
  const [stack, setStack] = useState<PluginsView[]>([{ kind: "browse" }]);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [skillsReload, setSkillsReload] = useState(0);
  const view = stack.at(-1)!;
  const skills = usePrivateSkills(model.bots, skillsReload);
  const push = (next: PluginsView) => { setDirection("forward"); setStack((current) => [...current, next]); };
  const pop = () => { setDirection("back"); setStack((current) => current.length > 1 ? current.slice(0, -1) : current); };
  const cardOf = (slug: string): ToolkitCard => model.cards.find((card) => card.slug === slug) ?? { slug, label: slug, blurb: "", logo: null, domain: null };
  const backLabel = stack.at(-2)?.kind === "manage" ? t("apps.simple.manageShort") : t("apps.simple.title");
  const key = `${stack.length}:${JSON.stringify(view)}`;

  return (
    <div className="apps-ui fixed inset-0 z-50 flex items-center justify-center" onMouseDown={(event) => event.target === event.currentTarget && model.close()}>
      <div aria-hidden="true" className="apps-scrim pointer-events-none absolute inset-0" />
      <div
        ref={model.dialogRef}
        data-tour="apps-panel"
        data-apps-simple=""
        role="dialog"
        aria-modal="true"
        aria-labelledby="plugins-title"
        tabIndex={-1}
        className="apps-modal relative flex flex-col overflow-hidden focus:outline-none"
      >
        {view.kind === "browse" && <PluginsBrowse key={key} model={model} direction={direction} onManage={() => push({ kind: "manage" })} onOpenApp={(card) => push({ kind: "detail", slug: card.slug })} />}
        {view.kind === "manage" && (
          <PluginsManage key={key} model={model} skills={skills} direction={direction} onBack={pop}
            onOpenApp={(card) => push({ kind: "detail", slug: card.slug })}
            onOpenSkill={(entry) => push({ kind: "skill", botId: entry.bot.id, name: entry.skill.name })} />
        )}
        {view.kind === "detail" && (
          <PluginDetail key={key} card={cardOf(view.slug)} model={model} direction={direction} backLabel={backLabel} onBack={pop} onTools={() => push({ kind: "tools", slug: view.slug })} />
        )}
        {view.kind === "tools" && <PluginTools key={key} card={cardOf(view.slug)} model={model} direction={direction} onBack={pop} />}
        {view.kind === "skill" && (
          <div key={key} data-apps-view="skill" data-direction={direction} className="apps-view flex min-h-0 flex-1 flex-col">
            <SkillPanel botId={view.botId} name={view.name} onClose={model.close}
              onBack={() => { setSkillsReload((value) => value + 1); pop(); }}
              onRenamed={(name) => { setSkillsReload((value) => value + 1); setStack((current) => [...current.slice(0, -1), { kind: "skill", botId: view.botId, name }]); }} />
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
