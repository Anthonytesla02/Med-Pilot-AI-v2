import type {
  LearningSubtopic,
  LearningTopic,
  ModuleQuizQuestion,
} from '../types/medpilot';

export interface ParsedMarkdownCourse {
  title: string;
  description: string;
  topics: LearningTopic[];
  quizQuestions: ModuleQuizQuestion[];
}

function slugifyId(text: string, fallback: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || fallback;
}

function trimTrailingRuleAndBlankLines(lines: string[]): string {
  let start = 0;
  let end = lines.length - 1;
  while (start <= end && (!lines[start].trim() || /^---+$/.test(lines[start].trim()))) {
    start += 1;
  }
  while (end >= start && (!lines[end].trim() || /^---+$/.test(lines[end].trim()))) {
    end -= 1;
  }
  return lines.slice(start, end + 1).join('\n');
}

function stripMarkdownFormatting(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

function toCourseTitleCase(raw: string): string {
  const rest = raw.trim();
  const isAllUpper = rest === rest.toUpperCase();
  const originalTokens = rest.split(/\s+/);
  const upperAcronyms = new Set(
    !isAllUpper
      ? originalTokens
          .map((t) => t.replace(/[^A-Za-z0-9]/g, ''))
          .filter((t) => t.length >= 2 && t === t.toUpperCase() && /[A-Z]/.test(t))
      : [],
  );
  return rest
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b([A-Za-z0-9]+)\b/g, (word) => {
      const upper = word.toUpperCase();
      return upperAcronyms.has(upper) ? upper : word;
    })
    .replace(/\bIn\b/g, 'in')
    .replace(/\bAnd\b/g, 'and')
    .replace(/\bBy\b/g, 'by')
    .replace(/\bTo\b/g, 'to')
    .replace(/\bOf\b/g, 'of')
    .replace(/\bFor\b/g, 'for');
}

function formatModuleTopicTitle(rawHeading: string): string {
  const cleaned = rawHeading.trim();
  const moduleMatch = cleaned.match(/^MODULE\s+(\d+)\s*[:—–-]\s*(.+)$/i);
  if (moduleMatch) {
    const num = moduleMatch[1];
    return `Module ${num}: ${toCourseTitleCase(moduleMatch[2])}`;
  }
  const courseMatch = cleaned.match(/^COURSE\s+(\d+)\s*[:—–-]\s*(.+)$/i);
  if (courseMatch && cleaned === cleaned.toUpperCase()) {
    const num = courseMatch[1];
    return `Course ${num}: ${toCourseTitleCase(courseMatch[2])}`;
  }
  if (/^END-OF-COURSE PRACTICE$/i.test(cleaned)) {
    return 'End-of-Course Practice';
  }
  if (/^COURSE OVERVIEW$/i.test(cleaned)) {
    return 'Course Overview & Learning Outcomes';
  }
  if (/^IMPORTANT:/i.test(cleaned)) {
    return 'Important: Scope & Central Rule';
  }
  if (/^REFERENCES AND FURTHER STUDY$/i.test(cleaned)) {
    return 'References & Further Study';
  }
  if (/^FINAL MESSAGE TO THE LEARNER$/i.test(cleaned)) {
    return 'Final Message to the Learner';
  }
  return cleaned;
}

/**
 * Extracts multiple-choice quiz questions and matching answer keys from quiz + answer key Markdown sections.
 */
