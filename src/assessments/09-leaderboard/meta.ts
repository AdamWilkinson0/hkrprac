import type { AssessmentDef } from '../../types';
import leaderboard from './leaderboard.py?raw';
import models from './models.py?raw';

const assessment: AssessmentDef = {
  id: '09-leaderboard',
  number: 9,
  title: 'Game Leaderboard Service',
  difficulty: 'Medium',
  timeLimitMin: 40,
  topics: ['Sorting', 'Python semantics', 'Complexity', 'System design'],
  kind: 'review',
  description: `## Code Review: Game Leaderboard

The leaderboard for our new mobile game. Players submit scores after each match; the app shows the **top 10**, the player's **rank**, and the players **around them**.

### Requirements
- A player's entry always shows their **best** score.
- Ranking uses **standard competition ranking**: players with equal scores share a rank (scores 900, 800, 800, 700 → ranks 1, 2, 2, 4).
- \`top_k(10)\` must return exactly 10 entries when at least 10 players exist.
- \`around(player_id, window)\` returns the player plus up to \`window\` players above and below. It must work for the #1 player too.
- \`reset_season\` clears everything for a new season.
- Launch target: **~2M players**, **~5k score submissions/second** at peak, served by **multiple API servers**.

### Your task
Review \`leaderboard.py\` and \`models.py\`. Comment on bugs, performance problems, and how you'd scale this.`,
  files: [
    { name: 'leaderboard.py', content: leaderboard },
    { name: 'models.py', content: models },
  ],
  issues: [
    {
      id: 'lb-missing-import',
      file: 'leaderboard.py',
      anchor: 'player.updated_at = datetime.now(timezone.utc)',
      category: 'Correctness',
      severity: 'critical',
      title: '`datetime` and `timezone` are never imported',
      explanation: 'The first time a player improves their score, this line raises NameError, so score improvements are never saved (the update before it is applied, but the request fails).',
      fix: 'Add `from datetime import datetime, timezone` at the top (or reuse `models._now()`).',
    },
    {
      id: 'lb-resort-every-write',
      file: 'leaderboard.py',
      anchor: 'self._sorted = sorted(self.players.values(), key=lambda p: p.score, reverse=True)',
      category: 'Performance',
      severity: 'major',
      title: 'Full re-sort on every submission: O(n log n) per write under a global lock',
      explanation: 'With 2M players and 5k writes/s that is ~5k sorts of 2M items per second while holding the lock, which is impossible. It also re-sorts even when the score didn\'t change.',
      fix: 'Only update when the score improves, and keep a sorted structure with O(log n) updates (e.g. `sortedcontainers.SortedList` keyed by (-score, id)), or use a Redis sorted set.',
    },
    {
      id: 'lb-topk-off-by-one',
      file: 'leaderboard.py',
      anchor: 'for i, p in enumerate(self._sorted[: k - 1])',
      category: 'Correctness',
      severity: 'major',
      title: '`top_k` returns k-1 entries',
      explanation: '`[: k - 1]` slices one short, so `top_k(10)` returns 9 players.',
      fix: 'Use `self._sorted[:k]`.',
    },
    {
      id: 'lb-ties',
      file: 'leaderboard.py',
      anchor: 'RankedEntry(i + 1, p.player_id, p.name, p.score)',
      category: 'Correctness',
      severity: 'major',
      title: 'Ties don\'t share a rank',
      explanation: 'Rank is the list position, so players tied at 800 get ranks 2 and 3 instead of 2 and 2. `rank_of` has the same problem.',
      fix: 'Compute competition rank: rank = 1 + number of players with a strictly higher score (track the previous score while enumerating).',
    },
    {
      id: 'lb-is-comparison',
      file: 'leaderboard.py',
      anchor: 'if p.player_id is player_id:',
      category: 'Correctness',
      severity: 'major',
      title: '`is` compares object identity, not string equality',
      explanation: 'IDs parsed from requests are new string objects, so `is` is usually False and `rank_of` returns -1. It may appear to work in tests because of string interning.',
      fix: 'Use `==`.',
    },
    {
      id: 'lb-rank-linear',
      file: 'leaderboard.py',
      anchor: 'for i, p in enumerate(self._sorted):',
      category: 'Performance',
      severity: 'minor',
      title: '`rank_of` is a linear scan',
      explanation: 'Each rank lookup is O(n) over 2M players.',
      fix: 'Keep an index (player → position) or use a structure with O(log n) rank queries (SortedList.bisect / Redis ZREVRANK).',
    },
    {
      id: 'lb-around-negative',
      file: 'leaderboard.py',
      anchor: 'start = rank - 1 - window',
      span: 2,
      category: 'Edge case',
      severity: 'major',
      title: 'Negative slice start for top players (and unknown players)',
      explanation: 'For rank 1 and window 2, start = -2, so `_sorted[-2:3]` is empty (or wraps to the end of the list). An unknown player (rank -1) also slices nonsense.',
      fix: '`start = max(0, rank - 1 - window)` and handle rank == -1 explicitly.',
    },
    {
      id: 'lb-reset',
      file: 'leaderboard.py',
      anchor: 'self.players = {}',
      category: 'Concurrency',
      severity: 'major',
      title: '`reset_season` doesn\'t clear `_sorted` and doesn\'t take the lock',
      explanation: 'After a reset, top_k/rank_of still serve last season\'s players. Without the lock, a concurrent submit can write into the old dict and be lost.',
      fix: 'Under `self._lock`: reset both `self.players` and `self._sorted`.',
    },
    {
      id: 'lb-distributed',
      file: 'leaderboard.py',
      anchor: 'def __init__(self):',
      span: 4,
      category: 'Design',
      severity: 'major',
      title: 'In-process state can\'t be shared by multiple API servers',
      explanation: 'Each server keeps its own leaderboard, so players see different rankings depending on which server they hit, and all data is lost on restart.',
      fix: 'Use a shared store designed for this: Redis sorted sets (ZADD with GT, ZREVRANGE for top-k, ZREVRANK for rank), with periodic persistence to a DB. For huge scale, shard or use approximate ranks for the long tail.',
    },
  ],
  redHerrings: [
    'Reading `self._sorted` without the lock is safe-ish in CPython because the attribute is replaced atomically with a new list (never mutated in place).',
    '`RankedEntry` being frozen is good practice.',
  ],
};

export default assessment;
