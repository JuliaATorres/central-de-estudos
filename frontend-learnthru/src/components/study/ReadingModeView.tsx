import {PrivatePdfLink} from './PrivatePdfLink';
import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  FileText,
  Maximize2,
  Minimize2,
  Type,
} from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { DEMO_DATA_LABEL } from '../../data/initialData';
import { Subject, SubjectTopic, TopicSource, TopicStudyMaterial } from '../../types/study';
import { formatDateDots } from '../../utils/date';
import { Modal } from '../ui/Modal';
import { MarkdownContent, ReadingTextSize } from './MarkdownContent';

export interface StudyCatalogItem {
  material: TopicStudyMaterial;
  subject: Subject;
  topic: SubjectTopic;
  linkedSources: TopicSource[];
}

interface ReadingModeViewProps {
  item: StudyCatalogItem;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  onExit: () => void;
  onCompleteReading: (payload: {
    subjectId: string;
    topicId: string;
    materialId: string;
    minutes: number;
    startedAtISO: string;
  }) => void;
}

export function ReadingModeView({
  item,
  focusMode,
  onToggleFocusMode,
  onExit,
  onCompleteReading,
}: ReadingModeViewProps) {
  const { material, subject, topic, linkedSources } = item;
  const startedAtRef = useRef<number>(Date.now());
  const startedAtISORef = useRef<string>(new Date().toISOString());

  const { state } = useStudy();
  const [textSize, setTextSize] = useState<ReadingTextSize>(
    () => state.preferences?.studyTextSize ?? 'md'
  );
  const [viewingSource, setViewingSource] = useState<TopicSource | null>(null);
  const [recorded, setRecorded] = useState(false);

  const markdownContent = useMemo(() => {
    if (material.summaryBody && material.summaryBody.trim()) {
      const hasHeading = material.summaryBody.trim().startsWith('#');
      if (hasHeading) return material.summaryBody;
      const pointsBlock =
        material.summaryPoints && material.summaryPoints.length > 0
          ? `\n\n## Pontos-chave\n\n${material.summaryPoints.map((p) => `- ${p}`).join('\n')}`
          : '';
      return `# ${material.title}\n\n${material.summaryBody}${pointsBlock}`;
    }

    if (material.summaryPoints && material.summaryPoints.length > 0) {
      return `# ${material.title}\n\n${material.summaryPoints.map((p) => `- ${p}`).join('\n')}`;
    }

    return `# ${material.title}\n\nNenhum conteúdo disponível neste resumo.`;
  }, [material]);

  const handleRecordReading = () => {
    if (recorded) return;
    const elapsedMinutes = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 60000));
    onCompleteReading({
      subjectId: subject.id,
      topicId: topic.id,
      materialId: material.id,
      minutes: elapsedMinutes,
      startedAtISO: startedAtISORef.current,
    });
    setRecorded(true);
  };

  return (
    <div className="space-y-5">
      {/* Barra superior de controle da leitura */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 sm:px-5 rounded-[10px] border border-[#D6DDE6]/70">
        <button
          type="button"
          onClick={onExit}
          className="lt-btn lt-btn--subtle !min-h-[38px] !px-3.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar aos materiais</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {/* Controle de tamanho do texto */}
          <div
            className="inline-flex items-center gap-1 bg-[#F6F5FA] p-1 rounded-[8px] border border-[#D6DDE6]/60"
            role="group"
            aria-label="Tamanho do texto"
          >
            <Type className="w-3.5 h-3.5 text-[#526074] mx-1.5" aria-hidden="true" />
            {(
              [
                { id: 'sm', label: 'A-' },
                { id: 'md', label: 'A' },
                { id: 'lg', label: 'A+' },
              ] as const
            ).map((opt) => {
              const active = textSize === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTextSize(opt.id)}
                  aria-pressed={active}
                  aria-label={`Texto ${opt.id === 'sm' ? 'pequeno' : opt.id === 'md' ? 'médio' : 'grande'}`}
                  className={`min-w-[32px] h-7 px-2 rounded-[6px] text-[12px] font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#3B599A] text-white'
                      : 'text-[#526074] hover:text-[#344052] hover:bg-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleFocusMode}
            className={`lt-btn !min-h-[38px] !px-4 text-[12.5px] ${
              focusMode ? 'lt-btn--primary' : 'lt-btn--secondary'
            }`}
          >
            {focusMode ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Sair do modo de concentração</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Modo de concentração</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Área principal de leitura em Markdown */}
      <article className="rounded-[10px] bg-white p-5 sm:p-8 border border-[#D6DDE6]/70 space-y-6">
        <header className="pb-4 border-b border-[#D6DDE6]/70">
          <p className="text-[12.5px] font-semibold text-[#526074]">
            {subject.code} · {subject.name} · {topic.title}
          </p>
          <p className="text-[12px] text-[#526074] mt-1 tabular-nums">
            Atualizado em {formatDateDots(material.createdAt)}
            {material.isDemo ? ` · ${DEMO_DATA_LABEL}` : ''}
          </p>
        </header>

        <MarkdownContent content={markdownContent} textSize={textSize} />

        {/* Fontes originais associadas */}
        <section
          aria-label="Fontes associadas"
          className="pt-5 border-t border-[#D6DDE6]/70 space-y-3"
        >
          <h3 className="text-[14px] font-bold text-[#344052]">Fontes originais associadas</h3>

          {linkedSources.length === 0 && material.sourceTitles.length === 0 ? (
            <p className="text-[13px] text-[#526074]">Nenhuma fonte associada a este resumo.</p>
          ) : (
            <ul className="space-y-2">
              {linkedSources.map((src) => (
                <li
                  key={src.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6]/60"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-[#3B599A] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-[#344052] truncate">{src.title}</p>
                      <p className="text-[11.5px] text-[#526074] truncate">
                        {src.fileName} · {src.sizeLabel}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewingSource(src)}
                    className="lt-btn lt-btn--subtle !min-h-[34px] !px-3 self-start sm:self-auto"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Abrir fonte original</span>
                  </button>
                </li>
              ))}

              {linkedSources.length === 0 &&
                material.sourceTitles.map((title, idx) => (
                  <li
                    key={idx}
                    className="flex items-center gap-2.5 p-3 rounded-[10px] bg-[#F6F5FA] border border-[#D6DDE6]/60 text-[13px] text-[#526074]"
                  >
                    <FileText className="w-4 h-4 text-[#7C90BC] shrink-0" />
                    <span>{title} (fonte não disponível neste tópico)</span>
                  </li>
                ))}
            </ul>
          )}
        </section>

        <footer className="pt-4 border-t border-[#D6DDE6]/70 flex flex-wrap items-center justify-between gap-3">
          {recorded ? (
            <p role="status" className="text-[13px] font-semibold text-[#26734D] flex items-center gap-1.5">
              <Check className="w-4 h-4" />
              <span>Leitura registrada no histórico da sessão.</span>
            </p>
          ) : (
            <p className="text-[12.5px] text-[#526074]">
              Se desejar registrar este tempo de leitura no seu histórico, clique ao lado.
            </p>
          )}

          <button
            type="button"
            disabled={recorded}
            onClick={handleRecordReading}
            className="lt-btn lt-btn--primary !min-h-[40px] !px-5 text-[13px]"
          >
            <Check className="w-4 h-4" />
            <span>{recorded ? 'Leitura registrada' : 'Registrar leitura concluída'}</span>
          </button>
        </footer>
      </article>

      {/* Modal de visualização da fonte original */}
      <Modal
        open={Boolean(viewingSource)}
        onClose={() => setViewingSource(null)}
        title={viewingSource?.title ?? 'Fonte original'}
      >
        {viewingSource && (
          <div className="space-y-4">
            <p className="text-[12.5px] font-semibold text-[#526074] tabular-nums">
              {viewingSource.fileName} · {viewingSource.sizeLabel}
              {viewingSource.pageCount ? ` · ${viewingSource.pageCount} páginas` : ''}
            </p>

            {!viewingSource.isDemo && !viewingSource.localObjectUrl ? <PrivatePdfLink source={viewingSource}/> : viewingSource.localObjectUrl ? (
              <div className="rounded-[10px] overflow-hidden border border-[#D6DDE6] bg-[#F6F5FA]">
                <iframe
                  src={viewingSource.localObjectUrl}
                  title={`Documento ${viewingSource.title}`}
                  className="w-full h-[380px]"
                />
              </div>
            ) : (
              <div className="rounded-[10px] bg-[#F6F5FA] p-4 border border-[#D6DDE6]/70 space-y-1.5">
                <p className="text-[12px] font-bold text-[#3B599A]">
                  {viewingSource.isDemo
                    ? 'Nota descritiva (arquivo PDF binário não anexado nos dados demonstrativos)'
                    : 'Nota de referência da fonte'}
                </p>
                <p className="text-[13.5px] text-[#344052] leading-6">{viewingSource.previewText}</p>
              </div>
            )}

            <div className="flex justify-end">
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
    </div>
  );
}
