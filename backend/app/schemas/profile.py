from datetime import datetime
from typing import Literal
from uuid import uuid4

from pydantic import BaseModel, Field, field_validator


def _ensure_uuid(value: str | None) -> str:
    """Generate a UUID string if the provided id is missing or blank."""
    if value and value.strip():
        return value.strip()
    return str(uuid4())


class ProfileLinks(BaseModel):
    github: str = ""
    linkedin: str = ""
    portfolio: str = ""


class SkillItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid4()))
    name: str = Field(..., min_length=1)
    category: str = ""
    level: str = ""

    @field_validator("id", mode="before")
    @classmethod
    def validate_id(cls, value: str | None) -> str:
        return _ensure_uuid(value)


class ExperienceItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid4()))
    title: str = Field(..., min_length=1)
    company: str = Field(..., min_length=1)
    experience_type: str = ""  # e.g. "work" or "cooperative_training"
    location: str = ""
    start_date: str = ""
    end_date: str = ""
    is_current: bool = False
    bullets: list[str] = Field(default_factory=list)

    @field_validator("id", mode="before")
    @classmethod
    def validate_id(cls, value: str | None) -> str:
        return _ensure_uuid(value)


class ProjectItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid4()))
    name: str = Field(..., min_length=1)
    role: str = ""
    tech_stack: list[str] = Field(default_factory=list)
    url: str = ""
    description: str = ""
    bullets: list[str] = Field(default_factory=list)

    @field_validator("id", mode="before")
    @classmethod
    def validate_id(cls, value: str | None) -> str:
        return _ensure_uuid(value)


class EducationItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid4()))
    degree: str = Field(..., min_length=1)
    field: str = ""
    institution: str = Field(..., min_length=1)
    start_date: str = ""
    end_date: str = ""
    gpa: str = ""

    @field_validator("id", mode="before")
    @classmethod
    def validate_id(cls, value: str | None) -> str:
        return _ensure_uuid(value)


class CertificationItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid4()))
    name: str = Field(..., min_length=1)
    issuer: str = ""
    date: str = ""
    url: str = ""

    @field_validator("id", mode="before")
    @classmethod
    def validate_id(cls, value: str | None) -> str:
        return _ensure_uuid(value)


class LanguageItem(BaseModel):
    name: str = Field(..., min_length=1)
    proficiency: str = ""


class MasterProfileUpsert(BaseModel):
    """Payload used to create or update a Master Profile track."""

    profile_name: str = "Default Profile"
    is_default: bool = False
    full_name: str = Field(..., min_length=1)
    email: str = ""
    phone: str = ""
    location: str = ""
    headline: str = ""
    summary: str = ""
    links: ProfileLinks = Field(default_factory=ProfileLinks)
    skills: list[SkillItem] = Field(default_factory=list)
    learning_skills: list[str] = Field(default_factory=list)
    experiences: list[ExperienceItem] = Field(default_factory=list)
    projects: list[ProjectItem] = Field(default_factory=list)
    education: list[EducationItem] = Field(default_factory=list)
    certifications: list[CertificationItem] = Field(default_factory=list)
    languages: list[LanguageItem] = Field(default_factory=list)

    @field_validator("profile_name", mode="before")
    @classmethod
    def validate_profile_name(cls, value: str | None) -> str:
        if value and value.strip():
            return value.strip()
        return "Default Profile"


class MasterProfileResponse(MasterProfileUpsert):
    """Master Profile returned from the API including database metadata."""

    id: str
    updated_at: datetime


class MissingSkillActionRequest(BaseModel):
    """Interactive action triggered from a Missing Required Skill in AI CV Tailor."""

    skill_name: str = Field(..., min_length=1)
    action: Literal["add_to_profile", "mark_as_learning"]
    application_id: str | None = None


class MissingSkillActionResponse(BaseModel):
    profile: MasterProfileResponse
    action: Literal["add_to_profile", "mark_as_learning"]
    added_skill: SkillItem | None = None
