import type { Assessment, GradeResult, Issue, ReviewComment, Severity } from '../types';

export const SEVERITY_WEIGHT: Record<Severity, number> = { critical: 3, major: 2, minor: 1 };

/** Compute a weighted score from per-issue statuses. Used for both offline and Claude grading so scores are comparable. */
export function weightedScore(assessment: Assessment, statuses: Record<string, 'found' | 'partial' | 'missed'>): number {
  let total = 0;
  let got = 0;
  for (const issue of assessment.issues) {
    const w = SEVERITY_WEIGHT[issue.severity];
    total += w;
    const s = statuses[issue.id];
    if (s === 'found') got += w;
    else if (s === 'partial') got += w * 0.5;
  }
  return total ? Math.round((got / total) * 100) : 0;
}

function near(comment: ReviewComment, issue: Issue, slack = 2): boolean {
  return (
    comment.file === issue.file &&
    comment.startLine <= issue.endLine + slack &&
    comment.endLine >= issue.startLine - slack
  );
}

/**
 * Heuristic grading used when no API key is configured: a comment "finds" an issue
 * if it is on (or within 1 line of) the issue's lines. It can't judge whether the
 * explanation is right, so results are labelled as approximate.
 */
export function gradeOffline(assessment: Assessment, comments: ReviewComment[]): GradeResult {
  const statuses: Record<string, 'found' | 'partial' | 'missed'> = {};
  const issueResults = assessment.issues.map((issue) => {
    const exact = comments.filter((c) => near(c, issue, 0));
    const close = comments.filter((c) => near(c, issue, 1));
    // Broad issues (e.g. "whole method isn't thread-safe") can't be confirmed from location alone.
    const broad = issue.endLine - issue.startLine >= 3;
    const status = exact.length && !broad ? 'found' : exact.length || close.length ? 'partial' : 'missed';
    statuses[issue.id] = status;
    return {
      issue_id: issue.id,
      status,
      matched_comment_ids: (exact.length ? exact : close).map((c) => c.id),
      feedback:
        status === 'found'
          ? 'You commented on this line. (Offline mode can\'t check your explanation; connect Claude for a real assessment.)'
          : status === 'partial'
            ? 'You commented on or near this code. Check that you identified the actual problem (offline mode only checks location).'
            : 'Not found.',
    } as GradeResult['issues'][number];
  });
  const commentResults = comments.map((c) => {
    const matched = assessment.issues.some((i) => near(c, i, 1));
    return {
      comment_id: c.id,
      verdict: matched ? 'rubric_issue' : 'valid_extra',
      feedback: matched
        ? 'Lines up with an issue in the rubric.'
        : 'Doesn\'t match a rubric issue. It may still be a valid point; Claude grading can judge it.',
    } as GradeResult['comments'][number];
  });
  const score = weightedScore(assessment, statuses);
  const found = issueResults.filter((r) => r.status === 'found').length;
  return {
    source: 'offline',
    score,
    summary: `Offline estimate: your comments line up with ${found} of ${assessment.issues.length} rubric issues. Add your Anthropic API key in Settings to have Claude grade the quality of each comment.`,
    issues: issueResults,
    comments: commentResults,
    strengths: [],
    improvements: [],
    model_review: '',
  };
}
