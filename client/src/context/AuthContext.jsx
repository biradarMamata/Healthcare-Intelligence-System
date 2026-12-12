import { useCallback, useEffect, useMemo, useState } from "react";
import { TOKEN_KEY, apiRequest, setUnauthorizedHandler } from "../api/client";
import { AuthContext } from "./authContextValue";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [loading, setLoading] = useState(Boolean(token));
  const [sessionNotice, setSessionNotice] = useState("");

  const handleUnauthorized = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setSessionNotice("Your session expired or was signed out. Please sign in again.");
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(handleUnauthorized);
    return () => setUnauthorizedHandler(null);
  }, [handleUnauthorized]);

  useEffect(() => {
    let active = true;
    if (!token) {
      return () => {
        active = false;
      };
    }
    apiRequest("/auth/me")
      .then((payload) => {
        if (active) setUser(payload.data.user);
      })
      .catch(() => {
        if (!active) return;
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const login = useCallback(async (email, password) => {
    const payload = await apiRequest("/auth/login", { method: "POST", body: { email, password }, auth: false });
    localStorage.setItem(TOKEN_KEY, payload.data.token);
    setSessionNotice("");
    setToken(payload.data.token);
    setUser(payload.data.user);
    return payload.data.user;
  }, []);

  const register = useCallback(async (name, email, password) => {
    const payload = await apiRequest("/auth/register", { method: "POST", body: { name, email, password }, auth: false });
    localStorage.setItem(TOKEN_KEY, payload.data.token);
    setSessionNotice("");
    setToken(payload.data.token);
    setUser(payload.data.user);
    return payload.data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch {
      // Clear local credentials even if server is unreachable or token already expired
    } finally {
      localStorage.removeItem(TOKEN_KEY);
      setSessionNotice("");
      setToken(null);
      setUser(null);
    }
  }, []);

  const clearSessionNotice = useCallback(() => setSessionNotice(""), []);

  const value = useMemo(
    () => ({ user, token, loading, sessionNotice, clearSessionNotice, login, register, logout }),
    [user, token, loading, sessionNotice, clearSessionNotice, login, register, logout]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
