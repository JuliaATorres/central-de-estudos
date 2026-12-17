import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Loader2 } from 'lucide-react';
import { useStore } from '@/store';
import { Session } from '@/api';
import { loadGoogle, renderGoogle, disableAutoSelect } from '@/google';
import { Card, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';

export function LoginPage() {
  const navigate = useNavigate();
  const { setUser } = useStore();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoaded, setGoogleLoaded] = useState(false);
  const [googleError, setGoogleError] = useState(false);
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const session = useRef(new Session());

  useEffect(() => {
    // Load Google Identity Services
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      setGoogleLoaded(true);
      initializeGoogleButton();
    };
    script.onerror = () => setGoogleError(true);
    document.head.appendChild(script);

    return () => {
      document.head.removeChild(script);
    };
  }, []);

  const initializeGoogleButton = () => {
    if (!window.google || !googleButtonRef.current) return;

    try {
      window.google.accounts.id.initialize({
        client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID || '762156893514-1qkphqrnk6ia3o6q4lf8ea89fglc59ub.apps.googleusercontent.com',
        callback: handleGoogleCredential,
        auto_select: false,
        cancel_on_tap_outside: true,
        use_fedcm_for_prompt: true,
      });

      window.google.accounts.id.renderButton(googleButtonRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'signin_with',
        width: 320,
        locale: 'pt-BR',
        shape: 'rectangular',
        logo_alignment: 'center',
      });
    } catch (err) {
      console.error('Google button init error:', err);
      setGoogleError(true);
    }
  };

  const handleGoogleCredential = async (response: { credential: string }) => {
    setError('');
    setLoading(true);

    try {
      const identity = await session.current.login(response.credential);
      if (identity.authenticated) {
        setUser({ email: identity.email });
        navigate('/');
      } else {
        setError('Falha na autenticação. Tente novamente.');
      }
    } catch (err) {
      setError('Erro ao autenticar com Google. Verifique sua conexão.');
      console.error('Login error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = () => {
    if (window.google) {
      window.google.accounts.id.disableAutoSelect();
    }
  };

  useEffect(() => {
    return () => handleSignOut();
  }, []);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardContent className="p-8 space-y-6">
          <div className="text-center">
            <div className="w-16 h-16 rounded-2xl bg-primary flex items-center justify-center mx-auto mb-4">
              <BookOpen size={32} className="text-white" />
            </div>
            <h1 className="text-2xl font-bold text-text">Central de Estudos</h1>
            <p className="text-gray-500 mt-2">Entre com sua conta Google para acessar sua biblioteca</p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm" role="alert">
              {error}
            </div>
          )}

          {googleError && (
            <div className="p-3 rounded-lg bg-yellow-50 border border-yellow-200 text-yellow-700 text-sm">
              Não foi possível carregar o botão do Google. Atualize a página ou verifique sua conexão.
            </div>
          )}

          <div className="space-y-4">
            <div ref={googleButtonRef} className="google-button" />
            
            {!googleLoaded && (
              <div className="flex items-center justify-center gap-2 text-gray-500 text-sm">
                <Loader2 size={16} className="animate-spin" />
                Carregando login do Google...
              </div>
            )}

            <p className="text-center text-xs text-gray-500">
              Ao continuar, você concorda com os <a href="#" className="text-primary underline">Termos de Uso</a> e a <a href="#" className="text-primary underline">Política de Privacidade</a>.
            </p>
          </div>

          <div className="text-center text-sm text-gray-500 pt-4 border-t border-rosa-suave">
            <p>Central de Estudos · Modo privado com NotebookLM e Google Drive</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}