import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

// Small back link used at the top of pages.
export default function BackButton({ to = "/app/dashboard", label = "Back", className = "" }) {
  return (
    <Link
      to={to}
      aria-label="Go back"
      className={`inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.025] px-3.5 py-2 text-xs font-semibold text-[#8F8998] transition hover:border-[#D4AF37]/25 hover:text-[#D4AF37] ${className}`}
    >
      <ArrowLeft size={15} />
      {label}
    </Link>
  );
}
