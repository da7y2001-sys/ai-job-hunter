from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from pymongo.asynchronous.database import AsyncDatabase

from app.core.database import get_database
from app.schemas.job import JobResponse
from app.services.job_service import list_jobs
from app.services.profile_service import list_master_profiles
from app.services.tailor_service import list_tailored_applications

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


class DashboardSummary(BaseModel):
    profile_exists: bool
    profiles_count: int = 0
    profile_name: str = ""
    profile_track_name: str = ""
    skills_count: int = 0
    experiences_count: int = 0
    projects_count: int = 0
    total_applications: int = 0
    average_match_score: float | None = None
    recent_jobs: list[JobResponse] = Field(default_factory=list)


@router.get("", response_model=DashboardSummary)
async def get_dashboard_summary(
    db: AsyncDatabase = Depends(get_database),
) -> DashboardSummary:
    """Return real-time overview statistics from MongoDB for the Dashboard."""
    profiles = await list_master_profiles(db)
    primary = profiles[0] if profiles else None
    jobs = await list_jobs(db)
    applications = await list_tailored_applications(db)

    avg_score: float | None = None
    if applications:
        total_score = sum(app.match_analysis.overall_score for app in applications)
        avg_score = round(total_score / len(applications), 1)

    return DashboardSummary(
        profile_exists=primary is not None,
        profiles_count=len(profiles),
        profile_name=primary.full_name if primary else "",
        profile_track_name=primary.profile_name if primary else "",
        skills_count=len(primary.skills) if primary else 0,
        experiences_count=len(primary.experiences) if primary else 0,
        projects_count=len(primary.projects) if primary else 0,
        total_applications=len(applications),
        average_match_score=avg_score,
        recent_jobs=jobs[:3],
    )
