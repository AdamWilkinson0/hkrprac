import Anthropic from '@anthropic-ai/sdk';
import type { Assessment, GradeResult, ReviewComment, Settings } from '../types';

export const MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (best feedback)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (cheaper, fast)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (cheapest)' },
];

// Server-side fallback: if a request is declined by a safety classifier
// (rare, but security-flavoured code can trigger it), the API retries on a
// fallback model inside the same call.
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

function client(settings: Settings): Anthropic {
  if (!settings.apiKey) throw new Error('No Anthropic API key set. Open Settings to add one.');
  return new Anthropic({ apiKey: settings.apiKey, dangerouslyAllowBrowser: true });
}

export function friendlyError(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return 'Your API key was rejected (401). Check it in Settings.';
  if (err instanceof Anthropic.PermissionDeniedError) return 'This API key does not have access to that model (403).';
  if (err instanceof Anthropic.NotFoundError) return 'Model not found (404). Try another model in Settings.';
  if (err instanceof Anthropic.RateLimitError) return 'Rate limited (429). Wait a moment and try again.';
  if (err instanceof Anthropic.APIConnectionError) return 'Could not reach the Anthropic API. Check your connection.';
  if (err instanceof Anthropic.APIError) return `API error ${err.status ?? ''}: ${err.message}`;
  return err instanceof Error ? err.message : String(err);
}

function numbered(content: string): string {
  return content
    .split('\n')
    .map((l, i) => `${String(i + 1).padStart(4, ' ')} | ${l}`)
    .join('\n');
}

export function assessmentContext(a: Assessment, includeRubric: boolean): string {
  const files = a.files
    .map((f) => {
      let s = `<file name="${f.name}">\n${numbered(f.content)}\n</file>`;
      if (f.base !== undefined) {
        s = `<file name="${f.name}" note="PR diff: this is the NEW version; original shown separately">\n${numbered(f.content)}\n</file>\n<original_file name="${f.name}">\n${f.base || '(new file)'}\n</original_file>`;
      }
      return s;
    })
    .join('\n\n');
  let out = `<task_description>\n${a.description}\n</task_description>\n\n<code>\n${files}\n</code>`;
  if (includeRubric) {
    const rubric = a.issues
      .map(
        (i) =>
          `- id: ${i.id}\n  file: ${i.file} lines ${i.startLine}-${i.endLine}\n  severity: ${i.severity} / ${i.category}\n  title: ${i.title}\n  why: ${i.explanation}\n  fix: ${i.fix}`,
      )
      .join('\n');
    out += `\n\n<expert_rubric>\n${rubric}\n</expert_rubric>`;
    if (a.redHerrings?.length) out += `\n\n<not_bugs>\n${a.redHerrings.map((r) => `- ${r}`).join('\n')}\n</not_bugs>`;
  }
  return out;
}

function commentsBlock(comments: ReviewComment[]): string {
  if (!comments.length) return '<candidate_comments>(none)</candidate_comments>';
  return (
    '<candidate_comments>\n' +
    comments
      .map(
        (c) =>
          `<comment id="${c.id}" file="${c.file}" lines="${c.startLine}${c.endLine !== c.startLine ? '-' + c.endLine : ''}">\n${c.body}\n</comment>`,
      )
      .join('\n') +
    '\n</candidate_comments>'
  );
}

const GRADE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['score', 'summary', 'issues', 'comments', 'strengths', 'improvements', 'model_review'],
  properties: {
    score: { type: 'integer', description: 'Overall score 0-100' },
    summary: { type: 'string', description: '2-4 sentence overall verdict, addressed to the candidate' },
    issues: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['issue_id', 'status', 'matched_comment_ids', 'feedback'],
        properties: {
          issue_id: { type: 'string' },
          status: { type: 'string', enum: ['found', 'partial', 'missed'] },
          matched_comment_ids: { type: 'array', items: { type: 'string' } },
          feedback: { type: 'string' },
        },
      },
    },
    comments: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['comment_id', 'verdict', 'feedback'],
        properties: {
          comment_id: { type: 'string' },
          verdict: { type: 'string', enum: ['rubric_issue', 'valid_extra', 'nitpick', 'incorrect'] },
          feedback: { type: 'string' },
        },
      },
    },
    strengths: { type: 'array', items: { type: 'string' } },
    improvements: { type: 'array', items: { type: 'string' } },
    model_review: {
      type: 'string',
      description: 'Markdown: how a strong candidate would have written the top 4-6 comments (file:line + comment text).',
    },
  },
} as const;

