import type { Analytics, MarketSymbol, Portfolio, PortfolioHoldingInput, PriceHistory } from "./types";

const API_URL = import.meta.env.VITE_API_URL ?? "";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: init?.body instanceof FormData
      ? init.headers
      : { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { detail?: string } | null;
    throw new Error(body?.detail ?? `Request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export const api = {
  portfolio: () => request<Portfolio>("/api/portfolio", { signal: AbortSignal.timeout(60_000) }),
  importPortfolioCsv: (file: File) => {
    const body = new FormData();
    body.append("file", file);
    return request<{ imported_holdings: number; unchanged: boolean }>("/api/portfolio/import-csv", {
      method: "POST",
      body,
      signal: AbortSignal.timeout(15_000),
    });
  },
  savePortfolioHolding: (holding: PortfolioHoldingInput) =>
    request<{ symbol: string }>("/api/portfolio/holdings", {
      method: "POST",
      body: JSON.stringify(holding),
    }),
  deletePortfolioHolding: (symbol: string) =>
    request<{ symbol: string; deleted: boolean }>(`/api/portfolio/holdings/${encodeURIComponent(symbol)}`, {
      method: "DELETE",
    }),
  analytics: () => request<Analytics>("/api/analytics"),
  search: (query: string, source: string) => request<MarketSymbol[]>(`/api/market/search?q=${encodeURIComponent(query)}&source=${source}`),
  history: (symbol: string, source: string) =>
    request<PriceHistory>(`/api/market/${encodeURIComponent(symbol)}/history?source=${source}&months=12`),
  compare: (symbols: string[], source: string) =>
    request<{ assets: { symbol: string; is_demo: boolean; source_error?: string; prices: { date: string; indexed_value: number }[] }[] }>(`/api/market/compare?symbols=${encodeURIComponent(symbols.join(","))}&source=${source}&months=12`),
  watchlist: () => request<{ symbols: string[] }>("/api/watchlist"),
  saveWatchlist: (symbols: string[]) =>
    request<{ symbols: string[] }>("/api/watchlist", { method: "PUT", body: JSON.stringify({ symbols }) }),
  simulate: (input: { initial: number; monthly_contribution: number; annual_return: number; years: number }) =>
    request<{ ending_value: number; total_contributions: number; estimated_growth: number; series: { month: number; value: number; contributions: number }[] }>("/api/simulate", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  backtest: (input: { symbol: string; initial: number; monthly_contribution: number; months: number; source: string }) =>
    request<{ symbol: string; source: string; is_demo: boolean; source_error?: string; ending_value: number; total_contributions: number; gain_loss: number; return_pct: number; series: { date: string; value: number; invested: number }[] }>("/api/backtest", {
      method: "POST",
      body: JSON.stringify(input),
    }),
};
