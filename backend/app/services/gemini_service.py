import time
from collections.abc import Callable
from typing import Any

from fastapi import HTTPException, status
from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import ValidationError

from app.core.config import settings
from app.schemas.application import GeminiTailorOutput
from app.schemas.job import JobResponse, ParsedJobRequirements
from app.schemas.profile import MasterProfileResponse, MasterProfileUpsert

TRANSIENT_STATUS_CODES = {429, 500, 502, 503, 504}
PERMANENT_STATUS_CODES = {400, 401, 403, 404}
MAX_GEMINI_RETRIES = 3
BASE_RETRY_DELAY_SECONDS = 1.0

CV_EXTRACTION_SYSTEM_INSTRUCTION = """
You are a strict, factual CV/Resume parser.
Extract structured profile information ONLY from the provided CV text.

MANDATORY RULES:
1. Never invent, guess, or embellish any skill, experience, project, certification, or education.
2. Preserve exact company names, job titles, dates, institution names, and project names as written in the CV.
3. Classify cooperative training / internships clearly using `experience_type`:
   - Use "cooperative_training" for cooperative training (التدريب التعاوني / co-op / internship).
   - Use "work" for regular employment.
4. Do NOT include skills or technologies that the candidate only mentions wanting to learn, future goals, or hobbies unless explicitly listed as a possessed skill.
5. If any field (e.g. email, phone, GPA, URL, summary) is missing from the CV, return an empty string "" or empty list [] rather than guessing.
6. Keep bullet points faithful to the CV's actual achievements without adding unverified metrics.
""".strip()


def _get_gemini_client() -> genai.Client:
    """Initialize the official google-genai client using the configured API key."""
    if not settings.gemini_api_key or settings.gemini_api_key == "your_gemini_api_key_here":
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="GEMINI_API_KEY is not configured in backend/.env.",
        )
    return genai.Client(api_key=settings.gemini_api_key)


def _is_transient_gemini_error(exc: Exception) -> bool:
    """Return True only for temporary/transient errors (503, 429, network timeouts)."""
    if isinstance(exc, (TimeoutError, ConnectionError)):
        return True

    if isinstance(exc, genai_errors.APIError):
        code = getattr(exc, "code", None)
        if code in PERMANENT_STATUS_CODES:
            return False
        if code in TRANSIENT_STATUS_CODES:
            return True

    msg = str(exc).lower()
    if any(
        token in msg
        for token in (
            "api_key_invalid",
            "invalid api key",
            "permission_denied",
            "unauthenticated",
            "invalid_argument",
        )
    ):
        return False

    return any(
        token in msg
        for token in (
            "503",
            "429",
            "unavailable",
            "resource_exhausted",
            "rate limit",
            "timed out",
            "timeout",
            "connection reset",
            "temporarily",
        )
    )


def call_gemini_with_retry(
    client: genai.Client,
    *,
    model: str,
    contents: str,
    config: types.GenerateContentConfig,
    context_label: str,
    max_retries: int = MAX_GEMINI_RETRIES,
    base_delay: float = BASE_RETRY_DELAY_SECONDS,
    sleep_fn: Callable[[float], None] = time.sleep,
) -> Any:
    """Call Gemini generate_content with exponential backoff for transient errors only."""
    last_exc: Exception | None = None

    for attempt in range(max_retries + 1):
        try:
            return client.models.generate_content(
                model=model,
                contents=contents,
                config=config,
            )
        except Exception as exc:
            last_exc = exc
            if not _is_transient_gemini_error(exc) or attempt >= max_retries:
                break
            delay = base_delay * (2**attempt)
            sleep_fn(delay)

    if isinstance(last_exc, genai_errors.APIError) and getattr(last_exc, "code", None) in PERMANENT_STATUS_CODES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Gemini API rejected the request ({context_label}): {last_exc}",
        ) from last_exc

    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail=f"Gemini API request failed ({context_label}): {last_exc}",
    ) from last_exc


def extract_profile_from_cv_text(
    cv_text: str,
) -> tuple[MasterProfileUpsert, list[str]]:
    """Use Gemini Structured Output to parse CV text into a validated MasterProfileUpsert."""
    client = _get_gemini_client()

    response = call_gemini_with_retry(
        client,
        model=settings.gemini_model,
        contents=f"Extract the structured profile from this CV text:\n\n{cv_text}",
        config=types.GenerateContentConfig(
            system_instruction=CV_EXTRACTION_SYSTEM_INSTRUCTION,
            response_mime_type="application/json",
            response_schema=MasterProfileUpsert,
            temperature=0.1,
        ),
        context_label="CV extraction",
    )

    if not response.text:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Gemini returned an empty response.",
        )

    try:
        profile = MasterProfileUpsert.model_validate_json(response.text)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Extracted data failed schema validation: {exc}",
        ) from exc

    # Never populate learning_skills from CV extraction; suggest headline as track name
    profile.learning_skills = []
    if not profile.profile_name or profile.profile_name == "Default Profile":
        profile.profile_name = profile.headline.strip() or "Default Profile"

    warnings: list[str] = []
    if not profile.skills:
        warnings.append("No technical or soft skills were detected in the CV.")
    if not profile.experiences and not profile.projects:
        warnings.append("No work experiences or projects were detected in the CV.")

    return profile, warnings


