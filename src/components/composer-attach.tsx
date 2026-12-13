import { useRef, useState, type CSSProperties, type RefObject } from "react";
import { Camera, FileText, Folder, Image } from "lucide-react";

import { botButtonTone } from "@/lib/bot-button";
import { t } from "@/lib/i18n";
import type { MausColor } from "@/lib/mascot";
import { cameraAvailable, ComposerCamera, type CameraMode } from "./ComposerCamera";
import type { SidebarMenuItem } from "./SidebarPopoverMenu";

export const ATTACH_MEDIA_ACCEPT = "image/*,video/*";

/** The filled plate behind each attach row's glyph in Simple mode's glass + menu, keyed by the row's menu key: fixed
 * hues, so a row keeps its colour in every skin, with the ink the bot palette pairs with each. */
export const ATTACH_PLATES: Record<string, MausColor> = {
  "attach:media": "green",
  "attach:photo": "silver",
  "attach:scan": "yellow",
  "attach:file": "blue",
};

/** The plate's fill is the skin's identity token for its hue; its glyph takes the ink the bot palette pairs with that hue. */
export function attachPlateStyle(color: MausColor): CSSProperties {
  return { backgroundColor: `var(--identity-${color})`, color: botButtonTone(color).ink };
}

type Picked = FileList | readonly File[] | null;

function hiddenPicker(ref: RefObject<HTMLInputElement | null>, pick: (files: Picked) => unknown, accept?: string, kind?: string) {
  return (
    <input
      ref={ref}
      type="file"
      multiple
      accept={accept}
      data-composer-picker={kind}
      className="hidden"
      onChange={(event) => {
        void pick(event.target.files);
        // Reset so picking the same file again still fires onChange.
        event.target.value = "";
      }}
    />
  );
}

/** The composer's ways to attach: any file, photos or videos, and where a camera can be opened a photo or a scanned page.
 * Every one hands its files to `pick`, the composer's own intake. */
export function useComposerAttach(pick: (files: Picked) => unknown) {
  const files = useRef<HTMLInputElement>(null);
  const media = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState<CameraMode | null>(null);
  const openFiles = () => files.current?.click();
  const camerasHere = cameraAvailable();
  const rows: SidebarMenuItem[] = [
    { key: "attach:media", label: t("composer.attach.media"), icon: <Image size={16} />, onSelect: () => media.current?.click() },
    ...(camerasHere ? [
      { key: "attach:photo", label: t("composer.attach.photo"), icon: <Camera size={16} />, onSelect: () => setCamera("photo") },
      { key: "attach:scan", label: t("composer.attach.scan"), icon: <FileText size={16} />, onSelect: () => setCamera("scan") },
    ] : []),
    { key: "attach:file", label: t("composer.attach.file"), icon: <Folder size={16} />, onSelect: openFiles },
  ];
  const elements = (
    <>
      {hiddenPicker(files, pick)}
      {hiddenPicker(media, pick, ATTACH_MEDIA_ACCEPT, "media")}
      {camera && <ComposerCamera mode={camera} onTaken={(file) => void pick([file])} onClose={() => setCamera(null)} />}
    </>
  );
  return { openFiles, rows, elements };
}
