import { useState } from "react";
import { AlertTriangle, Eye, EyeOff, HeartPulse } from "lucide-react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { Button, Input } from "../components/UI";

export default function AuthPage({ mode }) {
  const isRegister = mode === "register";
  const { user, login, register, sessionNotice, clearSessionNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState([]);

  if (user) return <Navigate to={location.state?.from?.pathname || "/app"} replace />;

  function update(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    if (sessionNotice) clearSessionNotice();
  }

  function validateForm() {
    if (isRegister && form.name.trim().length < 2) {
      return "Name must be at least 2 characters.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      return "Enter a valid email address.";
    }
    if (isRegister && (form.password.length < 12 || form.password.length > 128)) {
      return "Password must be between 12 and 128 characters.";
    }
    if (!isRegister && !form.password) {
      return "Password is required.";
    }
    return "";
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    setFieldErrors([]);

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    try {
      if (isRegister) await register(form.name.trim(), form.email.trim(), form.password);
      else await login(form.email.trim(), form.password);
      navigate(location.state?.from?.pathname || "/app", { replace: true });
    } catch (requestError) {
      if (requestError.status === 503) {
        setError(
          "Authentication is not configured on the backend server (JWT_SECRET or database unavailable). Ask the administrator to verify server/.env."
        );
      } else {
        setError(requestError.message || "Authentication failed.");
        setFieldErrors(Array.isArray(requestError.errors) ? requestError.errors : []);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <aside className="auth-aside">
        <Link to="/" className="brand brand-light">
          <span className="brand-mark">
            <HeartPulse />
          </span>
          <span>HCI System</span>
        </Link>
        <div>
          <span className="eyebrow">Healthcare knowledge</span>
          <h2>Clear context for complex information.</h2>
          <p>
            Explore curated disease, symptom, and evidence relationships responsibly. All accounts start with standard
            explorer access; educational use only.
          </p>
        </div>
        <div className="auth-aside-note">
          <AlertTriangle size={16} />
          <span>Non-diagnostic platform. Seek professional care for medical decisions.</span>
        </div>
      </aside>

      <main className="auth-main">
        <form className="auth-card" onSubmit={submit} noValidate>
          <span className="eyebrow">{isRegister ? "Create account" : "Welcome back"}</span>
          <h1>{isRegister ? "Start exploring" : "Sign in"}</h1>

          {sessionNotice && !error && (
            <div className="medical-notice" role="status">
              <span>{sessionNotice}</span>
            </div>
          )}

          {error && (
            <div className="form-alert" role="alert">
              <strong>{error}</strong>
              {fieldErrors.length > 0 && (
                <ul className="error-list">
                  {fieldErrors.map((item, idx) => (
                    <li key={idx}>
                      {item.field ? `${item.field}: ` : ""}
                      {item.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {isRegister && (
            <Input
              label="Full name"
              name="name"
              value={form.name}
              onChange={update}
              autoComplete="name"
              placeholder="Dr. Alex Morgan"
              required
              minLength={2}
              maxLength={100}
            />
          )}

          <Input
            label="Email address"
            name="email"
            type="email"
            value={form.email}
            onChange={update}
            autoComplete="email"
            placeholder="alex@example.org"
            required
          />

          <label className="field">
            <span className="field-label">Password</span>
            <div className="password-field">
              <input
                className="input"
                name="password"
                type={showPassword ? "text" : "password"}
                value={form.password}
                onChange={update}
                autoComplete={isRegister ? "new-password" : "current-password"}
                placeholder={isRegister ? "Minimum 12 characters" : "Enter your password"}
                required
                minLength={isRegister ? 12 : 1}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {isRegister && <span className="field-hint">Use 12–128 characters for stronger account protection.</span>}
          </label>

          <Button type="submit" loading={loading} className="full-width">
            {isRegister ? "Create account" : "Sign in"}
          </Button>

          <p className="auth-switch">
            {isRegister ? "Already have an account?" : "New to HCI?"}{" "}
            <Link to={isRegister ? "/login" : "/register"}>{isRegister ? "Sign in" : "Create account"}</Link>
          </p>
        </form>
      </main>
    </div>
  );
}
