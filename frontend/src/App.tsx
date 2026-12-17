import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Layout } from './components/layout/Layout';
import { Dashboard } from './pages/Dashboard';
import { Disciplinas } from './pages/Disciplinas';
import { Biblioteca } from './pages/Biblioteca';
import { UploadPage } from './pages/Upload';
import { Operacoes } from './pages/Operacoes';
import { Configuracoes } from './pages/Configuracoes';
import { useStore } from './store';
import { api } from './utils/api';
import { Card, CardContent } from './components/ui/Card';
import { Input } from './components/ui/Input';
import { Button } from './components/ui/Button';
import toast from 'react-hot-toast';

// Get base path for GitHub Pages deployment
const basePath = import.meta.env.BASE_URL || '/';

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, checkAuth } = useStore();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkAuth().finally(() => setLoading(false));
  }, [checkAuth]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to={`${basePath}login`} replace />;
  }

  return <>{children}</>;
}

function LoginPage() {
  const { setToken } = useStore();
  const navigate = useNavigate();
  const [token, setTokenInput] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    if (token.length < 32) {
      setError('O token deve ter pelo menos 32 caracteres');
      setLoading(false);
      return;
    }

    try {
      api.setToken(token);
      await api.validateToken();
      setToken(token);
      toast.success('Login realizado com sucesso!');
      navigate(basePath); // Redirect to dashboard after login
    } catch {
      setError('Token inválido ou servidor indisponível');
      api.clearToken();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardContent className="p-8 space-y-6">
          <div className="text-center">
            <div className="w-16 h-16 rounded-2xl bg-primary flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 3L1 9l11 6 9-4.91V17h2V9L12 3z" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-text">Central de Estudos</h1>
            <p className="text-gray-500 mt-2">Digite seu token de acesso para continuar</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                {error}
              </div>
            )}

            <Input
              label="Token de Acesso (Bearer)"
              type="password"
              value={token}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTokenInput(e.target.value)}
              placeholder="Cole seu token aqui (mín. 32 caracteres)"
              autoFocus
              error={error || undefined}
            />

            <Button type="submit" className="w-full" loading={loading}>
              Entrar
            </Button>
          </form>

          <div className="text-center text-sm text-gray-500">
            <p>Não tem um token? Configure a variável de ambiente <code>CENTRAL_API_TOKEN</code> no backend.</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function App() {
  return (
    <Routes>
      <Route path={`${basePath}login`} element={<LoginPage />} />
      <Route element={<PrivateRoute><Layout /></PrivateRoute>}>
        <Route path={basePath} element={<Dashboard />} />
        <Route path={`${basePath}disciplinas`} element={<Disciplinas />} />
        <Route path={`${basePath}biblioteca`} element={<Biblioteca />} />
        <Route path={`${basePath}upload`} element={<UploadPage />} />
        <Route path={`${basePath}operacoes`} element={<Operacoes />} />
        <Route path={`${basePath}configuracoes`} element={<Configuracoes />} />
      </Route>
      <Route path="*" element={<Navigate to={basePath} replace />} />
    </Routes>
  );
}

export default App;