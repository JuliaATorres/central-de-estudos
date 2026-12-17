import { useEffect, useState } from 'react';
import { User, Shield, Database, Wifi, LogOut, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { useStore } from '@/store';
import { api } from '@/utils/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import toast from 'react-hot-toast';

export function Configuracoes() {
  const { user, mode, integrations, fetchIntegrations, logout, isAuthenticated } = useStore();
  const [health, setHealth] = useState<{ status: string; mode: string; api_version: string; engine: string } | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [checkingIntegrations, setCheckingIntegrations] = useState(false);

  useEffect(() => {
    checkHealth();
    fetchIntegrations();
  }, [fetchIntegrations]);

  const checkHealth = async () => {
    setCheckingHealth(true);
    try {
      const h = await api.health();
      setHealth(h);
    } catch (error) {
      console.error('Health check failed:', error);
    } finally {
      setCheckingHealth(false);
    }
  };

  const handleRecheckIntegrations = async () => {
    setCheckingIntegrations(true);
    try {
      await fetchIntegrations();
      toast.success('Integrações verificadas');
    } catch {
      toast.error('Erro ao verificar');
    } finally {
      setCheckingIntegrations(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-text">Configurações</h1>
        <p className="text-gray-500 mt-1">Gerencie sua conta e preferências</p>
      </div>

      {/* Account */}
      <Card padding="md">
        <div className="flex items-center gap-4 mb-4">
          <div className="w-12 h-12 rounded-xl bg-primary flex items-center justify-center">
            <User size={24} className="text-white" />
          </div>
          <div>
            <h3 className="font-semibold text-text">Conta</h3>
            <p className="text-sm text-gray-500">{user?.email || 'Não conectado'}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 pt-4 border-t border-rosa-suave">
          <Badge variant="primary">
            {mode === 'real-study-cloud' ? 'Biblioteca privada' : 
             mode === 'synthetic-write-lab' ? 'Laboratório de escrita' :
             mode === 'preview-read-only' ? 'Modo de leitura' : mode}
          </Badge>
          <span className="text-sm text-gray-500">Autenticação via Google OAuth</span>
        </div>
      </Card>

      {/* Integrações */}
      <Card padding="md">
        <h3 className="font-semibold text-text mb-4 flex items-center gap-2">
          <Wifi size={20} className="text-primary" />
          Integrações
        </h3>
        
        <div className="space-y-4">
          <div className="flex items-center justify-between p-4 rounded-xl bg-rosa-suave/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center">
                <Database size={20} className="text-blue-600" />
              </div>
              <div>
                <p className="font-medium text-text">Google Drive</p>
                <p className="text-sm text-gray-500">Armazenamento de PDFs e arquivos</p>
              </div>
            </div>
            <Badge variant={integrations?.drive === 'connected' ? 'success' : 'warning'}>
              {integrations?.drive === 'connected' ? 'Conectado' : 
               integrations?.drive === 'needs_authorization' ? 'Autorização necessária' : 
               integrations?.drive === 'not_configured' ? 'Não configurado' : 'Verificando...'}
            </Badge>
          </div>

          <div className="flex items-center justify-between p-4 rounded-xl bg-rosa-suave/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center">
                <Shield size={20} className="text-purple-600" />
              </div>
              <div>
                <p className="font-medium text-text">NotebookLM</p>
                <p className="text-sm text-gray-500">Geração de quizzes, flashcards e resumos</p>
              </div>
            </div>
            <Badge variant={integrations?.notebooklm === 'connected' ? 'success' : 'warning'}>
              {integrations?.notebooklm === 'connected' ? 'Conectado' : 
               integrations?.notebooklm === 'needs_authorization' ? 'Autorização necessária' : 
               integrations?.notebooklm === 'not_configured' ? 'Não configurado' : 'Verificando...'}
            </Badge>
          </div>

          <div className="flex items-center gap-3 pt-4 border-t border-rosa-suave">
            <Button variant="outline" onClick={handleRecheckIntegrations} loading={checkingIntegrations} className="flex-1">
              <Loader2 size={18} className={checkingIntegrations ? 'animate-spin' : ''} />
              Verificar novamente
            </Button>
            {integrations?.ready && (
              <Badge variant="success" className="text-sm">
                <CheckCircle size={14} /> Tudo pronto para escrita
              </Badge>
            )}
          </div>
        </div>
      </Card>

      {/* API Status */}
      <Card padding="md">
        <h3 className="font-semibold text-text mb-4 flex items-center gap-2">
          <Wifi size={20} className="text-primary" />
          Status da API
        </h3>

        <div className="space-y-3">
          <div className="flex items-center justify-between p-4 rounded-xl bg-rosa-suave/50">
            <div className="flex items-center gap-3">
              <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', 
                health?.status === 'ok' ? 'bg-green-100' : 'bg-red-100'
              )}>
                {health?.status === 'ok' ? (
                  <CheckCircle size={20} className="text-green-600" />
                ) : (
                  <AlertCircle size={20} className="text-red-600" />
                )}
              </div>
              <div>
                <p className="font-medium text-text">Backend</p>
                <p className="text-sm text-gray-500">{health?.mode || 'Desconhecido'}</p>
              </div>
            </div>
            <Badge variant={health?.status === 'ok' ? 'success' : 'danger'}>
              {health?.status === 'ok' ? 'Online' : 'Offline'}
            </Badge>
          </div>

          {health && (
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded-xl bg-rosa-suave/50">
                <p className="text-gray-500">Versão da API</p>
                <p className="font-medium text-text">{health.api_version}</p>
              </div>
              <div className="p-3 rounded-xl bg-rosa-suave/50">
                <p className="text-gray-500">Motor</p>
                <p className="font-medium text-text">{health.engine}</p>
              </div>
            </div>
          )}

          <Button variant="outline" onClick={checkHealth} loading={checkingHealth} className="w-full">
            <Loader2 size={18} className={checkingHealth ? 'animate-spin' : ''} />
            Verificar status
          </Button>
        </div>
      </Card>

      {/* Danger Zone */}
      <Card padding="md" className="border-red-200">
        <h3 className="font-semibold text-text mb-4 flex items-center gap-2">
          <AlertCircle size={20} className="text-red-500" />
          Zona de perigo
        </h3>
        
        <div className="p-4 rounded-xl bg-red-50 border border-red-200">
          <p className="text-sm text-red-700 mb-3">
            Sair da conta removerá seu token de sessão local. Você precisará fazer login novamente com o Google para acessar a biblioteca.
          </p>
          <Button variant="danger" onClick={logout} className="w-full">
            <LogOut size={18} />
            Sair da conta
          </Button>
        </div>
      </Card>

      {/* Info */}
      <Card variant="default" padding="md" className="text-center text-sm text-gray-500">
        <p>Central de Estudos v0.2.0</p>
        <p className="mt-1">Motor v0.5C • Neon PostgreSQL • Google OAuth</p>
        <p className="mt-2">Dados armazenados com segurança no Neon. Nenhum dado é compartilhado.</p>
      </Card>
    </div>
  );
}

function cn(...classes: (string | boolean | undefined | null)[]) {
  return classes.filter(Boolean).join(' ');
}