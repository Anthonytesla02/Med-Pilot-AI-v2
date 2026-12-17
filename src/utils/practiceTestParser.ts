import type { AdminPracticeTestQuestion } from '../types/medpilot';

export interface ParsedPracticeTestDraft {
  title: string;
  description: string;
  suggestedIsTimed?: boolean;
  suggestedTimeLimitMinutes?: number | null;
  questions: AdminPracticeTestQuestion[];
  stats: {
    totalParsed: number;
    withAnswerKey: number;
    missingAnswerKey: number;
    duplicatesSkipped: number;
  };
  warnings: string[];
}

interface RawParsedOption {
  label: string;
  text: string;
  order: number;
  isRoman: boolean;
}

interface MutableQuestion {
  questionNumber?: number;
  pendingHeadingLabel?: string;
  stemLines: string[];
  options: RawParsedOption[];
  answerRaw?: string;
  explanationLines: string[];
  isRomanFormat: boolean;
}

interface MatchingItem {
  questionNumber?: number;
  prompt: string;
}

interface MatchingOption {
  label: string;
  order: number;
  text: string;
}

const LETTER_ORDER: Record<string, number> = {
  A: 0,
  B: 1,
  C: 2,
  D: 3,
  E: 4,
  F: 5,
  G: 6,
  H: 7,
};

const ROMAN_ORDER: Record<string, number> = {
  I: 0,
  II: 1,
  III: 2,
  IV: 3,
  V: 4,
};

