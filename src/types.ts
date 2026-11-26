export type Difficulty = 'Easy' | 'Medium' | 'Hard';
export type Severity = 'critical' | 'major' | 'minor';
export type Category =
  | 'Correctness'
  | 'Edge case'
  | 'Concurrency'
  | 'Performance'
  | 'Security'
  | 'Design'
  | 'Maintainability';

export interface ReviewFile {
  name: string;
  /** Content after the change (what the candidate reviews). */
  content: string;
  /** Content before the change. Present only for PR-diff style questions ('' = new file). */
  base?: string;
}

/** Hidden rubric entry. Lines are located by a unique anchor substring so they never drift. */
export interface IssueDef {
  id: string;
  file: string;
  anchor: string;
  /** Number of lines the issue spans starting at the anchor line (default 1). */
  span?: number;
  category: Category;
  severity: Severity;
  title: string;
  explanation: string;
  fix: string;
}

export interface Issue extends IssueDef {
  startLine: number;
  endLine: number;
}

export interface AssessmentDef {
  id: string;
  number: number;
  title: string;
  difficulty: Difficulty;
  timeLimitMin: number;
  topics: string[];
  kind: 'review' | 'pr';
  /** Markdown shown in the left "Problem" panel. */
  description: string;
  files: ReviewFile[];
  issues: IssueDef[];
  /** Things that look suspicious but are actually fine (shown after submission). */
  redHerrings?: string[];
}

export interface Assessment extends Omit<AssessmentDef, 'issues'> {
  issues: Issue[];
}

export interface ReviewComment {
  id: string;
  file: string;
  startLine: number;
  endLine: number;
  body: string;
  createdAt: number;
  updatedAt?: number;
}

export type IssueStatus = 'found' | 'partial' | 'missed';
export type CommentVerdict = 'rubric_issue' | 'valid_extra' | 'nitpick' | 'incorrect';

export interface GradeResult {
  source: 'claude' | 'offline';
  model?: string;
  score: number;
  summary: string;
  issues: { issue_id: string; status: IssueStatus; matched_comment_ids: string[]; feedback: string }[];
  comments: { comment_id: string; verdict: CommentVerdict; feedback: string }[];
  strengths: string[];
  improvements: string[];
  model_review: string;
}

export interface Attempt {
  id: string;
  assessmentId: string;
  startedAt: number;
  submittedAt: number;
  comments: ReviewComment[];
  grade?: GradeResult;
  gradeError?: string;
}

export interface Settings {
  apiKey: string;
  model: string;
  effort: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  allowHints: boolean;
  enforceTimer: boolean;
}