const GRADER_SYSTEM = `You are a senior software engineer grading a candidate's answer to a HackerRank-style "Code Review" question for a software engineering internship. The candidate reviewed the code and left inline comments on specific lines. You have the hidden expert rubric.

Grade like a fair but rigorous interviewer:
- For EVERY rubric issue, decide: "found" (comment on/near the right lines that correctly identifies the problem; a fix is a bonus), "partial" (right area but vague, incomplete or partly wrong reasoning), or "missed". A comment may match several issues. Location matters less than whether the reasoning identifies the real problem, but a correct point made on totally unrelated lines should count as partial at most.
- For EVERY candidate comment, give a verdict: "rubric_issue" (matches a rubric issue), "valid_extra" (a real problem not in the rubric; give credit), "nitpick" (style/trivial), or "incorrect" (claims a bug that isn't one; see <not_bugs>). Give short, specific feedback on each, including how to phrase it better if useful.
- score (0-100): mostly coverage of rubric issues weighted by severity (critical > major > minor), plus credit for clear explanations and concrete fixes and for valid extras, minus a little for incorrect claims. An empty review scores 0. Finding all criticals with good explanations but missing minors is roughly 70-80.
- strengths / improvements: 2-5 short, actionable bullets each, aimed at an internship candidate improving at code review interviews (e.g. "always check off-by-one boundaries in slicing", "say what breaks and how to fix it").
- model_review: Markdown showing how a strong candidate would have phrased the most important comments.
Address the candidate as "you". Be encouraging but honest.`;

export async function gradeWithClaude(
  settings: Settings,
  assessment: Assessment,
  comments: ReviewComment[],
): Promise<GradeResult> {
  const c = client(settings);
  const stream = c.beta.messages.stream({
    model: settings.model,
    max_tokens: 32000,
    betas: [FALLBACK_BETA],
    fallbacks: 'default',
    output_config: { effort: settings.effort, format: { type: 'json_schema', schema: GRADE_SCHEMA } },
    system: GRADER_SYSTEM,
    messages: [
      {
        role: 'user',
        content: `${assessmentContext(assessment, true)}\n\n${commentsBlock(comments)}\n\nGrade this review.`,
      },
    ],
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error('Claude declined to grade this request. Try again or switch model.');
  if (msg.stop_reason === 'max_tokens') throw new Error('Grading response was cut off (max_tokens). Try again.');
  const text = msg.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
  const parsed = JSON.parse(text) as Omit<GradeResult, 'source' | 'model'>;
  parsed.score = Math.max(0, Math.min(100, Math.round(parsed.score)));
  // Make sure every rubric issue has an entry
  for (const issue of assessment.issues) {
    if (!parsed.issues.some((i) => i.issue_id === issue.id)) {
      parsed.issues.push({ issue_id: issue.id, status: 'missed', matched_comment_ids: [], feedback: '' });
    }
  }
  return { ...parsed, source: 'claude', model: msg.model };
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const COACH_SYSTEM = `You are a friendly, expert code-review coach helping a student prepare for HackerRank code review assessments for software engineering internships. You can see the task, the code (with line numbers), the hidden expert rubric, the student's own review comments and their grade. Answer the student's questions clearly and concisely, with short Python snippets where they help. Explain the underlying concept (e.g. LRU eviction, lock ordering, SQL injection, cache invalidation, distributed rate limiting) and how to spot similar problems quickly in an assessment. Use Markdown.`;

const HINT_SYSTEM = `You are a proctor-friendly hint giver for a code review practice assessment. The student is mid-assessment. Give a SMALL nudge only: point to a file and an area or concept to look at more carefully. Never state the bug outright, never list multiple issues, never give the fix. One or two sentences.`;

export async function chat(
  settings: Settings,
  assessment: Assessment,
  comments: ReviewComment[],
  grade: GradeResult | undefined,
  history: ChatMessage[],
  mode: 'coach' | 'hint',
  onText: (delta: string) => void,
): Promise<string> {
  const c = client(settings);
  const context =
    mode === 'coach'
      ? `${assessmentContext(assessment, true)}\n\n${commentsBlock(comments)}\n\n<grade>${grade ? JSON.stringify({ score: grade.score, issues: grade.issues }) : 'not graded'}</grade>`
      : `${assessmentContext(assessment, true)}\n\n${commentsBlock(comments)}\n\nThe student has already commented on the lines above; nudge them toward an issue they have NOT yet covered.`;
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    { role: 'user', content: `<context>\n${context}\n</context>\n\n${history[0]?.content ?? ''}` },
    ...history.slice(1).map((m) => ({ role: m.role, content: m.content })),
  ];
  const stream = c.beta.messages.stream({
    model: settings.model,
    max_tokens: mode === 'hint' ? 2000 : 16000,
    betas: [FALLBACK_BETA],
    fallbacks: 'default',
    output_config: { effort: mode === 'hint' ? 'low' : 'medium' },
    system: mode === 'coach' ? COACH_SYSTEM : HINT_SYSTEM,
    messages,
  });
  stream.on('text', onText);
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error('Claude declined this request.');
  return msg.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
}
