import { useEffect, useRef, useState } from "react";
import { Gauge, Play } from "lucide-react";

export default function ExerciseVideo({ exercise }) {
  const [failedSrc, setFailedSrc] = useState("");
  const [slow, setSlow] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const videoRef = useRef(null);

  const src = exercise?.videoUrl;
  const failed = !src || failedSrc === src;
  const steps = Array.isArray(exercise?.steps) ? exercise.steps : [];

  // Change the playback speed for a slow-motion view.
  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.playbackRate = slow ? 0.5 : 1;
    }
  }, [slow, src]);

  // Start from the first step when the exercise changes.
  useEffect(() => {
    setSlow(false);
    setStepIndex(0);
  }, [src]);

  // Show the step that matches the current point in the video.
  const handleTimeUpdate = () => {
    const video = videoRef.current;

    if (!video || steps.length === 0) return;

    const duration = video.duration;

    if (!Number.isFinite(duration) || duration <= 0) return;

    const progress = Math.min(Math.max(video.currentTime / duration, 0), 0.9999);
    setStepIndex(Math.floor(progress * steps.length));
  };

  if (!src || failed) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div className="px-6 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[#D4AF37]/20 bg-[#D4AF37]/10">
            <Play
              size={24}
              fill="currentColor"
              className="ml-1 text-[#D4AF37]"
            />
          </div>

          <p className="mt-4 text-sm font-semibold">Video not available</p>

          <p className="mt-1 text-xs text-[#5E5964]">
            The demonstration video could not load.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-black">
      <video
        ref={videoRef}
        key={src}
        src={src}
        poster={`/videos/posters/exercise-${exercise.id}.jpg`}
        autoPlay
        muted
        loop
        playsInline
        controls
        preload="metadata"
        onError={() => setFailedSrc(src)}
        onTimeUpdate={handleTimeUpdate}
        aria-label={`${exercise.name} demonstration video`}
        className="h-full w-full object-cover"
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 bg-gradient-to-b from-black/80 via-black/40 to-transparent p-3 sm:p-4">
        {steps.length > 0 ? (
          <div className="min-w-0 rounded-xl border border-[#D4AF37]/20 bg-black/65 px-3 py-2 backdrop-blur">
            <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
              Step {stepIndex + 1} of {steps.length}
            </p>

            <p className="mt-1 text-[11px] leading-snug text-[#F7F3EA] sm:text-xs">
              {steps[stepIndex]}
            </p>
          </div>
        ) : (
          <span />
        )}

        <button
          type="button"
          onClick={() => setSlow((value) => !value)}
          aria-pressed={slow}
          aria-label={slow ? "Switch to normal speed" : "Switch to slow motion"}
          className={`pointer-events-auto inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold backdrop-blur transition ${
            slow
              ? "border-[#D4AF37]/40 bg-[#D4AF37]/20 text-[#F3D58A]"
              : "border-white/15 bg-black/60 text-[#F7F3EA] hover:border-[#D4AF37]/40"
          }`}
        >
          <Gauge size={13} />
          {slow ? "0.5x" : "1x"}
        </button>
      </div>
    </div>
  );
}
