from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.profile import MasterProfileUpsert


class CVDocumentMetadata(BaseModel):
    """Metadata for an uploaded original CV document stored in MongoDB."""

    id: str
    original_filename: str
    content_type: str
    file_size_bytes: int
    sha256: str
    extracted_text_length: int
    uploaded_at: datetime


class CVExtractionResponse(BaseModel):
    """Structured profile extracted from an uploaded CV for user review."""

    document: CVDocumentMetadata
    extracted_profile: MasterProfileUpsert
    warnings: list[str] = Field(default_factory=list)


class CVConfirmRequest(BaseModel):
    """User-confirmed profile payload linked to the original uploaded CV."""

    document_id: str = Field(..., min_length=1)
    profile: MasterProfileUpsert
    profile_id: str | None = None
    create_as_new: bool = False
