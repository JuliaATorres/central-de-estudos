import { create } from 'zustand';
import type { CatalogProjection, JobResponse, AdminOperation } from '@/types';
import { api } from '@/utils/api';
import { session } from '@/api';

interface AppState {
  // Auth - now uses shared session from api.ts
  user: { email: string } | null;
  isAuthenticated: boolean;
  mode: string;
  setUser: (user: { email: string } | null) => void;
  logout: () => void;
  checkAuth: () => Promise<boolean>;

  // Catalog
  catalog: CatalogProjection | null;
  isLoadingCatalog: boolean;
  catalogError: string | null;
  fetchCatalog: (force?: boolean) => Promise<void>;

  // Jobs
  jobs: JobResponse[];
  isLoadingJobs: boolean;
  fetchJobs: () => Promise<void>;
  pollJob: (jobId: string) => Promise<JobResponse | null>;

  // Operations
  operations: {
    pending: AdminOperation | null;
    history: AdminOperation[];
  };
  fetchOperations: () => Promise<void>;

  // UI State
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;

  // Active notebook for quick access
  activeNotebookId: string | null;
  setActiveNotebookId: (id: string | null) => void;

  // Integrations status
  integrations: { drive: string; notebooklm: string; ready: boolean } | null;
  fetchIntegrations: () => Promise<void>;
}

export const useStore = create<AppState>()(
  (set, get) => ({
    // Auth - delegate to shared session
    user: null,
    isAuthenticated: session.signedIn,
    mode: 'unknown',
    setUser: (user: { email: string } | null) => {
      set({ user, isAuthenticated: !!user });
    },
    logout: () => {
      session.logout();
      set({ user: null, isAuthenticated: false, catalog: null, mode: 'unknown' });
    },
    checkAuth: async () => {
      if (!session.signedIn) {
        set({ isAuthenticated: false, user: null });
        return false;
      }
      try {
        // Verify session by fetching catalog
        await session.catalog();
        set({ isAuthenticated: true });
        return true;
      } catch {
        session.logout();
        set({ isAuthenticated: false, user: null });
        return false;
      }
    },

    // Catalog
    catalog: null,
    isLoadingCatalog: false,
    catalogError: null,
    fetchCatalog: async (force = false) => {
      if (get().catalog && !force) return;
      set({ isLoadingCatalog: true, catalogError: null });
      try {
        const catalog = await api.getCatalog();
        set({ catalog, isLoadingCatalog: false });
      } catch (error) {
        set({
          catalogError: error instanceof Error ? error.message : 'Erro ao carregar catálogo',
          isLoadingCatalog: false,
        });
      }
    },

    // Jobs
    jobs: [],
    isLoadingJobs: false,
    fetchJobs: async () => {
      set({ isLoadingJobs: true });
      try {
        const jobs = await api.getJobs();
        set({ jobs, isLoadingJobs: false });
      } catch (error) {
        set({ isLoadingJobs: false });
      }
    },
    pollJob: async (jobId: string) => {
      try {
        const job = await api.getJob(jobId);
        set((state) => ({
          jobs: state.jobs.map((j) => (j.id === jobId ? job : j)),
        }));
        if (job.status === 'completed' || job.status === 'failed' || job.status === 'interrupted') {
          return job;
        }
        await new Promise((resolve) => setTimeout(resolve, 2000));
        return get().pollJob(jobId);
      } catch {
        return null;
      }
    },

    // Operations
    operations: { pending: null, history: [] },
    fetchOperations: async () => {
      try {
        const ops = await api.getOperations();
        set({
          operations: {
            pending: ops.pendente,
            history: ops.historico,
          },
        });
      } catch {
        // Ignore errors
      }
    },

    // UI
    sidebarOpen: true,
    toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
    setSidebarOpen: (open: boolean) => set({ sidebarOpen: open }),

    // Active notebook
    activeNotebookId: null,
    setActiveNotebookId: (id: string | null) => set({ activeNotebookId: id }),

    // Integrations
    integrations: null,
    fetchIntegrations: async () => {
      try {
        const integrations = await api.getIntegrations();
        set({ integrations });
      } catch {
        // Ignore errors
      }
    },
  })
);