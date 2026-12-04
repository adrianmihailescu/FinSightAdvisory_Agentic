from app.tools.market_data import history, search_symbols


def handle_market_request(query: str, symbol: str, source: str = "yahoo") -> dict:
    return {"matches": search_symbols(query), "history": history(symbol, source)}
