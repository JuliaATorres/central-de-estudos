import { Search, X } from 'lucide-react';
import { useStudy } from '../../context/StudyContext';
import { formatHeaderDatePT } from '../../utils/date';

export function TopBar() {
  const { searchQuery, setSearchQuery } = useStudy();
  const formattedDate = formatHeaderDatePT();

  return (
    <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
      <div className="flex items-center bg-[#F6F5FA] hover:bg-white focus-within:bg-white rounded-[12px] w-full sm:max-w-[388px] transition-colors focus-within:outline-2 focus-within:outline-[#3B599A]">
        <div
          className="grid place-items-center w-[44px] h-[44px] shrink-0 bg-[#D6DDE6] rounded-[12px] text-[#3B599A]"
          aria-hidden="true"
        >
          <Search className="w-[18px] h-[18px]" strokeWidth={2.1} />
        </div>
        <label htmlFor="global-study-search" className="sr-only">
          Pesquisar matérias, conteúdos, materiais ou tarefas
        </label>
        <input
          id="global-study-search"
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Pesquisar conteúdos, matérias..."
          className="w-full min-w-0 min-h-[44px] px-3.5 bg-transparent border-0 text-[14px] sm:text-[13.5px] text-[#344052] placeholder:text-[#526074] focus:outline-none"
        />
        {searchQuery.trim().length > 0 && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Limpar pesquisa"
            className="w-9 h-9 mr-1 grid place-items-center rounded-[8px] text-[#526074] hover:bg-[#ECECF0] hover:text-[#344052] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <p className="text-[12.5px] font-medium text-[#526074] whitespace-nowrap shrink-0 tabular-nums">
        {formattedDate}
      </p>
    </header>
  );
}
