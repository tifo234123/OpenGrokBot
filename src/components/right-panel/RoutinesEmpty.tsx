import { t } from "@/lib/i18n";

export function RoutinesEmpty({ onCreate }: { onCreate: () => void }) {
  return (
    <section data-right-panel-routines-empty="" className="flex flex-col items-center px-3 pt-6 text-center">
      <p className="max-w-[240px] text-[13px] leading-[18px] text-ink-tertiary">{t("routines.simple.empty")}</p>
      <button type="button" data-right-panel-create-routine="" onClick={onCreate} className="right-panel-pill right-panel-pill-outline mt-3">
        {t("routines.simple.create")}
      </button>
    </section>
  );
}
