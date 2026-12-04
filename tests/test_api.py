from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_portfolio_and_health_endpoints(monkeypatch):
    from app.services.financial_calculations import portfolio_summary

    sample = portfolio_summary([{
        "symbol": "ABC",
        "name": "Example",
        "quantity": 2,
        "average_cost": 10,
        "price": 12,
        "change": 1,
    }])
    sample.update({
        "is_demo": True,
        "holdings_are_demo": True,
        "prices_are_demo": False,
        "history_is_demo": False,
        "price_source": "Yahoo Finance prices",
        "price_as_of": "2025-01-02",
        "source_errors": [],
        "history_by_period": {"1D": [], "1M": [], "1Y": []},
    })
    monkeypatch.setattr("app.main.get_portfolio", lambda: sample)
    assert client.get("/api/health").json()["status"] == "ok"
    response = client.get("/api/portfolio")
    assert response.status_code == 200
    assert response.json()["is_demo"] is True
    assert set(response.json()["history_by_period"]) == {"1D", "1M", "1Y"}


def test_portfolio_provider_errors_are_reported_as_unavailable(monkeypatch):
    from app.tools.portfolio_tools import PortfolioDataError

    def fail_to_load():
        raise PortfolioDataError("Could not load real Alpha Vantage prices.")

    monkeypatch.setattr("app.main.get_portfolio", fail_to_load)
    response = client.get("/api/portfolio")
    assert response.status_code == 503
    assert response.json()["detail"] == "Could not load real Alpha Vantage prices."


def test_manual_portfolio_endpoint_persists_valid_holdings(monkeypatch):
    from app.database import portfolios

    monkeypatch.setattr("app.main.PORTFOLIO_CSV_PATH", None)
    monkeypatch.setattr(portfolios, "_client", None)
    monkeypatch.setattr(portfolios, "_memory_holdings", {})

    response = client.post("/api/portfolio/holdings", json={
        "symbol": "aapl",
        "quantity": 2,
        "average_cost": 100,
    })
    invalid = client.post("/api/portfolio/holdings", json={
        "symbol": "AAPL",
        "quantity": -1,
        "average_cost": 100,
    })

    assert response.status_code == 200
    assert response.json()["symbol"] == "AAPL"
    assert invalid.status_code == 422


def test_portfolio_csv_upload_validates_before_replacing_target(monkeypatch, tmp_path):
    target = tmp_path / "portfolio.csv"
    target.write_text("previous contents", encoding="utf-8")
    monkeypatch.setattr("app.main.PORTFOLIO_CSV_PATH", str(target))

    invalid = client.post(
        "/api/portfolio/import-csv",
        files={"file": ("invalid.csv", b"symbol,quantity\nABC,2\n", "text/csv")},
    )
    assert invalid.status_code == 422
    assert target.read_text(encoding="utf-8") == "previous contents"

    imported = client.post(
        "/api/portfolio/import-csv",
        files={
            "file": (
                "holdings.csv",
                b"symbol,name,quantity,average_cost\nABC,Example,2,10\nXYZ,Other,3,20\n",
                "text/csv",
            )
        },
    )

    assert imported.status_code == 200
    assert imported.json() == {"imported_holdings": 2, "unchanged": False}
    assert target.read_text(encoding="utf-8").startswith("symbol,name,quantity")


def test_portfolio_csv_upload_skips_replacing_identical_target(monkeypatch, tmp_path):
    content = b"symbol,quantity,average_cost\nABC,2,10\n"
    target = tmp_path / "portfolio.csv"
    target.write_bytes(content)
    monkeypatch.setattr("app.main.PORTFOLIO_CSV_PATH", str(target))

    def fail_replace(source, destination):
        raise AssertionError("identical CSV should not be replaced")

    monkeypatch.setattr("app.main.os.replace", fail_replace)
    response = client.post(
        "/api/portfolio/import-csv",
        files={"file": ("holdings.csv", content, "text/csv")},
    )

    assert response.status_code == 200
    assert response.json() == {"imported_holdings": 1, "unchanged": True}
    assert target.read_bytes() == content


def test_portfolio_csv_upload_requires_configured_path(monkeypatch):
    monkeypatch.setattr("app.main.PORTFOLIO_CSV_PATH", None)
    response = client.post(
        "/api/portfolio/import-csv",
        files={"file": ("holdings.csv", b"symbol,quantity,average_cost\nABC,2,10\n", "text/csv")},
    )

    assert response.status_code == 409
    assert "PORTFOLIO_CSV_PATH" in response.json()["detail"]


def test_portfolio_csv_upload_reports_filesystem_replace_error(monkeypatch, tmp_path):
    target = tmp_path / "portfolio.csv"
    monkeypatch.setattr("app.main.PORTFOLIO_CSV_PATH", str(target))

    def fail_replace(source, destination):
        raise PermissionError(13, "File is locked")

    monkeypatch.setattr("app.main.os.replace", fail_replace)
    response = client.post(
        "/api/portfolio/import-csv",
        files={
            "file": (
                "holdings.csv",
                b"symbol,quantity,average_cost\nABC,2,10\n",
                "text/csv",
            )
        },
    )

    assert response.status_code == 500
    assert "replace the configured portfolio CSV" in response.json()["detail"]
    assert "File is locked" in response.json()["detail"]


def test_simulation_endpoint_validates_inputs():
    response = client.post("/api/simulate", json={
        "initial": 1000,
        "monthly_contribution": 100,
        "annual_return": 5,
        "years": 2,
    })
    assert response.status_code == 200
    assert response.json()["ending_value"] > response.json()["total_contributions"]
    invalid = client.post("/api/simulate", json={
        "initial": 1000,
        "monthly_contribution": 100,
        "annual_return": 5,
        "years": 61,
    })
    assert invalid.status_code == 422


def test_backtest_endpoint_uses_requested_symbol(monkeypatch):
    monkeypatch.setattr("app.main.backtest", lambda symbol, initial, contribution, months, source: {
        "symbol": symbol.upper(),
        "ending_value": 1200,
        "total_contributions": initial + contribution,
        "series": [],
    })
    response = client.post("/api/backtest", json={
        "symbol": "aapl",
        "initial": 1000,
        "monthly_contribution": 100,
        "months": 12,
        "source": "yahoo",
    })
    assert response.status_code == 200
    assert response.json()["symbol"] == "AAPL"


def test_report_downloads_return_csv_and_pdf(monkeypatch):
    from app.services.financial_calculations import portfolio_summary

    sample = portfolio_summary([{
        "symbol": "ABC",
        "name": "Example",
        "quantity": 2,
        "average_cost": 10,
        "price": 12,
        "change": 1,
    }])
    monkeypatch.setattr("app.main.get_portfolio", lambda: sample)
    csv_response = client.get("/api/reports/portfolio.csv")
    pdf_response = client.get("/api/reports/portfolio.pdf")
    assert csv_response.status_code == 200
    assert "Symbol,Name,Quantity" in csv_response.text
    assert pdf_response.status_code == 200
    assert pdf_response.content.startswith(b"%PDF")
