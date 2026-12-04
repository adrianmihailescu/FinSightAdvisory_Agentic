import os

from dotenv import load_dotenv

load_dotenv()


MONGODB_URI = os.getenv("MONGODB_URI")
MONGODB_DATABASE = os.getenv("MONGODB_DATABASE", "finsight")
ALPHA_VANTAGE_API_KEY = os.getenv("ALPHA_VANTAGE_API_KEY")
FRED_API_KEY = os.getenv("FRED_API_KEY")
MARKET_DATA_SOURCE = os.getenv("MARKET_DATA_SOURCE") or (
    "alpha_vantage" if ALPHA_VANTAGE_API_KEY else "yahoo"
)
MARKET_DATA_SOURCE = MARKET_DATA_SOURCE.strip().lower()
PORTFOLIO_CSV_PATH = os.getenv("PORTFOLIO_CSV_PATH", "").strip() or None
