from app.tools.market_data import history


def compare_symbols(symbols: list[str], source: str = "yahoo") -> dict:
    if not 1 <= len(symbols) <= 5:
        raise ValueError("Compare between one and five symbols.")
    return {"source": source, "assets": [history(symbol, source) for symbol in symbols]}
