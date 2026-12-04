from pydantic import BaseModel, Field


class WatchlistUpdate(BaseModel):
    symbols: list[str] = Field(max_length=50)


class SimulationRequest(BaseModel):
    initial: float = Field(ge=0, le=100_000_000)
    monthly_contribution: float = Field(ge=0, le=1_000_000)
    annual_return: float = Field(ge=-100, le=100)
    years: int = Field(ge=1, le=60)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)


class BacktestRequest(BaseModel):
    symbol: str = Field(min_length=1, max_length=15)
    initial: float = Field(ge=0, le=100_000_000)
    monthly_contribution: float = Field(ge=0, le=1_000_000)
    months: int = Field(ge=3, le=60)
    source: str = "yahoo"
