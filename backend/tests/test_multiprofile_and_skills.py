import asyncio
from copy import deepcopy
from datetime import datetime, timezone

from bson import ObjectId

from app.schemas.application import GeminiMatchAssessment, GeminiTailorOutput
from app.schemas.profile import MasterProfileUpsert, SkillItem
from app.services.profile_service import (
    create_master_profile,
    delete_master_profile,
    get_master_profile,
    handle_missing_skill_action,
    list_master_profiles,
    set_default_master_profile,
)
from app.services.tailor_service import hydrate_and_validate_tailored_cv


class _FakeCursor:
    def __init__(self, docs: list[dict]):
        self._docs = docs

    def sort(self, keys):
        if isinstance(keys, str):
            keys = [(keys, 1)]
        for field, direction in reversed(keys):
            self._docs.sort(
                key=lambda d: d.get(field, 0),
                reverse=(direction == -1),
            )
        return self

    async def to_list(self, length: int = 100) -> list[dict]:
        return [deepcopy(d) for d in self._docs[:length]]


class _FakeCollection:
    """Minimal async MongoDB collection double for testing multi-profile CRUD & migration."""

    def __init__(self, initial_docs: list[dict] | None = None):
        self.docs: list[dict] = list(initial_docs or [])

    def _matches(self, doc: dict, query: dict) -> bool:
        for k, v in query.items():
            if k == "$or":
                if not any(self._matches(doc, branch) for branch in v):
                    return False
            elif isinstance(v, dict):
                if "$exists" in v:
                    exists = k in doc
                    if exists != v["$exists"]:
                        return False
                if "$ne" in v and doc.get(k) == v["$ne"]:
                    return False
            else:
                if doc.get(k) != v:
                    return False
        return True

    async def count_documents(self, query: dict) -> int:
        return sum(1 for d in self.docs if self._matches(d, query))

    def find(self, query: dict):
        matched = [deepcopy(d) for d in self.docs if self._matches(d, query)]
        return _FakeCursor(matched)

    async def find_one(self, query: dict, _proj: dict | None = None, sort=None):
        matched = [d for d in self.docs if self._matches(d, query)]
        if sort:
            for field, direction in reversed(sort):
                matched.sort(
                    key=lambda d: d.get(field, 0),
                    reverse=(direction == -1),
                )
        return deepcopy(matched[0]) if matched else None

    async def insert_one(self, doc: dict):
        stored = deepcopy(doc)
        stored.setdefault("_id", ObjectId())
        self.docs.append(stored)
        return type("InsertResult", (), {"inserted_id": stored["_id"]})()

    async def update_one(self, query: dict, update: dict):
        for d in self.docs:
            if self._matches(d, query):
                for k, v in update.get("$set", {}).items():
                    d[k] = deepcopy(v)
                return

    async def update_many(self, query: dict, update: dict):
        for d in self.docs:
            if self._matches(d, query):
                for k, v in update.get("$set", {}).items():
                    d[k] = deepcopy(v)

    async def delete_one(self, query: dict):
        for idx, d in enumerate(self.docs):
            if self._matches(d, query):
                self.docs.pop(idx)
                return


class _FakeDB:
    def __init__(self, initial_profiles: list[dict] | None = None):
        self._cols = {"master_profiles": _FakeCollection(initial_profiles)}

    def __getitem__(self, name: str) -> _FakeCollection:
        return self._cols.setdefault(name, _FakeCollection())


def test_legacy_single_profile_migrates_automatically():
    legacy_id = ObjectId()
    db = _FakeDB(
        [
            {
                "_id": legacy_id,
                "full_name": "Legacy User",
                "skills": [],
                "updated_at": datetime.now(timezone.utc),
            }
        ]
    )

    prof = asyncio.run(get_master_profile(db))
    assert prof is not None
    assert prof.id == str(legacy_id)
    assert prof.profile_name == "Default Profile"
    assert prof.is_default is True
    assert prof.learning_skills == []


