import { useRef, useState, type CSSProperties, type RefObject } from "react";
import { Camera, FileText, Folder, Image } from "lucide-react";

import { t } from "@/lib/i18n";
import type { MausColor } from "@/lib/mascot";
import { cameraAvailable, ComposerCamera, type CameraMode } from "./ComposerCamera";
import type { SidebarMenuItem } from "./SidebarPopoverMenu";

export const ATTACH_MEDIA_ACCEPT = "image/*,video/*";

export const ATTACH_PLATES: Record<string, MausColor> = {
  "attach:media": "green",
  "attach:photo": "silver",
  "attach:scan": "yellow",
  "attach:file": "blue",
};

export function attachPlateStyle(color: MausColor): CSSProperties {
  return { backgroundColor: `var(--identity-${color})`, color: "var(--color-app)" };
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
