import { useState } from "react";
import { Play } from "lucide-react";

export default function ExerciseVideo({ exercise }) {
  const [failed, setFailed] = useState(false);
  const src = exercise?.videoUrl;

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
    <video
      key={src}
      src={src}
      poster={`/videos/posters/exercise-${exercise.id}.jpg`}
      autoPlay
      muted
      loop
      playsInline
      controls
      preload="metadata"
      onError={() => setFailed(true)}
      aria-label={`${exercise.name} demonstration video`}
      className="h-full w-full object-cover"
    />
  );
}
