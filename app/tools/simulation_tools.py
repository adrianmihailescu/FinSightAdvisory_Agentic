def simulate_investment(
    initial: float,
    monthly_contribution: float,
    annual_return: float,
    years: int,
) -> dict:
    if initial < 0 or monthly_contribution < 0:
        raise ValueError("Investment amounts must be zero or greater.")
    if not -100 <= annual_return <= 100:
        raise ValueError("Annual return must be between -100% and 100%.")
    if not 1 <= years <= 60:
        raise ValueError("Years must be between 1 and 60.")

    monthly_rate = (1 + annual_return / 100) ** (1 / 12) - 1
    balance = initial
    contributions = initial
    series = [{"month": 0, "value": round(balance, 2), "contributions": round(contributions, 2)}]
    for month in range(1, years * 12 + 1):
        balance = balance * (1 + monthly_rate) + monthly_contribution
        contributions += monthly_contribution
        if month % 12 == 0:
            series.append({"month": month, "value": round(balance, 2), "contributions": round(contributions, 2)})

    return {
        "ending_value": round(balance, 2),
        "total_contributions": round(contributions, 2),
        "estimated_growth": round(balance - contributions, 2),
        "series": series,
    }
