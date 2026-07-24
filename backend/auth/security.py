"""
Password hashing, JWT token creation/verification, email token generation.
Uses bcrypt directly (no passlib) to avoid version conflicts.
"""
from __future__ import annotations
import bcrypt
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from jose import JWTError, jwt
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired

# ── Config ────────────────────────────────────────────────────────────────────
SECRET_KEY                   = secrets.token_hex(32)
ALGORITHM                    = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES  = 60 * 24    # 24 h
REFRESH_TOKEN_EXPIRE_DAYS    = 30
EMAIL_TOKEN_MAX_AGE          = 3600       # 1 h

url_serializer = URLSafeTimedSerializer(SECRET_KEY)


# ── Password ──────────────────────────────────────────────────────────────────

def hash_password(password: str) -> str:
    """Hash a password with bcrypt. Truncates to 72 bytes (bcrypt limit)."""
    pw_bytes = password.encode("utf-8")[:72]
    return bcrypt.hashpw(pw_bytes, bcrypt.gensalt(rounds=12)).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    pw_bytes     = plain.encode("utf-8")[:72]
    hashed_bytes = hashed.encode("utf-8")
    try:
        return bcrypt.checkpw(pw_bytes, hashed_bytes)
    except Exception:
        return False


def validate_password_strength(password: str) -> str | None:
    """Returns error string or None if OK."""
    if len(password) < 8:
        return "Password must be at least 8 characters."
    if not any(c.isupper() for c in password):
        return "Password must contain at least one uppercase letter."
    if not any(c.isdigit() for c in password):
        return "Password must contain at least one digit."
    return None


# ── JWT ───────────────────────────────────────────────────────────────────────

def create_access_token(data: dict[str, Any], expires_delta: timedelta | None = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update({"exp": expire, "type": "access"})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def create_refresh_token(user_id: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    return jwt.encode({"sub": str(user_id), "exp": expire, "type": "refresh"}, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> dict[str, Any]:
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError as e:
        raise ValueError(f"Invalid token: {e}")


# ── Email tokens ──────────────────────────────────────────────────────────────

def create_email_token(email: str, salt: str) -> str:
    return url_serializer.dumps(email, salt=salt)


def verify_email_token(token: str, salt: str) -> str:
    try:
        return url_serializer.loads(token, salt=salt, max_age=EMAIL_TOKEN_MAX_AGE)
    except SignatureExpired:
        raise ValueError("Token has expired. Please request a new one.")
    except BadSignature:
        raise ValueError("Invalid or tampered token.")
