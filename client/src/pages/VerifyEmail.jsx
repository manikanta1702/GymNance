import { useState } from "react";
import { ArrowRight, CheckCircle2, MailCheck } from "lucide-react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import BackButton from "../components/BackButton";
import { API_URL } from "../api";

const inputClass =
  "w-full h-12 px-4 rounded-xl border border-white/[0.1] bg-black/30 text-[#F7F3EA] placeholder:text-[#5E5964] outline-none transition-all duration-300 focus:border-[#D4AF37]/60 focus:ring-2 focus:ring-[#D4AF37]/10";

const codeClass =
  "w-full h-14 px-4 rounded-xl border border-white/[0.1] bg-black/30 text-[#F7F3EA] text-center text-2xl font-bold tracking-[0.5em] placeholder:text-[#5E5964] placeholder:tracking-normal placeholder:text-base placeholder:font-normal outline-none transition-all duration-300 focus:border-[#D4AF37]/60 focus:ring-2 focus:ring-[#D4AF37]/10";

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const location = useLocation();

  const [email, setEmail] = useState(
    params.get("email") || location.state?.email || ""
  );
  const [code, setCode] = useState("");
  const [status, setStatus] = useState("pending");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  async function handleVerify(e) {
    e.preventDefault();
    setError("");
    setInfo("");

    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }

    if (!/^\d{6}$/.test(code.trim())) {
      setError("Enter the 6-digit code from your email.");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(`${API_URL}/api/auth/verify-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), code: code.trim() }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.message || "Verification failed.");
        return;
      }

      setStatus("done");
    } catch {
      setError("Unable to connect to the server. Try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    setError("");
    setInfo("");

    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }

    try {
      setResending(true);

      const response = await fetch(`${API_URL}/api/auth/resend-verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.message || "Could not send the email. Try again.");
        return;
      }

      setCode("");
      setInfo(data.message || "A new code is on the way.");
    } catch {
      setError("Unable to connect to the server. Try again.");
    } finally {
      setResending(false);
    }
  }

  return (
    <main className="min-h-dvh bg-[#070609] text-[#F7F3EA] relative overflow-hidden">
      <div className="absolute top-[-180px] right-[-120px] w-[500px] h-[500px] rounded-full bg-purple-900/20 blur-[150px] pointer-events-none" />
      <div className="absolute bottom-[-180px] left-[-120px] w-[450px] h-[450px] rounded-full bg-[#D4AF37]/5 blur-[140px] pointer-events-none" />

      <header className="absolute top-0 left-0 right-0 z-20">
        <div className="max-w-7xl mx-auto px-6 py-6 flex items-center justify-between gap-4">
          <Link to="/" className="text-2xl sm:text-3xl font-black tracking-tight">
            <span className="text-[#F7F3EA]">Gym</span>
            <span className="text-[#D4AF37]">Nance</span>
          </Link>
          <BackButton to="/login" />
        </div>
      </header>

      <section className="relative z-10 min-h-dvh flex items-center justify-center px-5 py-28">
        <div className="w-full max-w-md">
          <div className="flex justify-center mb-7">
            <div className="w-14 h-14 rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/5 flex items-center justify-center shadow-[0_0_40px_rgba(212,175,55,0.08)]">
              <MailCheck size={25} className="text-[#D4AF37]" />
            </div>
          </div>

          <div className="rounded-3xl border border-white/[0.08] bg-white/[0.025] backdrop-blur-xl p-6 sm:p-8 shadow-[0_20px_80px_rgba(0,0,0,0.45)]">
            {status === "done" ? (
              <div className="text-center">
                <CheckCircle2 size={40} className="mx-auto text-emerald-300" />

                <h1 className="mt-4 text-2xl sm:text-3xl font-black tracking-tight">
                  Email verified.
                </h1>

                <p className="mt-4 text-sm text-[#8F8998]">
                  Your account is ready. Sign in with your email and
                  password to start training.
                </p>

                <Link
                  to="/login"
                  className="mt-7 group w-full h-12 rounded-xl bg-[#D4AF37] text-[#070609] font-bold flex items-center justify-center gap-2 transition-all duration-300 hover:bg-[#F3D58A] active:scale-[0.98]"
                >
                  Go to sign in
                  <ArrowRight
                    size={18}
                    className="transition-transform duration-300 group-hover:translate-x-1"
                  />
                </Link>
              </div>
            ) : (
              <>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-center">
                  Check your email.
                </h1>

                <p className="mt-4 text-sm text-[#8F8998] leading-relaxed text-center">
                  We sent a 6-digit code to{" "}
                  {email ? (
                    <span className="text-[#F7F3EA] font-semibold">{email}</span>
                  ) : (
                    "your email address"
                  )}
                  . Enter it below to turn on your account.
                </p>

                {error && (
                  <div className="mt-5 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                    {error}
                  </div>
                )}

                {info && (
                  <div className="mt-5 rounded-xl border border-green-500/20 bg-green-500/10 px-4 py-3 text-sm text-green-400">
                    {info}
                  </div>
                )}

                <form className="mt-6 space-y-5" onSubmit={handleVerify}>
                  <div>
                    <label
                      htmlFor="verifyEmail"
                      className="block text-sm font-medium text-[#C5C0CA] mb-2"
                    >
                      Email address
                    </label>

                    <input
                      id="verifyEmail"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="verifyCode"
                      className="block text-sm font-medium text-[#C5C0CA] mb-2"
                    >
                      6-digit code
                    </label>

                    <input
                      id="verifyCode"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="Enter code"
                      value={code}
                      onChange={(e) =>
                        setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      className={codeClass}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="group w-full h-12 rounded-xl bg-[#D4AF37] text-[#070609] font-bold flex items-center justify-center gap-2 transition-all duration-300 hover:bg-[#F3D58A] active:scale-[0.98] disabled:opacity-60"
                  >
                    {loading ? "Checking..." : "Verify email"}
                    {!loading && (
                      <ArrowRight
                        size={18}
                        className="transition-transform duration-300 group-hover:translate-x-1"
                      />
                    )}
                  </button>
                </form>

                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resending}
                  className="mt-4 w-full h-12 rounded-xl border border-[#D4AF37]/40 text-[#F3D58A] font-semibold transition-all duration-300 hover:bg-[#D4AF37]/10 active:scale-[0.98] disabled:opacity-60"
                >
                  {resending ? "Sending..." : "Send a new code"}
                </button>
              </>
            )}

            <p className="mt-7 text-center text-sm text-[#8F8998]">
              Already verified?{" "}
              <Link
                to="/login"
                className="text-[#D4AF37] font-semibold hover:text-[#F3D58A] transition-colors"
              >
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
