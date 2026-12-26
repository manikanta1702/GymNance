import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Dumbbell } from "lucide-react";

import exercises from "../data/exercises";
import FormCheck from "../components/FormCheck";

export default function FormCheckPage() {
  const { id } = useParams();

  const exercise = useMemo(() => {
    return exercises.find((item) => item.id === Number(id));
  }, [id]);

  if (!exercise) {
    return (
      <div className="min-h-screen bg-[#070609] px-5 py-10 text-[#F7F3EA] sm:px-8 lg:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <Dumbbell size={40} className="mx-auto text-[#D4AF37]" />

          <h1 className="mt-5 text-3xl font-black">Exercise not found</h1>

          <p className="mt-3 text-sm text-[#8F8998]">
            The exercise you're looking for doesn't exist.
          </p>

          <Link
            to="/app/exercises"
            className="mt-7 inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-3 text-sm font-bold text-[#070609] transition hover:bg-[#F3D58A]"
          >
            <ArrowLeft size={16} />
            Back to Exercises
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#070609] px-5 py-8 text-[#F7F3EA] sm:px-8 lg:px-10">
      <div className="pointer-events-none absolute right-[-180px] top-[-180px] h-[450px] w-[450px] rounded-full bg-purple-900/15 blur-[150px]" />

      <div className="pointer-events-none absolute bottom-[-200px] left-[-150px] h-[450px] w-[450px] rounded-full bg-[#D4AF37]/5 blur-[150px]" />

      <div className="relative z-10 mx-auto max-w-6xl">
        <Link
          to={`/app/exercises/${exercise.id}`}
          className="inline-flex items-center gap-2 text-sm text-[#8F8998] transition hover:text-[#D4AF37]"
        >
          <ArrowLeft size={16} />
          Back to {exercise.name}
        </Link>

        <header className="mb-7 mt-6">
          <p className="text-[10px] uppercase tracking-[0.25em] text-[#D4AF37]">
            GymNance AI Coach
          </p>

          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
            AI Form Check
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#8F8998] sm:text-base">
            Check your {exercise.name} technique with your camera. Get simple
            cues on depth, control, and body position, and count your reps.
          </p>
        </header>

        <FormCheck exercise={exercise} />

        <div className="flex justify-between gap-4 py-8">
          <Link
            to={`/app/exercises/${exercise.id}`}
            className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-sm text-[#8F8998] transition hover:text-[#F7F3EA]"
          >
            <ArrowLeft size={16} />
            Exercise Details
          </Link>

          <Link
            to={`/app/exercises/${exercise.id}`}
            className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF37]/15 bg-[#D4AF37]/5 px-4 py-3 text-sm text-[#D4AF37] transition hover:bg-[#D4AF37]/10"
          >
            Watch Demo
          </Link>
        </div>
      </div>
    </div>
  );
}
