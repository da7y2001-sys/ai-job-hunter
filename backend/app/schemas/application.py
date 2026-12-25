from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.profile import (
    CertificationItem,
    EducationItem,
    LanguageItem,
    ProfileLinks,
    SkillItem,
)

MATCH_DISCLAIMER = (
    "Match score is an estimate of compatibility with the job requirements, "
    "not the probability of getting hired."
)


class ScoreBreakdown(BaseModel):
    required_skills_score: float = Field(..., ge=0, le=100)
    preferred_skills_score: float = Field(..., ge=0, le=100)
    experience_relevance_score: float = Field(..., ge=0, le=100)


class MatchAnalysis(BaseModel):
    overall_score: float = Field(..., ge=0, le=100)
    score_breakdown: ScoreBreakdown
    matched_skills: list[str] = Field(default_factory=list)
    missing_required_skills: list[str] = Field(default_factory=list)
    possessed_preferred_skills: list[str] = Field(default_factory=list)
    strengths: list[str] = Field(default_factory=list)
    gaps: list[str] = Field(default_factory=list)
    disclaimer: str = MATCH_DISCLAIMER


# --- Strictly constrained schemas for Gemini Structured Output ---


class GeminiMatchAssessment(BaseModel):
    """Semantic match assessment returned by Gemini (used by scoring_service)."""

    matched_skills: list[str] = Field(default_factory=list)
    missing_required_skills: list[str] = Field(default_factory=list)
    possessed_preferred_skills: list[str] = Field(default_factory=list)
    experience_relevance_score: float = Field(..., ge=0, le=100)
    strengths: list[str] = Field(default_factory=list)
    gaps: list[str] = Field(default_factory=list)


class GeminiTailoredExperience(BaseModel):
    source_id: str
    tailored_bullets: list[str] = Field(default_factory=list)


class GeminiTailoredProject(BaseModel):
    source_id: str
    tailored_bullets: list[str] = Field(default_factory=list)


class GeminiTailorOutput(BaseModel):
    """Constrained Gemini output: only IDs and tailored text, never static facts."""

    match_assessment: GeminiMatchAssessment
    summary: str = ""
    selected_skill_ids: list[str] = Field(default_factory=list)
    experiences: list[GeminiTailoredExperience] = Field(default_factory=list)
    projects: list[GeminiTailoredProject] = Field(default_factory=list)
    cover_letter: str = ""


# --- Hydrated CV schemas (static facts retrieved from MongoDB Master Profile) ---


class TailoredExperience(BaseModel):
    source_id: str
    title: str
    company: str
    experience_type: str = ""
    location: str = ""
    start_date: str = ""
    end_date: str = ""
    is_current: bool = False
    tailored_bullets: list[str] = Field(default_factory=list)


class TailoredProject(BaseModel):
    source_id: str
    name: str
    role: str = ""
    tech_stack: list[str] = Field(default_factory=list)
    url: str = ""
    description: str = ""
    tailored_bullets: list[str] = Field(default_factory=list)


class TailoredCV(BaseModel):
    full_name: str
    email: str = ""
    phone: str = ""
    location: str = ""
    headline: str = ""
    links: ProfileLinks = Field(default_factory=ProfileLinks)
    summary: str = ""
    skills: list[SkillItem] = Field(default_factory=list)
    experiences: list[TailoredExperience] = Field(default_factory=list)
    projects: list[TailoredProject] = Field(default_factory=list)
    education: list[EducationItem] = Field(default_factory=list)
    certifications: list[CertificationItem] = Field(default_factory=list)
    languages: list[LanguageItem] = Field(default_factory=list)


class TailorCreateRequest(BaseModel):
    job_id: str = Field(..., min_length=1)
    profile_id: str | None = None


class TailorUpdateRequest(BaseModel):
    summary: str | None = None
    skills: list[SkillItem] | None = None
    experiences: list[TailoredExperience] | None = None
    projects: list[TailoredProject] | None = None
    cover_letter: str | None = None
    status: Literal["draft", "finalized", "applied"] | None = None


class TailoredApplicationResponse(BaseModel):
    id: str
    profile_id: str
    profile_name: str = "Default Profile"
    job_id: str
    job_title: str
    company: str
    match_analysis: MatchAnalysis
    tailored_cv: TailoredCV
    cover_letter: str
    validation_warnings: list[str] = Field(default_factory=list)
    status: Literal["draft", "finalized", "applied"] = "draft"
    created_at: datetime
    updated_at: datetime
