from datetime import datetime, timezone

from bson import ObjectId
from pymongo.asynchronous.database import AsyncDatabase

from app.schemas.job import JobAnalyzeRequest, JobResponse, ParsedJobRequirements

COLLECTION_NAME = "jobs"


def _serialize_job(doc: dict) -> JobResponse:
    return JobResponse(
        id=str(doc["_id"]),
        title=doc["title"],
        company=doc["company"],
        source_url=doc.get("source_url"),
        raw_description=doc["raw_description"],
        parsed_requirements=ParsedJobRequirements.model_validate(
            doc.get("parsed_requirements", {})
        ),
        created_at=doc["created_at"],
    )


async def create_job(
    db: AsyncDatabase,
    payload: JobAnalyzeRequest,
    parsed_requirements: ParsedJobRequirements,
) -> JobResponse:
    """Persist an analyzed job description in MongoDB."""
    doc = {
        "title": payload.title,
        "company": payload.company,
        "source_url": payload.source_url,
        "raw_description": payload.raw_description,
        "parsed_requirements": parsed_requirements.model_dump(),
        "created_at": datetime.now(timezone.utc),
    }
    result = await db[COLLECTION_NAME].insert_one(doc)
    created = await db[COLLECTION_NAME].find_one({"_id": result.inserted_id})
    assert created is not None
    return _serialize_job(created)


async def list_jobs(db: AsyncDatabase) -> list[JobResponse]:
    """List analyzed jobs ordered by newest first."""
    cursor = db[COLLECTION_NAME].find({}).sort("created_at", -1)
    docs = await cursor.to_list(length=100)
    return [_serialize_job(doc) for doc in docs]


async def get_job_by_id(db: AsyncDatabase, job_id: str) -> JobResponse | None:
    """Fetch a single analyzed job by ID."""
    if not ObjectId.is_valid(job_id):
        return None
    doc = await db[COLLECTION_NAME].find_one({"_id": ObjectId(job_id)})
    if doc is None:
        return None
    return _serialize_job(doc)
