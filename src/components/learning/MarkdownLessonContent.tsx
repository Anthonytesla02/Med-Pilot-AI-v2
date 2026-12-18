import type { ReactNode } from 'react';
import { sanitizeSafeHref } from '../../utils/securityMiddleware';

interface MarkdownLessonContentProps {
  content: string;
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRegex = /(\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('[') && token.includes('](') && token.endsWith(')')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
      const safeHref = linkMatch ? sanitizeSafeHref(linkMatch[2]) : null;
      if (linkMatch && safeHref) {
        nodes.push(
          <a
            key={key++}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="text-teal-700 dark:text-teal-400 underline underline-offset-2 hover:text-teal-800 dark:hover:text-teal-300"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key++} className="font-semibold text-slate-900 dark:text-white">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-teal-800 dark:text-teal-300 font-mono text-[0.9em]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key++} className="italic text-slate-800 dark:text-slate-200">
          {token.slice(1, -1)}
        </em>,
      );
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function splitTableCells(row: string): string[] {
  const trimmed = row.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparatorRow(row: string): boolean {
  const cells = splitTableCells(row);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function isListItemLine(line: string): boolean {
  return /^[-*•]\s+/.test(line) || /^\d+[.)]\s+/.test(line);
}

export function MarkdownLessonContent({ content }: MarkdownLessonContentProps) {
  const trimmedContent = content.trim();
  if (!trimmedContent) {
    return (
      <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
        No lesson content has been added for this subtopic yet.
      </p>
    );
  }

  const lines = trimmedContent.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(line)) {
      blocks.push(
        <hr key={blockKey++} className="border-slate-200 dark:border-slate-800 my-2" />,
      );
      i += 1;
      continue;
    }

    // Fenced code / template block
    if (line.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i += 1;
      }
      blocks.push(
        <pre
          key={blockKey++}
          className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950 p-4 text-xs sm:text-sm font-mono text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    // Markdown headings
    const headingMatch = line.match(/^(#{2,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2].trim();
      if (level === 2) {
        blocks.push(
          <h4
            key={blockKey++}
            className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white pt-1"
          >
            {renderInlineMarkdown(headingText)}
          </h4>,
        );
      } else {
        blocks.push(
          <h5
            key={blockKey++}
            className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white pt-1"
          >
            {renderInlineMarkdown(headingText)}
          </h5>,
        );
      }
      i += 1;
      continue;
    }

    // Markdown Table
    if (
      line.startsWith('|') &&
      i + 1 < lines.length &&
      lines[i + 1].trim().startsWith('|') &&
      isTableSeparatorRow(lines[i + 1].trim())
    ) {
      const headerCells = splitTableCells(line);
      i += 2; // Skip header and separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(splitTableCells(lines[i].trim()));
        i += 1;
      }

      blocks.push(
        <div
          key={blockKey++}
          className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F6F8F8] dark:bg-slate-950"
        >
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 text-slate-700 dark:text-slate-200">
              <tr>
                {headerCells.map((cell, cIdx) => (
                  <th key={cIdx} className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    {renderInlineMarkdown(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="bg-white dark:bg-slate-900/60">
                  {headerCells.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className="py-2.5 px-3 text-slate-700 dark:text-slate-300 align-top tabular-nums"
                    >
                      {renderInlineMarkdown(row[cIdx] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Blockquote callouts
    if (line.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={blockKey++}
          className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/30 px-4 py-3 text-sm text-teal-950 dark:text-teal-100 leading-relaxed space-y-1.5"
        >
          {quoteLines.map((qLine, qIdx) => (
            <p key={qIdx}>{renderInlineMarkdown(qLine)}</p>
          ))}
        </blockquote>,
      );
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul
          key={blockKey++}
          className="list-disc pl-5 space-y-1.5 text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol
          key={blockKey++}
          className="list-decimal pl-5 space-y-1.5 text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Standard paragraph
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        cur.startsWith('#') ||
        cur.startsWith('>') ||
        cur.startsWith('|') ||
        cur.startsWith('```') ||
        /^---+$/.test(cur) ||
        isListItemLine(cur)
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }

    blocks.push(
      <p
        key={blockKey++}
        className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed"
      >
        {renderInlineMarkdown(paraLines.join(' '))}
      </p>,
    );
  }

  return <div className="space-y-3.5 max-w-[72ch]">{blocks}</div>;
}
