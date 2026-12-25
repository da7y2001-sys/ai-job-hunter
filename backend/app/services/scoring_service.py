from app.schemas.application import (
    MATCH_DISCLAIMER,
    GeminiMatchAssessment,
    MatchAnalysis,
    ScoreBreakdown,
)
from app.schemas.job import ParsedJobRequirements

REQUIRED_SKILLS_WEIGHT = 0.60
PREFERRED_SKILLS_WEIGHT = 0.20
EXPERIENCE_RELEVANCE_WEIGHT = 0.20


def _clamp_score(value: float) -> float:
    return round(max(0.0, min(100.0, value)), 1)


def calculate_match_analysis(
    parsed_job: ParsedJobRequirements,
    assessment: GeminiMatchAssessment,
) -> MatchAnalysis:
    """Compute a transparent, explainable Match Score from job requirements and semantic assessment."""
    total_required = len(parsed_job.required_skills)
    if total_required > 0:
        missing_count = min(len(assessment.missing_required_skills), total_required)
        matched_required_count = max(0, total_required - missing_count)
        required_score = _clamp_score((matched_required_count / total_required) * 100.0)
    else:
        required_score = 100.0

    total_preferred = len(parsed_job.preferred_skills)
    if total_preferred > 0:
        possessed_count = min(len(assessment.possessed_preferred_skills), total_preferred)
        preferred_score = _clamp_score((possessed_count / total_preferred) * 100.0)
    else:
        preferred_score = 100.0

    experience_score = _clamp_score(assessment.experience_relevance_score)

    overall_score = _clamp_score(
        (REQUIRED_SKILLS_WEIGHT * required_score)
        + (PREFERRED_SKILLS_WEIGHT * preferred_score)
        + (EXPERIENCE_RELEVANCE_WEIGHT * experience_score)
    )

    return MatchAnalysis(
        overall_score=overall_score,
        score_breakdown=ScoreBreakdown(
            required_skills_score=required_score,
            preferred_skills_score=preferred_score,
            experience_relevance_score=experience_score,
        ),
        matched_skills=assessment.matched_skills,
        missing_required_skills=assessment.missing_required_skills,
        possessed_preferred_skills=assessment.possessed_preferred_skills,
        strengths=assessment.strengths,
        gaps=assessment.gaps,
        disclaimer=MATCH_DISCLAIMER,
    )
