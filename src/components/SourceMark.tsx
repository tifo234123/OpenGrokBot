import { bundledLogo } from "@/lib/app-marks";
import { cn } from "@/lib/cn";
import { AppMark, LetterTile, ServiceIcon, type IconCard } from "./ServiceIcon";

/** A web page's site mark: the app's own mark for a site it ships one for, else the site's initial on a tile. Only
 * with `remote` may it show the site's favicon, which is fetched from a third-party icon service while website icons
 * are on, so a chat reply never sets it: the request would tell that service which sites the reply cited. */
export function SourceMark({ host, remote = false, className }: { host: string; remote?: boolean; className?: string }) {
  const card: IconCard = { logo: null, domain: host, label: host.replace(/^www\./i, "") };
  const logo = bundledLogo(card);
  const fill = "size-full rounded-none text-[length:inherit]";
  return (
    <span data-source-mark="" aria-hidden="true" className={cn("inline-flex size-4 shrink-0 overflow-hidden rounded-sm text-[10px] leading-none", className)}>
      {remote ? <ServiceIcon card={card} className={fill} /> : logo ? <AppMark logo={logo} className={fill} /> : <LetterTile card={card} className={fill} />}
    </span>
  );
}
