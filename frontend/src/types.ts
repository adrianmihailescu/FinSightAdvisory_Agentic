export type Holding = {
  symbol: string;
  name: string;
  quantity: number;
  average_cost: number;
  price: number;
  change: number;
  value: number;
  cost_basis: number;
  gain_loss: number;
  weight: number;
};

export type Portfolio = {
  currency: string;
  total_value: number;
  total_cost: number;
  total_gain_loss: number;
  total_return_pct: number;
  daily_change: number;
  holdings: Holding[];
  allocation: { symbol: string; name: string; value: number; weight: number }[];
  performance: { period: string; return_pct: number }[];
  history_by_period: Record<string, { date: string; value: number }[]>;
  is_demo: boolean;
};

export type MarketSymbol = {
  symbol: string;
  name: string;
  type: string;
  price: number;
  change_pct: number;
};

export type PriceHistory = {
  symbol: string;
  source: string;
  is_demo: boolean;
  source_error?: string;
  prices: { date: string; close: number }[];
};

export type Analytics = {
  annualized_volatility_pct: number;
  daily_standard_deviation_pct: number;
  sharpe_ratio: number;
  maximum_drawdown_pct: number;
  observation_count: number;
  correlations: { asset_a: string; asset_b: string; correlation: number }[];
};