function stripMarkdownWrappers(text: string): string {
  return text
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/\*\*/g, '')
    .replace(/[\uF0D8\u25AA\u25CF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeBlankPlaceholders(text: string): string {
  return text
    .replace(/[…]+(?:\.{1,3})?|\.{4,}/g, ' ______ ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanFileNameToTitle(fileName?: string): string {
  if (!fileName) return 'Practice Test';
  return fileName
    .replace(/\.(md|markdown|txt)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function isPageHeading(line: string): boolean {
  return /^#{1,4}\s*page\s+\d+\b/i.test(line.trim());
}

function isHorizontalRule(line: string): boolean {
  return /^(-{3,}|\*{3,}|_{3,})$/.test(line.trim());
}

function isInstructionLine(line: string): boolean {
  const cleaned = stripMarkdownWrappers(line).toLowerCase();
  return (
    cleaned.startsWith('choose the one best answer') ||
    cleaned.startsWith('choose the most appropriate answer') ||
    cleaned.startsWith('choose the letter in the list') ||
    cleaned.startsWith('each latter may be used') ||
    cleaned.startsWith('each letter may be used') ||
    cleaned.startsWith('answer all questions') ||
    cleaned.startsWith('select the best option')
  );
}

function parseMetadataDirective(line: string): {
  timeLimitMinutes?: number;
  isMetadataLine: boolean;
} {
  const cleaned = stripMarkdownWrappers(line);
  const timeMatch = cleaned.match(
    /^time\s*allowed\s*:\s*(\d+(?:\.\d+)?)\s*(hours?|hrs?|minutes?|mins?)\b/i,
  );
  if (timeMatch) {
    const qty = Number(timeMatch[1]);
    const unit = timeMatch[2].toLowerCase();
    const minutes = unit.startsWith('h') ? Math.round(qty * 60) : Math.round(qty);
    return {
      timeLimitMinutes: Number.isFinite(minutes) && minutes > 0 ? minutes : undefined,
      isMetadataLine: true,
    };
  }

  if (
    /^(?:number\s+of\s+questions|total\s+questions|format|subject|course|date)\s*:/i.test(cleaned)
  ) {
    return { isMetadataLine: true };
  }

  return { isMetadataLine: false };
}

function extractAnswerDirective(line: string): {
  strippedLine: string;
  answerRaw: string | null;
} {
  const trimmed = line.trim();

  // Standalone answer line, e.g. **Answer: A. Licensed chemical seller** or **Answer shown in source: B. Patent**
  const standaloneMatch = trimmed.match(
    /^(?:\*\*|__)?(?:correct\s+)?(?:answer(?:\s+shown\s+in\s+source)?|ans|key)\s*:\s*(.+?)(?:\*\*|__)?$/i,
  );
  if (standaloneMatch) {
    return {
      strippedLine: '',
      answerRaw: stripMarkdownWrappers(standaloneMatch[1]),
    };
  }

  // Inline trailing answer marker inside OCR text, e.g. "...years. Answer: B"
  const inlineMatch = trimmed.match(/\s+Answer\s*:\s*([A-H](?:[.)]\s*.*)?)$/i);
  if (inlineMatch && inlineMatch.index !== undefined) {
    return {
      strippedLine: trimmed.slice(0, inlineMatch.index).trim(),
      answerRaw: stripMarkdownWrappers(inlineMatch[1]),
    };
  }

  return { strippedLine: trimmed, answerRaw: null };
}

function extractExplanationDirective(line: string): string | null {
  const match = line
    .trim()
    .match(
      /^(?:\*\*|__)?(?:explanation|rationale|stg\s*note|note|correction|clinical\s+review\s+note|review\s+note)\s*:\s*(.+?)(?:\*\*|__)?$/i,
    );
  return match ? stripMarkdownWrappers(match[1]) : null;
}

function parseAnswerKeyTableRow(line: string, target: Map<number, string>): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return false;
  if (/^\|[\s:-]+\|/.test(trimmed)) return true;

  const cells = trimmed
    .split('|')
    .map((c) => c.trim())
    .filter(Boolean);

  for (let i = 0; i + 1 < cells.length; i += 2) {
    const num = Number(cells[i]);
    const ansMatch = cells[i + 1].match(/^([A-Ha-h])\b/);
    if (Number.isInteger(num) && num > 0 && ansMatch) {
      target.set(num, ansMatch[1].toUpperCase());
    }
  }
  return true;
}

function parseQuestionStart(line: string): {
  questionNumber: number;
  stem: string;
  inlineAnswer: string | null;
  fromHeading: boolean;
} | null {
  let working = line.trim();
  let fromHeading = false;

  const headingPrefix = working.match(/^#{2,4}\s+(.+)$/);
  if (headingPrefix) {
    working = headingPrefix[1].trim();
    fromHeading = true;
  }

  if (working.startsWith('**')) {
    working = working.replace(/^\*\*/, '').replace(/\*\*$/, '').trim();
  }

  // Match "1. Question", "1) Question", or OCR "1……stem" / "1___stem" without delimiter
  const match = working.match(/^(\d{1,4})(?:[.)]\s*|(?=[…_]{2,}))(.+)$/);
  if (!match) return null;

  const questionNumber = Number(match[1]);
  if (!Number.isFinite(questionNumber) || questionNumber <= 0) return null;

  const { strippedLine, answerRaw } = extractAnswerDirective(match[2]);
  const cleanStem = normalizeBlankPlaceholders(stripMarkdownWrappers(strippedLine));
  if (!cleanStem) return null;

  return {
    questionNumber,
    stem: cleanStem,
    inlineAnswer: answerRaw,
    fromHeading,
  };
}

/**
 * Splits a single line containing 1 or more labeled options (including 2-column OCR lines like
 * `a. Four c. Two`, `a) 12 hours b) 24 hours`, or `(a) Allergic response`).
 */
function parseOptionChunksFromLine(line: string): RawParsedOption[] | null {
  const cleaned = line.replace(/^\*\*|\*\*$/g, '').trim();
  if (!cleaned) return null;

  // Roman numeral statement/option at line start: I., II., III., IV., V.
  const romanMatch = cleaned.match(/^(I{1,3}|IV|V)\.\s+(.+)$/);
  if (romanMatch) {
    return [
      {
        label: romanMatch[1],
        text: stripMarkdownWrappers(romanMatch[2]),
        order: ROMAN_ORDER[romanMatch[1]] ?? 0,
        isRoman: true,
      },
    ];
  }

  // Parenthesized option lines like `(a) Allergic response` or `(a) One (b) Two`
  const startsWithParenOption = /^\(([A-Ha-h])\)\s+/.test(cleaned);
  if (startsWithParenOption) {
    const parenRegex = /(?:^|\s)\(([A-Ha-h])\)\s+/g;
    const markers: Array<{ label: string; markerStart: number; textStart: number }> = [];
    let m: RegExpExecArray | null;
    while ((m = parenRegex.exec(cleaned)) !== null) {
      markers.push({
        label: m[1].toUpperCase(),
        markerStart: m.index,
        textStart: m.index + m[0].length,
      });
    }
    if (markers.length > 0) {
      const results: RawParsedOption[] = [];
      for (let i = 0; i < markers.length; i += 1) {
        const current = markers[i];
        const next = markers[i + 1];
        const text = stripMarkdownWrappers(
          cleaned.slice(current.textStart, next ? next.markerStart : cleaned.length),
        );
        if (text) {
          results.push({
            label: current.label,
            text,
            order: LETTER_ORDER[current.label] ?? i,
            isRoman: false,
          });
        }
      }
      if (results.length > 0) return results;
    }
  }

  // Standard letter option(s): a. / A. / a) / A) (allow missing space only before a capitalized word like b.Folic, avoiding abbreviations like G.I.)
  const startsWithLetterOption = /^[A-Ha-h][.)](?:\s+|(?=[A-Z][a-z]))/.test(cleaned);
  const markerRegex = /(?:^|\s)([A-Ha-h])[.)](?:\s+|(?=[A-Z][a-z]))/g;
  const markers: Array<{ label: string; markerStart: number; textStart: number }> = [];

  let m: RegExpExecArray | null;
  while ((m = markerRegex.exec(cleaned)) !== null) {
    const label = m[1].toUpperCase();
    const matchStart = m.index;
    const textStart = matchStart + m[0].length;
    markers.push({ label, markerStart: matchStart, textStart });
  }

  if (markers.length === 0) return null;
  if (!startsWithLetterOption && markers.length < 2) return null;

  const results: RawParsedOption[] = [];
  for (let i = 0; i < markers.length; i += 1) {
    const current = markers[i];
    const next = markers[i + 1];
    const rawSlice = cleaned.slice(current.textStart, next ? next.markerStart : cleaned.length);
    const text = stripMarkdownWrappers(rawSlice);
    if (text) {
      results.push({
        label: current.label,
        text,
        order: LETTER_ORDER[current.label] ?? i,
        isRoman: false,
      });
    }
  }

  return results.length > 0 ? results : null;
}

function parseMatchingPairRow(
  line: string,
  allowCommaMarker: boolean,
): {
  questionNumber?: number;
  prompt: string;
  optionLabel: string;
  optionText: string;
} | null {
  const cleaned = stripMarkdownWrappers(line);
  if (!cleaned) return null;

  const pattern = allowCommaMarker
    ? /^(.+?)\s+([a-f])(?:[.)]\s+|[.,]\s*)(.+)$/
    : /^(.+?)\s+([a-f])[.)]\s+(.+)$/;

  const match = cleaned.match(pattern);
  if (!match) return null;

  let prompt = match[1].trim();
  const optionLabel = match[2].toUpperCase();
  const optionText = stripMarkdownWrappers(match[3]);
  if (!prompt || !optionText) return null;

  // Reject normal numbered MCQ question sentences ending with '?' or ':' (e.g. "16. Prescription reads '2gtt a.u. TID'. What will...?")
  if (!allowCommaMarker && /[?:]$/.test(cleaned)) {
    return null;
  }

  // Reject normal English prose like "I saw a. dog" where prompt ends in a preposition
  if (!allowCommaMarker && /^(a|an|the|in|on|at|of|to|for|with|by)$/i.test(prompt)) {
    return null;
  }

  let questionNumber: number | undefined;
  const numPrefix = prompt.match(/^(\d{1,4})[.)]\s+(.+)$/);
  if (numPrefix) {
    questionNumber = Number(numPrefix[1]);
    prompt = numPrefix[2].trim();
  }

  return {
    ...(questionNumber ? { questionNumber } : {}),
    prompt,
    optionLabel,
    optionText,
  };
}

