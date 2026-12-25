from datetime import datetime

from pydantic import BaseModel, Field


class ParsedJobRequirements(BaseModel):
    """Structured requirements extracted from a job description."""

    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    keywords: list[str] = Field(default_factory=list)
    responsibilities: list[str] = Field(default_factory=list)
    experience_years: float | None = None


class JobAnalyzeRequest(BaseModel):
    """Payload submitted by the user to analyze a job description."""

    title: str = Field(..., min_length=1)
    company: str = Field(..., min_length=1)
    source_url: str | None = None
    raw_description: str = Field(..., min_length=20)


class JobResponse(BaseModel):
    """Analyzed job record stored in MongoDB."""

    id: str
    title: str
    company: str
    source_url: str | None = None
    raw_description: str
    parsed_requirements: ParsedJobRequirements
    created_at: datetime
