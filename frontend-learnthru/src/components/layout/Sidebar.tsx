import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Calendar,
  FolderOpen,
  GraduationCap,
  Home,
  Menu,
  Settings,
  X,
} from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { NavRoute } from '../../types/study';
import { StudyHubLogo } from '../illustrations/BrandIllustrations';

interface NavItemConfig {
  route: NavRoute;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const NAV_ITEMS: NavItemConfig[] = [
  { route: 'dashboard', label: 'Painel', icon: Home },
  { route: 'subjects', label: 'Disciplinas', icon: BookOpen },
  { route: 'study', label: 'Estudar', icon: GraduationCap },
  { route: 'agenda', label: 'Agenda', icon: Calendar },
  { route: 'library', label: 'Biblioteca', icon: FolderOpen },
  { route: 'performance', label: 'Desempenho', icon: BarChart3 },
  { route: 'settings', label: 'Configurações', icon: Settings },
];

export function Sidebar() {
  const { activeRoute, setActiveRoute, setSelectedSubjectId } = useStudy();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavigate = (route: NavRoute) => {
    setActiveRoute(route);
    setSelectedSubjectId(null);
    setMobileOpen(false);
  };

  return (
    <aside className="lt-nav flex flex-col border-b border-[#D6DDE6]/60 lg:border-b-0">
      {/* Barra superior mobile/tablet (<1024px) */}
      <div className="flex items-center justify-between px-4 py-3.5 lg:hidden">
        <button
          type="button"
          onClick={() => handleNavigate('dashboard')}
          className="rounded-lg p-1 text-left cursor-pointer"
          aria-label="Ir para o Painel"
        >
          <StudyHubLogo />
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleNavigate('settings')}
            aria-label="Abrir Configurações"
            className="lt-btn lt-btn--icon !w-11 !h-11"
          >
            <Settings className="w-5 h-5 text-[#3B599A]" />
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Fechar menu de navegação' : 'Abrir menu de navegação'}
            className="lt-btn lt-btn--icon !w-11 !h-11"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Menu expansível mobile */}
      {mobileOpen && (
        <nav
          aria-label="Navegação principal"
          className="px-4 pb-4 pt-2 border-t border-[#D6DDE6]/60 bg-white lg:hidden"
        >
          <ul className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeRoute === item.route;
              return (
                <li key={item.route}>
                  <button
                    type="button"
                    onClick={() => handleNavigate(item.route)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center gap-3.5 min-h-[44px] px-3 rounded-[10px] text-left transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-[#E4EAF5] text-[#3B599A] font-bold'
                        : 'text-[#526074] font-medium hover:bg-[#F6F5FA] hover:text-[#344052]'
                    }`}
                  >
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 ${
                        isActive ? 'text-[#3B599A]' : 'text-[#526074]'
                      }`}
                      strokeWidth={isActive ? 2.25 : 1.85}
                    />
                    <span className="text-[14px]">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      {/* Sidebar desktop / tablet (>=1024px) */}
      <div className="hidden lg:flex lg:flex-col lg:h-full lg:py-7 lg:px-3.5 xl:px-4">
        <div className="flex items-center justify-center xl:justify-start px-1 pb-8 pt-1">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="rounded-lg p-1 text-left cursor-pointer"
            aria-label="Ir para o Painel"
          >
            <span className="hidden xl:inline-flex">
              <StudyHubLogo />
            </span>
            <span className="inline-flex xl:hidden">
              <StudyHubLogo compact />
            </span>
          </button>
        </div>

        <nav aria-label="Navegação principal">
          <ul className="space-y-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeRoute === item.route;
              return (
                <li key={item.route}>
                  <button
                    type="button"
                    onClick={() => handleNavigate(item.route)}
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={item.label}
                    title={item.label}
                    className={`w-full flex items-center justify-center xl:justify-start gap-3.5 min-h-[46px] px-3 rounded-[10px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[#E4EAF5] text-[#3B599A] font-bold'
                        : 'text-[#526074] font-medium hover:bg-[#F6F5FA] hover:text-[#344052]'
                    }`}
                  >
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 ${
                        isActive ? 'text-[#3B599A]' : 'text-[#526074]'
                      }`}
                      strokeWidth={isActive ? 2.3 : 1.85}
                    />
                    <span className="hidden xl:inline text-[14px] leading-5">
                      {item.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </aside>
  );
}
