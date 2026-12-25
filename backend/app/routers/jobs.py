from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.asynchronous.database import AsyncDatabase
from starlette.concurrency import run_in_threadpool

from app.core.database import get_database
from app.schemas.job import JobAnalyzeRequest, JobResponse
from app.services.gemini_service import analyze_job_description
from app.services.job_service import create_job, get_job_by_id, list_jobs

router = APIRouter(prefix="/jobs", tags=["Jobs"])


@router.post("/analyze", response_model=JobResponse, status_code=status.HTTP_201_CREATED)
async def analyze_job(
    payload: JobAnalyzeRequest,
    db: AsyncDatabase = Depends(get_database),
) -> JobResponse:
    """Analyze a job description using Gemini and save the structured requirements to MongoDB."""
    parsed = await run_in_threadpool(
        analyze_job_description,
        title=payload.title,
        company=payload.company,
        raw_description=payload.raw_description,
    )
    return await create_job(db, payload, parsed)


@router.get("", response_model=list[JobResponse])
async def get_jobs(
    db: AsyncDatabase = Depends(get_database),
) -> list[JobResponse]:
    """List all analyzed jobs."""
    return await list_jobs(db)


@router.get("/{job_id}", response_model=JobResponse)
async def get_job(
    job_id: str,
    db: AsyncDatabase = Depends(get_database),
) -> JobResponse:
    """Retrieve a single analyzed job by ID."""
    job = await get_job_by_id(db, job_id)
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job not found.",
        )
    return job
