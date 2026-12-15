import React from 'react';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

export default function MarkdownRenderer({ content, className = '' }: MarkdownRendererProps) {
  if (!content) return null;

  // Split by code blocks first
  const parts = content.split(/(```[\s\S]*?```)/g);

  return (
    <div
      data-component="markdown-renderer"
      className={`space-y-2 text-xs text-ink-primary dark:text-gray-100 font-sans leading-relaxed ${className}`.trim()}
    >
      {parts.map((part, index) => {
        if (part.startsWith('```')) {
          // It's a code block
          const lines = part.split('\n');
          const firstLine = lines[0];
          const lang = firstLine.replace('```', '').trim();
          const code = lines.slice(1, -1).join('\n');
          return (
            <div
              key={`code-block-${index}`}
              className="my-2.5 overflow-hidden rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-700/80 shadow-[var(--shadow-card)]"
            >
              {lang && (
                <div className="bg-surface-subtle dark:bg-gray-900 px-3 py-1.5 border-b border-border-subtle dark:border-gray-700/80 text-[10px] font-mono font-medium text-ink-muted dark:text-gray-400 flex justify-between items-center select-none">
                  <span>{lang.toUpperCase()}</span>
                </div>
              )}
              <pre className="bg-gray-950 text-emerald-300 p-3 overflow-x-auto text-[11px] font-mono leading-relaxed">
                <code>{code}</code>
              </pre>
            </div>
          );
        }

        // It's standard text, process line-by-line while grouping Markdown tables
        const lines = part.split('\n');
        const elements: React.ReactNode[] = [];
        let i = 0;

        while (i < lines.length) {
          const line = lines[i];
          const trimmed = line.trim();

          // Check if this line starts a Markdown table (header + separator line)
          if (
            i + 1 < lines.length &&
            isTableRow(trimmed) &&
            isTableSeparator(lines[i + 1].trim())
          ) {
            const headers = parseTableRow(trimmed);
            const alignments = parseTableAlignments(lines[i + 1].trim());
            const rows: string[][] = [];
            let j = i + 2;

            while (j < lines.length && isTableRow(lines[j].trim())) {
              rows.push(parseTableRow(lines[j].trim()));
              j++;
            }

            elements.push(
              <div
                key={`table-${i}-${index}`}
                className="my-2.5 overflow-x-auto rounded-[var(--radius-control)] border border-border-subtle dark:border-gray-700/80 shadow-[var(--shadow-card)]"
              >
                <table className="w-full border-collapse text-[11px]">
                  <thead className="bg-surface-subtle dark:bg-gray-900/80 border-b border-border-subtle dark:border-gray-700/80">
                    <tr>
                      {headers.map((header, colIdx) => (
                        <th
                          key={`th-${colIdx}`}
                          style={{ textAlign: alignments[colIdx] || 'left' }}
                          className="px-2.5 py-1.5 font-semibold text-ink-primary dark:text-gray-100 whitespace-nowrap"
                        >
                          {parseInlineStyles(header)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle dark:divide-gray-800">
                    {rows.map((row, rowIdx) => (
                      <tr
                        key={`tr-${rowIdx}`}
                        className="bg-white dark:bg-gray-800/40 even:bg-surface-subtle/40 dark:even:bg-gray-900/30"
                      >
                        {headers.map((_, colIdx) => (
                          <td
                            key={`td-${rowIdx}-${colIdx}`}
                            style={{ textAlign: alignments[colIdx] || 'left' }}
                            className="px-2.5 py-1.5 text-ink-secondary dark:text-gray-200 align-top"
                          >
                            {parseInlineStyles(row[colIdx] ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );

            i = j;
            continue;
          }

          if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
            elements.push(
              <hr
                key={`hr-${i}-${index}`}
                className="my-3 border-0 border-t border-border-subtle dark:border-gray-700/80"
              />
            );
            i++;
            continue;
          }

          if (trimmed.startsWith('### ')) {
            const text = trimmed.slice(4);
            elements.push(
              <h3
                key={`h3-${i}-${index}`}
                className="font-semibold text-[13px] text-accent dark:text-indigo-400 mt-3.5 mb-1.5 border-b border-border-subtle dark:border-gray-800 pb-1 flex items-center gap-1.5 leading-snug"
              >
                {parseInlineStyles(text)}
              </h3>
            );
            i++;
            continue;
          }

          if (trimmed.startsWith('#### ')) {
            const text = trimmed.slice(5);
            elements.push(
              <h4
                key={`h4-${i}-${index}`}
                className="font-semibold text-xs text-ink-primary dark:text-gray-100 mt-2.5 mb-1 flex items-center gap-1.5 leading-snug"
              >
                {parseInlineStyles(text)}
              </h4>
            );
            i++;
            continue;
          }

          if (trimmed.startsWith('## ')) {
            const text = trimmed.slice(3);
            elements.push(
              <h2
                key={`h2-${i}-${index}`}
                className="font-semibold text-sm text-ink-primary dark:text-white mt-4 mb-2 flex items-center gap-2 border-b border-border-subtle dark:border-gray-800 pb-1 leading-snug"
              >
                {parseInlineStyles(text)}
              </h2>
            );
            i++;
            continue;
          }

          if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
            const text = trimmed.slice(2);
            elements.push(
              <ul key={`ul-${i}-${index}`} className="list-disc pl-5 my-1 space-y-0.5">
                <li className="text-ink-secondary dark:text-gray-200 marker:text-accent dark:marker:text-indigo-400 leading-relaxed">
                  {parseInlineStyles(text)}
                </li>
              </ul>
            );
            i++;
            continue;
          }

          if (/^\d+\.\s/.test(trimmed)) {
            const match = trimmed.match(/^(\d+)\.\s(.*)/);
            if (match) {
              const num = match[1];
              const text = match[2];
              elements.push(
                <ol
                  key={`ol-${i}-${index}`}
                  className="list-decimal pl-5 my-1 space-y-0.5"
                  start={parseInt(num, 10)}
                >
                  <li className="text-ink-secondary dark:text-gray-200 marker:text-ink-muted dark:marker:text-gray-400 leading-relaxed">
                    {parseInlineStyles(text)}
                  </li>
                </ol>
              );
              i++;
              continue;
            }
          }

          if (trimmed.startsWith('> ')) {
            const text = trimmed.slice(2);
            elements.push(
              <blockquote
                key={`quote-${i}-${index}`}
                className="border-l-2 border-accent dark:border-indigo-400 bg-accent-subtle/60 dark:bg-indigo-950/35 px-3 py-2 my-2 rounded-r-[var(--radius-control)] italic text-ink-secondary dark:text-gray-200"
              >
                {parseInlineStyles(text)}
              </blockquote>
            );
            i++;
            continue;
          }

          if (!trimmed) {
            elements.push(<div key={`spacer-${i}-${index}`} className="h-1.5" />);
            i++;
            continue;
          }

          elements.push(
            <p
              key={`p-${i}-${index}`}
              className="leading-relaxed my-1 text-ink-secondary dark:text-gray-200"
            >
              {parseInlineStyles(line)}
            </p>
          );
          i++;
        }

        return elements;
      })}
    </div>
  );
}

function isTableRow(line: string): boolean {
  return line.includes('|') && line.replace(/\|/g, '').trim().length > 0;
}

function isTableSeparator(line: string): boolean {
  if (!line.includes('|')) return false;
  const cells = parseTableRow(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

function parseTableRow(line: string): string[] {
  let normalized = line.trim();
  if (normalized.startsWith('|')) normalized = normalized.slice(1);
  if (normalized.endsWith('|')) normalized = normalized.slice(0, -1);
  return normalized.split('|').map((cell) => cell.trim());
}

function parseTableAlignments(line: string): Array<'left' | 'center' | 'right'> {
  return parseTableRow(line).map((cell) => {
    if (cell.startsWith(':') && cell.endsWith(':')) return 'center';
    if (cell.endsWith(':')) return 'right';
    return 'left';
  });
}

function parseInlineStyles(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*.*?\*\*|(?<!\*)\*(?!\s)(?:[^*\n]*?[^\s*])?\*(?!\*)|`.*?`)/g);

  return tokens.map((token, index) => {
    if (token.startsWith('**') && token.endsWith('**')) {
      return (
        <strong key={`bold-${index}`} className="font-semibold text-ink-primary dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2 && !token.startsWith('**')) {
      return (
        <em key={`italic-${index}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    if (token.startsWith('`') && token.endsWith('`')) {
      return (
        <code
          key={`code-${index}`}
          className="bg-surface-subtle dark:bg-gray-800/90 text-accent dark:text-indigo-300 px-1.5 py-0.5 rounded font-mono text-[11px] mx-0.5 border border-border-subtle dark:border-gray-700"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    return token;
  });
}
