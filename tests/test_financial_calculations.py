import pytest

from app.services.financial_calculations import portfolio_summary, risk_metrics
from app.tools.simulation_tools import simulate_investment


def test_portfolio_summary_calculates_value_gain_and_allocation():
    summary = portfolio_summary([{
        "symbol": "ABC", "name": "Example", "quantity": 2,
        "average_cost": 10, "price": 12, "change": 1,
    }])
    assert summary["total_value"] == 24
    assert summary["total_gain_loss"] == 4
    assert summary["holdings"][0]["weight"] == 100


def test_risk_metrics_report_drawdown_and_sample_count():
    result = risk_metrics([0.1, -0.2, 0.1])
    assert result["maximum_drawdown_pct"] > 0
    assert result["observation_count"] == 3


def test_simulation_includes_contributions_and_growth():
    result = simulate_investment(1000, 100, 5, 2)
    assert result["total_contributions"] == 3400
    assert result["ending_value"] > result["total_contributions"]
    assert len(result["series"]) == 3


def test_simulation_rejects_out_of_range_years():
    with pytest.raises(ValueError):
        simulate_investment(100, 10, 5, 61)
