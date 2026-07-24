"""
Auth business logic — user CRUD, token management, email sending.
"""
from __future__ import annotations
import logging
from datetime import datetime, timezone
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from auth.models import User, Role
from auth.security import (
    hash_password, verify_password, validate_password_strength,
    create_access_token, create_refresh_token, decode_token,
    create_email_token, verify_email_token,
)
from auth.schemas import RegisterRequest, UpdateProfileRequest

logger = logging.getLogger(__name__)

VERIFY_SALT = "email-verify-salt"
RESET_SALT  = "password-reset-salt"


# ── User queries ─────────────────────────────────────────────────────────────

async def get_user_by_email(db: AsyncSession, email: str) -> User | None:
    result = await db.execute(select(User).where(User.email == email))
    return result.scalar_one_or_none()

async def get_user_by_id(db: AsyncSession, user_id: int) -> User | None:
    result = await db.execute(select(User).where(User.id == user_id))
    return result.scalar_one_or_none()

async def get_user_by_username(db: AsyncSession, username: str) -> User | None:
    result = await db.execute(select(User).where(User.username == username))
    return result.scalar_one_or_none()

async def get_user_by_google_id(db: AsyncSession, google_id: str) -> User | None:
    result = await db.execute(select(User).where(User.google_id == google_id))
    return result.scalar_one_or_none()

async def list_users(db: AsyncSession) -> list[User]:
    result = await db.execute(select(User).order_by(User.created_at.desc()))
    return list(result.scalars().all())


# ── Registration ──────────────────────────────────────────────────────────────

async def register_user(db: AsyncSession, req: RegisterRequest) -> User:
    # Check strength
    err = validate_password_strength(req.password)
    if err:
        raise ValueError(err)

    # Check duplicates
    if await get_user_by_email(db, req.email):
        raise ValueError("An account with this email already exists.")
    if await get_user_by_username(db, req.username):
        raise ValueError("Username is already taken.")

    user = User(
        email=req.email,
        username=req.username,
        full_name=req.full_name,
        hashed_password=hash_password(req.password),
        role=req.role,
        is_active=True,
        is_verified=False,   # requires email verification
    )
    db.add(user)
    await db.flush()   # get ID without commit
    return user


# ── Login ─────────────────────────────────────────────────────────────────────

async def authenticate_user(db: AsyncSession, email: str, password: str) -> User:
    user = await get_user_by_email(db, email)
    if not user or not user.hashed_password:
        raise ValueError("Invalid email or password.")
    if not verify_password(password, user.hashed_password):
        raise ValueError("Invalid email or password.")
    if not user.is_active:
        raise ValueError("This account has been deactivated.")
    # Update last login
    user.last_login = datetime.now(timezone.utc)
    return user


# ── Tokens ────────────────────────────────────────────────────────────────────

def issue_tokens(user: User) -> dict:
    access  = create_access_token({"sub": str(user.id), "role": user.role.value})
    refresh = create_refresh_token(user.id)
    return {"access_token": access, "refresh_token": refresh, "token_type": "bearer"}

async def refresh_access_token(db: AsyncSession, refresh_token: str) -> dict:
    try:
        payload = decode_token(refresh_token)
        if payload.get("type") != "refresh":
            raise ValueError("Not a refresh token.")
        user = await get_user_by_id(db, int(payload["sub"]))
        if not user or not user.is_active:
            raise ValueError("User not found or inactive.")
        return issue_tokens(user)
    except Exception as e:
        raise ValueError(f"Could not refresh: {e}")

async def get_current_user_from_token(db: AsyncSession, token: str) -> User:
    try:
        payload = decode_token(token)
        if payload.get("type") != "access":
            raise ValueError("Not an access token.")
        user = await get_user_by_id(db, int(payload["sub"]))
        if not user or not user.is_active:
            raise ValueError("User not found or inactive.")
        return user
    except Exception as e:
        raise ValueError(str(e))


