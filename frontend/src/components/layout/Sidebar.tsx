import { Home, LibraryBig, FolderOpen, Upload, ClipboardList, Settings, LogOut, ShieldCheck, BookOpen } from 'lucide-react';
import { useStore } from '@/store';
import { Button } from '@/components/ui/Button';
import { useNavigate, useLocation } from 'react-router-dom';
import { cn } from '@/utils/helpers';

const navItems = [
  { id: 'home', label: 'Início', icon: Home, path: '/' },
  { id: 'disciplinas', label: 'Disciplinas', icon: LibraryBig, path: '/disciplinas' },
  { id: 'biblioteca', label: 'Biblioteca', icon: FolderOpen, path: '/biblioteca' },
  { id: 'upload', label: 'Upload', icon: Upload, path: '/upload' },
  { id: 'operacoes', label: 'Operações', icon: ClipboardList, path: '/operacoes' },
  { id: 'configuracoes', label: 'Configurações', icon: Settings, path: '/configuracoes' },
] as const;

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
}

export function Sidebar({ isOpen, onClose, onNavigate }: SidebarProps) {
  const { isAuthenticated, user, mode, integrations, fetchIntegrations, logout } = useStore();
  const navigate = useNavigate();
  const location = useLocation();

  const handleNavClick = (path: string) => {
    navigate(path);
    onNavigate(path);
    onClose();
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
    onClose();
  };

  return (
    <>
      {/* Overlay for mobile */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 lg:hidden animate-in"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed lg:static inset-y-0 left-0 z-50 w-64 bg-surface border-r border-rosa-suave transform transition-transform duration-300 ease-in-out lg:translate-x-0',
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
        aria-label="Navegação principal"
      >
        <div className="flex flex-col h-full">
          {/* Brand */}
          <div className="flex items-center gap-3 px-4 py-6 border-b border-rosa-suave">
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
              <BookOpen size={22} className="text-white" />
            </div>
            <div>
              <h1 className="font-semibold text-text">Central</h1>
              <p className="text-xs text-gray-500">de Estudos</p>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Navegação">
            {navItems.map((item) => {
              const isActive = location.pathname === item.path || 
                (item.path !== '/' && location.pathname.startsWith(item.path));
              
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.path)}
                  className={cn(
                    'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200',
                    'focus:outline-none focus:ring-2 focus:ring-primary/20',
                    isActive
                      ? 'bg-rosa-suave text-primary'
                      : 'text-text hover:bg-rosa-suave'
                  )}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <item.icon size={20} className={isActive ? 'text-primary' : 'text-gray-500'} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Bottom: Status + Logout */}
          <div className="p-3 border-t border-rosa-suave space-y-3">
            {/* Mode indicator */}
            <div className="flex items-center gap-2 px-2 py-2 rounded-xl bg-rosa-suave">
              <ShieldCheck size={18} className="text-primary" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-primary truncate">
                  {mode === 'real-study-cloud' ? 'Biblioteca privada' : 
                   mode === 'synthetic-write-lab' ? 'Laboratório de escrita' :
                   mode === 'preview-read-only' ? 'Modo de leitura' : 'Desconhecido'}
                </p>
                <p className="text-[10px] text-gray-500 truncate">
                  {integrations?.ready ? 'Integrações conectadas' : 
                   integrations ? `${integrations.drive} · ${integrations.notebooklm}` : 'Verificando...'}
                </p>
              </div>
            </div>

            {/* Logout */}
            <Button
              variant="ghost"
              className="w-full justify-start"
              onClick={handleLogout}
            >
              <LogOut size={20} className="text-gray-500" />
              <span className="text-gray-600">Sair</span>
            </Button>
          </div>
        </div>
      </aside>
    </>
  );
}