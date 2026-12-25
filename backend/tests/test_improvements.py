import asyncio
from types import SimpleNamespace

import pymupdf
import pytest
from fastapi import HTTPException
from google.genai import errors as genai_errors
from google.genai import types

from app.schemas.application import TailoredCV, TailoredExperience, TailoredProject
from app.schemas.profile import ProfileLinks, SkillItem
from app.services.gemini_service import call_gemini_with_retry
from app.services.pdf_service import (
    generate_cover_letter_pdf,
    generate_cv_pdf,
    get_pdf_page_count,
)


class _DummyModels:
    def __init__(self, outcomes: list[object]):
        self._outcomes = outcomes
        self.calls = 0

    def generate_content(self, **_kwargs):
        outcome = self._outcomes[self.calls]
        self.calls += 1
        if isinstance(outcome, Exception):
            raise outcome
        return outcome


def _dummy_client(outcomes: list[object]):
    return SimpleNamespace(models=_DummyModels(outcomes))


def test_gemini_retry_succeeds_after_transient_errors():
    sleeps: list[float] = []
    client = _dummy_client(
        [
            ConnectionError("503 Service Unavailable"),
            TimeoutError("429 Too Many Requests"),
            SimpleNamespace(text='{"ok": true}'),
        ]
    )

    res = call_gemini_with_retry(
        client,
        model="gemini-2.5-flash",
        contents="test",
        config=types.GenerateContentConfig(),
        context_label="unit-test",
        max_retries=3,
        base_delay=1.0,
        sleep_fn=sleeps.append,
    )

    assert res.text == '{"ok": true}'
    assert client.models.calls == 3
    assert sleeps == [1.0, 2.0]


def test_gemini_retry_exhausts_max_retries():
    sleeps: list[float] = []
    client = _dummy_client(
        [
            ConnectionError("503 Service Unavailable"),
            ConnectionError("503 Service Unavailable"),
            ConnectionError("503 Service Unavailable"),
            ConnectionError("503 Service Unavailable"),
        ]
    )

    with pytest.raises(HTTPException) as exc:
        call_gemini_with_retry(
            client,
            model="gemini-2.5-flash",
            contents="test",
            config=types.GenerateContentConfig(),
            context_label="unit-test",
            max_retries=3,
            base_delay=0.5,
            sleep_fn=sleeps.append,
        )

    assert exc.value.status_code == 502
    assert client.models.calls == 4  # 1 initial + 3 retries
    assert sleeps == [0.5, 1.0, 2.0]


def test_gemini_does_not_retry_permanent_error():
    sleeps: list[float] = []
    perm_err = genai_errors.APIError(
        400,
        {"error": {"message": "API_KEY_INVALID", "status": "INVALID_ARGUMENT"}},
    )
    client = _dummy_client([perm_err, SimpleNamespace(text="should-not-reach")])

    with pytest.raises(HTTPException) as exc:
        call_gemini_with_retry(
            client,
            model="gemini-2.5-flash",
            contents="test",
            config=types.GenerateContentConfig(),
            context_label="unit-test",
            max_retries=3,
            base_delay=1.0,
            sleep_fn=sleeps.append,
        )

    assert exc.value.status_code == 400
    assert client.models.calls == 1
    assert sleeps == []


def _sample_cv(num_experiences: int = 1) -> TailoredCV:
    experiences = [
        TailoredExperience(
            source_id=f"exp-{i}",
            title=f"Software Engineer #{i}",
            company=f"Company {i}",
            start_date="2023-01",
            end_date="2024-01",
            tailored_bullets=[
                f"Designed and maintained scalable REST APIs and microservices for module {i} serving high traffic.",
                f"Improved database query latency by optimizing indexes and caching strategies in project {i}.",
                f"Collaborated with cross-functional teams to deliver automated tests and CI/CD pipelines for {i}.",
            ],
        )
        for i in range(1, num_experiences + 1)
    ]
    return TailoredCV(
        full_name="Nasser Al-Harbi",
        headline="Full-Stack Software Engineer",
        email="nasser@example.com",
        location="Riyadh, Saudi Arabia",
        links=ProfileLinks(github="github.com/nasser", linkedin="linkedin.com/in/nasser"),
        summary="Results-driven software engineer experienced in Python, FastAPI, React, and MongoDB.",
        skills=[
            SkillItem(id="1", name="Python"),
            SkillItem(id="2", name="FastAPI"),
            SkillItem(id="3", name="React"),
            SkillItem(id="4", name="MongoDB"),
        ],
        experiences=experiences,
        projects=[
            TailoredProject(
                source_id="p1",
                name="AI Job Hunter",
                tech_stack=["FastAPI", "React", "MongoDB"],
                url="github.com/nasser/ai-job-hunter",
                tailored_bullets=["Built ATS-friendly CV tailoring platform."],
            )
        ],
    )


def test_cv_pdf_fits_one_page_for_standard_content():
    pdf_bytes = asyncio.run(generate_cv_pdf(_sample_cv(num_experiences=1)))
    assert get_pdf_page_count(pdf_bytes) == 1


def test_cv_pdf_allows_second_page_when_content_is_very_long():
    pdf_bytes = asyncio.run(generate_cv_pdf(_sample_cv(num_experiences=14)))
    assert get_pdf_page_count(pdf_bytes) >= 2


def test_cover_letter_pdf_supports_english_and_arabic():
    cv = _sample_cv(num_experiences=1)
    body = (
        "Dear Hiring Manager,\n\n"
        "I am excited to apply for the Backend Engineer role at TechNova.\n\n"
        "مع خالص التحية والتقدير،\nناصر الحربي"
    )
    pdf_bytes = asyncio.run(
        generate_cover_letter_pdf(
            cv=cv,
            job_title="Backend Engineer",
            company="TechNova",
            cover_letter=body,
        )
    )
    assert get_pdf_page_count(pdf_bytes) == 1
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    text = doc[0].get_text("text")
    doc.close()
    assert "TechNova" in text
    assert "Backend Engineer" in text
    assert "ناصر الحربي" in text
