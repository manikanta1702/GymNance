import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  User,
  Mail,
  Calendar,
  Target,
  Save,
  LogOut,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { API_URL } from "../api";

const emptyGoals = {
  calorie_goal: 2500,
  protein_goal: 150,
  carbs_goal: 280,
  fats_goal: 70,
  water_goal: 8,
};

export default function Settings() {
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [goals, setGoals] = useState(emptyGoals);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const token = localStorage.getItem("token");

        if (!token) {
          navigate("/login", { replace: true });
          return;
        }

        const headers = { Authorization: `Bearer ${token}` };

        const [meRes, nutritionRes] = await Promise.all([
          fetch(`${API_URL}/api/auth/me`, { headers }),
          fetch(`${API_URL}/api/nutrition/today`, { headers }),
        ]);

        if (meRes.status === 401 || meRes.status === 403) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          navigate("/login", { replace: true });
          return;
        }

        const meData = await meRes.json();
        if (!meRes.ok) {
          throw new Error(meData.message || "Failed to load profile.");
        }
        setProfile(meData.user);

        if (nutritionRes.ok) {
          const nutritionData = await nutritionRes.json();
          if (nutritionData.goals) {
            setGoals({
              calorie_goal: Number(nutritionData.goals.calorie_goal || 2500),
              protein_goal: Number(nutritionData.goals.protein_goal || 150),
              carbs_goal: Number(nutritionData.goals.carbs_goal || 280),
              fats_goal: Number(nutritionData.goals.fats_goal || 70),
              water_goal: Number(nutritionData.goals.water_goal || 8),
            });
          }
        }
      } catch (err) {
        setError(err.message || "Failed to load settings.");
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [navigate]);

  const handleGoalChange = (event) => {
    const { name, value } = event.target;
    setGoals((current) => ({ ...current, [name]: value }));
  };

  const handleSaveGoals = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const token = localStorage.getItem("token");
      if (!token) {
        navigate("/login", { replace: true });
        return;
      }

      const response = await fetch(`${API_URL}/api/nutrition/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          calorie_goal: Number(goals.calorie_goal),
          protein_goal: Number(goals.protein_goal),
          carbs_goal: Number(goals.carbs_goal),
          fats_goal: Number(goals.fats_goal),
          water_goal: Number(goals.water_goal),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Failed to save nutrition goals.");
      }

      setMessage("Nutrition goals saved.");
    } catch (err) {
      setError(err.message || "Failed to save nutrition goals.");
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  };

  const joinedDate = profile?.createdAt
    ? new Date(profile.createdAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "—";

  return (
    <div className="mx-auto max-w-4xl px-5 py-8 sm:px-8">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#D4AF37]">
          GymNance
        </p>
        <h1 className="mt-2 text-3xl font-black">Settings</h1>
        <p className="mt-2 text-sm text-[#8F8998]">
          Manage your account and daily nutrition targets.
        </p>
      </div>

      {loading ? (
        <p className="mt-10 text-sm text-[#8F8998]">Loading settings...</p>
      ) : (
        <div className="mt-8 space-y-6">
          {error && (
            <div className="flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
              <AlertCircle size={16} />
              {error}
            </div>
          )}

          {message && (
            <div className="flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
              <CheckCircle2 size={16} />
              {message}
            </div>
          )}

          {/* Account */}
          <section className="rounded-3xl border border-white/[0.08] bg-white/[0.025] p-6">
            <h2 className="text-lg font-bold">Account</h2>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-3 rounded-2xl border border-white/[0.06] bg-black/20 p-4">
                <User size={18} className="mt-0.5 text-[#D4AF37]" />
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5E5964]">
                    Full name
                  </p>
                  <p className="mt-1 truncate text-sm font-semibold">
                    {profile?.fullName || "—"}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl border border-white/[0.06] bg-black/20 p-4">
                <Mail size={18} className="mt-0.5 text-[#D4AF37]" />
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5E5964]">
                    Email
                  </p>
                  <p className="mt-1 truncate text-sm font-semibold">
                    {profile?.email || "—"}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl border border-white/[0.06] bg-black/20 p-4">
                <Calendar size={18} className="mt-0.5 text-[#D4AF37]" />
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5E5964]">
                    Member since
                  </p>
                  <p className="mt-1 text-sm font-semibold">{joinedDate}</p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="mt-5 inline-flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-400 transition hover:bg-red-500/15"
            >
              <LogOut size={16} />
              Log out
            </button>
          </section>

          {/* Nutrition goals */}
          <section className="rounded-3xl border border-white/[0.08] bg-white/[0.025] p-6">
            <div className="flex items-center gap-3">
              <Target size={18} className="text-[#D4AF37]" />
              <h2 className="text-lg font-bold">Daily nutrition goals</h2>
            </div>

            <form onSubmit={handleSaveGoals} className="mt-5">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <GoalField
                  label="Calories"
                  name="calorie_goal"
                  value={goals.calorie_goal}
                  unit="kcal"
                  onChange={handleGoalChange}
                />
                <GoalField
                  label="Protein"
                  name="protein_goal"
                  value={goals.protein_goal}
                  unit="g"
                  onChange={handleGoalChange}
                />
                <GoalField
                  label="Carbs"
                  name="carbs_goal"
                  value={goals.carbs_goal}
                  unit="g"
                  onChange={handleGoalChange}
                />
                <GoalField
                  label="Fats"
                  name="fats_goal"
                  value={goals.fats_goal}
                  unit="g"
                  onChange={handleGoalChange}
                />
                <GoalField
                  label="Water"
                  name="water_goal"
                  value={goals.water_goal}
                  unit="glasses"
                  onChange={handleGoalChange}
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-3 text-sm font-bold text-[#070609] transition hover:bg-[#F3D58A] disabled:opacity-50"
              >
                <Save size={16} />
                {saving ? "Saving..." : "Save goals"}
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

function GoalField({ label, name, value, unit, onChange }) {
  return (
    <div>
      <label className="mb-2 block text-[10px] font-semibold uppercase tracking-wider text-[#5E5964]">
        {label}
      </label>
      <div className="relative">
        <input
          type="number"
          min="1"
          step="1"
          required
          name={name}
          value={value}
          onChange={onChange}
          className="w-full rounded-xl border border-white/[0.1] bg-black/30 px-4 py-3 pr-16 text-sm text-[#F7F3EA] outline-none transition focus:border-[#D4AF37]/50"
        />
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-[#5E5964]">
          {unit}
        </span>
      </div>
    </div>
  );
}
