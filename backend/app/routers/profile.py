from fastapi import APIRouter, Depends, HTTPException, Response, status
from pymongo.asynchronous.database import AsyncDatabase

from app.core.database import get_database
from app.schemas.profile import (
    MasterProfileResponse,
    MasterProfileUpsert,
    MissingSkillActionRequest,
    MissingSkillActionResponse,
)
from app.services.profile_service import (
    create_master_profile,
    delete_master_profile,
    get_master_profile,
    handle_missing_skill_action,
    list_master_profiles,
    set_default_master_profile,
    update_master_profile_by_id,
    upsert_master_profile,
)
from app.services.tailor_service import append_skill_to_application

router = APIRouter(prefix="/profile", tags=["Master Profile"])


@router.get("/list", response_model=list[MasterProfileResponse])
async def read_all_profiles(
    db: AsyncDatabase = Depends(get_database),
) -> list[MasterProfileResponse]:
    """List all saved Master Profile tracks (default first)."""
    return await list_master_profiles(db)


@router.get("", response_model=MasterProfileResponse)
async def read_default_profile(
    db: AsyncDatabase = Depends(get_database),
) -> MasterProfileResponse:
    """Return the default Master Profile or 404 if none has been created yet."""
    profile = await get_master_profile(db)
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Master Profile not found. Save a profile first.",
        )
    return profile


@router.post("", response_model=MasterProfileResponse, status_code=status.HTTP_201_CREATED)
async def create_new_profile(
    payload: MasterProfileUpsert,
    db: AsyncDatabase = Depends(get_database),
) -> MasterProfileResponse:
    """Create a new Master Profile track."""
    return await create_master_profile(db, payload)


@router.put("", response_model=MasterProfileResponse)
async def save_default_profile(
    payload: MasterProfileUpsert,
    db: AsyncDatabase = Depends(get_database),
) -> MasterProfileResponse:
    """Create or update the default Master Profile."""
    return await upsert_master_profile(db, payload)


@router.get("/{profile_id}", response_model=MasterProfileResponse)
async def read_profile_by_id(
    profile_id: str,
    db: AsyncDatabase = Depends(get_database),
) -> MasterProfileResponse:
    """Return a specific Master Profile track by ID."""
    profile = await get_master_profile(db, profile_id=profile_id)
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Master Profile not found.",
        )
    return profile


@router.put("/{profile_id}", response_model=MasterProfileResponse)
async def save_profile_by_id(
    profile_id: str,
    payload: MasterProfileUpsert,
    db: AsyncDatabase = Depends(get_database),
) -> MasterProfileResponse:
    """Update a specific Master Profile track by ID."""
    updated = await update_master_profile_by_id(db, profile_id, payload)
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Master Profile not found.",
        )
    return updated


@router.post("/{profile_id}/default", response_model=MasterProfileResponse)
async def make_profile_default(
    profile_id: str,
    db: AsyncDatabase = Depends(get_database),
) -> MasterProfileResponse:
    """Set the specified Master Profile track as the default."""
    updated = await set_default_master_profile(db, profile_id)
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Master Profile not found.",
        )
    return updated


@router.delete("/{profile_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_profile(
    profile_id: str,
    db: AsyncDatabase = Depends(get_database),
) -> Response:
    """Delete a Master Profile track by ID."""
    deleted = await delete_master_profile(db, profile_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Master Profile not found.",
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{profile_id}/missing-skill", response_model=MissingSkillActionResponse)
async def process_missing_skill(
    profile_id: str,
    payload: MissingSkillActionRequest,
    db: AsyncDatabase = Depends(get_database),
) -> MissingSkillActionResponse:
    """
    Either add a missing required skill directly to the profile's verified skills
    (auto-categorized) or record it in learning_skills without adding it to the CV.
    """
    result = await handle_missing_skill_action(
        db=db,
        profile_id=profile_id,
        skill_name=payload.skill_name,
        action=payload.action,
    )
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Master Profile not found.",
        )

    updated_profile, added_skill = result

    if (
        payload.action == "add_to_profile"
        and added_skill is not None
        and payload.application_id
    ):
        await append_skill_to_application(
            db,
            payload.application_id,
            added_skill.model_dump(),
        )

    return MissingSkillActionResponse(
        profile=updated_profile,
        action=payload.action,
        added_skill=added_skill,
    )
