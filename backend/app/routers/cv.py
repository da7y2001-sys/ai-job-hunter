from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from pymongo.asynchronous.database import AsyncDatabase
from starlette.concurrency import run_in_threadpool

from app.core.database import get_database
from app.schemas.cv import (
    CVConfirmRequest,
    CVDocumentMetadata,
    CVExtractionResponse,
)
from app.schemas.profile import MasterProfileResponse
from app.services.cv_parser_service import (
    get_cv_document,
    get_latest_cv_metadata,
    save_uploaded_cv,
)
from app.services.gemini_service import extract_profile_from_cv_text
from app.services.profile_service import create_master_profile, upsert_master_profile

router = APIRouter(prefix="/cv", tags=["CV Upload & Extraction"])


@router.post("/upload", response_model=CVDocumentMetadata, status_code=status.HTTP_201_CREATED)
async def upload_cv(
    file: UploadFile = File(...),
    db: AsyncDatabase = Depends(get_database),
) -> CVDocumentMetadata:
    """Upload a PDF or DOCX CV, preserve the original file, and extract its text."""
    return await save_uploaded_cv(db, file)


@router.get("/latest", response_model=CVDocumentMetadata)
async def read_latest_cv(
    db: AsyncDatabase = Depends(get_database),
) -> CVDocumentMetadata:
    """Retrieve metadata for the most recently uploaded CV document."""
    metadata = await get_latest_cv_metadata(db)
    if metadata is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No CV document has been uploaded yet.",
        )
    return metadata


@router.get("/{document_id}", response_model=CVDocumentMetadata)
async def read_cv_metadata(
    document_id: str,
    db: AsyncDatabase = Depends(get_database),
) -> CVDocumentMetadata:
    """Retrieve metadata for a specific uploaded CV document."""
    result = await get_cv_document(db, document_id)
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="CV document not found.",
        )
    metadata, _ = result
    return metadata


@router.post("/{document_id}/extract", response_model=CVExtractionResponse)
async def extract_cv_profile(
    document_id: str,
    db: AsyncDatabase = Depends(get_database),
) -> CVExtractionResponse:
    """Analyze the extracted CV text with Gemini and return structured profile data for review."""
    result = await get_cv_document(db, document_id)
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="CV document not found.",
        )

    metadata, extracted_text = result
    extracted_profile, warnings = await run_in_threadpool(
        extract_profile_from_cv_text,
        extracted_text,
    )

    return CVExtractionResponse(
        document=metadata,
        extracted_profile=extracted_profile,
        warnings=warnings,
    )


@router.post("/confirm", response_model=MasterProfileResponse)
async def confirm_extracted_profile(
    payload: CVConfirmRequest,
    db: AsyncDatabase = Depends(get_database),
) -> MasterProfileResponse:
    """Confirm user-reviewed profile data and save it to the Master Profile collection."""
    result = await get_cv_document(db, payload.document_id)
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Referenced CV document not found.",
        )

    if payload.create_as_new:
        return await create_master_profile(db, payload.profile)

    return await upsert_master_profile(
        db,
        payload.profile,
        profile_id=payload.profile_id,
    )