def test_multi_profile_create_switch_and_delete():
    db = _FakeDB()

    p1 = asyncio.run(
        create_master_profile(
            db,
            MasterProfileUpsert(
                profile_name="Software Engineer / Full Stack",
                full_name="Nasser Al-Harbi",
                skills=[SkillItem(name="React"), SkillItem(name="FastAPI")],
            ),
        )
    )
    p2 = asyncio.run(
        create_master_profile(
            db,
            MasterProfileUpsert(
                profile_name="Data Analyst",
                full_name="Nasser Al-Harbi",
                skills=[SkillItem(name="Python"), SkillItem(name="SQL")],
            ),
        )
    )

    assert p1.is_default is True
    assert p2.is_default is False

    # Switch default to Data Analyst
    switched = asyncio.run(set_default_master_profile(db, p2.id))
    assert switched is not None
    assert switched.is_default is True

    default_now = asyncio.run(get_master_profile(db))
    assert default_now is not None
    assert default_now.id == p2.id
    assert default_now.profile_name == "Data Analyst"

    # Fetch specific non-default profile by ID
    specific = asyncio.run(get_master_profile(db, profile_id=p1.id))
    assert specific is not None
    assert specific.profile_name == "Software Engineer / Full Stack"

    # Deleting default profile promotes the remaining track to default
    deleted = asyncio.run(delete_master_profile(db, p2.id))
    assert deleted is True
    remaining = asyncio.run(list_master_profiles(db))
    assert len(remaining) == 1
    assert remaining[0].id == p1.id
    assert remaining[0].is_default is True


def test_missing_skill_add_to_profile_vs_mark_as_learning():
    db = _FakeDB()
    prof = asyncio.run(
        create_master_profile(
            db,
            MasterProfileUpsert(
                profile_name="Backend Track",
                full_name="Nasser Al-Harbi",
                skills=[SkillItem(name="Python", category="Programming Languages")],
            ),
        )
    )

    # 1. Mark Kubernetes as learning -> stored in learning_skills ONLY, NOT in CV skills
    res_learn = asyncio.run(
        handle_missing_skill_action(db, prof.id, "Kubernetes", "mark_as_learning")
    )
    assert res_learn is not None
    updated_prof, added_skill = res_learn
    assert added_skill is None
    assert updated_prof.learning_skills == ["Kubernetes"]
    assert [s.name for s in updated_prof.skills] == ["Python"]

    # Verify learning_skills never leak into TailoredCV
    gemini_out = GeminiTailorOutput(
        match_assessment=GeminiMatchAssessment(experience_relevance_score=80.0),
        summary="Backend engineer",
        selected_skill_ids=[updated_prof.skills[0].id],
    )
    tailored_cv, _ = hydrate_and_validate_tailored_cv(updated_prof, gemini_out)
    assert "Kubernetes" not in [s.name for s in tailored_cv.skills]

    # 2. Add Docker to profile -> auto-categorized under Tools & DevOps and added to skills
    res_add = asyncio.run(
        handle_missing_skill_action(db, prof.id, "Docker", "add_to_profile")
    )
    assert res_add is not None
    updated_prof2, docker_skill = res_add
    assert docker_skill is not None
    assert docker_skill.name == "Docker"
    assert docker_skill.category == "Tools & DevOps"
    assert [s.name for s in updated_prof2.skills] == ["Python", "Docker"]

    # 3. Promoting Kubernetes from learning -> verified skill removes it from learning_skills
    res_promote = asyncio.run(
        handle_missing_skill_action(db, prof.id, "Kubernetes", "add_to_profile")
    )
    assert res_promote is not None
    updated_prof3, k8s_skill = res_promote
    assert k8s_skill is not None
    assert "Kubernetes" not in updated_prof3.learning_skills
    assert "Kubernetes" in [s.name for s in updated_prof3.skills]
