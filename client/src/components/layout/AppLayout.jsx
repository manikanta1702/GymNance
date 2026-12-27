import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import AIChatWidget from "../AIChatWidget";
import BackButton from "../BackButton";
import { API_URL } from "../../api";
import {
  LayoutDashboard,
  Dumbbell,
  ClipboardList,
  NotebookPen,
  Apple,
  History,
  TrendingUp,
  Bot,
  Settings,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

export default function AppLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  let user = null;

  try {
    user = JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    // Keep user as null when the saved value is not valid JSON.
  }

  const hasToken = Boolean(localStorage.getItem("token"));

  // Redirect to login when there is no auth token.
  useEffect(() => {
    if (!hasToken) {
      navigate("/login", { replace: true });
    }
  }, [hasToken, navigate]);

  // Close the mobile menu after the page changes.
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Check the saved token on each page. If it is old or ended, sign out.
  useEffect(() => {
    if (!hasToken) return;

    let active = true;

    fetch(`${API_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
    })
      .then((response) => {
        if (!active) return;

        if (response.status === 401 || response.status === 403) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          navigate("/login", { replace: true });
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [location.pathname, hasToken, navigate]);

  if (!hasToken) {
    return null;
  }

  const navigation = [
    {
      name: "Dashboard",
      path: "/app/dashboard",
      icon: LayoutDashboard,
    },
    {
      name: "Exercises",
      path: "/app/exercises",
      icon: Dumbbell,
    },
    {
      name: "Workouts",
      path: "/app/workouts",
      icon: ClipboardList,
    },
    {
      name: "My Workouts",
      path: "/app/workouts/custom",
      icon: NotebookPen,
    },
    {
      name: "Nutrition",
      path: "/app/nutrition",
      icon: Apple,
    },
    {
      name: "History",
      path: "/app/history",
      icon: History,
    },
    {
      name: "Progress",
      path: "/app/progress",
      icon: TrendingUp,
    },
    {
      name: "AI Coach",
      path: "/app/ai-coach",
      icon: Bot,
    },
  ];

  // Pages that do not have their own back link get one here.
  const backTargets = {
    "/app/dashboard": "/",
    "/app/exercises": "/app/dashboard",
    "/app/workouts": "/app/dashboard",
    "/app/workouts/custom": "/app/workouts",
    "/app/nutrition": "/app/dashboard",
    "/app/history": "/app/dashboard",
    "/app/progress": "/app/dashboard",
    "/app/ai-coach": "/app/dashboard",
    "/app/settings": "/app/dashboard",
  };

  const cleanPath = location.pathname.replace(/\/+$/, "") || "/app/dashboard";
  const backTo = backTargets[cleanPath];

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    navigate("/login");
  };

  return (
    <div className="min-h-dvh bg-[#070609] text-[#F7F3EA]">

      {/* Mobile Header */}
      <header className="lg:hidden fixed top-0 left-0 right-0 z-50 border-b border-white/[0.08] bg-[#070609]/90 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="h-16 px-4 sm:px-5 flex items-center justify-between">

          <NavLink
            to="/app/dashboard"
            className="text-xl font-black tracking-tight"
          >
            <span className="text-[#F7F3EA]">Gym</span>
            <span className="text-[#D4AF37]">Nance</span>
          </NavLink>

          <button
            onClick={() =>
              setMobileMenuOpen(!mobileMenuOpen)
            }
            className="w-10 h-10 rounded-xl border border-white/[0.08] bg-white/[0.03] flex items-center justify-center"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? (
              <X size={20} />
            ) : (
              <Menu size={20} />
            )}
          </button>

        </div>
      </header>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex fixed left-0 top-0 bottom-0 z-40 w-64 border-r border-white/[0.08] bg-[#09080C] flex-col">

        {/* Logo */}
        <div className="px-7 py-7 border-b border-white/[0.06]">

          <NavLink
            to="/app/dashboard"
            className="text-2xl font-black tracking-tight"
          >
            <span className="text-[#F7F3EA]">Gym</span>
            <span className="text-[#D4AF37]">Nance</span>
          </NavLink>

          <p className="mt-2 text-[10px] tracking-[0.25em] text-[#5E5964]">
            TRAIN SMARTER
          </p>

        </div>

        {/* Navigation */}
        <nav className="flex-1 px-4 py-6 space-y-2">

          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `group flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-300 ${
                    isActive
                      ? "bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20"
                      : "text-[#8F8998] hover:text-[#F7F3EA] hover:bg-white/[0.04]"
                  }`
                }
              >
                <Icon size={18} />
                <span>{item.name}</span>
              </NavLink>
            );
          })}

        </nav>

        {/* Bottom Section */}
        <div className="p-4 border-t border-white/[0.06]">

          {/* User */}
          <div className="flex items-center gap-3 px-3 py-3 mb-2">

            <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/20 flex items-center justify-center">
              <span className="text-sm font-bold text-[#D4AF37]">
                {(user?.full_name || user?.fullName)
                  ?.charAt(0)
                  ?.toUpperCase() || "U"}
              </span>
            </div>

            <div className="min-w-0">

              <p className="text-sm font-semibold truncate">
                {user?.full_name || user?.fullName || "User"}
              </p>

              <p className="text-[11px] text-[#5E5964] truncate">
                {user?.email || ""}
              </p>

            </div>

          </div>

          {/* Settings */}
          <NavLink
            to="/app/settings"
            className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-[#8F8998] hover:text-[#F7F3EA] hover:bg-white/[0.04] transition-all"
          >
            <Settings size={18} />
            Settings
          </NavLink>

          {/* Logout */}
          <button
            onClick={handleLogout}
            className="w-full mt-1 flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-[#8F8998] hover:text-red-400 hover:bg-red-500/[0.05] transition-all"
          >
            <LogOut size={18} />
            Logout
          </button>

        </div>
      </aside>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-40 overflow-y-auto bg-[#070609] pt-[calc(5rem+env(safe-area-inset-top))] pb-[env(safe-area-inset-bottom)]">

          <nav className="px-4 sm:px-6 py-6 space-y-2">

            {navigation.map((item) => {
              const Icon = item.icon;

              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() =>
                    setMobileMenuOpen(false)
                  }
                  className={({ isActive }) =>
                    `flex items-center gap-4 px-4 py-4 rounded-xl text-base font-medium ${
                      isActive
                        ? "bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20"
                        : "text-[#8F8998] hover:text-[#F7F3EA] hover:bg-white/[0.04]"
                    }`
                  }
                >
                  <Icon size={20} />
                  {item.name}
                </NavLink>
              );
            })}

            <div className="pt-5 mt-5 border-t border-white/[0.08]">

              <NavLink
                to="/app/settings"
                onClick={() =>
                  setMobileMenuOpen(false)
                }
                className="flex items-center gap-4 px-4 py-4 rounded-xl text-[#8F8998]"
              >
                <Settings size={20} />
                Settings
              </NavLink>

              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-4 px-4 py-4 rounded-xl text-[#8F8998] text-left"
              >
                <LogOut size={20} />
                Logout
              </button>

            </div>

          </nav>

        </div>
      )}

      {/* Main Content */}
      <main className="min-h-dvh lg:ml-64 pt-[calc(4rem+env(safe-area-inset-top))] lg:pt-0">
        {backTo && (
          <div className="mx-auto w-full max-w-7xl px-4 pt-5 sm:px-8 lg:px-10">
            <BackButton to={backTo} />
          </div>
        )}
        <Outlet />
      </main>
      <AIChatWidget />

    </div>
  );
}