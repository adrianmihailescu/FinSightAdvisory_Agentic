from pymongo import MongoClient

from app.config import MONGODB_DATABASE, MONGODB_URI

_client = MongoClient(MONGODB_URI, serverSelectionTimeoutMS=1500) if MONGODB_URI else None
_memory_holdings: dict[str, dict] = {}


def get_portfolio_holdings() -> list[dict]:
    if _client is None:
        return [dict(holding) for holding in _memory_holdings.values()]
    _client.admin.command("ping")
    return list(_client[MONGODB_DATABASE]["portfolio_holdings"].find({}, {"_id": 0}).sort("symbol", 1))


def save_portfolio_holding(holding: dict) -> dict:
    symbol = holding["symbol"].upper().strip()
    normalized = {
        "symbol": symbol,
        "name": (holding.get("name") or "").strip() or symbol,
        "quantity": float(holding["quantity"]),
        "average_cost": float(holding["average_cost"]),
    }
    if _client is None:
        _memory_holdings[symbol] = normalized
        return dict(normalized)
    _client.admin.command("ping")
    _client[MONGODB_DATABASE]["portfolio_holdings"].update_one(
        {"symbol": symbol},
        {"$set": normalized},
        upsert=True,
    )
    return normalized


def delete_portfolio_holding(symbol: str) -> None:
    normalized = symbol.upper().strip()
    if _client is None:
        _memory_holdings.pop(normalized, None)
        return
    _client.admin.command("ping")
    _client[MONGODB_DATABASE]["portfolio_holdings"].delete_one({"symbol": normalized})
