import { useEffect, useState, type ReactNode } from "react";
import {
  Activity, ArrowUpRight, BarChart3, Bell, BriefcaseBusiness,
  ChevronDown, CircleHelp, Download, FileChartColumnIncreasing, LayoutDashboard,
  LineChart, Menu, Plus, Search, Settings2, ShieldCheck, Sparkles, Wallet,
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, Cell, Line, LineChart as RechartsLineChart,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { api } from "./api";
import type { Analytics, MarketSymbol, Portfolio, PriceHistory } from "./types";

type View = "Overview" | "Markets" | "Analytics" | "Simulator" | "Reports";
const navItems: { name: View; icon: typeof LayoutDashboard }[] = [
  { name: "Overview", icon: LayoutDashboard },
  { name: "Markets", icon: LineChart },
  { name: "Analytics", icon: Activity },
  { name: "Simulator", icon: Settings2 },
  { name: "Reports", icon: FileChartColumnIncreasing },
];
const colors = ["#5b67e8", "#19a985", "#f2a84b", "#d7718a", "#8190a6"];
const formatMoney = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
const formatPreciseMoney = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(value);
const todayLabel = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date()).toUpperCase();

export default function App() {
  const [view, setView] = useState<View>("Overview");
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [mobileNav, setMobileNav] = useState(false);

  useEffect(() => {
    Promise.all([api.portfolio(), api.analytics()])
      .then(([portfolioData, analyticsData]) => {
        setPortfolio(portfolioData);
        setAnalytics(analyticsData);
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "The API could not be reached."));
    api.watchlist()
      .then((watchlistData) => setWatchlist(watchlistData.symbols))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Watchlist is temporarily unavailable."));
  }, []);

  async function toggleWatch(symbol: string) {
    const updated = watchlist.includes(symbol) ? watchlist.filter((item) => item !== symbol) : [...watchlist, symbol];
    try {
      const saved = await api.saveWatchlist(updated);
      setWatchlist(saved.symbols);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update watchlist.");
    }
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setView("Overview"); }}>
          <span className="brand-mark"><Activity size={21} strokeWidth={2.5} /></span>
          <span>fin<span className="brand-accent">sight</span><small>INVESTMENT INTELLIGENCE</small></span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <button className="workspace-switch"><span className="workspace-avatar">A</span><span>Adrian's portfolio<small>Personal account</small></span><ChevronDown size={15} /></button>
        <div className="nav-label">MENU</div>
        <nav className="nav-list" aria-label="Main navigation">
          {navItems.map(({ name, icon: Icon }) => (
            <button key={name} onClick={() => { setView(name); setMobileNav(false); }} className={`nav-item ${view === name ? "active" : ""}`}>
              <Icon size={18} /><span>{name}</span>{name === "Markets" && <span className="nav-count">8</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="assistant-card"><span className="assistant-glow"><Sparkles size={16} /></span><strong>FinSight AI</strong><p>Get a clearer view of your money.</p><button onClick={() => setView("Analytics")}>Explore insights <span>→</span></button></div>
          <button className="nav-item support-item"><CircleHelp size={18} /><span>Help & support</span></button>
          <div className="profile"><div className="profile-avatar">AM</div><div><strong>Adrian Mihailescu</strong><small>Free plan</small></div><ChevronDown size={15} /></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu icon-button" aria-label="Open navigation" onClick={() => setMobileNav(!mobileNav)}><Menu size={20} /></button>
          <div className="breadcrumb">Workspace <span>/</span> <strong>{view}</strong></div>
          <div className="topbar-actions"><div className="market-status"><span /> Markets open</div><button className="icon-button notification-button" aria-label="Notifications"><Bell size={18} /><i /></button><div className="top-avatar">AM</div></div>
        </header>
        {error && <div className="error-banner" role="alert">{error}<button onClick={() => setError("")}>Dismiss</button></div>}
        {!portfolio ? <div className="loading-state"><div className="loader" />Connecting to FinSight API…</div> : (
          <div className="page-content">
            {view === "Overview" && <Overview portfolio={portfolio} analytics={analytics} watchlist={watchlist} onNavigate={setView} onToggleWatch={toggleWatch} />}
            {view === "Markets" && <Markets watchlist={watchlist} onToggleWatch={toggleWatch} />}
            {view === "Analytics" && <AnalyticsView analytics={analytics} />}
            {view === "Simulator" && <Simulator />}
            {view === "Reports" && <Reports portfolio={portfolio} />}
          </div>
        )}
        <footer className="app-footer"><span>FinSight AI <span className="footer-dot">•</span> Portfolio intelligence</span><span>Market data may be delayed. For informational purposes only.</span></footer>
      </main>
    </div>
  );
}

function PageTitle({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-title"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

function Overview({ portfolio, analytics, watchlist, onNavigate, onToggleWatch }: {
  portfolio: Portfolio; analytics: Analytics | null; watchlist: string[];
  onNavigate: (view: View) => void; onToggleWatch: (symbol: string) => void;
}) {
  const [period, setPeriod] = useState("1Y");
  const selectedReturn = portfolio.performance.find((item) => item.period === period)?.return_pct ?? portfolio.total_return_pct;
  return <>
    <PageTitle eyebrow={todayLabel} title="Good morning, Adrian" description="Here's what's happening with your portfolio today." action={<button className="button button-outline" onClick={() => onNavigate("Reports")}><Download size={16} /> Export report</button>} />
    {portfolio.is_demo && <div className="demo-notice"><span className="notice-dot" /> Demo portfolio and illustrative performance data <span>Connect a data provider to use live prices.</span></div>}
    <section className="metric-grid">
      <MetricCard label="Total portfolio value" value={formatMoney(portfolio.total_value)} foot={<><span className="positive"><ArrowUpRight size={14} /> {formatMoney(portfolio.daily_change)}</span> today</>} icon={<Wallet size={17} />} />
      <MetricCard label="Total return" value={`${portfolio.total_return_pct >= 0 ? "+" : ""}${portfolio.total_return_pct}%`} foot={<><span className={portfolio.total_gain_loss >= 0 ? "positive" : "negative"}>{formatMoney(portfolio.total_gain_loss)}</span> all time</>} icon={<Activity size={17} />} positive={portfolio.total_gain_loss >= 0} />
      <MetricCard label="Invested capital" value={formatMoney(portfolio.total_cost)} foot={<><span>{portfolio.holdings.length} assets</span> across portfolio</>} icon={<BriefcaseBusiness size={17} />} />
      <MetricCard label="Risk score" value={analytics ? (analytics.annualized_volatility_pct < 20 ? "Moderate" : "Elevated") : "—"} foot={<><span className="risk-indicator" />{analytics?.annualized_volatility_pct ?? "—"}% annual volatility</>} icon={<ShieldCheck size={17} />} />
    </section>

    <div className="dashboard-grid">
      <section className="panel performance-panel">
        <div className="panel-heading"><div><h2>Portfolio performance</h2><p>{period} performance · illustrative history</p></div><div className="segmented-control">{["1D", "1M", "1Y"].map((item) => <button key={item} className={period === item ? "selected" : ""} onClick={() => setPeriod(item)}>{item}</button>)}</div></div>
        <div className="chart-summary"><strong>{formatMoney(portfolio.total_value)}</strong><span className={selectedReturn >= 0 ? "positive" : "negative"}>{selectedReturn >= 0 ? "+" : ""}{selectedReturn}% <small>period return</small></span></div>
        <div className="performance-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={portfolio.history_by_period[period]} margin={{ top: 10, right: 4, left: 0, bottom: 0 }}>
          <defs><linearGradient id="performanceFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6269e8" stopOpacity={0.19} /><stop offset="95%" stopColor="#6269e8" stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid vertical={false} stroke="#edf0f4" /><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fill: "#98a0ae", fontSize: 11 }} interval={2} /><YAxis tickLine={false} axisLine={false} tick={{ fill: "#98a0ae", fontSize: 11 }} tickFormatter={(value: number) => `$${Math.round(value / 1000)}k`} width={42} />
          <Tooltip formatter={(value) => formatPreciseMoney(Number(value))} contentStyle={{ border: "1px solid #e8ebf0", borderRadius: 9, fontSize: 12 }} />
          <Area type="monotone" dataKey="value" stroke="#6269e8" strokeWidth={2.5} fill="url(#performanceFill)" activeDot={{ r: 4, fill: "#6269e8" }} />
        </AreaChart></ResponsiveContainer></div>
      </section>
      <section className="panel allocation-panel">
        <div className="panel-heading"><div><h2>Asset allocation</h2><p>Portfolio distribution</p></div><button className="more-button" aria-label="Allocation options">···</button></div>
        <div className="allocation-chart"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={portfolio.allocation} dataKey="value" nameKey="symbol" innerRadius={66} outerRadius={88} paddingAngle={4} stroke="none">{portfolio.allocation.map((item, index) => <Cell key={item.symbol} fill={colors[index % colors.length]} />)}</Pie><Tooltip formatter={(value) => formatPreciseMoney(Number(value))} /></PieChart></ResponsiveContainer><div className="donut-label"><strong>{portfolio.holdings.length}</strong><span>assets</span></div></div>
        <div className="allocation-legend">{portfolio.allocation.map((item, index) => <div key={item.symbol}><span className="legend-name"><i style={{ backgroundColor: colors[index % colors.length] }} />{item.symbol}</span><strong>{item.weight}%</strong></div>)}</div>
      </section>
    </div>

    <section className="panel holdings-panel">
      <div className="panel-heading"><div><h2>Your holdings</h2><p>A closer look at your portfolio assets</p></div><button className="text-button" onClick={() => onNavigate("Markets")}>Explore markets <span>→</span></button></div>
      <div className="table-wrap"><table><thead><tr><th>ASSET</th><th>PRICE</th><th>DAY CHANGE</th><th>SHARES</th><th>VALUE</th><th>RETURN</th><th>WEIGHT</th><th /></tr></thead><tbody>
        {portfolio.holdings.map((holding, index) => <tr key={holding.symbol}><td><div className="asset-cell"><span className={`ticker-icon ticker-${index}`}>{holding.symbol.slice(0, 1)}</span><span><strong>{holding.symbol}</strong><small>{holding.name}</small></span></div></td><td>{formatPreciseMoney(holding.price)}</td><td className={holding.change >= 0 ? "positive" : "negative"}>{holding.change >= 0 ? "+" : ""}{holding.change}%</td><td>{holding.quantity}</td><td className="strong-cell">{formatPreciseMoney(holding.value)}</td><td><span className={`return-pill ${holding.gain_loss >= 0 ? "up" : "down"}`}>{holding.gain_loss >= 0 ? "+" : ""}{(holding.gain_loss / holding.cost_basis * 100).toFixed(1)}%</span></td><td><div className="weight-cell"><span>{holding.weight}%</span><i><b style={{ width: `${holding.weight}%` }} /></i></div></td><td><button className={`watch-button ${watchlist.includes(holding.symbol) ? "watching" : ""}`} onClick={() => onToggleWatch(holding.symbol)} aria-label={`${watchlist.includes(holding.symbol) ? "Remove" : "Add"} ${holding.symbol} ${watchlist.includes(holding.symbol) ? "from" : "to"} watchlist`}>★</button></td></tr>)}
      </tbody></table></div>
    </section>
  </>;
}

function MetricCard({ label, value, foot, icon, positive }: { label: string; value: string; foot: ReactNode; icon: ReactNode; positive?: boolean }) {
  return <div className="metric-card"><div className="metric-top"><span>{label}</span><i>{icon}</i></div><strong className={positive === false ? "negative" : ""}>{value}</strong><div className="metric-foot">{foot}</div></div>;
}

function Markets({ watchlist, onToggleWatch }: { watchlist: string[]; onToggleWatch: (symbol: string) => void }) {
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("yahoo");
  const [results, setResults] = useState<MarketSymbol[]>([]);
  const [selected, setSelected] = useState("AAPL");
  const [history, setHistory] = useState<PriceHistory | null>(null);
  const [marketError, setMarketError] = useState("");
  const [comparisonSymbol, setComparisonSymbol] = useState("MSFT");
  const [comparison, setComparison] = useState<Awaited<ReturnType<typeof api.compare>> | null>(null);
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      api.search(query).then((assets) => {
        if (active) setResults(assets);
      }).catch((cause: unknown) => {
        if (active) setMarketError(cause instanceof Error ? cause.message : "Search failed.");
      });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query]);
  useEffect(() => {
    api.history(selected, source).then(setHistory).catch((cause: unknown) => setMarketError(cause instanceof Error ? cause.message : "Price history unavailable."));
  }, [selected, source]);
  useEffect(() => {
    api.compare([selected, comparisonSymbol], source).then(setComparison).catch((cause: unknown) => setMarketError(cause instanceof Error ? cause.message : "Asset comparison unavailable."));
  }, [selected, comparisonSymbol, source]);
  useEffect(() => {
    if (comparisonSymbol === selected) {
      const alternative = results.find((asset) => asset.symbol !== selected);
      if (alternative) setComparisonSymbol(alternative.symbol);
    }
  }, [comparisonSymbol, results, selected]);
  const selectedAsset = results.find((asset) => asset.symbol === selected);
  return <>
    <PageTitle eyebrow="DISCOVER" title="Market explorer" description="Follow the assets and market movements that matter to you." />
    {marketError && <div className="error-banner" role="alert">{marketError}<button onClick={() => setMarketError("")}>Dismiss</button></div>}
    <div className="market-layout">
      <section className="panel market-main">
        <div className="search-row"><label className="search-box"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search stocks and ETFs…" aria-label="Search stocks and ETFs" /></label><select value={source} onChange={(event) => setSource(event.target.value)} aria-label="Market data source"><option value="yahoo">Yahoo Finance</option><option value="stooq">Stooq</option><option value="alpha_vantage">Alpha Vantage</option></select></div>
        <div className="market-results">{results.map((asset) => <button key={asset.symbol} className={`market-result ${asset.symbol === selected ? "chosen" : ""}`} onClick={() => setSelected(asset.symbol)}><span className="ticker-icon">{asset.symbol.slice(0, 1)}</span><span className="market-name"><strong>{asset.symbol}</strong><small>{asset.name}</small></span><span className="market-price">{asset.price > 0 ? formatPreciseMoney(asset.price) : "—"}<small className={asset.price > 0 ? (asset.change_pct >= 0 ? "positive" : "negative") : "muted"}>{asset.price > 0 ? `${asset.change_pct >= 0 ? "+" : ""}${asset.change_pct}%` : "Quote on chart"}</small></span></button>)}</div>
      </section>
      <section className="panel market-chart-panel">
        <div className="panel-heading"><div><div className="eyebrow">PRICE HISTORY</div><h2>{selected} <span className="asset-type">{selectedAsset?.type ?? "Asset"}</span></h2><p>{selectedAsset?.name ?? "Selected symbol"}</p></div><button className={`button ${watchlist.includes(selected) ? "button-saved" : "button-outline"}`} onClick={() => onToggleWatch(selected)}>{watchlist.includes(selected) ? "★ Saved" : <><Plus size={15} /> Watchlist</>}</button></div>
        {history?.is_demo && <div className="chart-data-note">Illustrative history{history.source_error ? ` · ${history.source_error}` : ""}</div>}
        <div className="market-chart"><ResponsiveContainer width="100%" height="100%"><RechartsLineChart data={history?.prices ?? []} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}><CartesianGrid vertical={false} stroke="#edf0f4" /><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fill: "#98a0ae", fontSize: 10 }} minTickGap={45} /><YAxis domain={["auto", "auto"]} tickLine={false} axisLine={false} tick={{ fill: "#98a0ae", fontSize: 10 }} width={48} /><Tooltip formatter={(value) => formatPreciseMoney(Number(value))} /><Line type="monotone" dataKey="close" stroke="#5965e7" strokeWidth={2} dot={false} activeDot={{ r: 4 }} /></RechartsLineChart></ResponsiveContainer></div>
        <div className="comparison-block"><div className="panel-heading"><div><h2>Compare performance</h2><p>Indexed to 100 at the start of the period</p></div><select value={comparisonSymbol} onChange={(event) => setComparisonSymbol(event.target.value)} aria-label="Compare with asset">{results.filter((item) => item.symbol !== selected).map((item) => <option key={item.symbol} value={item.symbol}>{item.symbol}</option>)}</select></div>
          <div className="comparison-chart"><ResponsiveContainer width="100%" height="100%"><RechartsLineChart data={mergeComparison(comparison?.assets ?? [])}><CartesianGrid vertical={false} stroke="#edf0f4" /><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fill: "#98a0ae", fontSize: 10 }} minTickGap={45} /><YAxis domain={["auto", "auto"]} tickLine={false} axisLine={false} tick={{ fill: "#98a0ae", fontSize: 10 }} width={40} /><Tooltip /><Line type="monotone" dataKey={selected} name={selected} stroke="#5e67e8" strokeWidth={2} dot={false} /><Line type="monotone" dataKey={comparisonSymbol} name={comparisonSymbol} stroke="#19a985" strokeWidth={2} dot={false} /></RechartsLineChart></ResponsiveContainer></div>
        </div>
        <div className="watchlist-block"><div className="panel-heading"><div><h2>Watchlist</h2><p>Your saved symbols</p></div></div><div className="watchlist-chips">{watchlist.length ? watchlist.map((symbol) => <button key={symbol} onClick={() => setSelected(symbol)}>{symbol}<span onClick={(event) => { event.stopPropagation(); onToggleWatch(symbol); }}>×</span></button>) : <span className="muted">Save an asset to keep it close.</span>}</div></div>
      </section>
    </div>
  </>;
}