JOB_ANALYSIS_SYSTEM_INSTRUCTION = """
You are an expert technical recruiter and ATS analyzer.
Extract structured requirements from the provided job description.
- Separate mandatory/core requirements (`required_skills`) from nice-to-have/bonus skills (`preferred_skills`).
- Extract key ATS terms (`keywords`) and core duties (`responsibilities`).
- Extract minimum years of experience (`experience_years`) if stated, otherwise return null.
- Never invent requirements that are not in the job description.
""".strip()


def analyze_job_description(
    title: str,
    company: str,
    raw_description: str,
) -> ParsedJobRequirements:
    """Use Gemini Structured Output to extract requirements and keywords from a job description."""
    client = _get_gemini_client()

    prompt = (
        f"Job Title: {title}\n"
        f"Company: {company}\n\n"
        f"Job Description:\n{raw_description}"
    )

    response = call_gemini_with_retry(
        client,
        model=settings.gemini_model,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=JOB_ANALYSIS_SYSTEM_INSTRUCTION,
            response_mime_type="application/json",
            response_schema=ParsedJobRequirements,
            temperature=0.1,
        ),
        context_label="job analysis",
    )

    if not response.text:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Gemini returned an empty response during job analysis.",
        )

    try:
        return ParsedJobRequirements.model_validate_json(response.text)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Job analysis output failed schema validation: {exc}",
        ) from exc


TAILOR_SYSTEM_INSTRUCTION = """
You are an ethical, strictly grounded AI Career Assistant.
Your task is to assess compatibility between the candidate's Master Profile and the target job,
and tailor the CV summary, bullet points, skill/experience/project selection, and cover letter.

STRICT ANTI-HALLUCINATION RULES:
1. You MUST ONLY reference `id` values that actually exist in the provided Master Profile JSON (`selected_skill_ids`, `experiences[].source_id`, `projects[].source_id`).
2. NEVER invent new skills, companies, job titles, dates, certifications, or projects.
3. Only rewrite/tailor bullet points (`tailored_bullets`) to highlight relevant aspects of the candidate's REAL achievements using the job's terminology — do NOT fabricate metrics, tools, or responsibilities not supported by the Master Profile.
4. For `projects`: if the Master Profile has 2 or more projects, ALWAYS select and rank the top 2 to 3 most relevant projects ordered by relevance to the target job (do not drop down to 1 project when multiple exist).
5. For `match_assessment`:
   - `matched_skills`: skills from the job's required/preferred lists that the candidate genuinely possesses.
   - `missing_required_skills`: required skills from the job that are absent from the Master Profile.
   - `possessed_preferred_skills`: preferred skills from the job that the candidate genuinely possesses.
   - `experience_relevance_score`: 0 to 100 reflecting how relevant the candidate's real experiences and projects are to the role.
   - `strengths` and `gaps`: concise, factual observations.
6. Write a professional, truthful `cover_letter` tailored to the job and company based solely on the candidate's real background.
""".strip()


def generate_tailored_content(
    profile: MasterProfileResponse,
    job: JobResponse,
) -> GeminiTailorOutput:
    """Use Gemini Structured Output to generate match assessment and ID-grounded CV tailoring."""
    client = _get_gemini_client()

    profile_json = profile.model_dump_json(
        include={
            "full_name",
            "headline",
            "summary",
            "skills",
            "experiences",
            "projects",
            "education",
            "certifications",
            "languages",
        }
    )
    job_json = job.model_dump_json(
        include={"title", "company", "parsed_requirements", "raw_description"}
    )

    prompt = (
        f"MASTER PROFILE (Single Source of Truth):\n{profile_json}\n\n"
        f"TARGET JOB:\n{job_json}"
    )

    response = call_gemini_with_retry(
        client,
        model=settings.gemini_model,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=TAILOR_SYSTEM_INSTRUCTION,
            response_mime_type="application/json",
            response_schema=GeminiTailorOutput,
            temperature=0.2,
        ),
        context_label="CV tailoring",
    )

    if not response.text:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Gemini returned an empty response during CV tailoring.",
        )

    try:
        return GeminiTailorOutput.model_validate_json(response.text)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Tailored CV output failed schema validation: {exc}",
        ) from exc
