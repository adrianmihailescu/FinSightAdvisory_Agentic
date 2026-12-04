from app.tools.simulation_tools import simulate_investment


def run_scenario(initial: float, monthly: float, annual_return: float, years: int) -> dict:
    return simulate_investment(initial, monthly, annual_return, years)
