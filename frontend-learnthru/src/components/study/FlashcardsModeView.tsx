import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  RotateCcw,
  Shuffle,
} from 'lucide-react';
import { DEMO_DATA_LABEL } from '../../data/initialData';
import { StudyCatalogItem } from './ReadingModeView';

interface PreparedFlashcard {
  id: string;
  front: string;
  back: string;
  subjectId: string;
  subjectCode: string;
  topicId: string;
  materialId: string;
  materialTitle: string;
  isDemo?: boolean;
}

type SelfAssessment = 'known' | 'review';

interface FlashcardsModeViewProps {
  items: StudyCatalogItem[];
  focusMode: boolean;
  onToggleFocusMode: () => void;
  onExit: () => void;
  onCompleteSession: (payload: {
    subjectId: string;
    topicId?: string;
    materialIds: string[];
    minutes: number;
    startedAtISO: string;
    cardsReviewed: number;
    selfAssessedKnown: number;
    selfAssessedReview: number;
  }) => void;
}

function shuffleCards<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildDeck(items: StudyCatalogItem[]): PreparedFlashcard[] {
  const deck: PreparedFlashcard[] = [];
  for (const item of items) {
    for (const card of item.material.flashcards ?? []) {
      deck.push({
        id: card.id,
        front: card.front,
        back: card.back,
        subjectId: item.subject.id,
        subjectCode: item.subject.code,
        topicId: item.topic.id,
        materialId: item.material.id,
        materialTitle: item.material.title,
        isDemo: item.material.isDemo,
      });
    }
  }
  return deck;
}

