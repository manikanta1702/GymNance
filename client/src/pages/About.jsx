import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

export default function About() {
  return (
    <div className="min-h-dvh bg-[#070609] text-[#F7F3EA] flex flex-col items-center justify-center gap-6 px-5">
      <h1 className="text-4xl font-bold text-[#D4AF37]">
        About GymNance
      </h1>

      <Link
        to="/"
        className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-2.5 text-sm text-[#8F8998] transition hover:text-[#D4AF37]"
      >
        <ArrowLeft size={16} />
        Back to Home
      </Link>
    </div>
  );
}
