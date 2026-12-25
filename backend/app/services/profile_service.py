from datetime import datetime, timezone
from typing import Literal

from bson import ObjectId
from pymongo.asynchronous.database import AsyncDatabase

from app.schemas.profile import (
    MasterProfileResponse,
    MasterProfileUpsert,
    SkillItem,
)
from app.services.pdf_service import infer_skill_category

COLLECTION_NAME = "master_profiles"


def _serialize_profile(doc: dict) -> MasterProfileResponse:
    """Convert a MongoDB document into a MasterProfileResponse schema."""
    return MasterProfileResponse(
        id=str(doc["_id"]),
        profile_name=doc.get("profile_name") or "Default Profile",
        is_default=bool(doc.get("is_default", False)),
        full_name=doc.get("full_name", ""),
        email=doc.get("email", ""),
        phone=doc.get("phone", ""),
        location=doc.get("location", ""),
        headline=doc.get("headline", ""),
        summary=doc.get("summary", ""),
        links=doc.get("links", {}),
        skills=doc.get("skills", []),
        learning_skills=doc.get("learning_skills", []),
        experiences=doc.get("experiences", []),
        projects=doc.get("projects", []),
        education=doc.get("education", []),
        certifications=doc.get("certifications", []),
        languages=doc.get("languages", []),
        updated_at=doc["updated_at"],
    )


async def _ensure_legacy_migration(db: AsyncDatabase) -> None:
    """Ensure legacy single-profile documents have profile_name, learning_skills, and a default track."""
    col = db[COLLECTION_NAME]
    await col.update_many(
        {"$or": [{"profile_name": {"$exists": False}}, {"profile_name": ""}]},
        {"$set": {"profile_name": "Default Profile"}},
    )
    await col.update_many(
        {"learning_skills": {"$exists": False}},
        {"$set": {"learning_skills": []}},
    )

    has_default = await col.find_one({"is_default": True}, {"_id": 1})
    if has_default is None:
        first_doc = await col.find_one({}, {"_id": 1}, sort=[("updated_at", -1)])
        if first_doc is not None:
            await col.update_one(
                {"_id": first_doc["_id"]},
                {"$set": {"is_default": True}},
            )


async def list_master_profiles(db: AsyncDatabase) -> list[MasterProfileResponse]:
    """List all saved Master Profiles ordered by default first, then most recently updated."""
    await _ensure_legacy_migration(db)
    cursor = db[COLLECTION_NAME].find({}).sort(
        [("is_default", -1), ("updated_at", -1)]
    )
    docs = await cursor.to_list(length=50)
    return [_serialize_profile(doc) for doc in docs]


async def get_master_profile(
    db: AsyncDatabase,
    profile_id: str | None = None,
) -> MasterProfileResponse | None:
    """Fetch a specific Master Profile by ID, or the default Master Profile if no ID is given."""
    await _ensure_legacy_migration(db)

    if profile_id:
        if not ObjectId.is_valid(profile_id):
            return None
        doc = await db[COLLECTION_NAME].find_one({"_id": ObjectId(profile_id)})
        return _serialize_profile(doc) if doc else None

    doc = await db[COLLECTION_NAME].find_one({"is_default": True})
    if doc is None:
        doc = await db[COLLECTION_NAME].find_one({}, sort=[("updated_at", -1)])
    return _serialize_profile(doc) if doc else None


async def create_master_profile(
    db: AsyncDatabase,
    payload: MasterProfileUpsert,
) -> MasterProfileResponse:
    """Insert a new Master Profile track."""
    await _ensure_legacy_migration(db)
    col = db[COLLECTION_NAME]

    existing_count = await col.count_documents({})
    make_default = payload.is_default or existing_count == 0

    if make_default:
        await col.update_many({}, {"$set": {"is_default": False}})

    data = payload.model_dump()
    data["is_default"] = make_default
    data["updated_at"] = datetime.now(timezone.utc)

    result = await col.insert_one(data)
    created = await col.find_one({"_id": result.inserted_id})
    assert created is not None
    return _serialize_profile(created)


async def update_master_profile_by_id(
    db: AsyncDatabase,
    profile_id: str,
    payload: MasterProfileUpsert,
) -> MasterProfileResponse | None:
    """Update a specific Master Profile track by ID."""
    if not ObjectId.is_valid(profile_id):
        return None

    col = db[COLLECTION_NAME]
    existing = await col.find_one({"_id": ObjectId(profile_id)})
    if existing is None:
        return None

    data = payload.model_dump()
    if payload.is_default:
        await col.update_many(
            {"_id": {"$ne": ObjectId(profile_id)}},
            {"$set": {"is_default": False}},
        )
        data["is_default"] = True
    else:
        # Preserve default status if this was already the only/default profile
        data["is_default"] = bool(existing.get("is_default", False))

    data["updated_at"] = datetime.now(timezone.utc)
    await col.update_one({"_id": ObjectId(profile_id)}, {"$set": data})
    updated = await col.find_one({"_id": ObjectId(profile_id)})
    assert updated is not None
    return _serialize_profile(updated)