function isMatchingColumnHeader(line: string): string | null {
  const cleaned = stripMarkdownWrappers(line);
  if (!cleaned || /^\d+[.)]/.test(cleaned)) return null;

  const knownHeaders: Array<[RegExp, string]> = [
    [/^match\s+the\s+following\b.*classes/i, 'Drug Classification'],
    [/^match\s+the\s+following\b.*signs\/?symptoms/i, 'Diseases & Signs/Symptoms'],
    [/^match\s+the\s+following\b/i, 'Matching'],
    [/^dosage\s+form\s+characteristics$/i, 'Dosage Forms & Characteristics'],
    [/^routes?\s+of\s+administration$/i, 'Routes of Administration'],
    [/^vitamins?\s+and\s+minerals?\s+deficiency$/i, 'Vitamins & Minerals Deficiency'],
    [/^fat\s+soluble\s+vitamins?\s+chemical\s+name$/i, 'Fat-Soluble Vitamins'],
    [/^water\s+soluble\s+vitamins?\s+chemical\s+name$/i, 'Water-Soluble Vitamins'],
    [/^sexually\s+transmitted\s+diseases?\s+symptoms$/i, 'Sexually Transmitted Diseases'],
    [/^body\s+mass\s+index\s+classification$/i, 'BMI Classification'],
    [/^drug\s+contraindication$/i, 'Antacids & Contraindications'],
    [/^medication\s+class\s+of\s+medicine$/i, 'Medication Class'],
    [/^medicine\s+maximum\s+daily\s+dose$/i, 'Maximum Daily Dose'],
    [/^anti-?diarrhoeal\/?anti-?emetic\s+drugs$/i, 'Anti-diarrhoeal / Anti-emetic Drugs'],
    [/^anti-?malarial\s+drugs$/i, 'Anti-malarial Drugs'],
  ];

  for (const [regex, label] of knownHeaders) {
    if (regex.test(cleaned)) return label;
  }
  return null;
}

