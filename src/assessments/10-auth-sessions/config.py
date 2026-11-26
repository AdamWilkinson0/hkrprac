import os

DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///dev.db")
DEBUG = os.environ.get("DEBUG", "true").lower() == "true"

SECRET_KEY = "s3cr3t-k3y-change-me"
SESSION_TTL_SECONDS = 60 * 60 * 24 * 7
MAX_LOGIN_ATTEMPTS = 5
