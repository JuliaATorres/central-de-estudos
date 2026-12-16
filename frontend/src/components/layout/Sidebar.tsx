import { NavLink, useLocation } from 'react-router-dom';
import { Home, BookOpen, Library, Upload, Activity, Settings, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../utils/helpers';
import { useStore } from '../../store';

const navigation = [
  { name: 'Dashboard', href: '/', icon: Home },
  { name: 'Disciplinas', href: '/disciplinas', icon: BookOpen },
  { name: 'Biblioteca', href: '/biblioteca', icon: Library },
  { name: 'Upload', href: '/upload', icon: Upload },
  { name: 'Operações', href: '/operacoes', icon: Activity },
  { name: 'Configurações', href: '/configuracoes', icon: Settings },
];

export function Sidebar({ onClose }: { onClose?: () => void }) {
  const location = useLocation();
  const { sidebarOpen, setSidebarOpen } = useStore();

  return (
    <>
      {/* Overlay for mobile */}
      {!sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed lg:relative inset-y-0 left-0 z-50 bg-surface border-r border-rosa-suave transition-transform duration-300 ease-in-out',
          'flex flex-col',
          sidebarOpen ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0 lg:w-64'
        )}
        aria-label="Navegação principal"
      >
        {/* Logo & Collapse toggle */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-rosa-suave">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 3L1 9l11 6 9-4.91V17h2V9L12 3z" />
              </svg>
            </div>
            {sidebarOpen && (
              <span className="font-semibold text-text text-lg">Central de Estudos</span>
            )}
          </div>
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className={cn(
              'p-1.5 rounded-lg text-gray-500 hover:bg-rosa-suave hover:text-primary transition-colors',
              'lg:hidden'
            )}
            aria-label={sidebarOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={sidebarOpen}
          >
            {sidebarOpen ? (
              <ChevronLeft className="h-5 w-5" />
            ) : (
              <ChevronRight className="h-5 w-5" />
            )}
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Menu principal">
          {navigation.map((item) => {
            const isActive = location.pathname === item.href ||
              (item.href !== '/' && location.pathname.startsWith(item.href));
            const Icon = item.icon;

            return (
              <NavLink
                key={item.name}
                to={item.href}
                onClick={onClose}
                className={cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200',
                  'focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2',
                  isActive
                    ? 'bg-rosa-suave text-primary shadow-soft'
                    : 'text-gray-600 hover:bg-rosa-suave hover:text-text'
                )}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
                {sidebarOpen && <span>{item.name}</span>}
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom - User info / Quick actions */}
        <div className="p-3 border-t border-rosa-suave">
          {sidebarOpen && (
            <div className="px-3 py-2">
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">
                Atalhos
              </p>
              <div className="grid grid-cols-2 gap-2">
                <NavLink
                  to="/disciplinas/nova"
                  onClick={onClose}
                  className="flex flex-col items-center gap-1 p-3 rounded-xl bg-rosa-suave text-primary hover:bg-primary hover:text-white transition-colors"
                >
                  <BookOpen className="h-5 w-5" />
                  <span className="text-xs font-medium">Nova Disciplina</span>
                </NavLink>
                <NavLink
                  to="/upload"
                  onClick={onClose}
                  className="flex flex-col items-center gap-1 p-3 rounded-xl bg-rosa-suave text-primary hover:bg-primary hover:text-white transition-colors"
                >
                  <Upload className="h-5 w-5" />
                  <span className="text-xs font-medium">Upload PDF</span>
                </NavLink>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}