import { Globe } from "lucide-react";

import { bundledLogo } from "@/lib/app-marks";
import { cn } from "@/lib/cn";
import { AppMark, LetterTile, type IconCard } from "./ServiceIcon";

const NAMELESS_HOST = /^(?:\d{1,3}(?:\.\d{1,3}){3}|\[.*\]|localhost|(?:.*\.)?xn--.*)$/i;

/** A web page's site mark, drawn from what the app ships and never fetched: naming the sites a person's bots cited to
 * an icon service would disclose them. The app's own mark for a site it has one for, else the site's initial on a
 * tile; a host with no name to take an initial from (an IP address, localhost, punycode) gets a globe. */
export function SourceMark({ host, className }: { host: string; className?: string }) {
  const card: IconCard = { logo: null, domain: host, label: host.replace(/^www\./i, "") };
  const logo = bundledLogo(card);
  const fill = "size-full rounded-none text-[length:inherit]";
  return (
    <span data-source-mark="" aria-hidden="true" className={cn("inline-flex size-4 shrink-0 overflow-hidden rounded-sm text-[10px] leading-none", className)}>
      {logo ? <AppMark logo={logo} className={fill} />
        : NAMELESS_HOST.test(host) ? <span data-source-globe="" className="flex size-full items-center justify-center bg-inset text-ink-secondary"><Globe className="size-[72%]" aria-hidden="true" /></span>
        : <LetterTile card={card} className={fill} />}
    </span>
  );
}
