import { useState } from 'react';
import { User, Shield, Database, HardDrive, Download, Upload, Trash2, AlertTriangle, LogOut, Eye, EyeOff } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { useStore } from '../store';
import { api } from '../utils/api';
import toast from 'react-hot-toast';

export function Configuracoes() {
  const { token, isAuthenticated, logout } = useStore();
  const [apiToken, setApiToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'unknown' | 'success' | 'error'>('unknown');
  const [showDangerZone, setShowDangerZone] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState('');

  const testConnection = async () => {
    setTestingConnection(true);
    setConnectionStatus('unknown');
    try {
      await api.health();
      setConnectionStatus('success');
      toast.success('Conexão com a API funcionando!');
    } catch {
      setConnectionStatus('error');
      toast.error('Falha na conexão com a API');
    } finally {
      setTestingConnection(false);
    }
  };

  const handleSaveToken = () => {
    if (apiToken.length < 32) {
      toast.error('O token deve ter pelo menos 32 caracteres');
      return;
    }
    localStorage.setItem('central_api_token', apiToken);
    toast.success('Token salvo localmente (reinicie o backend para aplicar)');
  };

  const handleLogout = () => {
    logout();
    toast.success('Desconectado');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-in">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-text">Configurações</h1>
        <p className="text-gray-500">Gerencie sua conta e preferências</p>
      </div>

      {/* Account */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <User className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle>Conta</CardTitle>
              <CardDescription>Informações de autenticação</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-4 rounded-lg bg-rosa-suave/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center">
                <span className="text-white font-medium">J</span>
              </div>
              <div>
                <p className="font-medium text-text">Julia</p>
                <p className="text-sm text-gray-500">julia@estudos.com</p>
              </div>
            </div>
            <Badge variant={isAuthenticated ? 'success' : 'danger'}>
              {isAuthenticated ? 'Conectado' : 'Desconectado'}
            </Badge>
          </div>

          <div className="pt-4 border-t border-rosa-suave">
            <label className="block text-sm font-medium text-text mb-2">Token da API Local</label>
            <div className="flex gap-2">
              <Input
                type={showToken ? 'text' : 'password'}
                value={apiToken || (token ? '••••••••••••••••••••••••••••••••' : '')}
                onChange={(e) => setApiToken(e.target.value)}
                placeholder={token ? 'Token configurado' : 'Cole seu token aqui (mín. 32 chars)'}
                disabled={!!token}
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowToken(!showToken)}
                className="h-10"
              >
                {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
              {!token && (
                <Button variant="primary" onClick={handleSaveToken} disabled={apiToken.length < 32}>
                  Salvar
                </Button>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              O token é usado para autenticar requisições à API local. Mantenha-o seguro.
            </p>
          </div>

          <div className="flex gap-3 pt-4 border-t border-rosa-suave">
            <Button variant="outline" onClick={testConnection} loading={testingConnection}>
              <Shield className="h-4 w-4" />
              Testar Conexão
            </Button>
            {connectionStatus === 'success' && (
              <Badge variant="success">Conectado</Badge>
            )}
            {connectionStatus === 'error' && (
              <Badge variant="danger">Falhou</Badge>
            )}
            <Button variant="ghost" onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
              Sair
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Backend Status */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center">
              <Database className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <CardTitle>Backend & Banco de Dados</CardTitle>
              <CardDescription>Informações do servidor local</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InfoItem label="Versão da API" value="0.2.0" />
            <InfoItem label="Engine" value="0.5C" />
            <InfoItem label="Banco de Dados" value="SQLite (local)" />
            <InfoItem label="Fila de Jobs" value="Sequencial (1 worker)" />
            <InfoItem label="Autenticação" value="Bearer Token" />
            <InfoItem label="Ambiente" value="Development" />
          </div>
        </CardContent>
      </Card>

      {/* Storage */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-green-100 flex items-center justify-center">
              <HardDrive className="h-5 w-5 text-green-600" />
            </div>
            <div>
              <CardTitle>Armazenamento</CardTitle>
              <CardDescription>Gerencie dados locais e backups</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <StorageItem
              label="Catálogo (SQLite)"
              value="~2 MB"
              description="Disciplinas, notebooks, fontes, gerações"
            />
            <StorageItem
              label="Materiais Gerados"
              value="~15 MB"
              description="Quizzes, flashcards, resumos"
            />
            <StorageItem
              label="Jobs & Logs"
              value="~500 KB"
              description="Histórico de operações"
            />
            <StorageItem
              label="Cache Drive"
              value="~1 MB"
              description="Tokens OAuth e metadados"
            />
          </div>

          <div className="pt-4 border-t border-rosa-suave flex flex-wrap gap-3">
            <Button variant="outline">
              <Download className="h-4 w-4" />
              Exportar Dados
            </Button>
            <Button variant="outline">
              <Upload className="h-4 w-4" />
              Importar Backup
            </Button>
            <Button variant="ghost" className="text-red-600 hover:bg-red-50">
              <Trash2 className="h-4 w-4" />
              Limpar Cache
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Danger Zone */}
      <Card className="border-red-200 bg-red-50">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center">
              <AlertTriangle className="h-5 w-5 text-red-600" />
            </div>
            <div>
              <CardTitle className="text-red-700">Zona de Perigo</CardTitle>
              <CardDescription>Ações irreversíveis - use com cuidado</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Button
            variant="ghost"
            className="text-red-600 hover:bg-red-100 w-full justify-start"
            onClick={() => setShowDangerZone(true)}
          >
            <Trash2 className="h-4 w-4" />
            Resetar Todos os Dados Locais
          </Button>
        </CardContent>
      </Card>

      {/* Danger Zone Modal */}
      <Modal
        isOpen={showDangerZone}
        onClose={() => { setShowDangerZone(false); setConfirmDelete(''); }}
        title="Confirmar Reset Total"
        description="Esta ação irá apagar TODOS os dados locais: catálogo, jobs, materiais gerados e configurações. Não pode ser desfeita."
      >
        <div className="space-y-4">
          <div className="p-3 rounded-lg bg-red-50 border border-red-200">
            <p className="text-sm text-red-700">
              <strong>ATENÇÃO:</strong> Isso não afeta dados no NotebookLM ou Google Drive,
              apenas o banco de dados local e arquivos de cache.
            </p>
          </div>
          <label className="block text-sm font-medium text-text mb-1">
            Digite "RESETAR TUDO" para confirmar
          </label>
          <Input
            value={confirmDelete}
            onChange={(e) => setConfirmDelete(e.target.value)}
            placeholder="RESETAR TUDO"
            autoFocus
          />
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => { setShowDangerZone(false); setConfirmDelete(''); }}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (confirmDelete === 'RESETAR TUDO') {
                  localStorage.clear();
                  toast.success('Dados locais resetados. Recarregue a página.');
                  setShowDangerZone(false);
                  setConfirmDelete('');
                }
              }}
              disabled={confirmDelete !== 'RESETAR TUDO'}
            >
              Resetar Tudo
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// --- Sub Components ---

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-4 rounded-lg bg-rosa-suave/50">
      <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">{label}</p>
      <p className="font-medium text-text">{value}</p>
    </div>
  );
}

function StorageItem({ label, value, description }: { label: string; value: string; description: string }) {
  return (
    <div className="p-4 rounded-lg border border-rosa-suave">
      <div className="flex items-baseline justify-between mb-1">
        <p className="font-medium text-text">{label}</p>
        <p className="font-mono text-lg text-primary">{value}</p>
      </div>
      <p className="text-sm text-gray-500">{description}</p>
    </div>
  );
}