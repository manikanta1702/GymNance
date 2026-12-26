import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Dumbbell,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";

import { API_URL } from "../api";
import exercises from "../data/exercises";

export default function CustomWorkouts() {
  const navigate = useNavigate();

  const [workouts, setWorkouts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const fetchWorkouts = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${API_URL}/api/workouts/custom`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.status === 401 || response.status === 403) {
        navigate("/login", { replace: true });
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to load custom workouts");
      }

      setWorkouts(data.workouts || []);
    } catch (err) {
      setError(err.message || "Failed to load custom workouts");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkouts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const deleteWorkout = async (workout) => {
    const confirmed = window.confirm(
      `Delete "${workout.name}"? This cannot be undone.`
    );

    if (!confirmed) return;

    const token = localStorage.getItem("token");

    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    try {
      setDeletingId(workout.id);

      const response = await fetch(
        `${API_URL}/api/workouts/custom/${workout.id}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (response.status === 401 || response.status === 403) {
        navigate("/login", { replace: true });
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to delete workout");
      }

      setWorkouts((previous) =>
        previous.filter((item) => item.id !== workout.id)
      );
    } catch (err) {
      setError(err.message || "Failed to delete workout");
    } finally {
      setDeletingId(null);
    }
  };

  const getExerciseName = (exerciseId) => {
    const exercise = exercises.find((item) => item.id === exerciseId);

    return exercise ? exercise.name : `Exercise #${exerciseId}`;
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#070609] px-4 py-6 text-[#F7F3EA] sm:px-8 sm:py-8 lg:px-10">
      {/* Background glow */}
      <div className="pointer-events-none absolute right-[-180px] top-[-180px] h-[450px] w-[450px] rounded-full bg-purple-900/15 blur-[150px]" />

      <div className="pointer-events-none absolute bottom-[-220px] left-[-180px] h-[500px] w-[500px] rounded-full bg-[#D4AF37]/5 blur-[160px]" />

      <div className="relative z-10 mx-auto max-w-6xl">
        {/* Back */}
        <Link
          to="/app/workouts"
          className="inline-flex items-center gap-2 text-sm text-[#8F8998] transition hover:text-[#D4AF37]"
        >
          <ArrowLeft size={16} />
          Back to Workout Library
        </Link>

        {/* Header */}
        <section className="mt-6 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#D4AF37]">
              GymNance Training
            </p>

            <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
              My Workouts
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#8F8998]">
              Your own workout plans. Save a plan now and start it any time.
            </p>
          </div>

          <Link
            to="/app/workouts/custom/new"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-3.5 text-sm font-bold text-[#070609] transition hover:bg-[#F3D58A]"
          >
            <Plus size={17} />
            Create Custom Workout
          </Link>
        </section>

        {error && (
          <div className="mt-5 flex flex-col gap-3 rounded-xl border border-red-500/20 bg-red-500/[0.06] px-4 py-3 text-sm text-red-300 sm:flex-row sm:items-center sm:justify-between">
            <span>{error}</span>

            <button
              type="button"
              onClick={fetchWorkouts}
              className="inline-flex items-center gap-2 text-xs font-semibold text-red-200 hover:text-white"
            >
              <RefreshCw size={14} />
              Try again
            </button>
          </div>
        )}

        {/* Content */}
        <section className="mt-7">
          {loading ? (
            <div className="rounded-3xl border border-white/[0.07] bg-white/[0.025] px-6 py-16 text-center text-sm text-[#8F8998]">
              Loading your workouts...
            </div>
          ) : workouts.length === 0 ? (
            <div className="rounded-3xl border border-white/[0.07] bg-white/[0.025] px-6 py-14 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D4AF37]/15 bg-[#D4AF37]/5">
                <Dumbbell size={24} className="text-[#D4AF37]" />
              </div>

              <h2 className="mt-5 text-xl font-black">
                No custom workouts yet
              </h2>

              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#8F8998]">
                Build a workout with the exercises you like. Set the sets and
                reps, save it, and start it when you are ready.
              </p>

              <Link
                to="/app/workouts/custom/new"
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-3 text-sm font-bold text-[#070609] transition hover:bg-[#F3D58A]"
              >
                <Plus size={16} />
                Create Custom Workout
              </Link>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {workouts.map((workout) => {
                const totalSets = workout.exercises.reduce(
                  (total, item) => total + (Number(item.sets) || 0),
                  0
                );

                return (
                  <div
                    key={workout.id}
                    className="flex flex-col rounded-3xl border border-white/[0.07] bg-white/[0.025] p-5 transition hover:border-[#D4AF37]/20 hover:bg-white/[0.04]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#D4AF37]/15 bg-[#D4AF37]/5">
                        <Dumbbell size={19} className="text-[#D4AF37]" />
                      </div>

                      <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#8F8998]">
                        Custom
                      </span>
                    </div>

                    <h2 className="mt-4 text-xl font-black tracking-tight">
                      {workout.name}
                    </h2>

                    {workout.description ? (
                      <p className="mt-2 text-sm leading-relaxed text-[#8F8998]">
                        {workout.description}
                      </p>
                    ) : (
                      <p className="mt-2 text-sm italic text-[#5E5964]">
                        No description
                      </p>
                    )}

                    {/* Exercise preview */}
                    <ul className="mt-4 space-y-1.5">
                      {workout.exercises.slice(0, 4).map((item, index) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-3 text-xs"
                        >
                          <span className="truncate text-[#8F8998]">
                            {index + 1}. {getExerciseName(item.exerciseId)}
                          </span>
                          <span className="shrink-0 font-semibold text-[#F7F3EA]">
                            {item.sets} × {item.reps}
                          </span>
                        </li>
                      ))}

                      {workout.exercises.length > 4 && (
                        <li className="text-xs text-[#5E5964]">
                          + {workout.exercises.length - 4} more
                        </li>
                      )}
                    </ul>

                    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-white/[0.06] pt-4 text-[11px] text-[#5E5964]">
                      <span>{workout.exercises.length} exercises</span>
                      <span>{totalSets} sets</span>
                      <span>
                        Saved{" "}
                        {new Date(workout.createdAt).toLocaleDateString()}
                      </span>
                    </div>

                    {/* Actions */}
                    <div className="mt-5 flex flex-1 flex-col justify-end gap-2">
                      <Link
                        to={`/app/workouts/custom/${workout.id}/session`}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-3 text-sm font-bold text-[#070609] transition hover:bg-[#F3D58A]"
                      >
                        <Play size={15} fill="currentColor" />
                        Start Workout
                      </Link>

                      <div className="grid grid-cols-2 gap-2">
                        <Link
                          to={`/app/workouts/custom/${workout.id}/edit`}
                          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-2.5 text-xs font-semibold text-[#8F8998] transition hover:text-[#F7F3EA]"
                        >
                          <Pencil size={14} />
                          Edit
                        </Link>

                        <button
                          type="button"
                          onClick={() => deleteWorkout(workout)}
                          disabled={deletingId === workout.id}
                          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-2.5 text-xs font-semibold text-[#8F8998] transition hover:border-red-500/30 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Trash2 size={14} />
                          {deletingId === workout.id
                            ? "Deleting..."
                            : "Delete"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="h-8" />
      </div>
    </div>
  );
}
