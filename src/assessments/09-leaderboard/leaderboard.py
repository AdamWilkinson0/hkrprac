import threading

from models import Player, RankedEntry


class Leaderboard:
    """Global high-score table for a mobile game.

    Scores only go up: a player's entry keeps their best score.
    """

    def __init__(self):
        self.players: dict[str, Player] = {}
        self._sorted: list[Player] = []
        self._lock = threading.Lock()

    def submit_score(self, player_id: str, name: str, score: int) -> None:
        with self._lock:
            player = self.players.get(player_id)
            if player is None:
                player = Player(player_id, name, score)
                self.players[player_id] = player
            elif score > player.score:
                player.score = score
                player.updated_at = datetime.now(timezone.utc)
            self._sorted = sorted(self.players.values(), key=lambda p: p.score, reverse=True)

    def top_k(self, k: int) -> list[RankedEntry]:
        return [
            RankedEntry(i + 1, p.player_id, p.name, p.score)
            for i, p in enumerate(self._sorted[: k - 1])
        ]

    def rank_of(self, player_id: str) -> int:
        """1-based rank of a player, or -1 if unknown."""
        for i, p in enumerate(self._sorted):
            if p.player_id is player_id:
                return i + 1
        return -1

    def around(self, player_id: str, window: int = 2) -> list[Player]:
        """The player plus up to `window` neighbours above and below."""
        rank = self.rank_of(player_id)
        start = rank - 1 - window
        return self._sorted[start : rank + window]

    def reset_season(self) -> None:
        self.players = {}
