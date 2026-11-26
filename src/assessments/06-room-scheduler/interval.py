from dataclasses import dataclass
from datetime import datetime, timedelta


@dataclass(frozen=True)
class TimeSlot:
    start: datetime
    end: datetime

    def __post_init__(self):
        if self.end < self.start:
            raise ValueError("end must be after start")

    def overlaps(self, other: "TimeSlot") -> bool:
        return self.start <= other.end and other.start <= self.end

    def duration(self) -> timedelta:
        return self.end - self.start


def merge_slots(slots: list[TimeSlot]) -> list[TimeSlot]:
    """Merge overlapping slots into the minimal list of busy intervals."""
    merged: list[TimeSlot] = []
    for slot in slots:
        if merged and slot.start <= merged[-1].end:
            merged[-1] = TimeSlot(merged[-1].start, slot.end)
        else:
            merged.append(slot)
    return merged