# ── Email verification ────────────────────────────────────────────────────────

def generate_verification_token(email: str) -> str:
    return create_email_token(email, VERIFY_SALT)

async def verify_user_email(db: AsyncSession, token: str) -> User:
    email = verify_email_token(token, VERIFY_SALT)
    user  = await get_user_by_email(db, email)
    if not user:
        raise ValueError("User not found.")
    if user.is_verified:
        raise ValueError("Email already verified.")
    user.is_verified = True
    return user


# ── Password reset ────────────────────────────────────────────────────────────

def generate_reset_token(email: str) -> str:
    return create_email_token(email, RESET_SALT)

async def reset_password(db: AsyncSession, token: str, new_password: str) -> User:
    err = validate_password_strength(new_password)
    if err:
        raise ValueError(err)
    email = verify_email_token(token, RESET_SALT)
    user  = await get_user_by_email(db, email)
    if not user:
        raise ValueError("User not found.")
    user.hashed_password = hash_password(new_password)
    return user

async def change_password(db: AsyncSession, user: User, current: str, new: str) -> None:
    if not user.hashed_password or not verify_password(current, user.hashed_password):
        raise ValueError("Current password is incorrect.")
    err = validate_password_strength(new)
    if err:
        raise ValueError(err)
    user.hashed_password = hash_password(new)


# ── Profile ───────────────────────────────────────────────────────────────────

async def update_profile(db: AsyncSession, user: User, req: UpdateProfileRequest) -> User:
    if req.username and req.username != user.username:
        existing = await get_user_by_username(db, req.username)
        if existing:
            raise ValueError("Username is already taken.")
        user.username = req.username
    if req.full_name is not None: user.full_name  = req.full_name
    if req.bio        is not None: user.bio        = req.bio
    if req.avatar_url is not None: user.avatar_url = req.avatar_url
    user.updated_at = datetime.now(timezone.utc)
    return user


# ── Google OAuth ──────────────────────────────────────────────────────────────

async def google_auth(db: AsyncSession, google_id: str, email: str, name: str, avatar: str) -> User:
    """Find or create a user from Google OAuth data."""
    # Try existing Google user
    user = await get_user_by_google_id(db, google_id)
    if user:
        user.last_login = datetime.now(timezone.utc)
        return user

    # Try existing email — link Google to it
    user = await get_user_by_email(db, email)
    if user:
        user.google_id  = google_id
        user.is_verified = True
        user.last_login  = datetime.now(timezone.utc)
        if not user.avatar_url and avatar:
            user.avatar_url = avatar
        return user

    # New user via Google
    base_username = email.split("@")[0].replace(".", "_")[:20]
    username = base_username
    counter  = 1
    while await get_user_by_username(db, username):
        username = f"{base_username}{counter}"
        counter += 1

    user = User(
        email=email, username=username,
        full_name=name, avatar_url=avatar,
        google_id=google_id, is_verified=True, is_active=True,
    )
    db.add(user)
    await db.flush()
    return user


# ── Email sending (console fallback) ─────────────────────────────────────────

def send_verification_email(email: str, token: str, base_url: str = "http://localhost:8000") -> None:
    link = f"{base_url}/verify-email?token={token}"
    logger.info(f"[EMAIL] Verification link for {email}: {link}")
    # In production: send via SMTP / SendGrid / Resend
    # Example with `emails` library:
    # import emails
    # msg = emails.html(subject="Verify your DocChat email", html=f"<a href='{link}'>Verify</a>", mail_from="noreply@docchat.app")
    # msg.send(to=email, smtp={"host": "smtp.gmail.com", "port": 587, "user": ..., "password": ...})

def send_reset_email(email: str, token: str, base_url: str = "http://localhost:8000") -> None:
    link = f"{base_url}/reset-password?token={token}"
    logger.info(f"[EMAIL] Password reset link for {email}: {link}")
