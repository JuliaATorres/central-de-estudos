import { Menu, Bell, LogOut, Settings, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../../utils/helpers';
import { Button } from '../ui/Button';
import { Dropdown, DropdownItem } from '../ui/Dropdown';
import { useStore } from '../../store';

export function Header({ onMenuClick }: { onMenuClick: () => void }) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const { logout, isAuthenticated } = useStore();
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const userMenuItems: DropdownItem[] = [
    { label: 'Configurações', value: 'settings', icon: <Settings className="h-4 w-4" /> },
    { label: 'Sair', value: 'logout', icon: <LogOut className="h-4 w-4" />, danger: true },
  ];

  const handleUserSelect = (value: string) => {
    if (value === 'logout') {
      logout();
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-surface/80 backdrop-blur-md border-b border-rosa-suave">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Left side - Menu toggle and logo */}
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={onMenuClick}
              className="lg:hidden p-2"
              aria-label="Abrir menu"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 3L1 9l11 6 9-4.91V17h2V9L12 3z" />
                </svg>
              </div>
              <span className="font-semibold text-text text-lg hidden sm:block">
                Central de Estudos
              </span>
            </div>
          </div>

          {/* Right side - Actions */}
          <div className="flex items-center gap-3">
            {/* Theme toggle */}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              aria-label={theme === 'light' ? 'Modo escuro' : 'Modo claro'}
              className="p-2"
            >
              {theme === 'light' ? (
                <Moon className="h-5 w-5" />
              ) : (
                <Sun className="h-5 w-5" />
              )}
            </Button>

            {/* Notifications */}
            <div className="relative">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                aria-label="Notificações"
                aria-expanded={notificationsOpen}
                className="p-2 relative"
              >
                <Bell className="h-5 w-5" />
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-xs rounded-full flex items-center justify-center">
                  3
                </span>
              </Button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-surface rounded-xl border border-rosa-suave shadow-elevated p-4 animate-scale-in">
                  <h3 className="font-semibold text-text mb-3">Notificações</h3>
                  <div className="space-y-3 max-h-60 overflow-y-auto">
                    {[
                      { title: 'Quiz gerado', time: '2 min atrás', read: false },
                      { title: 'Upload concluído', time: '15 min atrás', read: false },
                      { title: 'Flashcards prontos', time: '1 hora atrás', read: true },
                    ].map((notif, i) => (
                      <div
                        key={i}
                        className={cn(
                          'p-3 rounded-lg flex items-start gap-3 transition-colors',
                          notif.read ? 'bg-transparent' : 'bg-rosa-suave/50'
                        )}
                      >
                        <div className="w-2 h-2 mt-2 rounded-full bg-primary flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-text">{notif.title}</p>
                          <p className="text-xs text-gray-500">{notif.time}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <Button variant="ghost" size="sm" className="mt-3 w-full">
                    Ver todas
                  </Button>
                </div>
              )}
            </div>

            {/* User menu */}
            {isAuthenticated && (
              <Dropdown
                trigger={<div className="flex items-center gap-2">Usuário</div>}
                items={userMenuItems}
                onSelect={handleUserSelect}
                align="right"
                placeholder="Menu do usuário"
              />
            )}
          </div>
        </div>
      </div>
    </header>
  );
}