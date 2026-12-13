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

        // It's standard text, process line-by-line
        const lines = part.split('\n');
        return lines.map((line, lineIdx) => {
          const trimmed = line.trim();

          if (trimmed.startsWith('### ')) {
            const text = trimmed.slice(4);
            return (
              <h3
                key={`h3-${lineIdx}-${index}`}
                className="font-semibold text-[13px] text-accent dark:text-indigo-400 mt-3.5 mb-1.5 border-b border-border-subtle dark:border-gray-800 pb-1 flex items-center gap-1.5 leading-snug"
              >
                {parseInlineStyles(text)}
              </h3>
            );
          }

          if (trimmed.startsWith('#### ')) {
            const text = trimmed.slice(5);
            return (
              <h4
                key={`h4-${lineIdx}-${index}`}
                className="font-semibold text-xs text-ink-primary dark:text-gray-100 mt-2.5 mb-1 flex items-center gap-1.5 leading-snug"
              >
                {parseInlineStyles(text)}
              </h4>
            );
          }

          if (trimmed.startsWith('## ')) {
            const text = trimmed.slice(3);
            return (
              <h2
                key={`h2-${lineIdx}-${index}`}
                className="font-semibold text-sm text-ink-primary dark:text-white mt-4 mb-2 flex items-center gap-2 border-b border-border-subtle dark:border-gray-800 pb-1 leading-snug"
              >
                {parseInlineStyles(text)}
              </h2>
            );
          }

          if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
            const text = trimmed.slice(2);
            return (
              <ul key={`ul-${lineIdx}-${index}`} className="list-disc pl-5 my-1 space-y-0.5">
                <li className="text-ink-secondary dark:text-gray-200 marker:text-accent dark:marker:text-indigo-400 leading-relaxed">
                  {parseInlineStyles(text)}
                </li>
              </ul>
            );
          }

          if (/^\d+\.\s/.test(trimmed)) {
            const match = trimmed.match(/^(\d+)\.\s(.*)/);
            if (match) {
              const num = match[1];
              const text = match[2];
              return (
                <ol
                  key={`ol-${lineIdx}-${index}`}
                  className="list-decimal pl-5 my-1 space-y-0.5"
                  start={parseInt(num, 10)}
                >
                  <li className="text-ink-secondary dark:text-gray-200 marker:text-ink-muted dark:marker:text-gray-400 leading-relaxed">
                    {parseInlineStyles(text)}
                  </li>
                </ol>
              );
            }
          }

          if (trimmed.startsWith('> ')) {
            const text = trimmed.slice(2);
            return (
              <blockquote
                key={`quote-${lineIdx}-${index}`}
                className="border-l-2 border-accent dark:border-indigo-400 bg-accent-subtle/60 dark:bg-indigo-950/35 px-3 py-2 my-2 rounded-r-[var(--radius-control)] italic text-ink-secondary dark:text-gray-200"
              >
                {parseInlineStyles(text)}
              </blockquote>
            );
          }

          if (!trimmed) {
            return <div key={`spacer-${lineIdx}-${index}`} className="h-1.5" />;
          }

          return (
            <p
              key={`p-${lineIdx}-${index}`}
              className="leading-relaxed my-1 text-ink-secondary dark:text-gray-200"
            >
              {parseInlineStyles(line)}
            </p>
          );
        });
      })}
    </div>
  );
}

function parseInlineStyles(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*.*?\*\*|`.*?`)/g);

  return tokens.map((token, index) => {
    if (token.startsWith('**') && token.endsWith('**')) {
      return (
        <strong key={`bold-${index}`} className="font-semibold text-ink-primary dark:text-white">
          {token.slice(2, -2)}
        </strong>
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
