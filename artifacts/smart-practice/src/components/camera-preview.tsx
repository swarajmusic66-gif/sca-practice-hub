import { useCallback, useEffect, useRef, useState } from "react";
import { VideoOff } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

/**
 * Floating self-view shown during a test. The stream stays in the browser:
 * nothing is recorded, stored or uploaded. Drag it to move it.
 */
export function CameraPreview() {
  const { t } = useLanguage();
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const grab = useRef<{ x: number; y: number } | null>(null);
  const [status, setStatus] = useState<"starting" | "on" | "off">("starting");
  const [attempt, setAttempt] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStatus("starting");
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        stream.getVideoTracks()[0].onended = () => setStatus("off");
        if (videoRef.current) videoRef.current.srcObject = stream;
        setStatus("on");
      } catch {
        if (!cancelled) setStatus("off");
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [attempt]);

  const clamp = useCallback((left: number, top: number) => {
    const box = boxRef.current!;
    const maxLeft = document.documentElement.clientWidth - box.offsetWidth;
    const maxTop = document.documentElement.clientHeight - box.offsetHeight;
    return { left: Math.min(Math.max(0, left), maxLeft), top: Math.min(Math.max(0, top), maxTop) };
  }, []);

  // Keep a moved preview on screen when the window is resized or the phone is rotated.
  useEffect(() => {
    const onResize = () => setPos((p) => p && clamp(p.left, p.top));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [clamp]);

  return (
    <div
        ref={boxRef}
        data-testid="camera-preview"
        title={t("dragToMove")}
        className="fixed top-[5px] right-2 md:top-[76px] md:right-[calc(max(0px,(100%_-_80rem)/2)+4rem)] z-40 w-[72px] md:w-40 aspect-[4/3] overflow-hidden rounded-xl border-2 border-card bg-neutral-900 shadow-lg cursor-move touch-none select-none"
        style={pos ? { left: pos.left, top: pos.top, right: "auto", bottom: "auto" } : undefined}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          const r = e.currentTarget.getBoundingClientRect();
          grab.current = { x: e.clientX - r.left, y: e.clientY - r.top };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (grab.current) setPos(clamp(e.clientX - grab.current.x, e.clientY - grab.current.y));
        }}
        onPointerUp={() => (grab.current = null)}
        onPointerCancel={() => (grab.current = null)}
      >
        <video ref={videoRef} autoPlay muted playsInline className="h-full w-full object-cover -scale-x-100" />
        {status !== "on" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-white text-xs">
            {status === "starting" ? (
              <span>{t("startingCamera")}</span>
            ) : (
              <>
                <VideoOff className="h-4 w-4" />
                <span>{t("cameraOff")}</span>
                <button type="button" className="underline cursor-pointer" onClick={() => setAttempt((n) => n + 1)}>
                  {t("retry")}
                </button>
              </>
            )}
          </div>
        )}
      </div>
  );
}
