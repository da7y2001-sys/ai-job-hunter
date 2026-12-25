import hashlib
import re
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from uuid import uuid4

import docx
import pymupdf
from bson import ObjectId
from fastapi import HTTPException, UploadFile, status
from pymongo.asynchronous.database import AsyncDatabase

from app.core.config import settings
from app.schemas.cv import CVDocumentMetadata

COLLECTION_NAME = "cv_documents"

ALLOWED_EXTENSIONS = {".pdf", ".docx"}
ALLOWED_MIME_TYPES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/octet-stream",  # Some browsers send this for .docx
}
MIN_EXTRACTED_TEXT_CHARS = 30


def _sanitize_filename(filename: str) -> str:
    """Keep only safe characters in the stored filename."""
    base = Path(filename).name
    return re.sub(r"[^A-Za-z0-9._-]", "_", base) or "cv_document"


def extract_text_from_pdf(file_bytes: bytes) -> str:
    """Extract text from a PDF byte stream using PyMuPDF."""
    try:
        doc = pymupdf.open(stream=file_bytes, filetype="pdf")
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Could not open PDF file. It may be corrupted: {exc}",
        ) from exc

    try:
        pages_text = [page.get_text("text").strip() for page in doc]
    finally:
        doc.close()

    return "\n\n".join(text for text in pages_text if text)


def extract_text_from_docx(file_bytes: bytes) -> str:
    """Extract paragraphs and table cells from a DOCX byte stream."""
    try:
        document = docx.Document(BytesIO(file_bytes))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Could not open DOCX file. It may be corrupted: {exc}",
        ) from exc

    parts: list[str] = []
    for para in document.paragraphs:
        text = para.text.strip()
        if text:
            parts.append(text)

    for table in document.tables:
        for row in table.rows:
            row_cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if row_cells:
                parts.append(" | ".join(row_cells))

    return "\n".join(parts)


def validate_and_extract_cv_bytes(
    filename: str,
    content_type: str,
    file_bytes: bytes,
) -> tuple[str, str]:
    """Validate file type, size, magic header, and extract readable text."""
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file format. Only PDF and DOCX files are allowed.",
        )

    if content_type and content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported MIME type '{content_type}'. Please upload a valid PDF or DOCX.",
        )

    if len(file_bytes) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The uploaded file is empty.",
        )

    if len(file_bytes) > settings.max_cv_size_bytes:
        max_mb = settings.max_cv_size_bytes // (1024 * 1024)
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds the maximum allowed size of {max_mb} MB.",
        )

    if ext == ".pdf":
        if not file_bytes.startswith(b"%PDF"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid PDF file header.",
            )
        extracted_text = extract_text_from_pdf(file_bytes)
    else:
        if not file_bytes.startswith(b"PK"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid DOCX file header.",
            )
        extracted_text = extract_text_from_docx(file_bytes)

    if len(extracted_text.strip()) < MIN_EXTRACTED_TEXT_CHARS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                "No readable text could be extracted from this document. "
                "If this is a scanned/image-only PDF, please upload a text-based PDF or DOCX."
            ),
        )

    return ext, extracted_text


def _serialize_metadata(doc: dict) -> CVDocumentMetadata:
    return CVDocumentMetadata(
        id=str(doc["_id"]),
        original_filename=doc["original_filename"],
        content_type=doc["content_type"],
        file_size_bytes=doc["file_size_bytes"],
        sha256=doc["sha256"],
        extracted_text_length=doc["extracted_text_length"],
        uploaded_at=doc["uploaded_at"],
    )


async def save_uploaded_cv(
    db: AsyncDatabase,
    upload: UploadFile,
) -> CVDocumentMetadata:
    """Validate, preserve the original CV file on disk, and store metadata in MongoDB."""
    filename = upload.filename or "cv_document"
    content_type = upload.content_type or ""
    file_bytes = await upload.read()

    _, extracted_text = validate_and_extract_cv_bytes(
        filename=filename,
        content_type=content_type,
        file_bytes=file_bytes,
    )

    upload_dir = Path(settings.cv_upload_dir)
    upload_dir.mkdir(parents=True, exist_ok=True)

    safe_name = _sanitize_filename(filename)
    stored_filename = f"{uuid4()}_{safe_name}"
    file_path = upload_dir / stored_filename

    # Preserve the original uploaded file bytes untouched.
    file_path.write_bytes(file_bytes)
    sha256 = hashlib.sha256(file_bytes).hexdigest()

    doc = {
        "original_filename": filename,
        "stored_filename": stored_filename,
        "file_path": str(file_path),
        "content_type": content_type,
        "file_size_bytes": len(file_bytes),
        "sha256": sha256,
        "extracted_text": extracted_text,
        "extracted_text_length": len(extracted_text),
        "uploaded_at": datetime.now(timezone.utc),
    }

    result = await db[COLLECTION_NAME].insert_one(doc)
    created = await db[COLLECTION_NAME].find_one({"_id": result.inserted_id})
    assert created is not None
    return _serialize_metadata(created)


async def get_cv_document(
    db: AsyncDatabase,
    document_id: str,
) -> tuple[CVDocumentMetadata, str] | None:
    """Fetch CV metadata and its extracted text by document ID."""
    if not ObjectId.is_valid(document_id):
        return None
    doc = await db[COLLECTION_NAME].find_one({"_id": ObjectId(document_id)})
    if doc is None:
        return None
    return _serialize_metadata(doc), doc.get("extracted_text", "")


async def get_latest_cv_metadata(db: AsyncDatabase) -> CVDocumentMetadata | None:
    """Fetch metadata of the most recently uploaded CV."""
    doc = await db[COLLECTION_NAME].find_one(sort=[("uploaded_at", -1)])
    if doc is None:
        return None
    return _serialize_metadata(doc)
