import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, FileText, Brain, ArrowRight, Clock, CheckCircle, AlertTriangle, Plus } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { useStore } from '../store';
import type { JobResponse } from '../types';
import { formatRelativeTime, formatShortDate } from '../types';

export function Dashboard() {
  const { fetchCatalog, fetchJobs, catalog, jobs } = useStore();
  const navigate = useNavigate();

  useEffect(() => {
    fetchCatalog();
    fetchJobs();
  }, [fetchCatalog, fetchJobs]);

  // Get recent activity from jobs
  const recentJobs = jobs.slice(0, 5);
  const activeJob = jobs.find((j) => j.status === 'running' || j.status === 'queued');

  // Stats from catalog
  const totalCollections = catalog?.collections.length || 0;
  const totalNotebooks = catalog?.collections.reduce((acc, c) => acc + c.notebooks.length, 0) || 0;
  const totalGenerations = catalog?.collections.reduce(
    (acc, c) => acc + c.notebooks.reduce((nAcc, n) => nAcc + n.generations.length, 0),
    0
  ) || 0;

  return (
    <div className="space-y-8 animate-in">
      {/* Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text">Bem-vinda, Julia! 👋</h1>
          <p className="mt-1 text-gray-500">Continue seus estudos de onde parou ou comece algo novo.</p>
        </div>
        <div className="flex gap-3">
          <Button variant="primary" onClick={() => navigate('/upload')}>
            <Plus className="h-4 w-4" />
            Novo Upload
          </Button>
          <Button variant="outline" onClick={() => navigate('/disciplinas')}>
            Ver Disciplinas
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Disciplinas"
          value={totalCollections}
          icon={BookOpen}
          color="primary"
          onClick={() => navigate('/disciplinas')}
        />
        <StatCard
          title="Notebooks/Aulas"
          value={totalNotebooks}
          icon={FileText}
          color="rosa.antigo"
          onClick={() => navigate('/disciplinas')}
        />
        <StatCard
          title="Materiais Gerados"
          value={totalGenerations}
          icon={Brain}
          color="rosa.suave"
          onClick={() => navigate('/biblioteca')}
        />
        <StatCard
          title="Em Andamento"
          value={jobs.filter((j) => j.status === 'running' || j.status === 'queued').length}
          icon={Clock}
          color="warning"
          onClick={() => navigate('/operacoes')}
        />
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Resume Study + Recent Activity */}
        <div className="lg:col-span-2 space-y-6">
          {/* Resume Study Card */}
          <ResumeStudyCard onClick={() => navigate('/biblioteca')} />

          {/* Recent Activity */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Atividade Recente</CardTitle>
                  <CardDescription>Últimas operações e gerações</CardDescription>
                </div>
                <Button variant="ghost" size="sm" onClick={() => navigate('/operacoes')}>
                  Ver todas
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {recentJobs.length > 0 ? (
                <div className="space-y-3">
                  {recentJobs.map((job) => (
                    <ActivityItem key={job.id} job={job} />
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <Clock className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                  <p className="font-medium text-text">Nenhuma atividade recente</p>
                  <p className="text-sm text-gray-500 mt-1">Suas operações aparecerão aqui</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Quick Actions + Active Job */}
        <div className="space-y-6">
          {/* Quick Actions */}
          <Card>
            <CardHeader>
              <CardTitle>Ações Rápidas</CardTitle>
              <CardDescription>Comece algo novo rapidamente</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <QuickActionButton
                  icon={ArrowRight}
                  title="Upload de PDF"
                  description="Adicionar material de estudo"
                  onClick={() => navigate('/upload')}
                  color="primary"
                />
                <QuickActionButton
                  icon={Brain}
                  title="Gerar Flashcards"
                  description="Criar cards de memorização"
                  onClick={() => navigate('/biblioteca')}
                  color="rosa.antigo"
                />
                <QuickActionButton
                  icon={FileText}
                  title="Criar Quiz"
                  description="Testar seus conhecimentos"
                  onClick={() => navigate('/biblioteca')}
                  color="rosa.suave"
                />
                <QuickActionButton
                  icon={Brain}
                  title="Gerar Resumo"
                  description="Resumo didático automático"
                  onClick={() => navigate('/biblioteca')}
                  color="warning"
                />
              </div>
            </CardContent>
          </Card>

          {/* Active Job */}
          {activeJob && (
            <Card variant="hover" className="border-primary/50 bg-primary/5">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-primary">Processando...</CardTitle>
                  <Badge variant="warning">{activeJob.status === 'running' ? 'Executando' : 'Na fila'}</Badge>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-text mb-2">{activeJob.operation}</p>
                <div className="h-2 bg-rosa-suave rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary animate-pulse"
                    style={{ width: activeJob.status === 'running' ? '60%' : '10%' }}
                  />
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  Iniciado em {formatShortDate(activeJob.started_at || activeJob.created_at)}
                </p>
              </CardContent>
              <CardFooter>
                <Button variant="outline" size="sm" onClick={() => navigate('/operacoes')}>
                  Acompanhar
                </Button>
              </CardFooter>
            </Card>
          )}

          {/* Upcoming Deadlines / Study Reminders */}
          <Card>
            <CardHeader>
              <CardTitle>Lembretes de Estudo</CardTitle>
              <CardDescription>Mantenha a constância</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <StudyReminder
                  title="Revisão espaçada"
                  description="Revise os flashcards da aula de ontem"
                  action="Revisar agora"
                  onClick={() => navigate('/biblioteca')}
                />
                <StudyReminder
                  title="Quiz pendente"
                  description="Complete o quiz de Biologia Celular"
                  action="Fazer quiz"
                  onClick={() => navigate('/biblioteca')}
                />
                <StudyReminder
                  title="Meta semanal"
                  description="Você completou 3 de 5 sessões esta semana"
                  action="Ver progresso"
                  onClick={() => navigate('/biblioteca')}
                />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

// --- Sub Components ---

interface StatCardProps {
  title: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  onClick: () => void;
}

function StatCard({ title, value, icon: Icon, color, onClick }: StatCardProps) {
  return (
    <Card variant="hover" onClick={onClick}>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-500">{title}</p>
            <p className="text-3xl font-bold text-text mt-1">{value}</p>
          </div>
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center bg-${color}/10 text-${color}`}>
            <Icon className="h-6 w-6" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function ResumeStudyCard({ onClick }: { onClick: () => void }) {
  // In a real app, this would come from the API - last accessed notebook
  const lastNotebook = {
    title: 'Biologia Celular - Aula 3: Mitocôndrias',
    discipline: 'Biologia',
    lastAccess: '2 horas atrás',
    progress: 65,
    nextAction: 'Continuar quiz',
  };

  return (
    <Card className="bg-gradient-to-br from-primary/5 to-rosa-suave/5 border-primary/20" onClick={onClick}>
      <CardContent className="p-6">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-medium">
                Continue estudando
              </span>
              <Badge variant="primary">{lastNotebook.discipline}</Badge>
            </div>
            <h3 className="text-xl font-bold text-text mb-1">{lastNotebook.title}</h3>
            <p className="text-gray-500 text-sm mb-4">
              Último acesso: {lastNotebook.lastAccess} • Progresso: {lastNotebook.progress}%
            </p>
            <div className="h-2 bg-rosa-suave rounded-full overflow-hidden mb-4">
              <div
                className="h-full bg-primary rounded-full transition-all duration-500"
                style={{ width: `${lastNotebook.progress}%` }}
              />
            </div>
          </div>
        </div>
        <div className="flex gap-3 mt-4">
          <Button variant="primary" className="flex-1" onClick={(e) => { e.stopPropagation(); onClick(); }}>
            {lastNotebook.nextAction}
          </Button>
          <Button variant="outline" className="flex-1" onClick={(e) => { e.stopPropagation(); }}>
            Ver todas
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

interface ActivityItemProps {
  job: JobResponse;
}

function ActivityItem({ job }: ActivityItemProps) {
  const statusColors: Record<string, 'success' | 'warning' | 'danger' | 'info'> = {
    completed: 'success',
    running: 'warning',
    queued: 'info',
    failed: 'danger',
    interrupted: 'danger',
  };

  const statusLabels: Record<string, string> = {
    completed: 'Concluído',
    running: 'Executando',
    queued: 'Na fila',
    failed: 'Falhou',
    interrupted: 'Interrompido',
  };

  return (
    <div className="flex items-center gap-4 p-3 rounded-lg hover:bg-rosa-suave/50 transition-colors">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center bg-${statusColors[job.status]}/10 text-${statusColors[job.status]}`}>
        {job.status === 'completed' && <CheckCircle className="h-5 w-5" />}
        {job.status === 'running' && <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />}
        {job.status === 'queued' && <Clock className="h-5 w-5" />}
        {job.status === 'failed' && <AlertTriangle className="h-5 w-5" />}
        {job.status === 'interrupted' && <AlertTriangle className="h-5 w-5" />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-text truncate">{job.operation}</p>
        <p className="text-xs text-gray-500">{formatRelativeTime(job.created_at)}</p>
      </div>
      <Badge variant={statusColors[job.status]}>{statusLabels[job.status]}</Badge>
    </div>
  );
}

interface QuickActionButtonProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  onClick: () => void;
  color: string;
}

function QuickActionButton({ icon: Icon, title, description, onClick, color }: QuickActionButtonProps) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-4 p-4 rounded-xl border border-rosa-suave hover:border-primary/50 hover:bg-primary/5 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2`}
    >
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center bg-${color}/10 text-${color}`}>
        <Icon className="h-5 w-5" />
      </div>
      <div className="flex-1 text-left">
        <p className="font-medium text-text">{title}</p>
        <p className="text-sm text-gray-500">{description}</p>
      </div>
      <ArrowRight className="h-5 w-5 text-gray-400" />
    </button>
  );
}

interface StudyReminderProps {
  title: string;
  description: string;
  action: string;
  onClick: () => void;
}

function StudyReminder({ title, description, action, onClick }: StudyReminderProps) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center justify-between p-3 rounded-lg hover:bg-rosa-suave/50 transition-colors text-left"
    >
      <div>
        <p className="font-medium text-text">{title}</p>
        <p className="text-sm text-gray-500">{description}</p>
      </div>
      <span className="text-sm font-medium text-primary">{action}</span>
    </button>
  );
}