function resolveCorrectIndex(
  answerRaw: string | undefined,
  sortedOptions: RawParsedOption[],
): number | null {
  if (!answerRaw || sortedOptions.length === 0) return null;
  const trimmed = answerRaw.trim();

  // Leading letter such as "A", "A.", "B. 5 years", "c) Two"
  const letterMatch = trimmed.match(/^([A-Ha-h])(?:[.)\s]|$)/);
  if (letterMatch) {
    const targetLabel = letterMatch[1].toUpperCase();
    const idx = sortedOptions.findIndex((opt) => opt.label === targetLabel);
    if (idx >= 0) return idx;
  }

  // Text fallback match
  const normalizedTarget = trimmed
    .replace(/^[A-Ha-h][.)]\s*/, '')
    .replace(/[.]+$/, '')
    .trim()
    .toLowerCase();

  if (normalizedTarget) {
    const idx = sortedOptions.findIndex(
      (opt) => opt.text.replace(/[.]+$/, '').trim().toLowerCase() === normalizedTarget,
    );
    if (idx >= 0) return idx;
  }

  return null;
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'are',
  'not',
  'which',
  'these',
  'this',
  'that',
  'following',
  'true',
  'about',
  'except',
  'all',
  'with',
  'from',
]);

function promptTokenSet(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .map((t) => (t.length > 3 ? t.replace(/s$/, '') : t))
      .filter((t) => t.length >= 3 && !STOP_WORDS.has(t)),
  );
}

function areQuestionsDuplicates(
  a: AdminPracticeTestQuestion & { _isRoman: boolean },
  b: AdminPracticeTestQuestion & { _isRoman: boolean },
): boolean {
  const setA = promptTokenSet(a.question);
  const setB = promptTokenSet(b.question);
  if (setA.size > 0 && setB.size > 0) {
    let overlap = 0;
    for (const token of setA) {
      if (setB.has(token)) overlap += 1;
    }
    const minSize = Math.min(setA.size, setB.size);
    const ratio = overlap / minSize;
    if (a._isRoman !== b._isRoman ? ratio >= 0.25 : ratio >= 0.45) {
      return true;
    }
  }

  // Fallback when OCR rephrased question wording but repeated identical option texts under same #
  if (a._isRoman !== b._isRoman && a.options.length > 0 && b.options.length > 0) {
    const optsA = a.options.map((o) => o.toLowerCase().replace(/[^a-z0-9]/g, ''));
    const optsB = b.options.map((o) => o.toLowerCase().replace(/[^a-z0-9]/g, ''));
    const sharedOpts = optsB.filter((ob) =>
      optsA.some((oa) => oa === ob || (oa.length >= 4 && oa.includes(ob))),
    );
    if (sharedOpts.length >= 2) {
      return true;
    }
  }

  return false;
}

function finalizeQuestion(
  q: MutableQuestion,
  fallbackIndex: number,
  fallbackAnswerKeyMap: Map<number, string>,
): AdminPracticeTestQuestion & { _qualityScore: number; _isRoman: boolean } {
  const rawStem =
    q.stemLines.length > 0
      ? q.stemLines.join(' ')
      : q.pendingHeadingLabel || '';
  const stem = normalizeBlankPlaceholders(stripMarkdownWrappers(rawStem));

  // Deduplicate by label (if repeated) and sort canonically A->B->C->... or I->II->III
  const byLabel = new Map<string, RawParsedOption>();
  for (const opt of q.options) {
    if (!byLabel.has(opt.label)) {
      byLabel.set(opt.label, opt);
    } else {
      const existing = byLabel.get(opt.label)!;
      if (opt.text.length > existing.text.length) {
        byLabel.set(opt.label, opt);
      }
    }
  }

  const sortedOptions = Array.from(byLabel.values()).sort((a, b) => a.order - b.order);
  const resolvedAnswerRaw =
    q.answerRaw ?? (q.questionNumber ? fallbackAnswerKeyMap.get(q.questionNumber) : undefined);
  const correctIndex = resolveCorrectIndex(resolvedAnswerRaw, sortedOptions);
  const explanation =
    q.explanationLines.length > 0
      ? stripMarkdownWrappers(q.explanationLines.join(' '))
      : undefined;

  const qualityScore =
    (!q.isRomanFormat ? 10 : 0) +
    (correctIndex !== null ? 5 : 0) +
    sortedOptions.length;

  return {
    id: `q-${q.questionNumber ?? fallbackIndex}-${fallbackIndex}`,
    ...(q.questionNumber ? { questionNumber: q.questionNumber } : {}),
    question: stem,
    options: sortedOptions.map((opt) => opt.text),
    correctIndex,
    ...(explanation ? { explanation } : {}),
    _qualityScore: qualityScore,
    _isRoman: q.isRomanFormat,
  };
}

