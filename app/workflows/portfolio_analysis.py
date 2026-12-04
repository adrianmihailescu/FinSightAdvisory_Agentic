from app.agents.portfolio_agent import analyze_portfolio
from app.agents.risk_agent import analyze_risk


def run_portfolio_analysis() -> dict:
    return {"portfolio": analyze_portfolio(), "risk": analyze_risk(), "sources": ["Illustrative demo portfolio", "Illustrative sample returns"]}
