import React, { useState } from 'react';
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

// Shared
import ConsultRoom from './pages/ConsultRoom';
import Appointments from './pages/Appointments';
import Prescriptions from './pages/Prescriptions';
import AdminPanel from './pages/AdminPanel';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.consentGiven && user.role !== 'admin') return <Navigate to="/consent" replace />;
  return children;
}

function DashboardRoute() {
  const { user } = useAuth();
  const isDoctor = ['doctor','nurse','health_worker'].includes(user?.role);
  if (isDoctor) return <DoctorDashboard />;
  if (user?.role === 'admin') return <AdminPanel />;
  return <PatientDashboard />;
}

function ProfileRoute() {
  const { user } = useAuth();
  const isDoctor = ['doctor','nurse','health_worker'].includes(user?.role);
  return isDoctor ? <DoctorProfile /> : <PatientProfile />;
}

function AppRoutes() {
  const { user } = useAuth();
  const [showLangPicker, setShowLangPicker] = useState(!localStorage.getItem('tele_lang'));

  if (showLangPicker) {
    return (
      <LanguageSelect
        onSelect={() => setShowLangPicker(false)}
        onBack={localStorage.getItem('tele_lang') ? () => setShowLangPicker(false) : undefined}
      />
    );
  }

  return (
    <Routes>
      <Route path="/login"       element={user ? <Navigate to="/dashboard" /> : <Login />} />
      <Route path="/consent"     element={<ConsentScreen />} />
      <Route path="/dashboard"   element={<ProtectedRoute><DashboardRoute /></ProtectedRoute>} />
      <Route path="/profile"     element={<ProtectedRoute><ProfileRoute /></ProtectedRoute>} />
      <Route path="/book"        element={<ProtectedRoute><BookConsultation /></ProtectedRoute>} />
      <Route path="/appointments" element={<ProtectedRoute><Appointments /></ProtectedRoute>} />
      <Route path="/records"     element={<ProtectedRoute><MedicalRecords /></ProtectedRoute>} />
      <Route path="/prescriptions" element={<ProtectedRoute><Prescriptions /></ProtectedRoute>} />
      <Route path="/payments"    element={<ProtectedRoute><Payments /></ProtectedRoute>} />
      <Route path="/availability" element={<ProtectedRoute><Availability /></ProtectedRoute>} />
      <Route path="/patients"    element={<ProtectedRoute><Appointments /></ProtectedRoute>} />
      <Route path="/admin"       element={<ProtectedRoute><AdminPanel /></ProtectedRoute>} />
      <Route path="/consult/:id" element={<ProtectedRoute><ConsultRoom /></ProtectedRoute>} />
      <Route path="*"            element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />
    </Routes>
  );
}

function Splash() {
  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #1e3a5f 0%, #0d9488 100%)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ width: 48, height: 48, border: '3px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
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
