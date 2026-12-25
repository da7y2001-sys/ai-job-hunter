from fastapi import APIRouter

from app.core.database import db_manager

router = APIRouter(tags=["Health"])


@router.get("/health")
async def health_check() -> dict:
    """Verify that the API server is running and check MongoDB connectivity."""
    db_status = "disconnected"
    db_error = None

    if db_manager.client is not None:
        try:
            await db_manager.client.admin.command("ping")
            db_status = "connected"
        except Exception as exc:
            db_status = "error"
            db_error = str(exc)

    response = {
        "status": "ok" if db_status == "connected" else "degraded",
        "service": "ai-job-hunter-backend",
        "database": db_status,
    }
    if db_error:
        response["database_error"] = db_error

    return response