function mergeComparison(assets: { symbol: string; prices: { date: string; indexed_value: number }[] }[]) {
  const rows = new Map<string, Record<string, string | number>>();
  for (const asset of assets) {
    for (const point of asset.prices) {
      const row = rows.get(point.date) ?? { date: point.date };
      row[asset.symbol] = point.indexed_value;
      rows.set(point.date, row);
    }
  }
  return [...rows.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

function AnalyticsView({ analytics }: { analytics: Analytics | null }) {
  if (!analytics) return <div className="loading-state">Loading analytics…</div>;
  const metrics = [
    { label: "Annualized volatility", value: `${analytics.annualized_volatility_pct}%`, caption: "Based on daily returns" },
    { label: "Daily standard deviation", value: `${analytics.daily_standard_deviation_pct}%`, caption: "Daily return dispersion" },
    { label: "Sharpe ratio", value: analytics.sharpe_ratio.toFixed(2), caption: "Risk-adjusted return · 4% risk-free" },
    { label: "Maximum drawdown", value: `${analytics.maximum_drawdown_pct}%`, caption: "Largest peak-to-trough decline" },
  ];
  return <>
    <PageTitle eyebrow="PORTFOLIO HEALTH" title="Financial analytics" description="Understand the risk and relationships inside your portfolio." />
    <div className="demo-notice"><span className="notice-dot" /> Metrics use illustrative sample returns <span>{analytics.observation_count} observations</span></div>
    <section className="analytics-metrics">{metrics.map((metric, index) => <div className="metric-card analytics-card" key={metric.label}><div className="metric-top"><span>{metric.label}</span><i>{index === 2 ? <ShieldCheck size={17} /> : <BarChart3 size={17} />}</i></div><strong>{metric.value}</strong><div className="metric-foot">{metric.caption}</div></div>)}</section>
    <section className="panel correlation-panel"><div className="panel-heading"><div><h2>Asset correlation</h2><p>Correlation ranges from −1 (inverse) to +1 (move together).</p></div><span className="source-badge">SAMPLE</span></div><div className="correlation-table"><div className="correlation-row correlation-head"><span>ASSET PAIR</span><span>RELATIONSHIP</span><span>COEFFICIENT</span></div>{analytics.correlations.map((item) => <div className="correlation-row" key={`${item.asset_a}-${item.asset_b}`}><span><b>{item.asset_a}</b><span className="pair-link">↔</span><b>{item.asset_b}</b></span><span className="correlation-bar"><i><b style={{ width: `${Math.abs(item.correlation) * 100}%` }} /></i>{item.correlation > 0.7 ? "Strong positive" : "Moderate positive"}</span><strong>{item.correlation.toFixed(2)}</strong></div>)}</div></section>
  </>;
}

function Simulator() {
  const [initial, setInitial] = useState(10000);
  const [monthly, setMonthly] = useState(500);
  const [annualReturn, setAnnualReturn] = useState(7);
  const [years, setYears] = useState(10);
  const [backtestSymbol, setBacktestSymbol] = useState("AAPL");
  const [backtestMonths, setBacktestMonths] = useState(12);
  const [backtestSource, setBacktestSource] = useState("yahoo");
  const [backtestResult, setBacktestResult] = useState<Awaited<ReturnType<typeof api.backtest>> | null>(null);
  const [backtestError, setBacktestError] = useState("");
  const [backtestLoading, setBacktestLoading] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof api.simulate>> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.simulate({ initial, monthly_contribution: monthly, annual_return: annualReturn, years })
      .then(setResult).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Simulation failed."));
  }, [initial, monthly, annualReturn, years]);
  const invested = result?.total_contributions ?? 0;
  async function runBacktest() {
    setBacktestLoading(true);
    setBacktestError("");
    try {
      setBacktestResult(await api.backtest({ symbol: backtestSymbol, initial, monthly_contribution: monthly, months: backtestMonths, source: backtestSource }));
    } catch (cause) {
      setBacktestError(cause instanceof Error ? cause.message : "Backtest failed.");
    } finally {
      setBacktestLoading(false);
    }
  }
  return <>
    <PageTitle eyebrow="PLAN AHEAD" title="Investment simulator" description="Explore how regular investing may grow over time." />
    <div className="simulator-layout"><section className="panel simulator-controls"><div className="panel-heading"><div><h2>Scenario inputs</h2><p>Adjust the assumptions for your projection.</p></div></div>
      <label className="field-label">Initial investment <span>{formatPreciseMoney(initial)}</span><input type="range" min="0" max="100000" step="1000" value={initial} onChange={(event) => setInitial(Number(event.target.value))} /><div className="range-limits"><small>$0</small><small>$100,000</small></div></label>
      <label className="field-label">Monthly contribution <span>{formatPreciseMoney(monthly)}</span><input type="range" min="0" max="5000" step="50" value={monthly} onChange={(event) => setMonthly(Number(event.target.value))} /><div className="range-limits"><small>$0</small><small>$5,000</small></div></label>
      <label className="field-label">Estimated annual return <span>{annualReturn}%</span><input type="range" min="-5" max="15" step="0.5" value={annualReturn} onChange={(event) => setAnnualReturn(Number(event.target.value))} /><div className="range-limits"><small>-5%</small><small>15%</small></div></label>
      <label className="field-label">Investment horizon <span>{years} years</span><input type="range" min="1" max="40" step="1" value={years} onChange={(event) => setYears(Number(event.target.value))} /><div className="range-limits"><small>1 year</small><small>40 years</small></div></label>
      {error && <p className="error-text">{error}</p>}
      <p className="simulator-disclaimer">Illustrative projection only. Returns are not guaranteed and actual outcomes will vary.</p>
    </section>
    <section className="panel simulator-result"><div className="panel-heading"><div><h2>Projected outcome</h2><p>Monthly compounding · contributions at month end</p></div><span className="source-badge">WHAT-IF</span></div>
      <div className="projection-value"><span>Estimated value in {years} years</span><strong>{result ? formatMoney(result.ending_value) : "—"}</strong><small className="positive">+{result ? formatMoney(result.estimated_growth) : "—"} estimated growth</small></div>
      <div className="projection-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={result?.series ?? []}><defs><linearGradient id="growthFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#13a987" stopOpacity={0.2} /><stop offset="100%" stopColor="#13a987" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#edf0f4" /><XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: "#98a0ae", fontSize: 11 }} tickFormatter={(month: number) => month ? `${month / 12}y` : "Now"} /><YAxis tickLine={false} axisLine={false} tick={{ fill: "#98a0ae", fontSize: 11 }} tickFormatter={(value: number) => `$${Math.round(value / 1000)}k`} width={44} /><Tooltip formatter={(value) => formatPreciseMoney(Number(value))} /><Area type="monotone" dataKey="value" stroke="#13a987" strokeWidth={2.5} fill="url(#growthFill)" /><Line type="monotone" dataKey="contributions" stroke="#9ba4b4" strokeDasharray="4 4" dot={false} /></AreaChart></ResponsiveContainer></div>
      <div className="projection-summary"><span><i className="legend-square green" />Projected value <b>{result ? formatMoney(result.ending_value) : "—"}</b></span><span><i className="legend-square gray" />Total contributions <b>{formatMoney(invested)}</b></span></div>
    </section></div>
    <section className="panel backtest-panel"><div className="panel-heading"><div><h2>Historical backtest</h2><p>Simulate investing in a historical price series with recurring contributions.</p></div><span className="source-badge">{backtestResult?.is_demo ? "ILLUSTRATIVE" : "HISTORICAL"}</span></div>
      <div className="backtest-controls"><label>Asset<select value={backtestSymbol} onChange={(event) => setBacktestSymbol(event.target.value)}><option>AAPL</option><option>MSFT</option><option>NVDA</option><option>VOO</option><option>QQQ</option></select></label><label>History<select value={backtestMonths} onChange={(event) => setBacktestMonths(Number(event.target.value))}><option value={6}>6 months</option><option value={12}>1 year</option><option value={24}>2 years</option><option value={60}>5 years</option></select></label><label>Data source<select value={backtestSource} onChange={(event) => setBacktestSource(event.target.value)}><option value="yahoo">Yahoo Finance</option><option value="stooq">Stooq</option><option value="alpha_vantage">Alpha Vantage</option></select></label><button className="button button-primary backtest-button" onClick={runBacktest} disabled={backtestLoading}>{backtestLoading ? "Running…" : "Run backtest"}</button></div>
      {backtestError && <p className="error-text">{backtestError}</p>}
      {backtestResult?.is_demo && <div className="chart-data-note">Illustrative prices{backtestResult.source_error ? ` · ${backtestResult.source_error}` : ""}</div>}
      <div className="backtest-summary"><span>Ending value <b>{backtestResult ? formatPreciseMoney(backtestResult.ending_value) : "—"}</b></span><span>Invested <b>{backtestResult ? formatPreciseMoney(backtestResult.total_contributions) : "—"}</b></span><span>Return <b className={(backtestResult?.gain_loss ?? 0) >= 0 ? "positive" : "negative"}>{backtestResult ? `${backtestResult.return_pct >= 0 ? "+" : ""}${backtestResult.return_pct}%` : "—"}</b></span></div>
      <div className="projection-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={backtestResult?.series ?? []}><defs><linearGradient id="backtestFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#5e67e8" stopOpacity={0.18} /><stop offset="100%" stopColor="#5e67e8" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#edf0f4" /><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fill: "#98a0ae", fontSize: 10 }} minTickGap={45} /><YAxis tickLine={false} axisLine={false} tick={{ fill: "#98a0ae", fontSize: 11 }} tickFormatter={(value: number) => `$${Math.round(value / 1000)}k`} width={44} /><Tooltip formatter={(value) => formatPreciseMoney(Number(value))} /><Area type="monotone" dataKey="value" stroke="#5e67e8" strokeWidth={2.2} fill="url(#backtestFill)" /><Line type="monotone" dataKey="invested" stroke="#a2a8b5" strokeDasharray="4 4" dot={false} /></AreaChart></ResponsiveContainer></div>
    </section>
  </>;
}

