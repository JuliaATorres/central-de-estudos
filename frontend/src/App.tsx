import { Routes, Route, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useStore } from './store';
import { Layout, PrivateRoute } from './components/layout/Layout';
import { LoginPage } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Disciplinas } from './pages/Disciplinas';
import { Biblioteca } from './pages/Biblioteca';
import { UploadPage } from './pages/Upload';
import { Operacoes } from './pages/Operacoes';
import { Configuracoes } from './pages/Configuracoes';
import { StudyPage } from './pages/Study';

function App() {
  const { checkAuth, isAuthenticated } = useStore();

  // Initialize auth on app load
  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  return (
    <Routes>
      {/* Public routes */}
      <Route path="/login" element={<LoginPage />} />
      
      {/* Protected routes */}
      <Route element={<PrivateRoute><Layout /></PrivateRoute>}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/disciplinas" element={<Disciplinas />} />
        <Route path="/biblioteca" element={<Biblioteca />} />
        <Route path="/upload" element={<UploadPage />} />
        <Route path="/operacoes" element={<Operacoes />} />
        <Route path="/configuracoes" element={<Configuracoes />} />
      </Route>

      {/* Study modal route */}
      <Route path="/study/:materialId" element={<StudyPage material={{ kind: 'quiz', data: null, title: '', notebookTitle: '', collectionName: '' }} onClose={() => {}} />} />

      {/* Redirect */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;