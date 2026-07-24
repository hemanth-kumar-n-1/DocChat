"""Pydantic schemas for auth endpoints."""
from __future__ import annotations
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, Field
from auth.models import Role


class UserPublic(BaseModel):
    id:          int
    email:       str
    username:    str
    full_name:   str
    role:        Role
    is_verified: bool
    avatar_url:  str
    bio:         str
    created_at:  datetime
    model_config = {"from_attributes": True}


class RegisterRequest(BaseModel):
    email:     EmailStr
    username:  str = Field(..., min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_]+$")
    full_name: str = Field("", max_length=100)
    password:  str = Field(..., min_length=8)
    role:      Role = Role.student


class LoginRequest(BaseModel):
    email:    EmailStr
    password: str
    remember: bool = False


class TokenResponse(BaseModel):
    access_token:  str
    refresh_token: str
    token_type:    str = "bearer"
    user:          UserPublic


class RefreshRequest(BaseModel):
    refresh_token: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token:    str
    password: str = Field(..., min_length=8)


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password:     str = Field(..., min_length=8)


class UpdateProfileRequest(BaseModel):
    full_name:  Optional[str] = Field(None, max_length=100)
    username:   Optional[str] = Field(None, min_length=3, max_length=30)
    bio:        Optional[str] = Field(None, max_length=500)
    avatar_url: Optional[str] = Field(None, max_length=500)


class GoogleAuthRequest(BaseModel):
    id_token: str


class MessageResponse(BaseModel):
    message: str
