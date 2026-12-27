import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Dumbbell,
  Plus,
  Save,
  Search,
  Trash2,
} from "lucide-react";

import { API_URL } from "../api";
import exercises from "../data/exercises";

const DEFAULT_SETS = 3;
const DEFAULT_REPS = 10;

export default function WorkoutBuilder() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [muscleFilter, setMuscleFilter] = useState("All");

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const muscles = useMemo(() => {
    const unique = new Set(
      exercises.map((exercise) => exercise.muscle).filter(Boolean)
    );

    return ["All", ...Array.from(unique).sort()];
  }, []);

  // Edit mode: load the saved workout from the database.
  useEffect(() => {
    if (!isEdit) return;

    let active = true;

    const loadWorkout = async () => {
      const token = localStorage.getItem("token");

      if (!token) {
        navigate("/login", { replace: true });
        return;
      }

      try {
        setLoading(true);
        setError("");

        const response = await fetch(`${API_URL}/api/workouts/custom/${id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (response.status === 401 || response.status === 403) {
          navigate("/login", { replace: true });
          return;
        }

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Failed to load workout");
        }

        if (!active) return;

        setName(data.workout.name || "");
        setDescription(data.workout.description || "");
        setItems(
          (data.workout.exercises || []).map((entry) => ({
            exerciseId: entry.exerciseId,
            sets: Number(entry.sets) || DEFAULT_SETS,
            reps: Number(entry.reps) || DEFAULT_REPS,
            weight: Number(entry.weight) ? String(Number(entry.weight)) : "",
          }))
        );
      } catch (err) {
        if (active) {
          setError(err.message || "Failed to load workout");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadWorkout();

    return () => {
      active = false;
    };
  }, [id, isEdit, navigate]);

  const filteredExercises = useMemo(() => {
    const text = search.toLowerCase().trim();

    return exercises.filter((exercise) => {
      const matchesMuscle =
        muscleFilter === "All" || exercise.muscle === muscleFilter;

      const matchesSearch =
        !text ||
        exercise.name.toLowerCase().includes(text) ||
        (exercise.muscle || "").toLowerCase().includes(text) ||
        (exercise.equipment || "").toLowerCase().includes(text);

      return matchesMuscle && matchesSearch;
    });
  }, [search, muscleFilter]);

  const isAdded = (exerciseId) =>
    items.some((item) => item.exerciseId === exerciseId);

  const addExercise = (exercise) => {
    setError("");

    setItems((previous) => {
      if (previous.some((item) => item.exerciseId === exercise.id)) {
        return previous;
      }

      return [
        ...previous,
        {
          exerciseId: exercise.id,
          sets: DEFAULT_SETS,
          reps: DEFAULT_REPS,
          weight: "",
        },
      ];
    });
  };

  const removeExercise = (exerciseId) => {
    setItems((previous) =>
      previous.filter((item) => item.exerciseId !== exerciseId)
    );
  };

  const updateItem = (exerciseId, field, value) => {
    setItems((previous) =>
      previous.map((item) =>
        item.exerciseId === exerciseId ? { ...item, [field]: value } : item
      )
    );
  };

  const moveItem = (index, direction) => {
    setItems((previous) => {
      const target = index + direction;

      if (target < 0 || target >= previous.length) return previous;

      const next = [...previous];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const totalSets = items.reduce(
    (total, item) => total + (Number(item.sets) || 0),
    0
  );

  const totalReps = items.reduce(
    (total, item) =>
      total + (Number(item.sets) || 0) * (Number(item.reps) || 0),
    0
  );

  const saveWorkout = async () => {
    if (saving) return;

    const trimmedName = name.trim();

    if (!trimmedName) {
      setError("Give your workout a name.");
      return;
    }

    if (items.length === 0) {
      setError("Add at least one exercise.");
      return;
    }

    for (const item of items) {
      const sets = Number(item.sets);
      const reps = Number(item.reps);
      const weight = item.weight === "" ? 0 : Number(item.weight);

      if (!Number.isInteger(sets) || sets < 1 || sets > 20) {
        setError("Sets must be a whole number between 1 and 20.");
        return;
      }

      if (!Number.isInteger(reps) || reps < 1 || reps > 100) {
        setError("Reps must be a whole number between 1 and 100.");
        return;
      }

      if (!Number.isFinite(weight) || weight < 0 || weight > 2000) {
        setError("Weight must be between 0 and 2000 kg.");
        return;
      }
    }

    const token = localStorage.getItem("token");

    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    setSaving(true);
    setError("");

    try {
      const response = await fetch(
        isEdit
          ? `${API_URL}/api/workouts/custom/${id}`
          : `${API_URL}/api/workouts/custom`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: trimmedName,
            description: description.trim(),
            exercises: items.map((item) => ({
              exerciseId: item.exerciseId,
              sets: Number(item.sets),
              reps: Number(item.reps),
              weight: item.weight === "" ? 0 : Number(item.weight),
            })),
          }),
        }
      );

      if (response.status === 401 || response.status === 403) {
        navigate("/login", { replace: true });
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to save workout");
      }

      navigate("/app/workouts/custom");
    } catch (err) {
      setError(err.message || "Failed to save workout. Please try again.");
      setSaving(false);
    }
  };

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-[#070609] px-4 py-6 pb-32 text-[#F7F3EA] sm:px-8 sm:py-8 lg:px-10 lg:pb-8">
      {/* Background glow */}
      <div className="pointer-events-none absolute right-[-180px] top-[-180px] h-[450px] w-[450px] rounded-full bg-purple-900/15 blur-[150px]" />

      <div className="pointer-events-none absolute bottom-[-200px] left-[-150px] h-[450px] w-[450px] rounded-full bg-[#D4AF37]/5 blur-[150px]" />

      <div className="relative z-10 mx-auto max-w-6xl">
        {/* Back */}
        <Link
          to="/app/workouts/custom"
          className="inline-flex items-center gap-2 text-sm text-[#8F8998] transition hover:text-[#D4AF37]"
        >
          <ArrowLeft size={16} />
          Back to My Workouts
        </Link>

        {/* Header */}
        <section className="mt-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#D4AF37]">
            Custom Workout Builder
          </p>

          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
            {isEdit ? "Edit your workout." : "Build your own workout."}
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#8F8998]">
            Pick exercises, set your sets and reps, and save. You can start the
            workout any time from My Workouts.
          </p>
        </section>

        {error && (
          <div className="mt-5 rounded-xl border border-red-500/20 bg-red-500/[0.06] px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="mt-8 rounded-3xl border border-white/[0.07] bg-white/[0.025] px-6 py-16 text-center text-sm text-[#8F8998]">
            Loading workout...
          </div>
        ) : (
          <div className="mt-6 grid w-full min-w-0 gap-6 lg:grid-cols-[1.05fr_0.95fr]">
            {/* Exercise picker */}
            <section className="w-full min-w-0 rounded-3xl border border-white/[0.07] bg-white/[0.025] p-4 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#D4AF37]">
                    Step 1
                  </p>
                  <h2 className="mt-1 text-xl font-black">Pick exercises</h2>
                </div>

                <span className="text-xs text-[#5E5964]">
                  {filteredExercises.length} shown
                </span>
              </div>

              {/* Search */}
              <div className="relative mt-4">
                <Search
                  size={17}
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#5E5964]"
                />

                <input
                  type="text"
                  placeholder="Search exercises, muscles, equipment..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-2xl border border-white/[0.08] bg-black/20 py-3 pl-11 pr-4 text-sm text-[#F7F3EA] outline-none transition placeholder:text-[#5E5964] focus:border-[#D4AF37]/30"
                />
              </div>

              {/* Muscle filter */}
              <div className="mt-3">
                <div className="flex flex-wrap gap-2">
                  {muscles.map((muscle) => {
                    const active = muscleFilter === muscle;

                    return (
                      <button
                        key={muscle}
                        type="button"
                        onClick={() => setMuscleFilter(muscle)}
                        className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                          active
                            ? "bg-[#D4AF37] text-[#070609]"
                            : "border border-white/[0.07] bg-white/[0.025] text-[#8F8998] hover:border-[#D4AF37]/20 hover:text-[#F7F3EA]"
                        }`}
                      >
                        {muscle}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Exercise list */}
              <div className="mt-3 max-h-[340px] space-y-2 overflow-y-auto pr-1 sm:max-h-[420px] lg:max-h-[560px]">
                {filteredExercises.length === 0 ? (
                  <p className="rounded-xl border border-white/[0.06] bg-black/20 px-4 py-8 text-center text-sm text-[#8F8998]">
                    No exercises match your search.
                  </p>
                ) : (
                  filteredExercises.map((exercise) => {
                    const added = isAdded(exercise.id);

                    return (
                      <button
                        key={exercise.id}
                        type="button"
                        onClick={() =>
                          added
                            ? removeExercise(exercise.id)
                            : addExercise(exercise)
                        }
                        className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${
                          added
                            ? "border-[#D4AF37]/25 bg-[#D4AF37]/[0.06]"
                            : "border-white/[0.06] bg-black/20 hover:border-[#D4AF37]/20 hover:bg-white/[0.03]"
                        }`}
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D4AF37]/15 bg-[#D4AF37]/5">
                          <Dumbbell size={15} className="text-[#D4AF37]" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">
                            {exercise.name}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-[#5E5964]">
                            {exercise.muscle} • {exercise.equipment} •{" "}
                            {exercise.difficulty}
                          </p>
                        </div>

                        <span
                          className={`flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[10px] font-bold ${
                            added
                              ? "bg-[#D4AF37] text-[#070609]"
                              : "border border-white/[0.08] text-[#8F8998]"
                          }`}
                        >
                          {added ? (
                            <>
                              <Check size={12} /> Added
                            </>
                          ) : (
                            <>
                              <Plus size={12} /> Add
                            </>
                          )}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </section>

            {/* Workout form */}
            <section className="w-full min-w-0 rounded-3xl border border-[#D4AF37]/15 bg-gradient-to-br from-[#D4AF37]/10 via-white/[0.025] to-purple-900/10 p-4 sm:p-6">
              <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#D4AF37]">
                Step 2
              </p>
              <h2 className="mt-1 text-xl font-black">Plan the details</h2>

              {/* Name */}
              <label className="mt-4 block text-[10px] uppercase tracking-wider text-[#5E5964]">
                Workout name
              </label>
              <input
                type="text"
                maxLength={80}
                placeholder="Example: Monday Push Day"
                value={name}
                disabled={saving}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-black/20 px-4 py-3 text-sm text-[#F7F3EA] outline-none transition placeholder:text-[#5E5964] focus:border-[#D4AF37]/30 disabled:opacity-50"
              />

              {/* Description */}
              <label className="mt-4 block text-[10px] uppercase tracking-wider text-[#5E5964]">
                Description (optional)
              </label>
              <textarea
                rows={2}
                maxLength={300}
                placeholder="Short note about this workout"
                value={description}
                disabled={saving}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1.5 w-full resize-none rounded-xl border border-white/[0.08] bg-black/20 px-4 py-3 text-sm text-[#F7F3EA] outline-none transition placeholder:text-[#5E5964] focus:border-[#D4AF37]/30 disabled:opacity-50"
              />

              {/* Selected exercises */}
              <div className="mt-5 flex items-center justify-between">
                <p className="text-[10px] uppercase tracking-wider text-[#5E5964]">
                  Your exercises ({items.length})
                </p>

                {items.length > 0 && (
                  <span className="text-[11px] text-[#8F8998]">
                    {totalSets} sets • {totalReps} reps
                  </span>
                )}
              </div>

              <div className="mt-2 space-y-3">
                {items.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/[0.1] bg-black/10 px-4 py-8 text-center">
                    <Dumbbell
                      size={24}
                      className="mx-auto text-[#5E5964]"
                    />
                    <p className="mt-3 text-sm text-[#8F8998]">
                      No exercises yet.
                    </p>
                    <p className="mt-1 text-xs text-[#5E5964]">
                      Pick exercises from the list to add them here.
                    </p>
                  </div>
                ) : (
                  items.map((item, index) => {
                    const exercise = exercises.find(
                      (entry) => entry.id === item.exerciseId
                    );

                    if (!exercise) return null;

                    return (
                      <div
                        key={item.exerciseId}
                        className="rounded-2xl border border-white/[0.06] bg-black/20 p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D4AF37]/15 bg-[#D4AF37]/5 text-xs font-black text-[#D4AF37]">
                              {index + 1}
                            </div>

                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold">
                                {exercise.name}
                              </p>
                              <p className="mt-0.5 truncate text-[10px] text-[#5E5964]">
                                {exercise.muscle} • {exercise.equipment}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveItem(index, -1)}
                              disabled={index === 0 || saving}
                              aria-label="Move exercise up"
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.025] text-[#8F8998] transition hover:text-[#D4AF37] disabled:opacity-25"
                            >
                              <ArrowUp size={14} />
                            </button>

                            <button
                              type="button"
                              onClick={() => moveItem(index, 1)}
                              disabled={index === items.length - 1 || saving}
                              aria-label="Move exercise down"
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.025] text-[#8F8998] transition hover:text-[#D4AF37] disabled:opacity-25"
                            >
                              <ArrowDown size={14} />
                            </button>

                            <button
                              type="button"
                              onClick={() => removeExercise(item.exerciseId)}
                              disabled={saving}
                              aria-label={`Remove ${exercise.name}`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.025] text-[#8F8998] transition hover:border-red-500/30 hover:text-red-400 disabled:opacity-25"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-3 gap-2">
                          <label className="block">
                            <span className="text-[9px] uppercase tracking-wider text-[#5E5964]">
                              Sets
                            </span>
                            <input
                              type="number"
                              inputMode="numeric"
                              min="1"
                              max="20"
                              step="1"
                              value={item.sets}
                              disabled={saving}
                              onChange={(e) =>
                                updateItem(
                                  item.exerciseId,
                                  "sets",
                                  e.target.value
                                )
                              }
                              className="mt-1 w-full rounded-lg border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-sm text-[#F7F3EA] outline-none focus:border-[#D4AF37]/30 disabled:opacity-50"
                            />
                          </label>

                          <label className="block">
                            <span className="text-[9px] uppercase tracking-wider text-[#5E5964]">
                              Reps
                            </span>
                            <input
                              type="number"
                              inputMode="numeric"
                              min="1"
                              max="100"
                              step="1"
                              value={item.reps}
                              disabled={saving}
                              onChange={(e) =>
                                updateItem(
                                  item.exerciseId,
                                  "reps",
                                  e.target.value
                                )
                              }
                              className="mt-1 w-full rounded-lg border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-sm text-[#F7F3EA] outline-none focus:border-[#D4AF37]/30 disabled:opacity-50"
                            />
                          </label>

                          <label className="block">
                            <span className="text-[9px] uppercase tracking-wider text-[#5E5964]">
                              Weight (kg)
                            </span>
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              max="2000"
                              step="0.5"
                              placeholder="0"
                              value={item.weight}
                              disabled={saving}
                              onChange={(e) =>
                                updateItem(
                                  item.exerciseId,
                                  "weight",
                                  e.target.value
                                )
                              }
                              className="mt-1 w-full rounded-lg border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-sm text-[#F7F3EA] outline-none placeholder:text-[#5E5964] focus:border-[#D4AF37]/30 disabled:opacity-50"
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Save (desktop) */}
              <div className="mt-6 hidden gap-3 lg:flex">
                <button
                  type="button"
                  onClick={saveWorkout}
                  disabled={saving}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-3.5 text-sm font-bold text-[#070609] transition hover:bg-[#F3D58A] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Save size={16} />
                  {saving
                    ? "Saving..."
                    : isEdit
                      ? "Save Changes"
                      : "Save Workout"}
                </button>

                <Link
                  to="/app/workouts/custom"
                  className="inline-flex items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.025] px-5 py-3.5 text-sm font-semibold text-[#8F8998] transition hover:text-[#F7F3EA]"
                >
                  Cancel
                </Link>
              </div>
            </section>
          </div>
        )}

        <div className="h-8" />
      </div>

      {/* Sticky save bar on mobile */}
      {!loading && (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-white/[0.08] bg-[#070609]/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden">
          <div className="mx-auto flex max-w-6xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold">
                {items.length} exercise{items.length === 1 ? "" : "s"}
              </p>
              <p className="truncate text-[10px] text-[#5E5964]">
                {totalSets} sets • {totalReps} reps
              </p>
            </div>

            <button
              type="button"
              onClick={saveWorkout}
              disabled={saving}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-3 text-sm font-bold text-[#070609] transition hover:bg-[#F3D58A] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save size={15} />
              {saving
                ? "Saving..."
                : isEdit
                  ? "Save Changes"
                  : "Save Workout"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
