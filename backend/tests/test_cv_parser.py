from io import BytesIO

import docx
import pymupdf
import pytest
from fastapi import HTTPException

from app.schemas.profile import MasterProfileUpsert
from app.services.cv_parser_service import (
    extract_text_from_docx,
    extract_text_from_pdf,
    validate_and_extract_cv_bytes,
)


def _make_sample_pdf(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    if text:
        page.insert_text((72, 72), text)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def _make_sample_docx(text: str) -> bytes:
    document = docx.Document()
    if text:
        document.add_paragraph(text)
    buf = BytesIO()
    document.save(buf)
    return buf.getvalue()


def test_pdf_extraction_success():
    sample_text = "Ahmed Al-Mansoor - Software Engineer with Python and FastAPI experience."
    pdf_bytes = _make_sample_pdf(sample_text)
    ext, extracted = validate_and_extract_cv_bytes(
        "resume.pdf", "application/pdf", pdf_bytes
    )
    assert ext == ".pdf"
    assert "Ahmed Al-Mansoor" in extracted
    assert "FastAPI" in extracted


def test_docx_extraction_success():
    sample_text = "Sara Ali - Data Analyst experienced in SQL, Python, and MongoDB."
    docx_bytes = _make_sample_docx(sample_text)
    ext, extracted = validate_and_extract_cv_bytes(
        "cv.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        docx_bytes,
    )
    assert ext == ".docx"
    assert "Sara Ali" in extracted
    assert "MongoDB" in extracted


def test_reject_unsupported_extension():
    with pytest.raises(HTTPException) as exc:
        validate_and_extract_cv_bytes("notes.txt", "text/plain", b"some text")
    assert exc.value.status_code == 400


def test_reject_empty_file():
    with pytest.raises(HTTPException) as exc:
        validate_and_extract_cv_bytes("empty.pdf", "application/pdf", b"")
    assert exc.value.status_code == 400


def test_reject_scanned_or_blank_pdf():
    blank_pdf = _make_sample_pdf("")
    with pytest.raises(HTTPException) as exc:
        validate_and_extract_cv_bytes("scanned.pdf", "application/pdf", blank_pdf)
    assert exc.value.status_code == 422


def test_profile_schema_generates_ids_and_preserves_type():
    payload = {
        "full_name": "Omar Khaled",
        "skills": [{"id": "", "name": "Python"}],
        "experiences": [
            {
                "id": "",
                "title": "Software Engineering Intern",
                "company": "Acme Corp",
                "experience_type": "cooperative_training",
                "bullets": ["Developed backend endpoints"],
            }
        ],
    }
    validated = MasterProfileUpsert.model_validate(payload)
    assert validated.skills[0].id != ""
    assert validated.experiences[0].id != ""
    assert validated.experiences[0].experience_type == "cooperative_training"
