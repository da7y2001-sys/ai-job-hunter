import re

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pymongo.asynchronous.database import AsyncDatabase
from starlette.concurrency import run_in_threadpool

from app.core.database import get_database
from app.schemas.application import (
    TailorCreateRequest,
    TailoredApplicationResponse,
    TailorUpdateRequest,
)
from app.services.gemini_service import generate_tailored_content
from app.services.job_service import get_job_by_id
from app.services.pdf_service import generate_cover_letter_pdf, generate_cv_pdf
from app.services.profile_service import get_master_profile
from app.services.scoring_service import calculate_match_analysis
from app.services.tailor_service import (
    create_tailored_application,
    get_tailored_application_by_id,
    hydrate_and_validate_tailored_cv,
    list_tailored_applications,
    update_tailored_application,
)

router = APIRouter(prefix="/tailor", tags=["AI CV Tailor"])


@router.post("", response_model=TailoredApplicationResponse, status_code=status.HTTP_201_CREATED)
async def tailor_cv_for_job(
    payload: TailorCreateRequest,
    db: AsyncDatabase = Depends(get_database),
) -> TailoredApplicationResponse:
    """
    Generate a tailored CV and cover letter for a target job based strictly on
    the user's saved Master Profile, with programmatic ID validation and DB hydration.
    """
    profile = await get_master_profile(db, profile_id=payload.profile_id)
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected Master Profile not found. Please upload or create your Master Profile first.",
        )

    job = await get_job_by_id(db, payload.job_id)
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Target job not found.",
        )

    gemini_output = await run_in_threadpool(
        generate_tailored_content,
        profile,
        job,
    )
    match_analysis = calculate_match_analysis(
        job.parsed_requirements,
        gemini_output.match_assessment,
    )
    tailored_cv, warnings = hydrate_and_validate_tailored_cv(profile, gemini_output)

    return await create_tailored_application(
        db=db,
        profile=profile,
        job=job,
        match_analysis=match_analysis,
        tailored_cv=tailored_cv,
        cover_letter=gemini_output.cover_letter,
        validation_warnings=warnings,
    )


@router.get("", response_model=list[TailoredApplicationResponse])
async def get_tailored_applications(
    db: AsyncDatabase = Depends(get_database),
) -> list[TailoredApplicationResponse]:
    """List all tailored CV applications."""
    return await list_tailored_applications(db)


@router.get("/{application_id}", response_model=TailoredApplicationResponse)
async def get_tailored_application(
    application_id: str,
    db: AsyncDatabase = Depends(get_database),
) -> TailoredApplicationResponse:
    """Retrieve a single tailored application by ID."""
    application = await get_tailored_application_by_id(db, application_id)
    if application is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tailored application not found.",
        )
    return application


@router.patch("/{application_id}", response_model=TailoredApplicationResponse)
async def edit_tailored_application(
    application_id: str,
    payload: TailorUpdateRequest,
    db: AsyncDatabase = Depends(get_database),
) -> TailoredApplicationResponse:
    """Save manual user edits to a tailored CV, cover letter, or application status."""
    updated = await update_tailored_application(db, application_id, payload)
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tailored application not found.",
        )
    return updated


@router.get("/{application_id}/pdf")
async def download_tailored_pdf(
    application_id: str,
    db: AsyncDatabase = Depends(get_database),
) -> Response:
    """Generate and download an ATS-friendly A4 PDF for the tailored CV."""
    application = await get_tailored_application_by_id(db, application_id)
    if application is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tailored application not found.",
        )

    pdf_bytes = await generate_cv_pdf(application.tailored_cv)
    safe_name = re.sub(
        r"[^A-Za-z0-9._-]",
        "_",
        f"{application.tailored_cv.full_name}_{application.company}_CV",
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name}.pdf"',
        },
    )


@router.get("/{application_id}/cover-letter/pdf")
async def download_cover_letter_pdf(
    application_id: str,
    db: AsyncDatabase = Depends(get_database),
) -> Response:
    """Generate and download an A4 PDF for the tailored cover letter."""
    application = await get_tailored_application_by_id(db, application_id)
    if application is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tailored application not found.",
        )

    pdf_bytes = await generate_cover_letter_pdf(
        cv=application.tailored_cv,
        job_title=application.job_title,
        company=application.company,
        cover_letter=application.cover_letter,
    )
    safe_name = re.sub(
        r"[^A-Za-z0-9._-]",
        "_",
        f"{application.tailored_cv.full_name}_{application.company}_Cover_Letter",
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name}.pdf"',
        },
    )
