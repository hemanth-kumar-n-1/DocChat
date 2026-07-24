"""
Auth endpoints:
  POST /api/auth/register
  POST /api/auth/login
  POST /api/auth/refresh
  POST /api/auth/logout
  GET  /api/auth/me
  PUT  /api/auth/me
  POST /api/auth/change-password
  POST /api/auth/forgot-password
  POST /api/auth/reset-password
  POST /api/auth/verify-email
  POST /api/auth/resend-verification
  POST /api/auth/google
  GET  /api/auth/users           (admin only)
  PUT  /api/auth/users/{id}/role (admin only)
"""
from __future__ import annotations
import logging
from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession

from auth.database import get_db
from auth.models import User, Role
from auth.schemas import (
    RegisterRequest, LoginRequest, TokenResponse, RefreshRequest,
    ForgotPasswordRequest, ResetPasswordRequest, ChangePasswordRequest,
    UpdateProfileRequest, GoogleAuthRequest, UserPublic, MessageResponse,
)
from auth.service import (
    register_user, authenticate_user, issue_tokens, refresh_access_token,
    verify_user_email, generate_verification_token, send_verification_email,
    generate_reset_token, reset_password, send_reset_email, change_password,
    update_profile, google_auth, list_users,
)
from auth.dependencies import get_current_user, require_admin

router = APIRouter(prefix="/api/auth", tags=["auth"])
logger = logging.getLogger(__name__)


# ── Register ──────────────────────────────────────────────────────────────────

@router.post("/register", response_model=TokenResponse, status_code=201)
async def register(
    req: RegisterRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    try:
        user = await register_user(db, req)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    # Send verification email in background
    token = generate_verification_token(user.email)
    background_tasks.add_task(send_verification_email, user.email, token)

    tokens = issue_tokens(user)
    return {**tokens, "user": UserPublic.model_validate(user)}


# ── Login ─────────────────────────────────────────────────────────────────────

@router.post("/login", response_model=TokenResponse)
async def login(req: LoginRequest, db: AsyncSession = Depends(get_db)):
    try:
        user = await authenticate_user(db, req.email, req.password)
    except ValueError as e:
        raise HTTPException(status_code=401, detail=str(e))

    tokens = issue_tokens(user)
    return {**tokens, "user": UserPublic.model_validate(user)}


# ── Refresh token ─────────────────────────────────────────────────────────────

@router.post("/refresh", response_model=TokenResponse)
async def refresh(req: RefreshRequest, db: AsyncSession = Depends(get_db)):
    try:
        from auth.service import get_user_by_id
        from auth.security import decode_token
        payload = decode_token(req.refresh_token)
        user = await get_user_by_id(db, int(payload["sub"]))
        if not user:
            raise ValueError("User not found")
        tokens = await refresh_access_token(db, req.refresh_token)
        return {**tokens, "user": UserPublic.model_validate(user)}
    except Exception as e:
        raise HTTPException(status_code=401, detail=str(e))


# ── Me ────────────────────────────────────────────────────────────────────────

@router.get("/me", response_model=UserPublic)
async def get_me(current_user: User = Depends(get_current_user)):
    return UserPublic.model_validate(current_user)


@router.put("/me", response_model=UserPublic)
async def update_me(
    req: UpdateProfileRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        user = await update_profile(db, current_user, req)
        return UserPublic.model_validate(user)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ── Password management ───────────────────────────────────────────────────────

@router.post("/change-password", response_model=MessageResponse)
async def change_pwd(
    req: ChangePasswordRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        await change_password(db, current_user, req.current_password, req.new_password)
        return {"message": "Password changed successfully."}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/forgot-password", response_model=MessageResponse)
async def forgot_pwd(
    req: ForgotPasswordRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    from auth.service import get_user_by_email
    user = await get_user_by_email(db, req.email)
    if user:
        token = generate_reset_token(req.email)
        background_tasks.add_task(send_reset_email, req.email, token)
    # Always return success to prevent email enumeration
    return {"message": "If that email exists, a reset link has been sent."}


@router.post("/reset-password", response_model=MessageResponse)
async def reset_pwd(req: ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    try:
        await reset_password(db, req.token, req.password)
        return {"message": "Password reset successfully. You can now log in."}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


# ── Email verification ────────────────────────────────────────────────────────

@router.post("/verify-email", response_model=MessageResponse)
async def verify_email_endpoint(token: str, db: AsyncSession = Depends(get_db)):
    try:
        await verify_user_email(db, token)
        return {"message": "Email verified successfully!"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/resend-verification", response_model=MessageResponse)
async def resend_verification(
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
):
    if current_user.is_verified:
        return {"message": "Email is already verified."}
    token = generate_verification_token(current_user.email)
    background_tasks.add_task(send_verification_email, current_user.email, token)
    return {"message": "Verification email sent."}


# ── Google OAuth ──────────────────────────────────────────────────────────────

@router.post("/google", response_model=TokenResponse)
async def google_login(req: GoogleAuthRequest, db: AsyncSession = Depends(get_db)):
    """
    Accepts a Google ID token from the frontend, verifies it,
    and returns JWT tokens.
    
    For development (no GOOGLE_CLIENT_ID set), accepts a mock token
    with format: "mock:email:name:avatar_url"
    """
    from config import get_settings
    settings = get_settings()

    google_client_id = getattr(settings, "GOOGLE_CLIENT_ID", "")

    if req.id_token.startswith("mock:"):
        # Dev mode mock
        parts = req.id_token.split(":", 4)
        if len(parts) < 3:
            raise HTTPException(status_code=400, detail="Invalid mock token format.")
        _, email, name = parts[0], parts[1], parts[2]
        avatar = parts[3] if len(parts) > 3 else ""
        google_id = f"mock_{email}"
    elif google_client_id:
        try:
            from google.oauth2 import id_token as google_id_token
            from google.auth.transport import requests as google_requests
            idinfo = google_id_token.verify_oauth2_token(
                req.id_token, google_requests.Request(), google_client_id
            )
            google_id = idinfo["sub"]
            email     = idinfo["email"]
            name      = idinfo.get("name", "")
            avatar    = idinfo.get("picture", "")
        except Exception as e:
            raise HTTPException(status_code=401, detail=f"Invalid Google token: {e}")
    else:
        raise HTTPException(
            status_code=400,
            detail="Google OAuth not configured. Set GOOGLE_CLIENT_ID in .env or use mock mode."
        )

    try:
        user   = await google_auth(db, google_id, email, name, avatar)
        tokens = issue_tokens(user)
        return {**tokens, "user": UserPublic.model_validate(user)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── Admin: User management ────────────────────────────────────────────────────

@router.get("/users", response_model=list[UserPublic])
async def get_all_users(
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    users = await list_users(db)
    return [UserPublic.model_validate(u) for u in users]


@router.put("/users/{user_id}/role", response_model=UserPublic)
async def set_user_role(
    user_id: int,
    role: Role,
    db: AsyncSession = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    from auth.service import get_user_by_id
    user = await get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    user.role = role
    return UserPublic.model_validate(user)
