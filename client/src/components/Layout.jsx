import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Activity,
  Bookmark,
  BookOpen,
  ClipboardCheck,
  FileText,
  Gauge,
  HeartPulse,
  LogOut,
  Menu,
  RefreshCcw,
  Search,
  ShieldCheck,
  Stethoscope,
  UserCircle,
  X,
} from "lucide-react";
import { useAuth } from "../context/useAuth";
import { apiRequest } from "../api/client";
import { Button } from "./UI";

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [health, setHealth] = useState({ status: "checking", database: "checking" });

  const checkHealth = useCallback(async () => {
    setHealth((prev) => ({ ...prev, status: "checking" }));
    try {
      const payload = await apiRequest("/health", { auth: false, timeout: 6000 });
      setHealth({
        status: payload.data?.status === "ok" ? "connected" : "degraded",
        database: payload.data?.database || "connected",
      });
    } catch {
      setHealth({ status: "disconnected", database: "disconnected" });
    }
  }, []);

  useEffect(() => {
    let active = true;
    const poll = () => {
      apiRequest("/health", { auth: false, timeout: 6000 })
        .then((payload) => {
          if (active) {
            setHealth({
              status: payload.data?.status === "ok" ? "connected" : "degraded",
              database: payload.data?.database || "connected",
            });
          }
        })
        .catch(() => {
          if (active) setHealth({ status: "disconnected", database: "disconnected" });
        });
    };
    poll();
    const interval = window.setInterval(poll, 60000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  const nav = [
    ["/app", Gauge, "Dashboard"],
    ["/app/map", Search, "Symptom mapping"],
    ["/app/diseases", Stethoscope, "Diseases"],
    ["/app/symptoms", Activity, "Phenotypes"],
    ["/app/compare", ClipboardCheck, "Compare"],
    ["/app/evidence", BookOpen, "Evidence"],
    ["/app/reports", FileText, "Saved reports"],
    ["/app/research", Bookmark, "Saved research"],
  ];

  const healthLabel =
    health.status === "connected"
      ? "API & DB connected"
      : health.status === "degraded"
        ? "API up · DB degraded"
        : health.status === "checking"
          ? "Checking status..."
          : "API disconnected";

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <aside className={`sidebar ${open ? "sidebar-open" : ""}`} aria-label="Primary navigation">
        <NavLink to="/app" className="brand brand-app" onClick={() => setOpen(false)}>
          <span className="brand-mark">
            <HeartPulse size={21} />
          </span>
          <span>HCI System</span>
        </NavLink>
        <nav className="side-nav">
          {nav.map(([to, Icon, label]) => (
            <NavLink key={to} to={to} end={to === "/app"} onClick={() => setOpen(false)}>
              <Icon size={18} /> {label}
            </NavLink>
          ))}
          {user?.role === "admin" && (
            <NavLink to="/admin" onClick={() => setOpen(false)}>
              <ShieldCheck size={18} /> Admin curation
            </NavLink>
          )}
        </nav>
        <div className="sidebar-footer">
          <div className={`health-pill health-${health.status}`}>
            <span className="health-dot" />
            <small>{healthLabel}</small>
            <button
              type="button"
              className="health-refresh"
              aria-label="Refresh connection status"
              onClick={checkHealth}
            >
              <RefreshCcw size={12} />
            </button>
          </div>
          <NavLink to="/app/profile" className="profile-link" onClick={() => setOpen(false)}>
            <UserCircle size={19} />
            <span>
              <strong>{user?.name}</strong>
              <small>{user?.email}</small>
            </span>
          </NavLink>
          <Button variant="ghost" className="logout-button" onClick={handleLogout}>
            <LogOut size={17} /> Logout
          </Button>
        </div>
      </aside>
      {open && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setOpen(false)} />}
      <main className="app-main" id="main-content">
        <header className="mobile-header">
          <button
            className="icon-button"
            aria-label="Toggle navigation"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
          <span className="brand-mobile">Healthcare Intelligence</span>
        </header>
        {health.status === "disconnected" && (
          <div className="connection-banner" role="alert">
            <span>Unable to reach the Healthcare Intelligence API. Data requests may fail until the server is running.</span>
            <Button variant="secondary" size="sm" onClick={checkHealth}>
              Retry
            </Button>
          </div>
        )}
        <div className="page-container">
          <Outlet context={{ health, refreshHealth: checkHealth }} />
        </div>
      </main>
    </div>
  );
}
