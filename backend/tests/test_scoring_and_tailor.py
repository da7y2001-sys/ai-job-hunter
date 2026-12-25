from datetime import datetime, timezone

from app.schemas.application import (
    MATCH_DISCLAIMER,
    GeminiMatchAssessment,
    GeminiTailoredExperience,
    GeminiTailoredProject,
    GeminiTailorOutput,
)
from app.schemas.job import ParsedJobRequirements
from app.schemas.profile import (
    CertificationItem,
    EducationItem,
    ExperienceItem,
    LanguageItem,
    MasterProfileResponse,
    ProjectItem,
    SkillItem,
)
from app.services.scoring_service import calculate_match_analysis
from app.services.tailor_service import hydrate_and_validate_tailored_cv


def _sample_profile() -> MasterProfileResponse:
    return MasterProfileResponse(
        id="prof-1",
        full_name="Nasser Al-Harbi",
        email="nasser@example.com",
        location="Riyadh",
        headline="Backend Engineer",
        summary="Original summary",
        skills=[
            SkillItem(id="skill-py", name="Python", category="Backend"),
            SkillItem(id="skill-fa", name="FastAPI", category="Backend"),
        ],
        experiences=[
            ExperienceItem(
                id="exp-1",
                title="Backend Intern",
                company="CloudTech",
                experience_type="cooperative_training",
                start_date="2025-01",
                end_date="2025-06",
                bullets=["Built REST APIs"],
            )
        ],
        projects=[
            ProjectItem(
                id="proj-1",
                name="AI Job Hunter",
                tech_stack=["FastAPI", "MongoDB"],
                bullets=["Designed MongoDB schemas"],
            )
        ],
        education=[
            EducationItem(
                id="edu-1",
                degree="B.Sc.",
                field="Computer Science",
                institution="KSU",
            )
        ],
        certifications=[
            CertificationItem(id="cert-1", name="AWS Cloud Practitioner")
        ],
        languages=[LanguageItem(name="Arabic", proficiency="Native")],
        updated_at=datetime.now(timezone.utc),
    )


def test_match_score_weighted_formula():
    parsed_job = ParsedJobRequirements(
        required_skills=["Python", "FastAPI", "Docker", "Kubernetes"],  # 4 required
        preferred_skills=["MongoDB", "Redis"],  # 2 preferred
    )
    assessment = GeminiMatchAssessment(
        matched_skills=["Python", "FastAPI", "MongoDB"],
        missing_required_skills=["Docker", "Kubernetes"],  # 2 of 4 matched => 50%
        possessed_preferred_skills=["MongoDB"],  # 1 of 2 matched => 50%
        experience_relevance_score=80.0,  # 80%
        strengths=["Strong Python & FastAPI"],
        gaps=["No Docker/Kubernetes listed"],
    )

    result = calculate_match_analysis(parsed_job, assessment)

    # 0.60*50 + 0.20*50 + 0.20*80 = 30 + 10 + 16 = 56.0
    assert result.score_breakdown.required_skills_score == 50.0
    assert result.score_breakdown.preferred_skills_score == 50.0
    assert result.score_breakdown.experience_relevance_score == 80.0
    assert result.overall_score == 56.0
    assert result.disclaimer == MATCH_DISCLAIMER


def test_rejects_hallucinated_ids_and_hydrates_from_db():
    profile = _sample_profile()
    gemini_output = GeminiTailorOutput(
        match_assessment=GeminiMatchAssessment(
            experience_relevance_score=85.0,
        ),
        summary="Tailored summary for Backend role.",
        selected_skill_ids=["skill-py", "FAKE_SKILL_999"],
        experiences=[
            GeminiTailoredExperience(
                source_id="exp-1",
                tailored_bullets=["Engineered scalable FastAPI REST services"],
            ),
            GeminiTailoredExperience(
                source_id="FAKE_EXP_999",
                tailored_bullets=["Invented Google experience"],
            ),
        ],
        projects=[
            GeminiTailoredProject(
                source_id="proj-1",
                tailored_bullets=["Built MongoDB-backed job matching API"],
            ),
            GeminiTailoredProject(
                source_id="FAKE_PROJ_999",
                tailored_bullets=["Invented quantum compiler"],
            ),
        ],
        cover_letter="Dear Hiring Manager...",
    )

    tailored_cv, warnings = hydrate_and_validate_tailored_cv(profile, gemini_output)

    # Fake IDs must be rejected and logged
    assert len(warnings) == 3
    assert any("FAKE_SKILL_999" in w for w in warnings)
    assert any("FAKE_EXP_999" in w for w in warnings)
    assert any("FAKE_PROJ_999" in w for w in warnings)

    # Only valid IDs remain (matched skill prioritized first, remaining Master Profile skills preserved)
    assert [s.id for s in tailored_cv.skills] == ["skill-py", "skill-fa"]
    assert len(tailored_cv.experiences) == 1
    assert tailored_cv.experiences[0].company == "CloudTech"
    assert tailored_cv.experiences[0].title == "Backend Intern"
    assert tailored_cv.experiences[0].start_date == "2025-01"
    assert tailored_cv.experiences[0].experience_type == "cooperative_training"
    assert len(tailored_cv.projects) == 1
    assert tailored_cv.projects[0].name == "AI Job Hunter"
    assert tailored_cv.education[0].institution == "KSU"
    assert tailored_cv.certifications[0].name == "AWS Cloud Practitioner"


def test_preserves_profile_experiences_when_gemini_returns_empty():
    profile = _sample_profile()
    gemini_output = GeminiTailorOutput(
        match_assessment=GeminiMatchAssessment(experience_relevance_score=70.0),
        summary="Tailored summary",
        selected_skill_ids=["skill-py"],
        experiences=[],
        projects=[],
        cover_letter="Dear Hiring Manager...",
    )

    tailored_cv, warnings = hydrate_and_validate_tailored_cv(profile, gemini_output)

    assert warnings == []
    assert len(tailored_cv.experiences) == 1
    assert tailored_cv.experiences[0].source_id == "exp-1"
    assert tailored_cv.experiences[0].company == "CloudTech"
    assert tailored_cv.experiences[0].tailored_bullets == ["Built REST APIs"]
