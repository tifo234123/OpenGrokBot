import { useEffect, useRef, useState } from "react";
import { Camera, RotateCcw, ScanLine, X } from "lucide-react";

import { useModalDialog } from "@/hooks/use-modal-dialog";
import { t } from "@/lib/i18n";
import { Layer } from "./Layer";

export type CameraMode = "photo" | "scan";

/** Whether this window can open a camera. The desktop app's permission policy grants pages the microphone only. */
export function cameraAvailable(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  if (window.ogb?.platform) return false;
  return typeof navigator.mediaDevices?.getUserMedia === "function";
}

/** A scan is the frame in greys with its contrast raised, so printed text reads clearly. The live view shows it with
 * this CSS filter; the saved picture gets the same look from `scanPixels`. */
export const SCAN_FILTER = "grayscale(1) contrast(1.35) brightness(1.08)";

export function scanPixels(data: Uint8ClampedArray): void {
  for (let index = 0; index < data.length; index += 4) {
    const grey = 0.2126 * data[index]! + 0.7152 * data[index + 1]! + 0.0722 * data[index + 2]!;
    const value = Math.min(255, Math.max(0, ((grey - 127.5) * 1.35 + 127.5) * 1.08));
    data[index] = data[index + 1] = data[index + 2] = value;
  }
}

export function captureName(mode: CameraMode, at: Date): string {
  const stamp = at.toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-");
  return `${mode === "scan" ? "scan" : "photo"}-${stamp}.${mode === "scan" ? "png" : "jpg"}`;
}

function frameToFile(video: HTMLVideoElement, mode: CameraMode): Promise<File | null> {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext("2d");
  if (!context || !canvas.width || !canvas.height) return Promise.resolve(null);
  context.drawImage(video, 0, 0);
  if (mode === "scan") {
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    scanPixels(image.data);
    context.putImageData(image, 0, 0);
  }
  const type = mode === "scan" ? "image/png" : "image/jpeg";
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ? new File([blob], captureName(mode, new Date()), { type }) : null), type, 0.92));
}

/** Take a photo or scan a page with this computer's camera; the picture is handed to `onTaken` and attached like a picked file. */
export function ComposerCamera({ mode, onTaken, onClose }: { mode: CameraMode; onTaken: (file: File) => void; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [phase, setPhase] = useState<"starting" | "live" | "failed">("starting");
  const [framed, setFramed] = useState(false);
  const [taken, setTaken] = useState<{ file: File; url: string } | null>(null);
  const mounted = useRef(true);
  useModalDialog(dialogRef, onClose);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (taken) return;
    let stream: MediaStream | null = null;
    let cancelled = false;
    setPhase("starting");
    setFramed(false);
    navigator.mediaDevices.getUserMedia({ video: { facingMode: mode === "scan" ? "environment" : "user" }, audio: false }).then((opened) => {
      if (cancelled) return opened.getTracks().forEach((track) => track.stop());
      stream = opened;
      const video = videoRef.current;
      if (video) {
        video.srcObject = opened;
        void video.play().catch(() => {});
      }
      setPhase("live");
    }, () => { if (!cancelled) setPhase("failed"); });
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [mode, taken]);

  useEffect(() => () => { if (taken) URL.revokeObjectURL(taken.url); }, [taken]);

  const capture = async () => {
    const video = videoRef.current;
    const file = video ? await frameToFile(video, mode) : null;
    if (file && mounted.current) setTaken({ file, url: URL.createObjectURL(file) });
  };
  const title = t(mode === "scan" ? "composer.attach.scan" : "composer.attach.photo");

  return (
    <Layer modal>
      <div className="ui-scrim fixed inset-0 z-[60] flex items-center justify-center p-4" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
        <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} data-composer-camera={mode}
          className="ui-modal relative flex w-full max-w-[560px] flex-col gap-3 p-4 outline-none">
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-semibold text-ink">{title}</h2>
            <button type="button" onClick={onClose} aria-label={t("common.close")} className="ui-icon-button"><X size={16} aria-hidden="true" /></button>
          </div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-inset">
            <video ref={videoRef} muted playsInline aria-hidden="true" hidden={Boolean(taken) || phase !== "live"}
              onLoadedMetadata={(event) => setFramed(event.currentTarget.videoWidth > 0 && event.currentTarget.videoHeight > 0)}
              className="size-full object-cover" style={mode === "scan" ? { filter: SCAN_FILTER } : undefined} />
            {taken && <img src={taken.url} alt={title} className="size-full object-contain" />}
            {mode === "scan" && phase === "live" && !taken && <div aria-hidden="true" className="pointer-events-none absolute inset-[8%] rounded-lg border-2 border-dashed border-ink/50" />}
            {phase !== "live" && (
              <p role="status" className="absolute inset-0 flex items-center justify-center p-6 text-center text-[13px] text-ink-secondary">
                {t(phase === "failed" ? "composer.camera.failed" : "composer.camera.starting")}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            {taken ? (
              <>
                <button type="button" className="ui-button ui-button-md" onClick={() => setTaken(null)}>
                  <RotateCcw size={16} aria-hidden="true" />{t("composer.camera.retake")}
                </button>
                <button type="button" data-camera-attach className="ui-button ui-button-md ui-button-primary" onClick={() => { onTaken(taken.file); onClose(); }}>
                  {t("composer.camera.attach")}
                </button>
              </>
            ) : (
              <button type="button" data-camera-capture disabled={phase !== "live" || !framed} className="ui-button ui-button-md ui-button-primary" onClick={() => void capture()}>
                {mode === "scan" ? <ScanLine size={16} aria-hidden="true" /> : <Camera size={16} aria-hidden="true" />}
                {t(mode === "scan" ? "composer.camera.scan" : "composer.camera.take")}
              </button>
            )}
          </div>
        </div>
      </div>
    </Layer>
  );
}
