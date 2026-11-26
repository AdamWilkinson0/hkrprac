import random
import string
import time
from typing import Optional

from config import SESSION_TTL_SECONDS


class SessionStore:
    """Server-side session storage. Tokens are sent to the browser as a cookie."""

    def __init__(self):
        self._sessions: dict[str, dict] = {}

    def _new_token(self) -> str:
        alphabet = string.ascii_letters + string.digits
        return "".join(random.choice(alphabet) for _ in range(16))

    def create(self, user_id: int) -> str:
        token = self._new_token()
        self._sessions[token] = {"user_id": user_id, "created_at": time.time()}
        return token

    def get_user_id(self, token: str) -> Optional[int]:
        session = self._sessions.get(token)
        if session is None:
            return None
        return session["user_id"]

    def revoke(self, token: str) -> None:
        self._sessions.pop(token, None)

    def revoke_all_for_user(self, user_id: int) -> None:
        for token, session in self._sessions.items():
            if session["user_id"] == user_id:
                del self._sessions[token]