async def upsert_master_profile(
    db: AsyncDatabase,
    payload: MasterProfileUpsert,
    profile_id: str | None = None,
) -> MasterProfileResponse:
    """Update the specified (or default) Master Profile, or create one if none exists."""
    await _ensure_legacy_migration(db)

    if profile_id:
        updated = await update_master_profile_by_id(db, profile_id, payload)
        if updated is not None:
            return updated

    col = db[COLLECTION_NAME]
    existing = await col.find_one({"is_default": True}, {"_id": 1})
    if existing is None:
        existing = await col.find_one({}, {"_id": 1}, sort=[("updated_at", -1)])

    if existing is not None:
        updated = await update_master_profile_by_id(
            db, str(existing["_id"]), payload
        )
        assert updated is not None
        return updated

    return await create_master_profile(db, payload)


async def set_default_master_profile(
    db: AsyncDatabase,
    profile_id: str,
) -> MasterProfileResponse | None:
    """Mark the given profile as the default Master Profile."""
    if not ObjectId.is_valid(profile_id):
        return None

    col = db[COLLECTION_NAME]
    existing = await col.find_one({"_id": ObjectId(profile_id)}, {"_id": 1})
    if existing is None:
        return None

    await col.update_many({}, {"$set": {"is_default": False}})
    await col.update_one(
        {"_id": ObjectId(profile_id)},
        {"$set": {"is_default": True, "updated_at": datetime.now(timezone.utc)}},
    )
    updated = await col.find_one({"_id": ObjectId(profile_id)})
    assert updated is not None
    return _serialize_profile(updated)


async def delete_master_profile(
    db: AsyncDatabase,
    profile_id: str,
) -> bool:
    """Delete a Master Profile by ID and promote another to default if needed."""
    if not ObjectId.is_valid(profile_id):
        return False

    col = db[COLLECTION_NAME]
    existing = await col.find_one({"_id": ObjectId(profile_id)})
    if existing is None:
        return False

    was_default = bool(existing.get("is_default", False))
    await col.delete_one({"_id": ObjectId(profile_id)})

    if was_default:
        next_doc = await col.find_one({}, {"_id": 1}, sort=[("updated_at", -1)])
        if next_doc is not None:
            await col.update_one(
                {"_id": next_doc["_id"]},
                {"$set": {"is_default": True}},
            )
    return True


def apply_missing_skill_to_profile(
    profile: MasterProfileResponse,
    skill_name: str,
    action: Literal["add_to_profile", "mark_as_learning"],
) -> tuple[list[SkillItem], list[str], SkillItem | None]:
    """
    Pure logic for Missing Required Skill actions:
    - add_to_profile: auto-categorizes and appends to verified skills (removes from learning_skills).
    - mark_as_learning: saves to learning_skills only (never added to CV skills).
    """
    cleaned = skill_name.strip()
    lowered = cleaned.lower()

    skills = list(profile.skills)
    learning = list(profile.learning_skills)

    if action == "add_to_profile":
        learning = [s for s in learning if s.strip().lower() != lowered]
        for existing_skill in skills:
            if existing_skill.name.strip().lower() == lowered:
                return skills, learning, existing_skill

        probe = SkillItem(name=cleaned)
        category = infer_skill_category(probe)
        new_skill = SkillItem(name=cleaned, category=category)
        skills.append(new_skill)
        return skills, learning, new_skill

    # mark_as_learning: never touch CV skills
    already_possessed = any(s.name.strip().lower() == lowered for s in skills)
    already_learning = any(s.strip().lower() == lowered for s in learning)
    if not already_possessed and not already_learning:
        learning.append(cleaned)
    return skills, learning, None


async def handle_missing_skill_action(
    db: AsyncDatabase,
    profile_id: str,
    skill_name: str,
    action: Literal["add_to_profile", "mark_as_learning"],
) -> tuple[MasterProfileResponse, SkillItem | None] | None:
    """Persist a Missing Required Skill action on the target Master Profile."""
    profile = await get_master_profile(db, profile_id)
    if profile is None:
        return None

    new_skills, new_learning, added_skill = apply_missing_skill_to_profile(
        profile, skill_name, action
    )

    await db[COLLECTION_NAME].update_one(
        {"_id": ObjectId(profile.id)},
        {
            "$set": {
                "skills": [s.model_dump() for s in new_skills],
                "learning_skills": new_learning,
                "updated_at": datetime.now(timezone.utc),
            }
        },
    )
    updated_doc = await db[COLLECTION_NAME].find_one({"_id": ObjectId(profile.id)})
    assert updated_doc is not None
    return _serialize_profile(updated_doc), added_skill
