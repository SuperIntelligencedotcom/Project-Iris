import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import './i18n';
import { AuthProvider, useAuth } from './context/AuthContext';

// Auth
import LanguageSelect from './pages/LanguageSelect';
import Login from './pages/Login';
import ConsentScreen from './pages/ConsentScreen';

// Patient
import PatientDashboard from './pages/patient/Dashboard';
import PatientProfile from './pages/patient/Profile';
import BookConsultation from './pages/patient/BookConsultation';
import MedicalRecords from './pages/patient/MedicalRecords';
import Payments from './pages/patient/Payments';

// Doctor
import DoctorDashboard from './pages/doctor/Dashboard';
import DoctorProfile from './pages/doctor/DoctorProfile';
import Availability from './pages/doctor/Availability';

// Example / demo
import DemoCall from './pages/demo/DemoCall';

// Shared
import ConsultRoom from './pages/ConsultRoom';
import Appointments from './pages/Appointments';
import Prescriptions from './pages/Prescriptions';
import AdminPanel from './pages/AdminPanel';

// ─── Route guards ─────────────────────────────────────────────────────────────

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  if (!user) return <Navigate to="/login" replace />;
  // Consent required for non-admin users who haven't agreed yet
  if (user.role !== 'admin' && !user.consentGiven) {
    return <Navigate to="/consent" replace />;
  }
  return children;
}

// Redirect already-logged-in users away from login
function PublicRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  if (user) return <Navigate to="/dashboard" replace />;
  return children;
}

// Render the right dashboard based on role
function DashboardRoute() {
  const { user } = useAuth();
  const isDoctor = ['doctor', 'nurse', 'health_worker'].includes(user?.role);
  if (user?.role === 'admin') return <AdminPanel />;
  if (isDoctor) return <DoctorDashboard />;
  return <PatientDashboard />;
}

function ProfileRoute() {
  const { user } = useAuth();
  const isDoctor = ['doctor', 'nurse', 'health_worker'].includes(user?.role);
  return isDoctor ? <DoctorProfile /> : <PatientProfile />;
}

// ─── App shell ────────────────────────────────────────────────────────────────

function AppRoutes() {
  const { user } = useAuth();
  // Language picker: show only if no language stored AND user is not logged in
  // (logged-in users can change language from settings — don't block their navigation)
  // The language picker used to block the very first screen, which meant
  // three screens stood between opening the app and seeing anything. English
  // is now the default and the language is changed from the sign-in screen,
  // so arriving somewhere useful never depends on a choice made up front.
  const [showLangPicker, setShowLangPicker] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem('tele_lang')) localStorage.setItem('tele_lang', 'en');
    const openPicker = () => setShowLangPicker(true);
    window.addEventListener('open-language-picker', openPicker);
    return () => window.removeEventListener('open-language-picker', openPicker);
  }, []);

  if (showLangPicker) {
    return (
      <LanguageSelect
        onSelect={() => setShowLangPicker(false)}
        onBack={() => setShowLangPicker(false)}
      />
    );
  }

  return (
    <Routes>
      {/* Public */}
      <Route path="/login"   element={<PublicRoute><Login /></PublicRoute>} />
      <Route path="/consent" element={<ConsentScreen />} />

      {/* Example calls — open to anyone, so the app can be demonstrated
          without an account or a second device */}
      <Route path="/demo"       element={<DemoCall />} />
      <Route path="/demo/:mode" element={<DemoCall />} />

      {/* Protected */}
      <Route path="/dashboard"    element={<ProtectedRoute><DashboardRoute /></ProtectedRoute>} />
      <Route path="/profile"      element={<ProtectedRoute><ProfileRoute /></ProtectedRoute>} />
      <Route path="/book"         element={<ProtectedRoute><BookConsultation /></ProtectedRoute>} />
      <Route path="/appointments" element={<ProtectedRoute><Appointments /></ProtectedRoute>} />
      <Route path="/records"      element={<ProtectedRoute><MedicalRecords /></ProtectedRoute>} />
      <Route path="/prescriptions"element={<ProtectedRoute><Prescriptions /></ProtectedRoute>} />
      <Route path="/payments"     element={<ProtectedRoute><Payments /></ProtectedRoute>} />
      <Route path="/availability" element={<ProtectedRoute><Availability /></ProtectedRoute>} />
      <Route path="/patients"     element={<ProtectedRoute><Appointments /></ProtectedRoute>} />
      <Route path="/admin"        element={<ProtectedRoute><AdminPanel /></ProtectedRoute>} />
      <Route path="/consult/:id"  element={<ProtectedRoute><ConsultRoom /></ProtectedRoute>} />

      {/* Fallback */}
      <Route path="*" element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />
    </Routes>
  );
}

function Splash() {
  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(145deg, #000 0%, #1a1a1a 35%, #5c5c5c 72%, #b4b4b4 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ width: 44, height: 44, border: '3px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}
