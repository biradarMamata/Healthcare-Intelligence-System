import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, RefreshCcw, ShieldCheck, UserCircle } from "lucide-react";
import { useAuth } from "../context/useAuth";
import { apiRequest } from "../api/client";
import { Button, Card, ErrorState, Loading } from "../components/UI";

export default function Profile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(user);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await apiRequest("/auth/me");
      setProfile(payload.data.user);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest("/auth/me")
      .then((payload) => {
        if (active) {
          setProfile(payload.data.user);
          setError(null);
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    await logout();
    navigate("/login");
  }

  const activeUser = profile || user;

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Account</span>
          <h1>Profile &amp; session</h1>
          <p>Authenticated account details verified directly from the backend API.</p>
        </div>
        <Button variant="secondary" onClick={loadProfile} loading={loading}>
          <RefreshCcw size={16} /> Refresh
        </Button>
      </div>

      {error && <ErrorState error={error} onRetry={loadProfile} />}

      {loading && !activeUser ? (
        <Loading label="Loading account profile..." />
      ) : (
        <>
          <Card className="profile-card">
            <div className="profile-avatar">
              <UserCircle size={34} />
            </div>
            <div>
              <h2>{activeUser?.name}</h2>
              <p>{activeUser?.email}</p>
              <span className={`badge badge-${activeUser?.role === "admin" ? "published" : "associated"}`}>
                {activeUser?.role === "admin" ? (
                  <>
                    <ShieldCheck size={13} /> Administrator
                  </>
                ) : (
                  "Standard user"
                )}
              </span>
            </div>
          </Card>

          <Card>
            <h2>Session details</h2>
            <dl className="profile-details">
              <div>
                <dt>Account ID</dt>
                <dd>{activeUser?.id || "—"}</dd>
              </div>
              <div>
                <dt>Account role</dt>
                <dd>{activeUser?.role || "user"}</dd>
              </div>
              <div>
                <dt>Authentication scheme</dt>
                <dd>HS256 Bearer JWT</dd>
              </div>
              <div>
                <dt>Logout revocation</dt>
                <dd>Current token SHA-256 hash revoked server-side in MongoDB</dd>
              </div>
            </dl>
            <Button variant="danger" loading={loggingOut} onClick={handleLogout}>
              <LogOut size={16} /> Sign out &amp; revoke token
            </Button>
          </Card>
        </>
      )}
    </div>
  );
}
