from dataclasses import dataclass, field
from datetime import datetime, timezone


def _now() -> datetime:
    return datetime.now(timezone.utc)


@dataclass
class Player:
    player_id: str
    name: str
    score: int = 0
    updated_at: datetime = field(default_factory=_now)


@dataclass(frozen=True)
class RankedEntry:
    rank: int
    player_id: str
    name: str
    score: int