export function extractModuleQuizFromSections(
  quizBody: string,
  answerKeyBody?: string,
  idPrefix = 'mod-quiz',
): ModuleQuizQuestion[] {
  if (!quizBody.trim()) return [];

  let effectiveQuizBody = quizBody;
  let effectiveAnswerKeyBody = answerKeyBody;
  if (!effectiveAnswerKeyBody || !effectiveAnswerKeyBody.trim()) {
    const normalizedQuiz = quizBody.replace(/\r\n/g, '\n');
    const embeddedKeyMatch = normalizedQuiz.match(/^###\s+.*answer\s+key.*$/im);
    if (embeddedKeyMatch && typeof embeddedKeyMatch.index === 'number') {
      effectiveQuizBody = normalizedQuiz.slice(0, embeddedKeyMatch.index).trim();
      const afterKeyHeading = normalizedQuiz
        .slice(embeddedKeyMatch.index + embeddedKeyMatch[0].length)
        .trim();
      const nextSubheading = afterKeyHeading.match(/^###\s+/m);
      effectiveAnswerKeyBody =
        nextSubheading && typeof nextSubheading.index === 'number'
          ? afterKeyHeading.slice(0, nextSubheading.index).trim()
          : afterKeyHeading;
    }
  }

  const answerLookup = new Map<number, { letter: string; explanation: string }>();

  if (effectiveAnswerKeyBody && effectiveAnswerKeyBody.trim()) {
    const tableLines = effectiveAnswerKeyBody.replace(/\r\n/g, '\n').split('\n');
    for (const rawLine of tableLines) {
      const line = rawLine.trim();
      if (!line.startsWith('|')) continue;
      const cells = line
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => stripMarkdownFormatting(c));
      if (cells.length >= 2 && /^\d+$/.test(cells[0]) && /^[A-H]$/i.test(cells[1])) {
        answerLookup.set(Number(cells[0]), {
          letter: cells[1].toUpperCase(),
          explanation: cells[2] ? stripMarkdownFormatting(cells[2]) : '',
        });
      }
    }

    // Also support inline `1. **B** — explanation` or `1. B - explanation` answer lines
    for (const rawLine of tableLines) {
      const line = stripMarkdownFormatting(rawLine.trim());
      if (!line || /^scoring\s+guide\b/i.test(line)) continue;
      const inlineMatch = line.match(/^(?:Question\s*)?(\d+)[.:)\s]+([A-H])(?:\s*[—–:-]\s*(.+))?$/i);
      if (inlineMatch) {
        const qNum = Number(inlineMatch[1]);
        if (!answerLookup.has(qNum)) {
          answerLookup.set(qNum, {
            letter: inlineMatch[2].toUpperCase(),
            explanation: inlineMatch[3] ? stripMarkdownFormatting(inlineMatch[3]) : '',
          });
        }
        continue;
      }

      // Support comma/space-separated pairs like `1-B, 2-A` or `1. B  2. C  3. A`
      const pairMatches = line.matchAll(/(?:^|[\s,;])(\d{1,3})\s*[-–:.]\s*([A-H])(?=[\s,;.)]|$)/g);
      for (const match of pairMatches) {
        const qNum = Number(match[1]);
        if (!answerLookup.has(qNum)) {
          answerLookup.set(qNum, {
            letter: match[2].toUpperCase(),
            explanation: '',
          });
        }
      }
    }
  }

  const lines = effectiveQuizBody.replace(/\r\n/g, '\n').split('\n');
  const parsed: ModuleQuizQuestion[] = [];
  let currentNumber: number | null = null;
  let currentPromptLines: string[] = [];
  let currentOptions: Array<{ letter: string; text: string }> = [];
  let inlineAnswerLetter: string | null = null;
  let inlineExplanation = '';

  const flushQuestion = () => {
    if (currentNumber === null || currentOptions.length < 2) {
      currentNumber = null;
      currentPromptLines = [];
      currentOptions = [];
      inlineAnswerLetter = null;
      inlineExplanation = '';
      return;
    }

    const promptText = stripMarkdownFormatting(currentPromptLines.join(' ').replace(/\s+/g, ' ').trim());
    const options = currentOptions.map((o) => stripMarkdownFormatting(o.text));
    const keyEntry = answerLookup.get(currentNumber);
    const resolvedLetter = keyEntry?.letter || inlineAnswerLetter;
    let correctIndex: number | undefined;
    if (resolvedLetter) {
      const foundIdx = currentOptions.findIndex((o) => o.letter === resolvedLetter);
      if (foundIdx >= 0) {
        correctIndex = foundIdx;
      }
    }
    const explanation = keyEntry?.explanation || inlineExplanation || undefined;

    parsed.push({
      id: `${idPrefix}-q-${currentNumber}`,
      question: promptText,
      options,
      ...(correctIndex !== undefined ? { correctIndex } : {}),
      ...(explanation ? { explanation } : {}),
    });

    currentNumber = null;
    currentPromptLines = [];
    currentOptions = [];
    inlineAnswerLetter = null;
    inlineExplanation = '';
  };

  const pushInlineOptionsSequence = (rawOptionsLine: string): boolean => {
    const startA = rawOptionsLine.match(/^(?:[-*]\s*)?(A)[.)]\s+(.+)$/i);
    if (!startA) return false;

    const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    const extracted: Array<{ letter: string; text: string }> = [];
    let cursor = rawOptionsLine.replace(/^(?:[-*]\s*)?/, '');
    let idx = 0;

    while (idx < letters.length) {
      const currLetter = letters[idx];
      const currRegex = new RegExp(`^${currLetter}[.)]\\s+`, 'i');
      if (!currRegex.test(cursor)) break;
      const bodyStart = cursor.replace(currRegex, '');
      const nextLetter = letters[idx + 1];
      if (nextLetter) {
        const nextRegex = new RegExp(`\\s+(?:${nextLetter}[.)]\\s+)`);
        const nextMatch = nextRegex.exec(bodyStart);
        if (nextMatch && typeof nextMatch.index === 'number') {
          extracted.push({
            letter: currLetter,
            text: bodyStart.slice(0, nextMatch.index).trim(),
          });
          cursor = bodyStart.slice(nextMatch.index).trim();
          idx += 1;
          continue;
        }
      }
      extracted.push({
        letter: currLetter,
        text: bodyStart.trim(),
      });
      break;
    }

    if (extracted.length >= 2) {
      currentOptions.push(...extracted);
      return true;
    }
    return false;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const lineForQStart =
      trimmed.startsWith('**') &&
      trimmed.endsWith('**') &&
      /^\*\*(?:Question\s+)?\d+[.)]/i.test(trimmed)
        ? trimmed.slice(2, -2).trim()
        : trimmed;
    const qStart = lineForQStart.match(/^(?:\*\*)?(?:Question\s+)?(\d+)[.)](?:\*\*)?\s+(.+)$/i);
    if (qStart && !/^[A-H][.)]\s+/i.test(lineForQStart)) {
      flushQuestion();
      currentNumber = Number(qStart[1]);
      const restOfQuestionLine = qStart[2].trim();
      const inlineOptionBoundary = restOfQuestionLine.match(/\s+(?=A[.)]\s+.+\s+B[.)]\s+)/i);
      if (inlineOptionBoundary && typeof inlineOptionBoundary.index === 'number') {
        currentPromptLines = [restOfQuestionLine.slice(0, inlineOptionBoundary.index).trim()];
        const optsTail = restOfQuestionLine.slice(inlineOptionBoundary.index).trim();
        if (!pushInlineOptionsSequence(optsTail)) {
          currentPromptLines = [restOfQuestionLine];
        }
      } else {
        currentPromptLines = [restOfQuestionLine];
      }
      continue;
    }

    if (currentNumber !== null && pushInlineOptionsSequence(trimmed)) {
      continue;
    }

    const optMatch = trimmed.match(/^(?:[-*]\s*)?([A-H])[.)]\s+(.+)$/i);
    if (optMatch && currentNumber !== null) {
      currentOptions.push({
        letter: optMatch[1].toUpperCase(),
        text: optMatch[2].trim(),
      });
      continue;
    }

    const ansMatch = trimmed.match(/^(?:\*\*)?Answer\s*[:\-]\s*([A-H])(?:\*\*)?(.*)$/i);
    if (ansMatch && currentNumber !== null) {
      inlineAnswerLetter = ansMatch[1].toUpperCase();
      inlineExplanation = stripMarkdownFormatting(ansMatch[2].replace(/^[\s—–:.-]+/, '').trim());
      continue;
    }

    if (currentNumber !== null && currentOptions.length === 0) {
      currentPromptLines.push(trimmed);
    }
  }

  flushQuestion();
  return parsed;
}

