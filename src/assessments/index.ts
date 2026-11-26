import type { Assessment, AssessmentDef, Issue } from '../types';
import a01 from './01-lru-cache/meta';
import a02 from './02-bank-transfers/meta';
import a03 from './03-rate-limiter/meta';
import a04 from './04-library/meta';
import a05 from './05-order-pagination/meta';
import a06 from './06-room-scheduler/meta';
import a07 from './07-cart-pricing/meta';
import a08 from './08-async-crawler/meta';
import a09 from './09-leaderboard/meta';
import a10 from './10-auth-sessions/meta';

const defs: AssessmentDef[] = [a01, a02, a03, a04, a05, a06, a07, a08, a09, a10];

/** Resolve each issue's anchor to concrete line numbers; throws loudly if an anchor is missing/ambiguous. */
function resolve(def: AssessmentDef): Assessment {
  const issues: Issue[] = def.issues.map((issue) => {
    const file = def.files.find((f) => f.name === issue.file);
    if (!file) throw new Error(`[${def.id}] issue ${issue.id}: unknown file ${issue.file}`);
    const lines = file.content.split('\n');
    const hits = lines.flatMap((l, i) => (l.includes(issue.anchor) ? [i + 1] : []));
    if (hits.length !== 1) {
      throw new Error(`[${def.id}] issue ${issue.id}: anchor matched ${hits.length} lines: ${issue.anchor}`);
    }
    const startLine = hits[0];
    return { ...issue, startLine, endLine: startLine + (issue.span ?? 1) - 1 };
  });
  // Normalise trailing newline so line counts are stable
  const files = def.files.map((f) => ({
    ...f,
    content: f.content.replace(/\n$/, ''),
    base: f.base === undefined ? undefined : f.base.replace(/\n$/, ''),
  }));
  return { ...def, files, issues };
}

export const assessments: Assessment[] = defs.map(resolve);

export function getAssessment(id: string): Assessment | undefined {
  return assessments.find((a) => a.id === id);
}
