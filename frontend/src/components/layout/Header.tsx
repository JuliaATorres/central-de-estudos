import { Search, RefreshCw, LogOut, Menu } from 'lucide-react';
import { useStore } from '@/store';
import { Button } from '@/components/ui/Button';

interface HeaderProps {
  onMenuClick: () => void;
  onSearchChange: (value: string) => void;
  searchValue: string;
  isLoading: boolean;
}

export function Header({ onMenuClick, onSearchChange, searchValue, isLoading }: HeaderProps) {
  const { logout, isAuthenticated, user, mode, checkAuth } = useStore();

  const handleLogout = async () => {
    logout();
  };

  return (
    <header className="topbar sticky top-0 z-40 bg-surface/80 backdrop-blur-md border-b border-rosa-suave">
      <div className="flex items-center justify-between h-16 px-4 sm:px-6 lg:px-8">
        {/* Left: Menu + Search */}
        <div className="flex items-center gap-4 flex-1 min-w-0">
          <button
            onClick={onMenuClick}
            className="lg:hidden p-2 rounded-xl text-text hover:bg-rosa-suave transition-colors"
            aria-label="Abrir menu"
          >
            <Menu size={24} />
          </button>
          
          <div className="relative flex-1 max-w-xl">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
            <input
              type="text"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Buscar disciplinas e materiais..."
              className="input pl-10 pr-10"
              aria-label="Buscar disciplinas e materiais"
            />
            {searchValue && (
              <button
                onClick={() => onSearchChange('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-gray-400 hover:text-text hover:bg-rosa-suave transition-colors"
                aria-label="Limpar busca"
              >
                <span className="text-sm">×</span>
              </button>
            )}
          </div>
        </div>

        {/* Right: Actions + User */}
        <div className="flex items-center gap-2 ml-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => { useStore.getState().fetchCatalog(true); useStore.getState().fetchJobs(); }}
            disabled={isLoading}
            aria-label="Atualizar"
            title="Atualizar"
          >
            <RefreshCw size={20} className={isLoading ? 'animate-spin' : ''} />
          </Button>

          {isAuthenticated && (
            <>
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rosa-suave">
                <span className="text-sm font-medium text-primary">
                  {user?.email || 'Estudos'}
                </span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                aria-label="Sair"
                title="Sair"
              >
                <LogOut size={20} />
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}