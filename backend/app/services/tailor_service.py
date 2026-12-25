from datetime import datetime, timezone

from bson import ObjectId
from pymongo.asynchronous.database import AsyncDatabase

from app.schemas.application import (
    GeminiTailorOutput,
    MatchAnalysis,
    TailoredApplicationResponse,
    TailoredCV,
    TailoredExperience,
    TailoredProject,
    TailorUpdateRequest,
)
from app.schemas.job import JobResponse
from app.schemas.profile import MasterProfileResponse

COLLECTION_NAME = "tailored_applications"


def hydrate_and_validate_tailored_cv(
    profile: MasterProfileResponse,
    gemini_output: GeminiTailorOutput,
) -> tuple[TailoredCV, list[str]]:
    """
    Validate Gemini's selected IDs against the Master Profile and hydrate all static facts
    directly from the database. Any unknown/hallucinated ID is rejected and logged in warnings.
    """
    warnings: list[str] = []

    skill_map = {skill.id: skill for skill in profile.skills}
    exp_map = {exp.id: exp for exp in profile.experiences}
    proj_map = {proj.id: proj for proj in profile.projects}

    # 1. Validate selected skills (prioritize job-matched skills first, then preserve all remaining Master Profile skills)
    selected_skills = []
    seen_skill_ids: set[str] = set()
    for skill_id in gemini_output.selected_skill_ids:
        if skill_id in seen_skill_ids:
            continue
        if skill_id not in skill_map:
            warnings.append(f"Rejected unknown skill ID from AI output: '{skill_id}'.")
            continue
        seen_skill_ids.add(skill_id)
        selected_skills.append(skill_map[skill_id])

    for skill in profile.skills:
        if skill.id not in seen_skill_ids:
            seen_skill_ids.add(skill.id)
            selected_skills.append(skill)

    # 2. Validate & hydrate experiences from DB (company, title, dates come ONLY from DB)
    hydrated_experiences: list[TailoredExperience] = []
    seen_exp_ids: set[str] = set()
    for item in gemini_output.experiences:
        if item.source_id in seen_exp_ids:
            continue
        if item.source_id not in exp_map:
            warnings.append(
                f"Rejected unknown experience ID from AI output: '{item.source_id}'."
            )
            continue
        seen_exp_ids.add(item.source_id)
        source_exp = exp_map[item.source_id]
        bullets = [b.strip() for b in item.tailored_bullets if b.strip()]
        if not bullets:
            bullets = source_exp.bullets

        hydrated_experiences.append(
            TailoredExperience(
                source_id=source_exp.id,
                title=source_exp.title,
                company=source_exp.company,
                experience_type=source_exp.experience_type,
                location=source_exp.location,
                start_date=source_exp.start_date,
                end_date=source_exp.end_date,
                is_current=source_exp.is_current,
                tailored_bullets=bullets,
            )
        )

    # Guarantee experiences (work / cooperative training) are never dropped if Gemini returns none
    if not hydrated_experiences and profile.experiences:
        for source_exp in profile.experiences:
            hydrated_experiences.append(
                TailoredExperience(
                    source_id=source_exp.id,
                    title=source_exp.title,
                    company=source_exp.company,
                    experience_type=source_exp.experience_type,
                    location=source_exp.location,
                    start_date=source_exp.start_date,
                    end_date=source_exp.end_date,
                    is_current=source_exp.is_current,
                    tailored_bullets=source_exp.bullets,
                )
            )

    # 3. Validate & hydrate projects from DB (name, role, tech_stack, url come ONLY from DB)
    hydrated_projects: list[TailoredProject] = []
    seen_proj_ids: set[str] = set()
    for item in gemini_output.projects:
        if item.source_id in seen_proj_ids:
            continue
        if item.source_id not in proj_map:
            warnings.append(
                f"Rejected unknown project ID from AI output: '{item.source_id}'."
            )
            continue
        seen_proj_ids.add(item.source_id)
        source_proj = proj_map[item.source_id]
        bullets = [b.strip() for b in item.tailored_bullets if b.strip()]
        if not bullets:
            bullets = source_proj.bullets

        hydrated_projects.append(
            TailoredProject(
                source_id=source_proj.id,
                name=source_proj.name,
                role=source_proj.role,
                tech_stack=source_proj.tech_stack,
                url=source_proj.url,
                description=source_proj.description,
                tailored_bullets=bullets,
            )
        )

    # Guarantee at least 2 projects when Master Profile has 2+ projects
    min_projects = min(2, len(profile.projects))
    if len(hydrated_projects) < min_projects:
        for source_proj in profile.projects:
            if source_proj.id in seen_proj_ids:
                continue
            seen_proj_ids.add(source_proj.id)
            hydrated_projects.append(
                TailoredProject(
                    source_id=source_proj.id,
                    name=source_proj.name,
                    role=source_proj.role,
                    tech_stack=source_proj.tech_stack,
                    url=source_proj.url,
                    description=source_proj.description,
                    tailored_bullets=source_proj.bullets,
                )
            )
            if len(hydrated_projects) >= min_projects:
                break

    tailored_cv = TailoredCV(
        full_name=profile.full_name,
        email=profile.email,
        phone=profile.phone,
        location=profile.location,
        headline=profile.headline,
        links=profile.links,
        summary=gemini_output.summary.strip() or profile.summary,
        skills=selected_skills,
        experiences=hydrated_experiences,
        projects=hydrated_projects,
        education=profile.education,
        certifications=profile.certifications,
        languages=profile.languages,
    )

    return tailored_cv, warnings


