from dataclasses import dataclass


@dataclass
class User:
    user_id: int
    email: str
    password_hash: str
    is_admin: bool = False