export function FlashcardsModeView({
  items,
  focusMode,
  onToggleFocusMode,
  onExit,
  onCompleteSession,
}: FlashcardsModeViewProps) {
  const startedAtRef = useRef<number>(Date.now());
  const startedAtISORef = useRef<string>(new Date().toISOString());

  const initialDeck = useMemo(() => buildDeck(items), [items]);
  const [cards, setCards] = useState<PreparedFlashcard[]>(initialDeck);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isRevealed, setIsRevealed] = useState(false);
  const [viewedIds, setViewedIds] = useState<Record<string, boolean>>(() =>
    initialDeck[0] ? { [initialDeck[0].id]: true } : {}
  );
  const [assessments, setAssessments] = useState<Record<string, SelfAssessment>>({});
  const [sessionSaved, setSessionSaved] = useState(false);
  const [reviewOnlyMode, setReviewOnlyMode] = useState(false);

  const currentCard = cards[currentIndex];

  const assessmentSummary = useMemo(() => {
    const values = Object.values(assessments);
    return {
      known: values.filter((v) => v === 'known').length,
      review: values.filter((v) => v === 'review').length,
      reviewedCount: Object.keys(viewedIds).length,
    };
  }, [assessments, viewedIds]);

  const goToIndex = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(cards.length - 1, nextIdx));
    setCurrentIndex(clamped);
    setIsRevealed(false);
    const target = cards[clamped];
    if (target) {
      setViewedIds((prev) => ({ ...prev, [target.id]: true }));
    }
  };

  const handleShuffle = () => {
    const shuffled = shuffleCards(cards);
    setCards(shuffled);
    setCurrentIndex(0);
    setIsRevealed(false);
    if (shuffled[0]) {
      setViewedIds((prev) => ({ ...prev, [shuffled[0].id]: true }));
    }
  };

  const handleRestart = () => {
    startedAtRef.current = Date.now();
    startedAtISORef.current = new Date().toISOString();
    setCards(initialDeck);
    setCurrentIndex(0);
    setIsRevealed(false);
    setViewedIds(initialDeck[0] ? { [initialDeck[0].id]: true } : {});
    setAssessments({});
    setSessionSaved(false);
    setReviewOnlyMode(false);
  };

  const handleFilterMarkedForReview = () => {
    if (reviewOnlyMode) {
      setCards(initialDeck);
      setCurrentIndex(0);
      setIsRevealed(false);
      setReviewOnlyMode(false);
      return;
    }
    const markedCards = initialDeck.filter((c) => assessments[c.id] === 'review');
    if (markedCards.length === 0) return;
    setCards(markedCards);
    setCurrentIndex(0);
    setIsRevealed(false);
    setReviewOnlyMode(true);
    setViewedIds((prev) => ({ ...prev, [markedCards[0].id]: true }));
  };

  const handleToggleAssessment = (cardId: string, value: SelfAssessment) => {
    setAssessments((prev) => {
      if (prev[cardId] === value) {
        const next = { ...prev };
        delete next[cardId];
        return next;
      }
      return { ...prev, [cardId]: value };
    });
  };

  const handleSaveSession = () => {
    if (sessionSaved || cards.length === 0) return;
    const elapsedMinutes = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 60000));
    const primaryCard = currentCard ?? cards[0];
    const materialIds = Array.from(new Set(cards.map((c) => c.materialId)));

    onCompleteSession({
      subjectId: primaryCard.subjectId,
      topicId: primaryCard.topicId,
      materialIds,
      minutes: elapsedMinutes,
      startedAtISO: startedAtISORef.current,
      cardsReviewed: assessmentSummary.reviewedCount,
      selfAssessedKnown: assessmentSummary.known,
      selfAssessedReview: assessmentSummary.review,
    });
    setSessionSaved(true);
  };

  if (!currentCard) {
    return (
      <div className="rounded-[10px] bg-white p-8 text-center border border-[#D6DDE6]/70 space-y-4">
        <p className="text-[15px] font-bold text-[#344052]">
          Nenhum flashcard disponível nesta seleção.
        </p>
        <button type="button" onClick={onExit} className="lt-btn lt-btn--primary">
          Voltar aos materiais
        </button>
      </div>
    );
  }

  const currentAssessment = assessments[currentCard.id];

  return (
    <div className="space-y-5">
      {/* Barra superior */}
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
          <button
            type="button"
            onClick={handleShuffle}
            className="lt-btn lt-btn--subtle !min-h-[38px] !px-3.5"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Embaralhar</span>
          </button>

          {(assessmentSummary.review > 0 || reviewOnlyMode) && (
            <button
              type="button"
              onClick={handleFilterMarkedForReview}
              className={`lt-btn lt-btn--subtle !min-h-[38px] !px-3.5 ${
                reviewOnlyMode ? '!bg-[#E4EAF5] !text-[#3B599A]' : ''
              }`}
            >
              <span>
                {reviewOnlyMode
                  ? `Ver todos (${initialDeck.length})`
                  : `Rever marcados (${assessmentSummary.review})`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleRestart}
            className="lt-btn lt-btn--subtle !min-h-[38px] !px-3.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reiniciar</span>
          </button>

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

      {/* Cartão único centralizado */}
      <section className="rounded-[10px] bg-white p-5 sm:p-7 border border-[#D6DDE6]/70 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#526074]">
          <span className="font-semibold">
            {currentCard.subjectCode} · {currentCard.materialTitle}
            {currentCard.isDemo ? ` · ${DEMO_DATA_LABEL}` : ''}
          </span>
          <span className="font-bold text-[#344052] tabular-nums">
            Cartão {currentIndex + 1} de {cards.length}
          </span>
        </div>

        <div
          className="rounded-[12px] bg-[#F6F5FA] border border-[#D6DDE6] p-6 sm:p-8 min-h-[220px] flex flex-col justify-between gap-6"
        >
          <div className="space-y-3">
            <span className="text-[11.5px] font-bold uppercase tracking-wide text-[#3B599A]">
              Pergunta
            </span>
            <p className="text-[17px] sm:text-[18px] font-bold text-[#344052] leading-7">
              {currentCard.front}
            </p>
          </div>

          {isRevealed ? (
            <div className="pt-5 border-t border-[#D6DDE6] space-y-2">
              <span className="text-[11.5px] font-bold uppercase tracking-wide text-[#26734D]">
                Resposta
              </span>
              <p className="text-[15px] text-[#344052] leading-6">{currentCard.back}</p>
            </div>
          ) : (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setIsRevealed(true)}
                className="lt-btn lt-btn--primary !min-h-[40px] !px-5 text-[13px]"
              >
                <Eye className="w-4 h-4" />
                <span>Revelar resposta</span>
              </button>
            </div>
          )}
        </div>

        {/* Autoavaliação opcional (sem agendamento obrigatório) */}
        {isRevealed && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] bg-[#EAF0F5]/60 px-4 py-3">
            <span className="text-[12.5px] font-medium text-[#526074]">
              Autoavaliação opcional:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleToggleAssessment(currentCard.id, 'known')}
                aria-pressed={currentAssessment === 'known'}
                className={`lt-btn !min-h-[34px] !px-3.5 text-[12.5px] ${
                  currentAssessment === 'known'
                    ? 'bg-[#26734D] text-white'
                    : 'bg-white text-[#344052] border border-[#D6DDE6]'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>Compreendi</span>
              </button>
              <button
                type="button"
                onClick={() => handleToggleAssessment(currentCard.id, 'review')}
                aria-pressed={currentAssessment === 'review'}
                className={`lt-btn !min-h-[34px] !px-3.5 text-[12.5px] ${
                  currentAssessment === 'review'
                    ? 'bg-[#3B599A] text-white'
                    : 'bg-white text-[#344052] border border-[#D6DDE6]'
                }`}
              >
                <span>Rever depois</span>
              </button>
              <button
                type="button"
                onClick={() => setIsRevealed(false)}
                className="lt-btn lt-btn--subtle !min-h-[34px] !px-3 text-[12px]"
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>Ocultar</span>
              </button>
            </div>
          </div>
        )}

        {/* Navegação e registro opcional */}
        <div className="pt-3 border-t border-[#D6DDE6]/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => goToIndex(currentIndex - 1)}
              className="lt-btn lt-btn--subtle !min-h-[40px] !px-4 disabled:opacity-50"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Anterior</span>
            </button>
            <button
              type="button"
              disabled={currentIndex >= cards.length - 1}
              onClick={() => goToIndex(currentIndex + 1)}
              className="lt-btn lt-btn--subtle !min-h-[40px] !px-4 disabled:opacity-50"
            >
              <span>Próximo</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[12px] text-[#526074] tabular-nums">
              {assessmentSummary.reviewedCount}/{cards.length} visualizado(s)
              {assessmentSummary.known > 0 ? ` · ${assessmentSummary.known} compreendido(s)` : ''}
            </span>
            <button
              type="button"
              disabled={sessionSaved}
              onClick={handleSaveSession}
              className="lt-btn lt-btn--primary !min-h-[40px] !px-5 text-[13px]"
            >
              <Check className="w-4 h-4" />
              <span>{sessionSaved ? 'Sessão registrada' : 'Registrar sessão'}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
