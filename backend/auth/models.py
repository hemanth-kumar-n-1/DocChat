"""
SQLAlchemy ORM models for users.
"""
from __future__ import annotations
from datetime import datetime, timezone
from sqlalchemy import String, Boolean, DateTime, Enum as SAEnum, Text
from sqlalchemy.orm import Mapped, mapped_column
from auth.database import Base
import enum


class Role(str, enum.Enum):
    student = "student"
    teacher = "teacher"
    admin   = "admin"


class User(Base):
    __tablename__ = "users"

    id:               Mapped[int]          = mapped_column(primary_key=True, index=True)
    email:            Mapped[str]          = mapped_column(String(255), unique=True, index=True, nullable=False)
    username:         Mapped[str]          = mapped_column(String(100), unique=True, index=True, nullable=False)
    full_name:        Mapped[str]          = mapped_column(String(200), default="")
    hashed_password:  Mapped[str | None]   = mapped_column(String(255), nullable=True)   # None for Google users
    role:             Mapped[Role]         = mapped_column(SAEnum(Role), default=Role.student)
    is_active:        Mapped[bool]         = mapped_column(Boolean, default=True)
    is_verified:      Mapped[bool]         = mapped_column(Boolean, default=False)
    avatar_url:       Mapped[str]          = mapped_column(String(500), default="")
    google_id:        Mapped[str | None]   = mapped_column(String(200), nullable=True, unique=True)
    bio:              Mapped[str]          = mapped_column(Text, default="")
    created_at:       Mapped[datetime]     = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at:       Mapped[datetime]     = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    last_login:       Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    def __repr__(self) -> str:
        return f"<User id={self.id} email={self.email} role={self.role}>"
