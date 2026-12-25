import certifi
from pymongo import AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase

from app.core.config import settings


class DatabaseManager:
    """Manages the asynchronous MongoDB client lifecycle."""

    client: AsyncMongoClient | None = None
    db: AsyncDatabase | None = None


db_manager = DatabaseManager()


async def connect_to_mongo() -> None:
    """Initialize the MongoDB client when FastAPI starts."""
    # Use certifi CA bundle for reliable TLS connections to MongoDB Atlas on Windows.
    kwargs = {"tlsCAFile": certifi.where()} if settings.mongo_uri.startswith("mongodb+srv://") else {}
    db_manager.client = AsyncMongoClient(
        settings.mongo_uri,
        serverSelectionTimeoutMS=5000,
        **kwargs,
    )
    db_manager.db = db_manager.client[settings.mongo_db_name]


async def close_mongo_connection() -> None:
    """Close the MongoDB client cleanly when FastAPI shuts down."""
    if db_manager.client is not None:
        await db_manager.client.close()
        db_manager.client = None
        db_manager.db = None


def get_database() -> AsyncDatabase:
    """Return the active MongoDB database instance."""
    if db_manager.db is None:
        raise RuntimeError("Database connection is not initialized.")
    return db_manager.db