function Reports({ portfolio }: { portfolio: Portfolio }) {
  return <>
    <PageTitle eyebrow="YOUR DOCUMENTS" title="Reports" description="Download a snapshot of your portfolio and performance." />
    {portfolio.is_demo && <div className="demo-notice"><span className="notice-dot" /> Reports contain illustrative portfolio data <span>Connect your own portfolio data before relying on figures.</span></div>}
    <section className="report-grid">
      <article className="panel report-card"><div className="report-icon purple"><FileChartColumnIncreasing size={22} /></div><div><span className="eyebrow">PORTFOLIO PERFORMANCE</span><h2>Portfolio snapshot</h2><p>Holdings, cost basis, allocation, and unrealized return.</p></div><div className="report-actions"><a className="button button-outline" href="/api/reports/portfolio.csv" download><Download size={15} /> CSV</a><a className="button button-primary" href="/api/reports/portfolio.pdf" download><Download size={15} /> PDF report</a></div><small className="report-updated">Includes {portfolio.holdings.length} assets · Generated on demand</small></article>
      <article className="panel report-info"><span className="info-icon"><Sparkles size={17} /></span><h2>Explore more insights</h2><p>Compare assets in Market Explorer and run historical contribution backtests in Simulator. Custom report date ranges are planned for a future release.</p><button className="text-button" onClick={() => window.print()}>Print this page <span>→</span></button></article>
    </section>
  </>;
}
