export function StudyHubLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Base arredondada suave */}
        <rect x="2" y="2" width="28" height="28" rx="9" fill="#EAF0F5" />
        {/* Página esquerda */}
        <path
          d="M7.5 10.2C7.5 9.4 8.2 8.8 9 8.9C11.4 9.2 13.7 10 15.5 11.2V22.8C13.7 21.7 11.4 21 9 20.8C8.2 20.7 7.5 20.1 7.5 19.3V10.2Z"
          fill="#25354F"
        />
        {/* Página direita */}
        <path
          d="M24.5 10.2C24.5 9.4 23.8 8.8 23 8.9C20.6 9.2 18.3 10 16.5 11.2V22.8C18.3 21.7 20.6 21 23 20.8C23.8 20.7 24.5 20.1 24.5 19.3V10.2Z"
          fill="#3B599A"
        />
        {/* Marcador de leitura coral */}
        <circle cx="21" cy="14" r="2.2" fill="#F08B94" />
      </svg>
      {!compact && (
        <span className="text-[15.5px] font-extrabold tracking-tight text-[#344052] whitespace-nowrap leading-tight">
          Central de Estudos
        </span>
      )}
    </div>
  );
}

export function HeroBooksIllustration() {
  return (
    <svg
      viewBox="0 0 280 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="w-full max-w-[235px] h-auto select-none drop-shadow-[0_14px_22px_rgba(37,53,79,0.18)]"
    >
      {/* Sombra suave na base */}
      <ellipse cx="145" cy="176" rx="92" ry="15" fill="#25354F" fillOpacity="0.16" />

      {/* Livro inferior isométrico (Azul intenso #3B599A) */}
      <g>
        {/* Capa inferior */}
        <path d="M58 134L142 174L224 130L140 90L58 134Z" fill="#293F6E" />
        {/* Miolo de páginas brancas */}
        <path d="M64 123L142 160L218 119V129L142 170L64 133V123Z" fill="#F6F5FA" />
        <path d="M64 127L142 164L218 123" stroke="#D6DDE6" strokeWidth="1.2" />
        {/* Lombada e capa superior */}
        <path d="M56 121L142 162L224 118L138 77L56 121Z" fill="#3B599A" />
        <path d="M56 121V134L142 175V162L56 121Z" fill="#344B7C" />
        {/* Detalhe marcador coral */}
        <path d="M174 145L184 140V156L179 153L174 159V145Z" fill="#F08B94" />
      </g>

      {/* Livro intermediário isométrico (Coral #F08B94 / #EC98A4) */}
      <g>
        <path d="M72 95L150 132L218 95L140 58L72 95Z" fill="#D46F7C" />
        <path d="M76 85L150 120L214 85V94L150 129L76 94V85Z" fill="#FFFFFF" />
        <path d="M76 89L150 124L214 89" stroke="#EAE4EB" strokeWidth="1.2" />
        <path d="M70 83L150 121L218 84L138 46L70 83Z" fill="#F08B94" />
        <path d="M70 83V95L150 133V121L70 83Z" fill="#DE7683" />
      </g>

      {/* Tablet / Caderno digital superior inclinado */}
      <g>
        <path d="M96 47L168 82L226 51L154 16L96 47Z" fill="#A3B1D5" />
        <path d="M96 47V53L168 88L226 57V51L168 82L96 47Z" fill="#7C90BC" />
        {/* Tela interna branca */}
        <path d="M107 47L166 76L214 50L155 21L107 47Z" fill="#FFFFFF" />
        {/* Itens de estudo na tela */}
        <circle cx="131" cy="46" r="3" fill="#3B599A" />
        <path d="M139 44L174 61" stroke="#A3B1D5" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="144" cy="39" r="3" fill="#F08B94" />
        <path d="M152 37L187 54" stroke="#7C90BC" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="157" cy="32" r="3" fill="#7C90BC" />
        <path d="M165 30L198 46" stroke="#D6DDE6" strokeWidth="2.6" strokeLinecap="round" />
      </g>
    </svg>
  );
}