export function parsePracticeTestMarkdown(
  rawText: string,
  options?: {
    fileName?: string;
    titleOverride?: string;
    descriptionOverride?: string;
  },
): ParsedPracticeTestDraft {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  let detectedTitle = '';
  let detectedDescription = '';
  let suggestedTimeLimitMinutes: number | null = null;
  let suggestedIsTimed = false;

  const mutableQuestions: MutableQuestion[] = [];
  const fallbackAnswerKeyMap = new Map<number, string>();
  let current: MutableQuestion | null = null;
  let lastTarget: 'stem' | 'option' | 'explanation' | null = null;
  let sectionMode: 'normal' | 'answer_key' | 'notes' = 'normal';

  // Side-by-side matching table state
  let activeMatchTitle = '';
  let matchItems: MatchingItem[] = [];
  let matchOptions: MatchingOption[] = [];

  // Shared-bank clue matching state (e.g. Page 10 bulleted sets)
  let sharedBankTitle = '';
  let sharedBankOptions: MatchingOption[] = [];
  let sharedBankClues: string[] = [];

  const pushCurrent = () => {
    if (current && (current.stemLines.length > 0 || current.pendingHeadingLabel) && current.options.length >= 2) {
      mutableQuestions.push(current);
    }
    current = null;
    lastTarget = null;
  };

  const flushMatchGroup = () => {
    if (matchItems.length > 0 && matchOptions.length >= 2) {
      const sortedOpts = [...matchOptions]
        .sort((a, b) => a.order - b.order)
        .map<RawParsedOption>((o) => ({
          label: o.label,
          text: o.text,
          order: o.order,
          isRoman: false,
        }));

      for (const item of matchItems) {
        const prefix = activeMatchTitle ? `${activeMatchTitle} — ` : '';
        mutableQuestions.push({
          ...(item.questionNumber ? { questionNumber: item.questionNumber } : {}),
          stemLines: [`${prefix}Match "${item.prompt}" with the correct option:`],
          options: sortedOpts.map((o) => ({ ...o })),
          explanationLines: [],
          isRomanFormat: false,
        });
      }
    }
    matchItems = [];
    matchOptions = [];
  };

  const flushSharedBankGroup = () => {
    if (sharedBankClues.length > 0 && sharedBankOptions.length >= 2) {
      const sortedOpts = [...sharedBankOptions]
        .sort((a, b) => a.order - b.order)
        .map<RawParsedOption>((o) => ({
          label: o.label,
          text: o.text,
          order: o.order,
          isRoman: false,
        }));

      for (const clue of sharedBankClues) {
        const prefix = sharedBankTitle ? `[${sharedBankTitle}] ` : '';
        mutableQuestions.push({
          stemLines: [`${prefix}${clue}`],
          options: sortedOpts.map((o) => ({ ...o })),
          explanationLines: [],
          isRomanFormat: false,
        });
      }
    }
    sharedBankClues = [];
    sharedBankOptions = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;

    if (isHorizontalRule(trimmed) || isPageHeading(trimmed) || isInstructionLine(trimmed)) {
      if (isHorizontalRule(trimmed)) {
        flushMatchGroup();
        flushSharedBankGroup();
        activeMatchTitle = '';
        sharedBankTitle = '';
      }
      continue;
    }

    // Trailing non-question sections (Answer Key table / Review Notes / Import Notes)
    if (/^#{1,4}\s*(?:answer\s+key|answers?)\b/i.test(trimmed)) {
      pushCurrent();
      flushMatchGroup();
      flushSharedBankGroup();
      sectionMode = 'answer_key';
      continue;
    }
    if (
      /^#{1,4}\s*(?:items\s+to\s+review|import\s+notes|review\s+notes)\b/i.test(trimmed)
    ) {
      pushCurrent();
      flushMatchGroup();
      flushSharedBankGroup();
      sectionMode = 'notes';
      continue;
    }

    if (sectionMode === 'answer_key') {
      parseAnswerKeyTableRow(trimmed, fallbackAnswerKeyMap);
      continue;
    }
    if (sectionMode === 'notes') {
      continue;
    }

    // Check numbered question heading or standard numbered question FIRST (e.g., `### 1. Title` or `**1. ...**` or `1……`)
    // Avoid hijacking numbered side-by-side matching rows (`37. Class A a. Over-the-counter drugs`)!
    const sideBySideCheck = parseMatchingPairRow(trimmed, matchOptions.length > 0);
    const qStart = !sideBySideCheck ? parseQuestionStart(trimmed) : null;

    if (qStart) {
      flushMatchGroup();
      flushSharedBankGroup();
      activeMatchTitle = '';
      sharedBankTitle = '';
      pushCurrent();
      current = {
        questionNumber: qStart.questionNumber,
        ...(qStart.fromHeading ? { pendingHeadingLabel: qStart.stem } : {}),
        stemLines: qStart.fromHeading ? [] : [qStart.stem],
        options: [],
        ...(qStart.inlineAnswer ? { answerRaw: qStart.inlineAnswer } : {}),
        explanationLines: [],
        isRomanFormat: false,
      };
      lastTarget = qStart.fromHeading ? null : 'stem';
      continue;
    }

    // Markdown headings (#, ##, ###) that are NOT numbered questions
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = stripMarkdownWrappers(headingMatch[2]);
      if (level === 1 && !detectedTitle) {
        detectedTitle = headingText;
      } else if (
        level === 2 &&
        detectedTitle &&
        !current &&
        mutableQuestions.length === 0 &&
        !/^questions?\b/i.test(headingText) &&
        !detectedTitle.includes(headingText)
      ) {
        detectedTitle = `${detectedTitle} — ${headingText}`;
      } else if (level >= 2 && !current && !detectedDescription) {
        if (!/^questions?\b/i.test(headingText)) {
          detectedDescription = headingText;
        }
      }
      continue;
    }

    // Intro blockquote
    if (trimmed.startsWith('>') && !current && mutableQuestions.length === 0) {
      const quoteText = stripMarkdownWrappers(trimmed.replace(/^>\s*/, ''));
      if (quoteText && !/converted from the supplied pdf/i.test(quoteText)) {
        detectedDescription = detectedDescription
          ? `${detectedDescription} ${quoteText}`
          : quoteText;
      }
      continue;
    }

    // Paper metadata lines before first question (Time allowed / Number of questions / Format)
    if (!current && mutableQuestions.length === 0 && matchItems.length === 0) {
      const meta = parseMetadataDirective(trimmed);
      if (meta.isMetadataLine) {
        if (meta.timeLimitMinutes) {
          suggestedIsTimed = true;
          suggestedTimeLimitMinutes = meta.timeLimitMinutes;
        }
        continue;
      }
    }

    // Handle active standard MCQ
    if (current) {
      // Answer line inside active question
      const answerCheck = extractAnswerDirective(trimmed);
      if (answerCheck.answerRaw && !answerCheck.strippedLine) {
        current.answerRaw = answerCheck.answerRaw;
        lastTarget = null;
        continue;
      }

      // Explanation / correction / review note line inside active question
      const explanationCheck = extractExplanationDirective(trimmed);
      if (explanationCheck) {
        current.explanationLines.push(explanationCheck);
        lastTarget = 'explanation';
        continue;
      }

      // Option line(s)
      const parsedOptions = parseOptionChunksFromLine(trimmed);
      if (parsedOptions) {
        const incomingHasLetter = parsedOptions.some((o) => !o.isRoman);
        // If Roman statements I.–IV. were part of stem (e.g. A6 Q33) before lettered a)–d) options, move them back to stemLines
        if (
          incomingHasLetter &&
          current.options.length > 0 &&
          current.options.every((o) => o.isRoman)
        ) {
          for (const romanOpt of current.options) {
            current.stemLines.push(`${romanOpt.label}. ${romanOpt.text}`);
          }
          current.options = [];
          current.isRomanFormat = false;
        }

        for (const opt of parsedOptions) {
          if (opt.isRoman) current.isRomanFormat = true;
          current.options.push(opt);
        }
        lastTarget = 'option';
        continue;
      }

      // If we've finished Q36 and encounter "Match the following..." or a matching row, close Q36 and switch to matching mode
      const matchHeaderCheck = isMatchingColumnHeader(trimmed);
      if (matchHeaderCheck) {
        pushCurrent();
        activeMatchTitle = matchHeaderCheck;
        sharedBankTitle = matchHeaderCheck;
        continue;
      }

      // Continuation lines: wrapped question stem or wrapped option text across lines/page breaks
      if (lastTarget === 'option' && current.options.length > 0) {
        const lastOpt = current.options[current.options.length - 1];
        lastOpt.text = stripMarkdownWrappers(`${lastOpt.text} ${trimmed}`);
      } else if (lastTarget === 'explanation') {
        current.explanationLines.push(stripMarkdownWrappers(trimmed));
      } else {
        const stemChunk = trimmed.startsWith('- ') || trimmed.startsWith('* ')
          ? `• ${stripMarkdownWrappers(trimmed.slice(2))}`
          : stripMarkdownWrappers(trimmed);
        current.stemLines.push(stemChunk);
        lastTarget = 'stem';
      }
      continue;
    }

    // Outside an active standard MCQ (`current === null`): check Matching / Shared-bank patterns

    // 1) Matching section / column header (e.g., "Dosage form Characteristics", "Anti-malarial drugs")
    const headerLabel = isMatchingColumnHeader(trimmed);
    if (headerLabel) {
      flushMatchGroup();
      flushSharedBankGroup();
      activeMatchTitle = headerLabel;
      sharedBankTitle = headerLabel;
      continue;
    }

    // 2) Subscript line like lone `1` or `9` in `Vitamin B\n1` -> append to previous match prompt
    if (/^[1-9]$/.test(trimmed) && matchItems.length > 0) {
      const lastItem = matchItems[matchItems.length - 1];
      lastItem.prompt = `${lastItem.prompt}${trimmed}`;
      continue;
    }

    // 3) Side-by-side matching pair row (checked before shared-bank options when active or clearly two-column)
    if (sideBySideCheck && (matchItems.length > 0 || !/^[a-f][.)]\s+/i.test(trimmed))) {
      flushSharedBankGroup();
      matchItems.push({
        ...(sideBySideCheck.questionNumber ? { questionNumber: sideBySideCheck.questionNumber } : {}),
        prompt: sideBySideCheck.prompt,
      });
      if (!matchOptions.some((o) => o.label === sideBySideCheck.optionLabel)) {
        matchOptions.push({
          label: sideBySideCheck.optionLabel,
          order: LETTER_ORDER[sideBySideCheck.optionLabel] ?? matchOptions.length,
          text: sideBySideCheck.optionText,
        });
      }
      continue;
    }

    // 4) Top-options shared-bank block (e.g. Page 10 `a) Oral rehydration Salt (ORS)` when followed by clues)
    const bankOpts = parseOptionChunksFromLine(trimmed);
    if (bankOpts && sharedBankClues.length === 0) {
      flushMatchGroup();
      for (const opt of bankOpts) {
        if (!sharedBankOptions.some((existing) => existing.label === opt.label)) {
          sharedBankOptions.push({
            label: opt.label,
            order: opt.order,
            text: opt.text,
          });
        }
      }
      continue;
    }

    // 5) Clue lines belonging to active shared-bank options
    if (sharedBankOptions.length >= 2) {
      const nextNonEmpty = lines
        .slice(i + 1)
        .map((l) => l.trim())
        .find((l) => Boolean(l));

      // Check if this line is actually a new group title right before `a) ...`
      const startsBullet = /^[\uF0D8•\-*]\s*/.test(trimmed);
      if (
        !startsBullet &&
        nextNonEmpty &&
        parseOptionChunksFromLine(nextNonEmpty)?.some((o) => o.label === 'A')
      ) {
        flushSharedBankGroup();
        sharedBankTitle = stripMarkdownWrappers(trimmed);
        continue;
      }

      if (startsBullet || sharedBankClues.length === 0) {
        const cleanClue = stripMarkdownWrappers(trimmed.replace(/^[\uF0D8•\-*]+\s*/, ''));
        if (cleanClue) sharedBankClues.push(cleanClue);
      } else {
        const prevIdx = sharedBankClues.length - 1;
        sharedBankClues[prevIdx] = stripMarkdownWrappers(
          `${sharedBankClues[prevIdx]} ${trimmed}`,
        );
      }
      continue;
    }

    // 6) Inside an active side-by-side matching group: wrapped right-hand option text or extra prompts without options
    if (matchItems.length > 0 && matchOptions.length >= 2) {
      const cleanedLine = stripMarkdownWrappers(trimmed);
      // Subheadings between matching tables (e.g. "Disease Signs/Symptoms", "Obesity", "Antacids")
      const nextLine = lines
        .slice(i + 1)
        .map((l) => l.trim())
        .find((l) => Boolean(l));
      const nextIsPairRow = nextLine ? parseMatchingPairRow(nextLine, true) !== null : false;
      const nextIsHeader = nextLine ? isMatchingColumnHeader(nextLine) !== null : false;

      if (nextIsHeader) {
        // Check if it's an extra prompt in the same table (like Acetylsalicylic acid / Cefixime in Medication Class of medicine)
        if (/^(?:Medication|Antacids|Obesity)$/i.test(cleanedLine)) {
          flushMatchGroup();
          activeMatchTitle = cleanedLine;
        } else if (cleanedLine.length <= 60 && !/[.,]$/.test(cleanedLine)) {
          matchItems.push({ prompt: cleanedLine });
        }
        continue;
      }

      // If no option letter `d.` / `e.` exists (like Acetylsalicylic acid, Cefixime before Cefixime -> Medicine Maximum Daily Dose)
      if (!nextIsPairRow && cleanedLine.length <= 45 && /^[A-Z]/.test(cleanedLine) && !/[.]$/.test(cleanedLine)) {
        const nextTwo = lines
          .slice(i + 1, i + 4)
          .map((l) => l.trim())
          .filter(Boolean);
        if (nextTwo.some((l) => isMatchingColumnHeader(l) || parseMatchingPairRow(l, true))) {
          // Single-word category banner like "Obesity" or "Antacids" before header -> ignore/reset
          if (/^(Obesity|Antacids|Disease Signs\/Symptoms)$/i.test(cleanedLine)) {
            flushMatchGroup();
            activeMatchTitle = cleanedLine;
          } else {
            matchItems.push({ prompt: cleanedLine });
          }
          continue;
        }
      }

      // Otherwise treat as wrapped continuation of the last matching option's text
      if (matchOptions.length > 0 && !/^(Disease Signs\/Symptoms|Obesity|Antacids)$/i.test(cleanedLine)) {
        const lastOpt = matchOptions[matchOptions.length - 1];
        lastOpt.text = stripMarkdownWrappers(`${lastOpt.text} ${cleanedLine}`);
        continue;
      }
    }

    // 7) Capture intro description paragraph before first question if none set yet
    if (!detectedDescription && mutableQuestions.length === 0 && !/choose the/i.test(trimmed)) {
      detectedDescription = stripMarkdownWrappers(trimmed);
    }
  }

  pushCurrent();
  flushMatchGroup();
  flushSharedBankGroup();

  // Deduplicate repeated OCR questions (such as A4 Page 2-3 repeating Q5-16 in Roman numerals)
  const finalizedWithMeta = mutableQuestions.map((q, idx) =>
    finalizeQuestion(q, idx + 1, fallbackAnswerKeyMap),
  );
  const kept: Array<AdminPracticeTestQuestion & { _qualityScore: number; _isRoman: boolean }> = [];
  let duplicatesSkipped = 0;

  for (const item of finalizedWithMeta) {
    const duplicateIdx = item.questionNumber
      ? kept.findIndex(
          (existing) =>
            existing.questionNumber === item.questionNumber &&
            areQuestionsDuplicates(existing, item),
        )
      : -1;

    if (duplicateIdx === -1) {
      kept.push(item);
    } else {
      duplicatesSkipped += 1;
      if (item._qualityScore > kept[duplicateIdx]._qualityScore) {
        kept[duplicateIdx] = item;
      }
    }
  }

  const questions: AdminPracticeTestQuestion[] = kept.map((item, idx) => ({
    id: `q-${item.questionNumber ?? idx + 1}-${idx + 1}`,
    ...(item.questionNumber ? { questionNumber: item.questionNumber } : {}),
    question: item.question,
    options: item.options,
    correctIndex: item.correctIndex,
    ...(item.explanation ? { explanation: item.explanation } : {}),
  }));

  const withAnswerKey = questions.filter((q) => q.correctIndex !== null).length;
  const missingAnswerKey = questions.length - withAnswerKey;
  const warnings: string[] = [];

  if (questions.length === 0) {
    warnings.push(
      'No numbered multiple-choice questions with options (A–D or a–d) were detected. Check numbering like "1. Question?" and options "A. ..." or "a. ...".',
    );
  }
  if (duplicatesSkipped > 0) {
    warnings.push(
      `Automatically deduplicated ${duplicatesSkipped} repeated OCR question block${duplicatesSkipped === 1 ? '' : 's'}.`,
    );
  }
  if (missingAnswerKey > 0) {
    warnings.push(
      `${missingAnswerKey} question${missingAnswerKey === 1 ? '' : 's'} had no inline "Answer:" line in the file. Use AI Generate Answers or edit keys manually below before publishing.`,
    );
  }

  const title =
    options?.titleOverride?.trim() ||
    detectedTitle ||
    cleanFileNameToTitle(options?.fileName);

  const description =
    options?.descriptionOverride?.trim() ||
    detectedDescription ||
    `Practice multiple-choice assessment (${questions.length} questions).`;

  return {
    title,
    description,
    suggestedIsTimed,
    suggestedTimeLimitMinutes,
    questions,
    stats: {
      totalParsed: questions.length,
      withAnswerKey,
      missingAnswerKey,
      duplicatesSkipped,
    },
    warnings,
  };
}
