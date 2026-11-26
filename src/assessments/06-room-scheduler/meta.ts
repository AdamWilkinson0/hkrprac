import type { AssessmentDef } from '../../types';
import interval from './interval.py?raw';
import scheduler from './scheduler.py?raw';

const assessment: AssessmentDef = {
  id: '06-room-scheduler',
  number: 6,
  title: 'Meeting Room Scheduler',
  difficulty: 'Medium',
  timeLimitMin: 45,
  topics: ['Intervals', 'Algorithms', 'Datetime', 'Concurrency'],
  kind: 'review',
  description: `## Code Review: Meeting Room Scheduler

This is the core of an internal tool that books meeting rooms across our **London and New York** offices.

### Requirements
- Back-to-back meetings are allowed: a 10:00–11:00 booking must **not** conflict with an 11:00–12:00 booking.
- \`merge_slots\` must work for **any input order** and return the minimal set of non-overlapping busy intervals.
- \`find_room\` returns the **smallest** room that fits, or **None** when nothing is free.
- \`cancel_all_for\` removes **every** booking made by an organizer (used when someone leaves the company).
- \`free_slots\` returns the gaps of at least \`length\` during **09:00–17:00 on the given day**.
- The web backend handles booking requests **concurrently** (multi-threaded).
- Times are entered by users in their **local office time zone**.

### Your task
Review \`interval.py\` and \`scheduler.py\` and comment on all problems you find.`,
  files: [
    { name: 'interval.py', content: interval },
    { name: 'scheduler.py', content: scheduler },
  ],
  issues: [
    {
      id: 'sch-overlap-inclusive',
      file: 'interval.py',
      anchor: 'return self.start <= other.end and other.start <= self.end',
      category: 'Correctness',
      severity: 'critical',
      title: 'Back-to-back meetings are treated as overlapping',
      explanation: 'With `<=`, 10–11 and 11–12 overlap because `11 <= 11`. This breaks the explicit requirement.',
      fix: 'Use strict comparisons for half-open intervals: `self.start < other.end and other.start < self.end`.',
    },
    {
      id: 'sch-zero-length',
      file: 'interval.py',
      anchor: 'if self.end < self.start:',
      category: 'Edge case',
      severity: 'minor',
      title: 'Zero-length slots are accepted',
      explanation: '`start == end` passes validation even though the error message says end must be after start. Zero-length bookings are meaningless and interact oddly with overlap logic.',
      fix: '`if self.end <= self.start: raise ValueError(...)`.',
    },
    {
      id: 'sch-merge-unsorted',
      file: 'interval.py',
      anchor: 'for slot in slots:',
      category: 'Correctness',
      severity: 'major',
      title: '`merge_slots` assumes the input is sorted',
      explanation: 'The merge only compares with the last merged interval, so unsorted input (as the docstring and requirements allow) produces overlapping, un-merged output.',
      fix: 'Sort first: `for slot in sorted(slots, key=lambda s: s.start):`.',
    },
    {
      id: 'sch-merge-max-end',
      file: 'interval.py',
      anchor: 'merged[-1] = TimeSlot(merged[-1].start, slot.end)',
      category: 'Correctness',
      severity: 'major',
      title: 'Merging a contained interval shrinks the busy block',
      explanation: 'Merging 9–12 with 10–11 produces 9–11, so 11–12 incorrectly appears free.',
      fix: '`TimeSlot(merged[-1].start, max(merged[-1].end, slot.end))`.',
    },
    {
      id: 'sch-book-race',
      file: 'scheduler.py',
      anchor: 'if self.is_free(room, slot):',
      span: 3,
      category: 'Concurrency',
      severity: 'major',
      title: 'Check-then-act race allows double bookings',
      explanation: 'Two concurrent requests can both see the room as free and both append. The result is a double-booked room.',
      fix: 'Hold a per-room lock around check+append; in a real system enforce it in the DB (transaction with SELECT … FOR UPDATE or an exclusion constraint).',
    },
    {
      id: 'sch-find-room-empty',
      file: 'scheduler.py',
      anchor: 'return min(candidates, key=lambda room: room.capacity)',
      category: 'Edge case',
      severity: 'major',
      title: '`find_room` raises ValueError instead of returning None',
      explanation: '`min()` of an empty list raises `ValueError`, which contradicts the docstring and the Optional return type.',
      fix: '`return min(candidates, key=..., default=None)`.',
    },
    {
      id: 'sch-mutate-during-iter',
      file: 'scheduler.py',
      anchor: 'room.bookings.remove(booking)',
      category: 'Correctness',
      severity: 'major',
      title: 'Removing from a list while iterating skips elements',
      explanation: 'When two consecutive bookings belong to the organizer, the second one is skipped, so not every booking is cancelled.',
      fix: 'Rebuild the list: `kept = [b for b in room.bookings if b[1] != organizer]`; count the difference; assign back.',
    },
    {
      id: 'sch-replace-seconds',
      file: 'scheduler.py',
      anchor: 'day_start = day.replace(hour=WORK_START_HOUR, minute=0)',
      span: 2,
      category: 'Edge case',
      severity: 'minor',
      title: '`replace` keeps the seconds and microseconds of `day`',
      explanation: 'If `day` is `datetime.now()`, day_start becomes something like 09:00:37.123456.',
      fix: '`day.replace(hour=..., minute=0, second=0, microsecond=0)`.',
    },
    {
      id: 'sch-free-slots-other-days',
      file: 'scheduler.py',
      anchor: 'cursor = slot.end',
      category: 'Correctness',
      severity: 'major',
      title: '`free_slots` considers bookings from other days and can move the cursor backwards',
      explanation:
        'All bookings are iterated, not just the ones on that day. A booking from yesterday sets `cursor` to yesterday, and the final gap check then reports almost the whole day as free regardless. Bookings that start before 09:00 or end after 17:00 are also not clipped.',
      fix: 'Filter/clip bookings to `[day_start, day_end]` and use `cursor = max(cursor, slot.end)`.',
    },
    {
      id: 'sch-timezones',
      file: 'interval.py',
      anchor: 'start: datetime',
      span: 2,
      category: 'Design',
      severity: 'major',
      title: 'Naive datetimes across time zones',
      explanation: 'London and New York users enter local times. Naive datetimes from different offices compare incorrectly (5h off), and DST transitions make durations wrong.',
      fix: 'Require timezone-aware datetimes (validate `tzinfo` in `__post_init__`) and store in UTC, converting to local time only for display.',
    },
  ],
  redHerrings: ['`free_slots` does sort before merging.', '`is_free` correctly unpacks the (slot, organizer) tuples.'],
};

export default assessment;
