import React from 'react';

export type ReadingTextSize = 'sm' | 'md' | 'lg';

interface MarkdownContentProps {
  content: string;
  textSize?: ReadingTextSize;
}

const SIZE_CLASSES: Record<ReadingTextSize, { body: string; h1: string; h2: string; h3: string; table: string }> = {
  sm: {
    body: 'text-[13.5px] leading-[22px]',
    h1: 'text-[18px] leading-6',
    h2: 'text-[15.5px] leading-6',
    h3: 'text-[14px] leading-5',
    table: 'text-[12.5px]',
  },
  md: {
    body: 'text-[15px] leading-[25px]',
    h1: 'text-[20px] leading-7',
    h2: 'text-[17px] leading-6',
    h3: 'text-[15.5px] leading-6',
    table: 'text-[13.5px]',
  },
  lg: {
    body: 'text-[17px] leading-[29px]',
    h1: 'text-[23px] leading-8',
    h2: 'text-[19px] leading-7',
    h3: 'text-[17px] leading-6',
    table: 'text-[15px]',
  },
};

function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={keyIdx++} className="font-bold text-[#17263E]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={keyIdx++} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={keyIdx++}
          className="px-1.5 py-0.5 rounded-[5px] bg-[#EAF0F5] text-[#25354F] font-mono text-[0.9em]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isSeparatorRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = parseTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function MarkdownContent({ content, textSize = 'md' }: MarkdownContentProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const scale = SIZE_CLASSES[textSize];
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i++;
      continue;
    }

    // Tabela Markdown
    if (line.includes('|') && i + 1 < lines.length && isSeparatorRow(lines[i + 1])) {
      const headers = parseTableRow(line);
      i += 2; // pula cabeçalho e separador
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(parseTableRow(lines[i]));
        i++;
      }

      blocks.push(
        <div
          key={`tbl-${i}`}
          className="my-4 rounded-[10px] overflow-hidden border border-[#D6DDE6] bg-white"
        >
          <div className="overflow-x-auto">
            <table className={`w-full border-collapse ${scale.table}`}>
              <thead>
                <tr className="bg-[#F6F5FA] text-[#344052]">
                  {headers.map((head, hIdx) => (
                    <th key={hIdx} scope="col" className="text-left font-bold py-2.5 px-4">
                      {renderInline(head)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rIdx) => (
                  <tr key={rIdx} className="border-t border-[#D6DDE6]/70">
                    {headers.map((_, cIdx) => (
                      <td key={cIdx} className="py-2.5 px-4 text-[#344052] align-top">
                        {renderInline(row[cIdx] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
      continue;
    }

    // Títulos
    if (line.startsWith('### ')) {
      blocks.push(
        <h4 key={`h3-${i}`} className={`${scale.h3} font-bold text-[#344052] mt-5 mb-2`}>
          {renderInline(line.slice(4))}
        </h4>
      );
      i++;
      continue;
    }

    if (line.startsWith('## ')) {
      blocks.push(
        <h3 key={`h2-${i}`} className={`${scale.h2} font-bold text-[#344052] mt-6 mb-2.5`}>
          {renderInline(line.slice(3))}
        </h3>
      );
      i++;
      continue;
    }

    if (line.startsWith('# ')) {
      blocks.push(
        <h2 key={`h1-${i}`} className={`${scale.h1} font-bold text-[#17263E] mt-2 mb-3`}>
          {renderInline(line.slice(2))}
        </h2>
      );
      i++;
      continue;
    }

    // Citação
    if (line.startsWith('> ')) {
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className={`my-3 pl-4 border-l-2 border-[#7C90BC] text-[#526074] ${scale.body}`}
        >
          {renderInline(line.slice(2))}
        </blockquote>
      );
      i++;
      continue;
    }

    // Lista não ordenada
    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className={`my-3 pl-5 list-disc space-y-1.5 text-[#344052] ${scale.body}`}>
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Lista ordenada
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className={`my-3 pl-5 list-decimal space-y-1.5 text-[#344052] ${scale.body}`}>
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Parágrafo comum
    const paragraphLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('>') &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isSeparatorRow(lines[i + 1]))
    ) {
      paragraphLines.push(lines[i].trim());
      i++;
    }

    blocks.push(
      <p key={`p-${i}`} className={`my-3 text-[#344052] ${scale.body}`}>
        {renderInline(paragraphLines.join(' '))}
      </p>
    );
  }

  return <div className="min-w-0">{blocks}</div>;
}
