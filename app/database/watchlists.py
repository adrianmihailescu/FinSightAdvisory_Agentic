from pymongo import MongoClient

from app.config import MONGODB_DATABASE, MONGODB_URI

_client = MongoClient(MONGODB_URI, serverSelectionTimeoutMS=1500) if MONGODB_URI else None
_memory_watchlist = ["AAPL", "MSFT", "NVDA"]


def get_watchlist() -> list[str]:
    if _client is None:
        return list(_memory_watchlist)
    _client.admin.command("ping")
    document = _client[MONGODB_DATABASE]["settings"].find_one({"_id": "default-watchlist"})
    return document.get("symbols", []) if document else []


def update_watchlist(symbols: list[str]) -> list[str]:
    normalized = list(dict.fromkeys(symbol.upper().strip() for symbol in symbols if symbol.strip()))
    if _client is None:
        _memory_watchlist[:] = normalized
        return list(_memory_watchlist)
    _client.admin.command("ping")
    _client[MONGODB_DATABASE]["settings"].update_one(
        {"_id": "default-watchlist"},
        {"$set": {"symbols": normalized}},
        upsert=True,
    )
    return normalized