interface RawH1Section {
  heading: string;
  lines: string[];
}

interface RawH2Block {
  heading: string;
  lines: string[];
}

function splitH1IntoH2Blocks(section: RawH1Section): {
  introBody: string;
  blocks: RawH2Block[];
} {
  const introLines: string[] = [];
  const blocks: RawH2Block[] = [];
  let currentH2: RawH2Block | null = null;
  let inCodeFence = false;

  for (const line of section.lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inCodeFence = !inCodeFence;
    }
    if (!inCodeFence) {
      const h2Match = line.match(/^##\s+(.+)$/);
      if (h2Match) {
        if (currentH2) {
          blocks.push(currentH2);
        }
        currentH2 = { heading: h2Match[1].trim(), lines: [] };
        continue;
      }
    }
    if (currentH2) {
      currentH2.lines.push(line);
    } else {
      introLines.push(line);
    }
  }
  if (currentH2) {
    blocks.push(currentH2);
  }

  return {
    introBody: trimTrailingRuleAndBlankLines(introLines),
    blocks,
  };
}

/**
 * Parses a structured Markdown course into Topics, Subtopics (Lessons), and Module Quiz Questions
 * while preserving the original English prose, tables, blockquotes, templates, and case studies verbatim.
 */
export function parseMarkdownCourse(
  rawMarkdown: string,
  options?: {
    fileName?: string;
    titleOverride?: string;
    descriptionOverride?: string;
    idPrefix?: string;
  },
): ParsedMarkdownCourse {
  const idPrefix = options?.idPrefix || slugifyId(options?.fileName || options?.titleOverride || 'course', 'course');
  const lines = rawMarkdown.replace(/\r\n/g, '\n').split('\n');

  const h1Sections: RawH1Section[] = [];
  let currentH1: RawH1Section | null = null;
  let preambleLines: string[] = [];
  let inCodeFence = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inCodeFence = !inCodeFence;
    }
    if (!inCodeFence) {
      const h1Match = line.match(/^#\s+(.+)$/);
      if (h1Match) {
        if (currentH1) {
          h1Sections.push(currentH1);
        }
        currentH1 = { heading: h1Match[1].trim(), lines: [] };
        continue;
      }
    }
    if (currentH1) {
      currentH1.lines.push(line);
    } else {
      preambleLines.push(line);
    }
  }
  if (currentH1) {
    h1Sections.push(currentH1);
  }

  let detectedTitle = options?.titleOverride?.trim() || '';
  let detectedDescription = options?.descriptionOverride?.trim() || '';

  if (h1Sections.length > 0 && !detectedTitle) {
    const rawH1 = h1Sections[0].heading.trim();
    detectedTitle =
      rawH1 === rawH1.toUpperCase() && /[A-Z]/.test(rawH1)
        ? formatModuleTopicTitle(rawH1)
        : rawH1;
  }
  if (!detectedTitle) {
    detectedTitle =
      options?.fileName?.replace(/\.(md|markdown|txt)$/i, '').replace(/[_-]+/g, ' ').trim() ||
      'Learning Module';
  }

  // Extract subtitle / description from first H1 intro if present
  if (!detectedDescription && h1Sections.length > 0) {
    const firstSplit = splitH1IntoH2Blocks(h1Sections[0]);
    const subtitle = firstSplit.blocks[0]?.heading;
    const bodyExcerpt = firstSplit.introBody
      .split('\n')
      .map((l) => stripMarkdownFormatting(l))
      .filter(Boolean)
      .slice(0, 2)
      .join(' ');
    if (subtitle && h1Sections.length > 1 && (firstSplit.blocks.length === 1 || !bodyExcerpt)) {
      detectedDescription =
        /^course\s+guide$/i.test(subtitle) && bodyExcerpt
          ? bodyExcerpt
          : `${subtitle}${bodyExcerpt ? ` — ${bodyExcerpt}` : ''}`;
    } else if (bodyExcerpt) {
      detectedDescription = bodyExcerpt;
    }
  }
  if (!detectedDescription) {
    const fallbackText = preambleLines.map((l) => stripMarkdownFormatting(l)).filter(Boolean).slice(0, 2).join(' ');
    detectedDescription = fallbackText || `Structured curriculum lessons for ${detectedTitle}.`;
  }

  // Build topics & subtopics while preserving all prose verbatim
  const topics: LearningTopic[] = [];
  let quizSectionBody = '';
  let answerKeySectionBody = '';

  const isQuizSectionHeading = (heading: string): boolean =>
    /\b(?:knowledge\s+quiz|written\s+knowledge\s+assessment|assessment\s+quiz|comprehensive(?:\s+course)?\s+examination)\b/i.test(
      heading,
    );
  const isAnswerKeyHeading = (heading: string): boolean => /\banswer\s+key\b/i.test(heading);

  const buildSubtopic = (
    topicIdx: number,
    subIdx: number,
    title: string,
    content: string,
  ): LearningSubtopic => ({
    id: `${idPrefix}-t${topicIdx + 1}-s${subIdx + 1}-${slugifyId(title, `lesson-${subIdx + 1}`)}`,
    title,
    content,
    completed: false,
  });

  // Check if first H1 is the document title header (e.g. `# Differential Diagnosis in Pharmacy` with subtitle `## A practical...` and metadata)
  let startIdx = 0;
  let headerIntroContent = '';
  if (h1Sections.length > 1) {
    const firstSplit = splitH1IntoH2Blocks(h1Sections[0]);
    const isCoverSection =
      firstSplit.blocks.length <= 1 &&
      firstSplit.introBody.length < 1800 &&
      !/^module\s+\d+/i.test(h1Sections[0].heading);
    if (isCoverSection) {
      const subtitlePart = firstSplit.blocks[0]
        ? `## ${firstSplit.blocks[0].heading}\n\n${trimTrailingRuleAndBlankLines(firstSplit.blocks[0].lines)}`
        : '';
      headerIntroContent = [firstSplit.introBody, subtitlePart].filter(Boolean).join('\n\n').trim();
      startIdx = 1;
    }
  }

  for (let i = startIdx; i < h1Sections.length; i += 1) {
    const sec = h1Sections[i];
    const split = splitH1IntoH2Blocks(sec);
    const topicTitle = formatModuleTopicTitle(sec.heading);
    const subtopics: LearningSubtopic[] = [];

    // Prepend course header card onto the first orientation lesson so zero metadata is lost
    if (i === startIdx && headerIntroContent) {
      subtopics.push(
        buildSubtopic(
          topics.length,
          subtopics.length,
          `${detectedTitle} — Course Guide & References`,
          headerIntroContent,
        ),
      );
    }

    if (isQuizSectionHeading(sec.heading)) {
      if (split.introBody) {
        quizSectionBody = split.introBody;
      }
      for (const blk of split.blocks) {
        const blkBody = trimTrailingRuleAndBlankLines(blk.lines);
        if (isQuizSectionHeading(blk.heading)) {
          quizSectionBody = blkBody;
        } else if (isAnswerKeyHeading(blk.heading)) {
          answerKeySectionBody = blkBody;
        } else if (blkBody) {
          subtopics.push(
            buildSubtopic(topics.length, subtopics.length, blk.heading, blkBody),
          );
        }
      }
      if (subtopics.length > 0) {
        topics.push({
          id: `${idPrefix}-topic-${topics.length + 1}-${slugifyId(topicTitle, `topic-${topics.length + 1}`)}`,
          title: topicTitle,
          subtopics,
        });
      }
      continue;
    }

    if (split.introBody) {
      const introTitle =
        split.blocks.length > 0
          ? `${topicTitle.replace(/^Module \d+:\s*/i, '')} — Introduction`
          : topicTitle;
      subtopics.push(
        buildSubtopic(topics.length, subtopics.length, introTitle, split.introBody),
      );
    }

    for (const blk of split.blocks) {
      const blkBody = trimTrailingRuleAndBlankLines(blk.lines);
      const isQuizBlk = isQuizSectionHeading(blk.heading);
      const isAnswerKeyBlk = isAnswerKeyHeading(blk.heading);

      if (isQuizBlk) {
        quizSectionBody = blkBody;
        // Also keep a brief interactive-quiz pointer or study copy? Wait: keep full assessment context or extract to ModuleQuizRunner.
        // We keep the quiz accessible directly in ModuleQuizRunner AND optionally include a short note if desired,
        // or omit the raw ungraded answers from the reader so learners test themselves!
        continue;
      }
      if (isAnswerKeyBlk) {
        answerKeySectionBody = blkBody;
        continue;
      }

      if (blkBody) {
        subtopics.push(
          buildSubtopic(topics.length, subtopics.length, blk.heading, blkBody),
        );
      }
    }

    if (subtopics.length > 0) {
      topics.push({
        id: `${idPrefix}-topic-${topics.length + 1}-${slugifyId(topicTitle, `topic-${topics.length + 1}`)}`,
        title: topicTitle,
        subtopics,
      });
    }
  }

  // Fallback if there were no H1 sections
  if (topics.length === 0 && rawMarkdown.trim()) {
    topics.push({
      id: `${idPrefix}-topic-1`,
      title: detectedTitle,
      subtopics: [
        buildSubtopic(0, 0, detectedTitle, trimTrailingRuleAndBlankLines(lines)),
      ],
    });
  }

  const quizQuestions = extractModuleQuizFromSections(
    quizSectionBody,
    answerKeySectionBody,
    idPrefix,
  );

  return {
    title: detectedTitle,
    description: detectedDescription.slice(0, 320),
    topics,
    quizQuestions,
  };
}
