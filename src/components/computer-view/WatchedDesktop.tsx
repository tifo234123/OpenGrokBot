import { useEffect, useRef, useState, type RefObject } from "react";
import { containRect, useComputerActionPoint, type Size } from "@/lib/computer-view";
import { ComputerActionDot } from "./ComputerActionDot";
import { ComputerStarting } from "./ComputerScreen";

function useElementSize(ref: RefObject<HTMLElement | null>): Size | null {
  const [size, setSize] = useState<Size | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/** The latest frame of the bot's desktop, letterboxed, with the dot where the bot last acted. */
export function WatchedDesktop({ src, alt, botId }: { src: string | null; alt: string; botId?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const boxSize = useElementSize(box);
  const [natural, setNatural] = useState<Size | null>(null);
  const point = useComputerActionPoint(botId);
  const frame = boxSize && natural ? containRect(boxSize, natural) : null;
  return (
    <div ref={box} className="absolute inset-0" data-watched-desktop>
      {src ? (
        <img
          src={src}
          alt={alt}
          className="absolute inset-0 h-full w-full object-contain"
          onLoad={(event) => setNatural({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
        />
      ) : <ComputerStarting />}
      {src && point && frame && <ComputerActionDot point={point} frame={frame} />}
    </div>
  );
}
