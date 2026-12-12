import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ToastProvider } from "./components/Toast";
import ProtectedRoute from "./components/ProtectedRoute";
import AppLayout from "./components/Layout";
import Landing from "./pages/Landing";
import AuthPage from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
const Mapping = lazy(() => import("./pages/ExternalMapping"));
const Comparison = lazy(() => import("./pages/ExternalComparison"));
const Reports = lazy(() => import("./pages/Reports"));
const Profile = lazy(() => import("./pages/Profile"));
const Admin = lazy(() => import("./pages/Admin"));
const SavedResearch = lazy(() => import("./pages/SavedResearch"));
const EvidenceExplorer = lazy(() => import("./pages/EvidenceExplorer"));

const DiseaseExplorer = lazy(() =>
  import("./pages/ExternalDiseaseExplorer").then((module) => ({ default: module.DiseaseExplorer }))
);
const DiseaseDetail = lazy(() =>
  import("./pages/ExternalDiseaseExplorer").then((module) => ({ default: module.DiseaseDetail }))
);
const SymptomExplorer = lazy(() =>
  import("./pages/ExternalPhenotypeExplorer").then((module) => ({ default: module.SymptomExplorer }))
);
const SymptomDetail = lazy(() =>
  import("./pages/ExternalPhenotypeExplorer").then((module) => ({ default: module.SymptomDetail }))
);

function PageLoader() {
  return <div className="loading-state" role="status">Loading workspace...</div>;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/register" element={<AuthPage mode="register" />} />
            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Dashboard />} />
              <Route path="map" element={<Suspense fallback={<PageLoader />}><Mapping /></Suspense>} />
              <Route path="diseases" element={<Suspense fallback={<PageLoader />}><DiseaseExplorer /></Suspense>} />
              <Route path="diseases/:identifier" element={<Suspense fallback={<PageLoader />}><DiseaseDetail /></Suspense>} />
              <Route path="symptoms" element={<Suspense fallback={<PageLoader />}><SymptomExplorer /></Suspense>} />
              <Route path="symptoms/:identifier" element={<Suspense fallback={<PageLoader />}><SymptomDetail /></Suspense>} />
              <Route path="compare" element={<Suspense fallback={<PageLoader />}><Comparison /></Suspense>} />
              <Route path="reports" element={<Suspense fallback={<PageLoader />}><Reports /></Suspense>} />
              <Route path="research" element={<Suspense fallback={<PageLoader />}><SavedResearch /></Suspense>} />
              <Route path="evidence" element={<Suspense fallback={<PageLoader />}><EvidenceExplorer /></Suspense>} />
              <Route path="profile" element={<Suspense fallback={<PageLoader />}><Profile /></Suspense>} />
            </Route>
            <Route
              path="/admin"
              element={
                <ProtectedRoute admin>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Suspense fallback={<PageLoader />}><Admin /></Suspense>} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
