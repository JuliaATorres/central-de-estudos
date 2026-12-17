import { useState } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { useStore } from '@/store';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

export function Layout() {
  const { isAuthenticated, checkAuth, fetchCatalog, fetchJobs, fetchOperations, fetchIntegrations } = useStore();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchValue, setSearchValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSearchChange = (value: string) => {
    setSearchValue(value);
  };

  const handleMenuClick = () => {
    setSidebarOpen(!sidebarOpen);
  };

  const handleNavigate = () => {
    fetchCatalog(true);
    fetchJobs();
    fetchOperations();
    fetchIntegrations();
  };

  // Initialize data on mount
  // We use a separate effect in each page instead to avoid over-fetching

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen bg-background flex">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onNavigate={handleNavigate}
      />
      
      <div className="flex-1 flex flex-col min-w-0 lg:ml-0">
        <Header
          onMenuClick={handleMenuClick}
          onSearchChange={handleSearchChange}
          searchValue={searchValue}
          isLoading={isLoading}
        />
        
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

// PrivateRoute wrapper
export function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, checkAuth } = useStore();
  const [loading, setLoading] = useState(true);

  // We don't run checkAuth here since it's done in Layout
  // This is just a fallback
  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}