def _serialize_application(doc: dict) -> TailoredApplicationResponse:
    return TailoredApplicationResponse(
        id=str(doc["_id"]),
        profile_id=str(doc["profile_id"]),
        profile_name=doc.get("profile_name") or "Default Profile",
        job_id=str(doc["job_id"]),
        job_title=doc["job_title"],
        company=doc["company"],
        match_analysis=MatchAnalysis.model_validate(doc["match_analysis"]),
        tailored_cv=TailoredCV.model_validate(doc["tailored_cv"]),
        cover_letter=doc.get("cover_letter", ""),
        validation_warnings=doc.get("validation_warnings", []),
        status=doc.get("status", "draft"),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


async def create_tailored_application(
    db: AsyncDatabase,
    profile: MasterProfileResponse,
    job: JobResponse,
    match_analysis: MatchAnalysis,
    tailored_cv: TailoredCV,
    cover_letter: str,
    validation_warnings: list[str],
) -> TailoredApplicationResponse:
    """Save a validated, hydrated tailored application to MongoDB."""
    now = datetime.now(timezone.utc)
    doc = {
        "profile_id": profile.id,
        "profile_name": profile.profile_name,
        "job_id": job.id,
        "job_title": job.title,
        "company": job.company,
        "match_analysis": match_analysis.model_dump(),
        "tailored_cv": tailored_cv.model_dump(),
        "cover_letter": cover_letter,
        "validation_warnings": validation_warnings,
        "status": "draft",
        "created_at": now,
        "updated_at": now,
    }
    result = await db[COLLECTION_NAME].insert_one(doc)
    created = await db[COLLECTION_NAME].find_one({"_id": result.inserted_id})
    assert created is not None
    return _serialize_application(created)


async def list_tailored_applications(
    db: AsyncDatabase,
) -> list[TailoredApplicationResponse]:
    """List all tailored applications ordered by most recently updated."""
    cursor = db[COLLECTION_NAME].find({}).sort("updated_at", -1)
    docs = await cursor.to_list(length=100)
    return [_serialize_application(doc) for doc in docs]


async def get_tailored_application_by_id(
    db: AsyncDatabase,
    application_id: str,
) -> TailoredApplicationResponse | None:
    """Fetch a single tailored application by ID."""
    if not ObjectId.is_valid(application_id):
        return None
    doc = await db[COLLECTION_NAME].find_one({"_id": ObjectId(application_id)})
    if doc is None:
        return None
    return _serialize_application(doc)


async def update_tailored_application(
    db: AsyncDatabase,
    application_id: str,
    payload: TailorUpdateRequest,
) -> TailoredApplicationResponse | None:
    """Apply manual user edits to a tailored CV, cover letter, or status."""
    if not ObjectId.is_valid(application_id):
        return None

    existing = await db[COLLECTION_NAME].find_one({"_id": ObjectId(application_id)})
    if existing is None:
        return None

    updates: dict = {"updated_at": datetime.now(timezone.utc)}

    if payload.summary is not None:
        updates["tailored_cv.summary"] = payload.summary
    if payload.skills is not None:
        updates["tailored_cv.skills"] = [s.model_dump() for s in payload.skills]
    if payload.experiences is not None:
        updates["tailored_cv.experiences"] = [e.model_dump() for e in payload.experiences]
    if payload.projects is not None:
        updates["tailored_cv.projects"] = [p.model_dump() for p in payload.projects]
    if payload.cover_letter is not None:
        updates["cover_letter"] = payload.cover_letter
    if payload.status is not None:
        updates["status"] = payload.status

    await db[COLLECTION_NAME].update_one(
        {"_id": ObjectId(application_id)},
        {"$set": updates},
    )
    updated = await db[COLLECTION_NAME].find_one({"_id": ObjectId(application_id)})
    assert updated is not None
    return _serialize_application(updated)


async def append_skill_to_application(
    db: AsyncDatabase,
    application_id: str,
    skill_dict: dict,
) -> None:
    """Append a newly added verified skill to an existing tailored application if not present."""
    if not ObjectId.is_valid(application_id):
        return
    existing = await db[COLLECTION_NAME].find_one({"_id": ObjectId(application_id)})
    if existing is None:
        return

    current_skills: list[dict] = existing.get("tailored_cv", {}).get("skills", [])
    lowered = skill_dict["name"].strip().lower()
    if any(s.get("name", "").strip().lower() == lowered for s in current_skills):
        return

    current_skills.append(skill_dict)
    match_analysis: dict = existing.get("match_analysis", {})
    missing_req: list[str] = [
        s
        for s in match_analysis.get("missing_required_skills", [])
        if s.strip().lower() != lowered
    ]
    matched: list[str] = list(match_analysis.get("matched_skills", []))
    if not any(s.strip().lower() == lowered for s in matched):
        matched.append(skill_dict["name"])

    await db[COLLECTION_NAME].update_one(
        {"_id": ObjectId(application_id)},
        {
            "$set": {
                "tailored_cv.skills": current_skills,
                "match_analysis.missing_required_skills": missing_req,
                "match_analysis.matched_skills": matched,
                "updated_at": datetime.now(timezone.utc),
            }
        },
    )
