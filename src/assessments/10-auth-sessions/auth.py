import hashlib
import secrets
from dataclasses import dataclass

from config import MAX_LOGIN_ATTEMPTS, SECRET_KEY
from session_store import SessionStore


@dataclass
class User:
    user_id: int
    email: str
    password_hash: str
    is_admin: bool = False
    failed_attempts: int = 0


class AuthError(Exception):
    pass


class AuthService:
    def __init__(self, users_by_email: dict[str, User], sessions: SessionStore):
        self.users = users_by_email
        self.sessions = sessions
        self._next_id = 1

    def _hash(self, password: str) -> str:
        return hashlib.md5((SECRET_KEY + password).encode()).hexdigest()

    def register(self, email: str, password: str) -> User:
        if email in self.users:
            raise AuthError("email already registered")
        if len(password) < 8:
            raise AuthError("password must be at least 8 characters")
        user = User(self._next_id, email, self._hash(password))
        self._next_id += 1
        self.users[email] = user
        return user

    def login(self, email: str, password: str) -> str:
        user = self.users.get(email)
        if user is None:
            raise AuthError("no account found for that email")
        if user.failed_attempts >= MAX_LOGIN_ATTEMPTS:
            raise AuthError("account locked")
        if self._hash(password) != user.password_hash:
            user.failed_attempts += 1
            raise AuthError("incorrect password")
        return self.sessions.create(user.user_id)

    def change_password(self, user: User, old_password: str, new_password: str) -> None:
        if self._hash(old_password) != user.password_hash:
            raise AuthError("incorrect password")
        user.password_hash = self._hash(new_password)
