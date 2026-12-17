import {PrivatePdfLink} from '../study/PrivatePdfLink';
import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRightLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  HelpCircle,
  Layers,
  Pencil,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { DEMO_DATA_LABEL } from '../../data/initialData';
import { academicWorkspaceService } from '../../services/academicWorkspaceService';
import {
  Subject,
  SubjectTopic,
  TopicMaterialKind,
  TopicSource,
  TopicStudyMaterial,
} from '../../types/study';
import { formatDateDots } from '../../utils/date';
import { MarkdownContent } from '../study/MarkdownContent';
import { Modal } from '../ui/Modal';

interface TopicDetailSectionProps {
  subject: Subject;
  topic: SubjectTopic;
  onBackToSubjects: () => void;
  onBackToSubject: () => void;
  onOpenRenameTopic: () => void;
  onOpenMoveTopic: () => void;
  onToggleArchiveTopic: () => void;
}

const MATERIAL_KIND_FILTERS: Array<'Todos' | TopicMaterialKind> = [
  'Todos',
  'Resumo',
  'Questões',
  'Flashcards',
];

export function TopicDetailSection({
  subject,
  topic,
  onBackToSubjects,
  onBackToSubject,
  onOpenRenameTopic,
  onOpenMoveTopic,
  onToggleArchiveTopic,
}: TopicDetailSectionProps) {
  const {
    remote,
    addTopicSources,
    renameTopicSource,
    deleteTopicSource,
    addTopicMaterial,
    deleteTopicMaterial,
  } = useStudy();

  const sources = topic.sources ?? [];
  const materials = topic.generatedMaterials ?? [];

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Modais de fontes
  const [viewingSource, setViewingSource] = useState<TopicSource | null>(null);
  const [renamingSource, setRenamingSource] = useState<TopicSource | null>(null);
  const [sourceDraftTitle, setSourceDraftTitle] = useState('');
  const [deletingSource, setDeletingSource] = useState<TopicSource | null>(null);

  // Filtro e geração sob demanda de materiais
  const [kindFilter, setKindFilter] = useState<'Todos' | TopicMaterialKind>('Todos');
  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const [genKind, setGenKind] = useState<TopicMaterialKind>('Resumo');
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);
  const [genFocusNote, setGenFocusNote] = useState('');
  const [genError, setGenError] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  // Visualizador interativo de materiais
  const [viewingMaterial, setViewingMaterial] = useState<TopicStudyMaterial | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [revealedQuestions, setRevealedQuestions] = useState<Record<string, boolean>>({});
  const [flashcardIndex, setFlashcardIndex] = useState(0);
  const [flashcardFlipped, setFlashcardFlipped] = useState(false);

  const filteredMaterials = useMemo(() => {
    if (kindFilter === 'Todos') return materials;
    return materials.filter((m) => m.kind === kindFilter);
  }, [materials, kindFilter]);

  const handleUploadPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setUploadError(null);
    const pdfFiles = files.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );

    if (pdfFiles.length === 0) {
      setUploadError('Selecione apenas arquivos no formato PDF.');
      return;
    }

    const uploaded: TopicSource[] = [];
    for (const file of pdfFiles) {
      const source = await academicWorkspaceService.uploadPdfSource(topic.id, file);
      uploaded.push(source);
    }

    // Adiciona apenas às fontes originais — nunca inicia geração automática de materiais
    addTopicSources(subject.id, topic.id, uploaded);
    setUploadNotice(
      uploaded.length === 1
        ? `PDF "${uploaded[0].title}" adicionado às fontes originais. Nenhum material foi gerado automaticamente.`
        : `${uploaded.length} PDFs adicionados às fontes originais. Nenhum material foi gerado automaticamente.`
    );
  };

  const openGenerateModal = (presetKind?: TopicMaterialKind) => {
    setGenKind(presetKind ?? 'Resumo');
    setSelectedSourceIds(sources.map((s) => s.id));
    setGenFocusNote('');
    setGenError('');
    setIsGenerateOpen(true);
  };

  const toggleSourceSelection = (sourceId: string) => {
    setGenError('');
    setSelectedSourceIds((prev) =>
      prev.includes(sourceId) ? prev.filter((id) => id !== sourceId) : [...prev, sourceId]
    );
  };

  const handleGenerateMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenSources = sources.filter((s) => selectedSourceIds.includes(s.id));
    if (chosenSources.length === 0) {
      setGenError('Selecione pelo menos uma fonte PDF para gerar o material.');
      return;
    }

    setIsGenerating(true);
    try {
      const created = await academicWorkspaceService.generateMaterialOnDemand({
        subject,
        topic,
        kind: genKind,
        selectedSources: chosenSources,
        focusNote: genFocusNote,
      });
      addTopicMaterial(subject.id, topic.id, created);
      setIsGenerateOpen(false);
      setKindFilter('Todos');
    } finally {
      setIsGenerating(false);
    }
  };

  const openMaterialViewer = (mat: TopicStudyMaterial) => {
    setSelectedAnswers({});
    setRevealedQuestions({});
    setFlashcardIndex(0);
    setFlashcardFlipped(false);
    setViewingMaterial(mat);
  };

  const handleRenameSourceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingSource || !sourceDraftTitle.trim()) return;
    renameTopicSource(subject.id, topic.id, renamingSource.id, sourceDraftTitle.trim());
    setRenamingSource(null);
  };

  const getKindIcon = (kind: TopicMaterialKind) => {
    switch (kind) {
      case 'Questões':
        return HelpCircle;
      case 'Flashcards':
        return Layers;
      case 'Resumo':
      default:
        return BookOpen;
    }
  };

  return (
    <div className="space-y-6">
      {/* Navegação estrutural */}
      <nav aria-label="Localização do tópico" className="flex flex-wrap items-center gap-2 text-[13px] text-[#526074]">
        <button
          type="button"
          onClick={onBackToSubjects}
          className="font-semibold text-[#3B599A] hover:underline cursor-pointer"
        >
          Disciplinas
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-[#7C90BC]" />
        <button
          type="button"
          onClick={onBackToSubject}
          className="font-semibold text-[#3B599A] hover:underline cursor-pointer truncate max-w-[200px]"
        >
          {subject.name}
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-[#7C90BC]" />
        <span className="font-bold text-[#344052] truncate max-w-[260px]">{topic.title}</span>
      </nav>

      {/* Cabeçalho do tópico (Notebook) */}
      <section className="rounded-[10px] bg-white p-5 sm:p-6 border border-[#D6DDE6]/70">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold text-[#526074]">
              <button
                type="button"
                onClick={onBackToSubject}
                className="inline-flex items-center gap-1.5 text-[#3B599A] hover:underline cursor-pointer mr-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar para {subject.code}</span>
              </button>
              {topic.archived && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#A52F48]">Arquivado</span>
                </>
              )}
            </div>

            <h1 className="text-[22px] font-bold text-[#344052] leading-7 mt-2">
              {topic.title}
            </h1>
            {topic.notes && (
              <p className="text-[13.5px] text-[#526074] mt-1.5 leading-5">{topic.notes}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button hidden={remote} disabled={remote}
              type="button"
              onClick={onOpenRenameTopic}
              className="lt-btn lt-btn--subtle !min-h-[38px] !px-3.5"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Renomear</span>
            </button>
            <button hidden={remote} disabled={remote}
              type="button"
              onClick={onOpenMoveTopic}
              className="lt-btn lt-btn--subtle !min-h-[38px] !px-3.5"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Mover</span>
            </button>
            <button hidden={remote} disabled={remote}
              type="button"
              onClick={onToggleArchiveTopic}
              className="lt-btn lt-btn--subtle !min-h-[38px] !px-3.5"
            >
              {topic.archived ? (
                <>
                  <ArchiveRestore className="w-3.5 h-3.5" />
                  <span>Restaurar</span>
                </>
              ) : (
                <>
                  <Archive className="w-3.5 h-3.5" />
                  <span>Arquivar</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Seção 1: Fontes originais (PDFs) */}
      <section
        aria-labelledby="heading-sources"
        className="rounded-[10px] bg-white p-5 sm:p-6 border border-[#D6DDE6]/70 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 id="heading-sources" className="text-[16px] font-bold text-[#344052]">
              1. Fontes originais
            </h2>
            <p className="text-[13px] text-[#526074] mt-0.5">
              Documentos PDF associados a este tópico. O envio apenas salva a fonte, sem gerar materiais automaticamente.
            </p>
          </div>

          <div className="shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              multiple
              disabled={remote}
              onChange={handleUploadPdf}
              className="sr-only"
              aria-label="Enviar arquivos PDF para fontes originais"
            />
            <button hidden={remote} disabled={remote}
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="lt-btn lt-btn--secondary !min-h-[40px] !px-5 text-[13px]"
            >
              <Upload className="w-4 h-4" />
              <span>Enviar PDF</span>
            </button>
          </div>
        </div>

        {uploadNotice && (
          <div
            role="status"
            className="rounded-[10px] bg-[#EAF0F5] text-[#25354F] px-4 py-3 text-[13px] font-medium flex items-center justify-between gap-3"
          >
            <span>{uploadNotice}</span>
            <button
              type="button"
              onClick={() => setUploadNotice(null)}
              className="text-[12px] font-bold text-[#3B599A] hover:underline cursor-pointer shrink-0"
            >
              Dispensar
            </button>
          </div>
        )}

        {uploadError && (
          <p role="alert" className="text-[13px] font-semibold text-[#A52F48]">
            {uploadError}
          </p>
        )}

        {sources.length === 0 ? (
          <div className="rounded-[10px] bg-[#F6F5FA] px-5 py-7 text-center">
            <FileText className="w-6 h-6 text-[#7C90BC] mx-auto" />
            <p className="mt-2 text-[14px] font-semibold text-[#344052]">
              Nenhuma fonte PDF enviada neste tópico
            </p>
            <p className="mt-1 text-[13px] text-[#526074]">
              Envie seus arquivos PDF originais para organizá-los e utilizá-los quando desejar.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#D6DDE6]/70">
            {sources.map((src) => (
              <li
                key={src.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-[10px] bg-[#EAF0F5] text-[#3B599A] grid place-items-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14px] font-bold text-[#344052] truncate" title={src.title}>
                      {src.title}
                    </p>
                    <p className="text-[12px] text-[#526074] tabular-nums mt-0.5 truncate">
                      {src.fileName} · {src.sizeLabel}
                      {src.pageCount ? ` · ${src.pageCount} págs` : ''} · {formatDateDots(src.uploadedAt)}
                      {src.isDemo ? ' · Demonstrativo' : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewingSource(src)}
                    className="lt-btn lt-btn--subtle !min-h-[36px] !px-3"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Visualizar</span>
                  </button>
                  <button hidden={remote} disabled={remote}
                    type="button"
                    onClick={() => {
                      setRenamingSource(src);
                      setSourceDraftTitle(src.title);
                    }}
                    className="lt-btn lt-btn--subtle !min-h-[36px] !px-3"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Renomear</span>
                  </button>
                  <button hidden={remote} disabled={remote}
                    type="button"
                    onClick={() => setDeletingSource(src)}
                    aria-label={`Remover fonte ${src.title}`}
                    className="lt-btn lt-btn--subtle !min-h-[36px] !px-3 !text-[#A52F48] hover:!bg-[#FCE8EC]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remover</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Seção 2: Materiais de estudo (Resumos, Questões, Flashcards) */}
      <section
        aria-labelledby="heading-topic-materials"
        className="rounded-[10px] bg-white p-5 sm:p-6 border border-[#D6DDE6]/70 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 id="heading-topic-materials" className="text-[16px] font-bold text-[#344052]">
              2. Materiais de estudo
            </h2>
            <p className="text-[13px] text-[#526074] mt-0.5">
              Resumos, questões e flashcards gerados sob demanda a partir das fontes escolhidas por você.
            </p>
          </div>

          <button hidden={remote} disabled={remote}
            type="button"
            onClick={() => openGenerateModal()}
            className="lt-btn lt-btn--primary !min-h-[40px] !px-5 text-[13px] self-start sm:self-auto"
          >
            <Sparkles className="w-4 h-4" />
            <span>Gerar material</span>
          </button>
        </div>

        {/* Filtro por tipo de material */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {MATERIAL_KIND_FILTERS.map((kind) => {
            const active = kindFilter === kind;
            return (
              <button
                key={kind}
                type="button"
                onClick={() => setKindFilter(kind)}
                className={`px-3.5 py-1.5 rounded-[8px] text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#3B599A] text-white'
                    : 'bg-[#F6F5FA] text-[#526074] hover:text-[#344052] hover:bg-[#EAF0F5]'
                }`}
              >
                {kind === 'Resumo' ? 'Resumos' : kind}
              </button>
            );
          })}
        </div>

        {filteredMaterials.length === 0 ? (
          <div className="rounded-[10px] bg-[#F6F5FA] px-5 py-7 text-center">
            <BookOpen className="w-6 h-6 text-[#7C90BC] mx-auto" />
            <p className="mt-2 text-[14px] font-semibold text-[#344052]">
              Nenhum material nesta visualização
            </p>
            <p className="mt-1 text-[13px] text-[#526074]">
              {sources.length === 0
                ? 'Envie ao menos um PDF em Fontes originais para gerar resumos, questões ou flashcards.'
                : 'Clique em "Gerar material" para escolher o tipo de recurso e as fontes desejadas.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredMaterials.map((mat) => {
              const Icon = getKindIcon(mat.kind);
              const itemSummary =
                mat.kind === 'Questões'
                  ? `${mat.questions?.length ?? 0} questões`
                  : mat.kind === 'Flashcards'
                    ? `${mat.flashcards?.length ?? 0} flashcards`
                    : `${mat.summaryPoints?.length ?? 1} pontos-chave`;

              return (
                <article
                  key={mat.id}
                  className="rounded-[10px] bg-[#F6F5FA] p-4 border border-[#D6DDE6]/70 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-[10px] bg-white text-[#3B599A] grid place-items-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11.5px] font-semibold text-[#526074]">
                        {mat.kind} · {itemSummary} · {formatDateDots(mat.createdAt)}
                      </p>
                      <h3 className="text-[14px] font-bold text-[#344052] leading-5 mt-0.5">
                        {mat.title}
                      </h3>
                      <p className="text-[12px] text-[#526074] mt-1 truncate">
                        Fontes: {mat.sourceTitles.join(', ')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#D6DDE6]/60">
                    <span className="text-[11.5px] text-[#526074]">
                      {mat.isDemo ? 'Demonstrativo fictício' : 'Gerado nesta sessão'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button hidden={remote} disabled={remote}
                        type="button"
                        onClick={() => deleteTopicMaterial(subject.id, topic.id, mat.id)}
                        aria-label={`Excluir material ${mat.title}`}
                        className="w-8 h-8 rounded-[8px] grid place-items-center text-[#526074] hover:text-[#A52F48] hover:bg-[#FCE8EC] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openMaterialViewer(mat)}
                        className="lt-btn lt-btn--primary !min-h-[34px] !py-1 !px-4 text-[12.5px]"
                      >
                        Abrir
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <p className="text-[12px] text-[#526074] text-right">
        {DEMO_DATA_LABEL}
      </p>

      {/* Modal: Visualizador de fonte PDF */}
      <Modal
        open={Boolean(viewingSource)}
        onClose={() => setViewingSource(null)}
        title={viewingSource?.title ?? 'Fonte PDF'}
      >
        {viewingSource && (
          <div className="space-y-4">
            <div className="text-[12.5px] font-semibold text-[#526074] space-y-1">
              <p>Arquivo: {viewingSource.fileName}</p>
              <p className="tabular-nums">
                Tamanho: {viewingSource.sizeLabel}
                {viewingSource.pageCount ? ` · ${viewingSource.pageCount} páginas` : ''} · Enviado em{' '}
                {formatDateDots(viewingSource.uploadedAt)}
              </p>
            </div>

            {!viewingSource.isDemo && !viewingSource.localObjectUrl ? <PrivatePdfLink source={viewingSource}/> : viewingSource.localObjectUrl ? (
              <div className="rounded-[10px] overflow-hidden border border-[#D6DDE6] bg-[#F6F5FA]">
                <iframe
                  src={viewingSource.localObjectUrl}
                  title={`Pré-visualização de ${viewingSource.title}`}
                  className="w-full h-[360px]"
                />
              </div>
            ) : (
              <div className="rounded-[10px] bg-[#F6F5FA] p-4 border border-[#D6DDE6]/70 space-y-2">
                <p className="text-[12px] font-bold text-[#3B599A]">
                  {viewingSource.isDemo
                    ? 'Registro documental demonstrativo (arquivo PDF binário não anexado)'
                    : 'Anotação de referência do documento'}
                </p>
                <p className="text-[13.5px] text-[#344052] leading-6">
                  {viewingSource.previewText}
                </p>
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setViewingSource(null)}
                className="lt-btn lt-btn--primary !min-h-[40px]"
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Renomear fonte */}
      <Modal
        open={Boolean(renamingSource)}
        onClose={() => setRenamingSource(null)}
        title="Renomear fonte original"
      >
        <form onSubmit={handleRenameSourceSubmit} className="space-y-4">
          <div>
            <label htmlFor="rename-src-title" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
              Nome de exibição da fonte
            </label>
            <input
              id="rename-src-title"
              type="text"
              value={sourceDraftTitle}
              onChange={(e) => setSourceDraftTitle(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px] text-[#344052]"
            />
          </div>
          <div className="pt-2 flex justify-end gap-3">
            <button hidden={remote} disabled={remote}
              type="button"
              onClick={() => setRenamingSource(null)}
              className="lt-btn lt-btn--subtle !min-h-[42px] !px-5 !rounded-full"
            >
              Cancelar
            </button>
            <button hidden={remote} disabled={remote} type="submit" className="lt-btn lt-btn--primary !min-h-[42px]">
              Salvar nome
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Confirmar remoção de fonte */}
      <Modal
        open={Boolean(deletingSource)}
        onClose={() => setDeletingSource(null)}
        title="Remover fonte original"
      >
        {deletingSource && (() => {
          const referencingCount = materials.filter((m) =>
            m.sourceIds.includes(deletingSource.id)
          ).length;
          return (
            <div className="space-y-4">
              <p className="text-[13.5px] text-[#344052] leading-5">
                Deseja excluir permanentemente o documento <strong>{deletingSource.title}</strong> deste tópico?
              </p>
              <p className="text-[12.5px] text-[#526074] leading-5">
                Esta remoção é definitiva e o arquivo excluído não poderá ser recuperado.
                {referencingCount > 0
                  ? ` ${referencingCount} material(is) de estudo vinculados a esta fonte permanecerão salvos no tópico.`
                  : ''}
              </p>
              <div className="pt-2 flex justify-end gap-3">
                <button hidden={remote} disabled={remote}
                  type="button"
                  onClick={() => setDeletingSource(null)}
                  className="lt-btn lt-btn--subtle !min-h-[42px] !px-5 !rounded-full"
                >
                  Cancelar
                </button>
                <button hidden={remote} disabled={remote}
                  type="button"
                  onClick={() => {
                    deleteTopicSource(subject.id, topic.id, deletingSource.id);
                    setDeletingSource(null);
                  }}
                  className="lt-btn !min-h-[42px] !px-5 bg-[#A52F48] text-white hover:bg-[#8E253B]"
                >
                  Excluir fonte
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Modal: Gerar material sob demanda */}
      <Modal
        open={isGenerateOpen}
        onClose={() => setIsGenerateOpen(false)}
        title="Gerar material sob demanda"
      >
        <form onSubmit={handleGenerateMaterial} className="space-y-4">
          <div>
            <span className="block text-[13px] font-semibold text-[#344052] mb-2">
              1. Escolha o tipo de material
            </span>
            <div className="grid grid-cols-3 gap-2.5">
              {(['Resumo', 'Questões', 'Flashcards'] as TopicMaterialKind[]).map((kind) => {
                const selected = genKind === kind;
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setGenKind(kind)}
                    aria-pressed={selected}
                    className={`min-h-[42px] px-3 py-2 rounded-[10px] text-[13px] font-semibold border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#3B599A] text-white border-[#3B599A]'
                        : 'bg-[#F6F5FA] text-[#344052] border-[#D6DDE6] hover:bg-[#EAF0F5]'
                    }`}
                  >
                    {kind}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[13px] font-semibold text-[#344052]">
                2. Selecione quais fontes PDF serão utilizadas
              </span>
              {sources.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedSourceIds(
                      selectedSourceIds.length === sources.length ? [] : sources.map((s) => s.id)
                    )
                  }
                  className="text-[12px] font-semibold text-[#3B599A] hover:underline cursor-pointer"
                >
                  {selectedSourceIds.length === sources.length ? 'Desmarcar todas' : 'Selecionar todas'}
                </button>
              )}
            </div>

            {sources.length === 0 ? (
              <div className="rounded-[10px] bg-[#FCE8EC] text-[#A52F48] p-3.5 text-[13px]">
                Este tópico ainda não possui arquivos PDF. Envie ao menos uma fonte antes de gerar materiais.
              </div>
            ) : (
              <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1">
                {sources.map((src) => {
                  const checked = selectedSourceIds.includes(src.id);
                  return (
                    <label
                      key={src.id}
                      className={`flex items-start gap-3 p-3 rounded-[10px] border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#EAF0F5]/70 border-[#3B599A]'
                          : 'bg-[#F6F5FA] border-[#D6DDE6]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSourceSelection(src.id)}
                        className="mt-0.5 w-4 h-4 accent-[#3B599A]"
                      />
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-[#344052] truncate">{src.title}</p>
                        <p className="text-[11.5px] text-[#526074] truncate">{src.fileName}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="gen-focus" className="block text-[13px] font-semibold text-[#344052] mb-1.5">
              Direcionamento opcional (ex.: foco clínico, comparações)
            </label>
            <input
              id="gen-focus"
              type="text"
              value={genFocusNote}
              onChange={(e) => setGenFocusNote(e.target.value)}
              placeholder="Ex.: Priorizar correlações clínicas e diagnóstico"
              className="w-full min-h-[44px] px-3 py-2 border border-[#697484] rounded-[10px] text-[14px] text-[#344052]"
            />
          </div>

          {genError && <p className="text-[12.5px] font-semibold text-[#A52F48]">{genError}</p>}

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsGenerateOpen(false)}
              className="lt-btn lt-btn--subtle !min-h-[44px] !px-5 !rounded-full"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={sources.length === 0 || isGenerating}
              className="lt-btn lt-btn--primary"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isGenerating ? 'Gerando...' : `Gerar ${genKind}`}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Visualizador interativo de material (Resumo / Questões / Flashcards) */}
      <Modal
        open={Boolean(viewingMaterial)}
        onClose={() => setViewingMaterial(null)}
        title={viewingMaterial?.title ?? 'Material de Estudo'}
      >
        {viewingMaterial && (
          <div className="space-y-4">
            <p className="text-[12.5px] font-semibold text-[#526074]">
              {viewingMaterial.kind} · Fontes: {viewingMaterial.sourceTitles.join(', ')}
              {viewingMaterial.isDemo ? ' · Dados demonstrativos fictícios' : ''}
            </p>

            {viewingMaterial.kind === 'Resumo' && (
              <div className="space-y-3">
                {viewingMaterial.summaryBody && (
                  <MarkdownContent content={viewingMaterial.summaryBody} textSize="sm" />
                )}
                {viewingMaterial.summaryPoints &&
                  viewingMaterial.summaryPoints.length > 0 &&
                  !viewingMaterial.summaryBody?.includes('##') && (
                    <div className="rounded-[10px] bg-[#F6F5FA] p-4 border border-[#D6DDE6]/70 space-y-2">
                      <p className="text-[12px] font-bold text-[#3B599A]">Pontos-chave</p>
                      <ul className="space-y-2">
                        {viewingMaterial.summaryPoints.map((pt, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-[13.5px] text-[#344052]">
                            <Check className="w-4 h-4 text-[#3B599A] shrink-0 mt-0.5" />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
              </div>
            )}

            {viewingMaterial.kind === 'Questões' && (
              <div className="space-y-4 max-h-[55vh] overflow-y-auto pr-1">
                {(viewingMaterial.questions ?? []).map((q, qIdx) => {
                  const chosen = selectedAnswers[q.id];
                  const revealed = revealedQuestions[q.id];
                  return (
                    <div
                      key={q.id}
                      className="rounded-[10px] bg-[#F6F5FA] p-4 border border-[#D6DDE6]/70 space-y-3"
                    >
                      <p className="text-[13.5px] font-bold text-[#344052] leading-5">
                        {qIdx + 1}. {q.prompt}
                      </p>
                      <div className="space-y-2">
                        {q.options.map((opt, oIdx) => {
                          const isChosen = chosen === oIdx;
                          const isCorrect = oIdx === q.correctIndex;
                          let style = 'bg-white border-[#D6DDE6] text-[#344052] hover:bg-[#EAF0F5]';
                          if (revealed && isCorrect) {
                            style = 'bg-[#E7F4EC] border-[#26734D] text-[#1D593B] font-semibold';
                          } else if (revealed && isChosen && !isCorrect) {
                            style = 'bg-[#FCE8EC] border-[#A52F48] text-[#A52F48]';
                          } else if (isChosen) {
                            style = 'bg-[#E4EAF5] border-[#3B599A] text-[#25354F] font-semibold';
                          }
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() =>
                                setSelectedAnswers((prev) => ({ ...prev, [q.id]: oIdx }))
                              }
                              className={`w-full text-left px-3 py-2.5 rounded-[8px] border text-[13px] transition-colors cursor-pointer ${style}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedQuestions((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                          }
                          className="text-[12.5px] font-bold text-[#3B599A] hover:underline cursor-pointer"
                        >
                          {revealed ? 'Ocultar resposta' : 'Conferir resposta'}
                        </button>
                      </div>
                      {revealed && (
                        <p className="text-[12.5px] text-[#526074] bg-white rounded-[8px] p-3 border border-[#D6DDE6]">
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {viewingMaterial.kind === 'Flashcards' && (() => {
              const cards = viewingMaterial.flashcards ?? [];
              const current = cards[flashcardIndex];
              if (!current) {
                return <p className="text-[13px] text-[#526074]">Nenhum flashcard disponível.</p>;
              }
              return (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => setFlashcardFlipped((f) => !f)}
                    className="w-full min-h-[160px] rounded-[12px] p-6 text-left border border-[#D6DDE6] bg-[#F6F5FA] hover:bg-[#EAF0F5]/60 transition-colors cursor-pointer flex flex-col justify-between gap-4"
                  >
                    <span className="text-[11.5px] font-bold uppercase tracking-wide text-[#3B599A]">
                      {flashcardFlipped ? 'Verso (Resposta)' : 'Frente (Pergunta)'}
                    </span>
                    <p className="text-[15px] font-semibold text-[#344052] leading-6">
                      {flashcardFlipped ? current.back : current.front}
                    </p>
                    <span className="text-[12px] text-[#526074]">
                      Clique no cartão para virar
                    </span>
                  </button>

                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      disabled={flashcardIndex === 0}
                      onClick={() => {
                        setFlashcardIndex((i) => Math.max(0, i - 1));
                        setFlashcardFlipped(false);
                      }}
                      className="lt-btn lt-btn--subtle !min-h-[38px] !px-3.5 disabled:opacity-50"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Anterior</span>
                    </button>
                    <span className="text-[12.5px] font-semibold text-[#526074] tabular-nums">
                      {flashcardIndex + 1} de {cards.length}
                    </span>
                    <button
                      type="button"
                      disabled={flashcardIndex >= cards.length - 1}
                      onClick={() => {
                        setFlashcardIndex((i) => Math.min(cards.length - 1, i + 1));
                        setFlashcardFlipped(false);
                      }}
                      className="lt-btn lt-btn--subtle !min-h-[38px] !px-3.5 disabled:opacity-50"
                    >
                      <span>Próximo</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })()}

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setViewingMaterial(null)}
                className="lt-btn lt-btn--primary !min-h-[40px]"
              >
                Fechar
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
