import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import './i18n';
import { AuthProvider, useAuth } from './context/AuthContext';
import LanguageSelect from './pages/LanguageSelect';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import ConsultRoom from './pages/ConsultRoom';
import AdminPanel from './pages/AdminPanel';
import PatientHistory from './pages/PatientHistory';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function AppRoutes() {
  const { user } = useAuth();
  // showLangPicker: true on first ever visit; can be re-opened from any screen
  const [showLangPicker, setShowLangPicker] = useState(!localStorage.getItem('tele_lang'));

  if (showLangPicker) {
    const hasPreviousLang = !!localStorage.getItem('tele_lang');
    return (
      <LanguageSelect
        onSelect={() => setShowLangPicker(false)}
        // Back button only makes sense if a language was already chosen
        onBack={hasPreviousLang ? () => setShowLangPicker(false) : undefined}
      />
    );
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" /> : <Login />} />
      <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="/consult/:id" element={<ProtectedRoute><ConsultRoom /></ProtectedRoute>} />
      <Route path="/admin" element={<ProtectedRoute><AdminPanel /></ProtectedRoute>} />
      <Route path="/patient/:patientId/history" element={<ProtectedRoute><PatientHistory /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />
    </Routes>
  );
}

function Splash() {
  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #1e40af 0%, #0d9488 100%)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
      <span style={{ fontSize: 72 }}>🏥</span>
      <h1 style={{ color: '#fff', marginTop: 16, fontSize: 28, fontWeight: 800 }}>Telemedicine</h1>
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
