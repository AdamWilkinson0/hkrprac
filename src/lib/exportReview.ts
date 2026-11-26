import { createTwoFilesPatch } from 'diff';
import type { Assessment, GradeResult, ReviewComment } from '../types';
import { extractSuggestions } from './markdown';

function numbered(content: string): string {
  const lines = content.split('\n');
  const w = String(lines.length).length;
  return lines.map((l, i) => `${String(i + 1).padStart(w, ' ')}  ${l}`).join('\n');
}

function linesOf(a: Assessment, file: string, start: number, end: number): string {
  const f = a.files.find((x) => x.name === file);
  if (!f) return '';
  return f.content.split('\n').slice(start - 1, end).join('\n');
}

function range(c: { startLine: number; endLine: number }): string {
  return c.startLine === c.endLine ? `L${c.startLine}` : `L${c.startLine}-${c.endLine}`;
}

function stripSuggestions(body: string): string {
  return body.replace(/```suggestion\n[\s\S]*?```/g, '').trim();
}

export interface ExportOptions {
  includeRubric: boolean;
}

export function buildMarkdown(
  a: Assessment,
  comments: ReviewComment[],
  grade: GradeResult | undefined,
  opts: ExportOptions,
): string {
  const out: string[] = [];
  out.push(`# Code Review Practice: ${a.title}`);
  out.push(`Difficulty: ${a.difficulty} · Topics: ${a.topics.join(', ')} · Exported ${new Date().toLocaleString()}`);
  out.push('');
  out.push(a.description);
  out.push('');

  out.push('---', '', '## Code under review', '');
  for (const f of a.files) {
    out.push(`### \`${f.name}\``);
    if (f.base !== undefined) {
      out.push('', 'Diff in this PR:', '', '```diff');
      out.push(createTwoFilesPatch(`a/${f.name}`, `b/${f.name}`, f.base ? f.base + '\n' : '', f.content + '\n', '', '', { context: 3 }).trim());
      out.push('```', '', 'Full new version (line numbers match comments):');
    }
    out.push('', '```python', numbered(f.content), '```', '');
  }

  out.push('---', '', `## My review comments (${comments.length})`, '');
  if (!comments.length) out.push('_No comments._', '');
  const sorted = [...comments].sort((x, y) => x.file.localeCompare(y.file) || x.startLine - y.startLine);
  sorted.forEach((c, idx) => {
    const verdict = grade?.comments.find((g) => g.comment_id === c.id);
    out.push(`### ${idx + 1}. \`${c.file}\` ${range(c)}${verdict ? ` · _${verdict.verdict.replace('_', ' ')}_` : ''}`);
    out.push('', 'Code:', '```python', linesOf(a, c.file, c.startLine, c.endLine), '```', '');
    const text = stripSuggestions(c.body);
    if (text) out.push('Comment:', '', text.split('\n').map((l) => `> ${l}`).join('\n'), '');
    for (const s of extractSuggestions(c.body)) {
      out.push('Suggested change:', '', '**Before**', '```python', linesOf(a, c.file, c.startLine, c.endLine), '```');
      out.push('**After**', '```python', s, '```', '');
    }
    if (verdict?.feedback) out.push(`Grader feedback: ${verdict.feedback}`, '');
  });

  if (grade) {
    out.push('---', '', `## Result: ${grade.score}/100 (${grade.source === 'claude' ? `graded by ${grade.model ?? 'Claude'}` : 'offline estimate'})`, '');
    out.push(grade.summary, '');
    out.push('| Issue | Severity | Status |', '|---|---|---|');
    for (const r of grade.issues) {
      const issue = a.issues.find((i) => i.id === r.issue_id);
      if (!issue) continue;
      const title = opts.includeRubric ? issue.title : `${issue.file} ${range(issue)}`;
      out.push(`| ${title.replace(/\|/g, '\\|')} | ${issue.severity} | ${r.status} |`);
    }
    out.push('');
    if (grade.strengths.length) out.push('**Strengths**', ...grade.strengths.map((s) => `- ${s}`), '');
    if (grade.improvements.length) out.push('**To improve**', ...grade.improvements.map((s) => `- ${s}`), '');
  }

  if (opts.includeRubric) {
    out.push('---', '', '## Expert answer key', '');
    for (const i of a.issues) {
      out.push(`- **${i.title}** (\`${i.file}\` ${range(i)}, ${i.severity}, ${i.category})`);
      out.push(`  - Why: ${i.explanation}`);
      out.push(`  - Fix: ${i.fix}`);
    }
    out.push('');
  }

  out.push('---', '', '## Prompt for an AI tutor', '');
  out.push(
    opts.includeRubric
      ? 'Above is a code review I did as practice for a HackerRank code review assessment, plus the answer key. Go through what I missed and why, tell me how to phrase my comments more like a strong candidate, and give me a checklist I can use next time to spot these kinds of issues faster.'
      : 'Above is a code review I did as practice for a HackerRank code review assessment. Without changing my comments, tell me which issues in the code I missed, which of my comments are wrong or weak, and how a strong internship candidate would have reviewed it.',
  );
  return out.join('\n');
}

export function buildJson(a: Assessment, comments: ReviewComment[], grade: GradeResult | undefined, opts: ExportOptions): string {
  return JSON.stringify(
    {
      assessment: {
        id: a.id,
        title: a.title,
        description: a.description,
        files: a.files,
        ...(opts.includeRubric ? { rubric: a.issues } : {}),
      },
      comments,
      grade,
      exportedAt: new Date().toISOString(),
    },
    null,
    2,
  );
}

export function download(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}
