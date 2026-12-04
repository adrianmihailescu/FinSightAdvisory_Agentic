import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Activity, ArrowUpRight, BarChart3, Bell, BriefcaseBusiness,
  ChevronDown, CircleHelp, Download, FileChartColumnIncreasing, LayoutDashboard,
  LineChart, Menu, Moon, Plus, Search, Settings2, ShieldCheck, Sparkles, Sun, Trash2, Upload, Wallet,
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, Cell, Line, LineChart as RechartsLineChart,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { api } from "./api";
import type { Analytics, MarketSymbol, Portfolio, PortfolioHoldingInput, PriceHistory } from "./types";

type View = "Overview" | "Markets" | "Analytics" | "Simulator" | "Reports";
const navItems: { name: View; icon: typeof LayoutDashboard; description: string }[] = [
  { name: "Overview", icon: LayoutDashboard, description: "Value, returns & holdings" },
  { name: "Markets", icon: LineChart, description: "Search, compare & watch" },
  { name: "Analytics", icon: Activity, description: "Risk & asset correlation" },
  { name: "Simulator", icon: Settings2, description: "Growth plans & backtests" },
  { name: "Reports", icon: FileChartColumnIncreasing, description: "Download portfolio reports" },
];
const colors = ["#589ed6", "#26a89a", "#82afd5", "#61bacb", "#849db5"];
const formatMoney = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
const formatPreciseMoney = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(value);
const todayLabel = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date()).toUpperCase();

function getInitialDarkMode() {
  try {
    return window.localStorage.getItem("finsight-theme") === "dark";
  } catch (cause) {
    console.warn("Could not read the saved theme preference.", cause);
    return false;
  }
}

export default function App() {
  const [view, setView] = useState<View>("Overview");
  const [darkMode, setDarkMode] = useState(getInitialDarkMode);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [csvUploading, setCsvUploading] = useState(false);
  const [portfolioRefreshing, setPortfolioRefreshing] = useState(false);
  const [csvRefreshFailed, setCsvRefreshFailed] = useState(false);
  const [csvImportMessage, setCsvImportMessage] = useState("");
  const [csvDialogOpen, setCsvDialogOpen] = useState(false);
  const [selectedCsvFile, setSelectedCsvFile] = useState<File | null>(null);
  const [csvDialogError, setCsvDialogError] = useState("");
  const csvFileInput = useRef<HTMLInputElement>(null);
  const csvChooseButton = useRef<HTMLButtonElement>(null);
  const portfolioRequestVersion = useRef(0);

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? "dark" : "light";
    try {
      window.localStorage.setItem("finsight-theme", darkMode ? "dark" : "light");
    } catch (cause) {
      console.warn("Could not save the theme preference.", cause);
    }
  }, [darkMode]);

  useEffect(() => {
    if (csvDialogOpen) csvChooseButton.current?.focus();
  }, [csvDialogOpen]);

  useEffect(() => {
    const requestVersion = portfolioRequestVersion.current;
    api.portfolio()
      .then((portfolioData) => {
        if (requestVersion !== portfolioRequestVersion.current) return;
        setPortfolio(portfolioData);
      })
      .catch((cause: unknown) => {
        if (requestVersion === portfolioRequestVersion.current) {
          setError(cause instanceof Error ? cause.message : "The API could not be reached.");
        }
      })
      .finally(() => {
        if (requestVersion === portfolioRequestVersion.current) setPageLoading(false);
      });
    api.analytics()
      .then(setAnalytics)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Analytics are temporarily unavailable."));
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

  async function saveHolding(holding: PortfolioHoldingInput) {
    await api.savePortfolioHolding(holding);
    setPortfolio(await api.portfolio());
  }

  async function removeHolding(symbol: string) {
    await api.deletePortfolioHolding(symbol);
    setPortfolio(await api.portfolio());
  }

  async function refreshPortfolio(importedHoldings?: number, csvUnchanged = false) {
    const requestVersion = ++portfolioRequestVersion.current;
    setPageLoading(false);
    setError("");
    setPortfolioRefreshing(true);
    setCsvRefreshFailed(false);
    setCsvImportMessage(importedHoldings === undefined
      ? "Fetching latest available prices…"
      : csvUnchanged
        ? `CSV already matches the configured file (${importedHoldings} holdings). Fetching latest available prices…`
        : `Imported ${importedHoldings} holdings. Fetching latest available prices…`);
    try {
      const updatedPortfolio = await api.portfolio();
      if (requestVersion !== portfolioRequestVersion.current) return;
      setPortfolio(updatedPortfolio);
      const asOf = updatedPortfolio.price_as_of ? ` · data through ${updatedPortfolio.price_as_of}` : "";
      setCsvImportMessage(`Portfolio updated · ${updatedPortfolio.holdings.length} holdings · ${updatedPortfolio.price_source}${asOf}.`);
    } catch (cause) {
      if (requestVersion === portfolioRequestVersion.current) {
        const timedOut = cause instanceof DOMException && cause.name === "TimeoutError";
        setCsvRefreshFailed(true);
        setCsvImportMessage(importedHoldings === undefined
          ? "Live price refresh failed. Existing dashboard values may be stale."
          : csvUnchanged
            ? "CSV already matches the configured file, but live prices could not be refreshed. Existing dashboard values may be stale."
            : "CSV was saved, but live prices could not be refreshed. Existing dashboard values may be stale.");
        setError(timedOut
          ? "Live portfolio refresh timed out. Check the market-data provider and try again."
          : cause instanceof Error ? cause.message : "Could not refresh the portfolio.");
      }
    } finally {
      if (requestVersion === portfolioRequestVersion.current) setPortfolioRefreshing(false);
    }
  }

  async function importPortfolioCsv(file: File) {
    setCsvUploading(true);
    setError("");
    setCsvDialogError("");
    let importedHoldings: number | null = null;
    let csvUnchanged = false;
    try {
      const result = await api.importPortfolioCsv(file);
      importedHoldings = result.imported_holdings;
      csvUnchanged = result.unchanged;
    } catch (cause) {
      const timedOut = cause instanceof DOMException && cause.name === "TimeoutError";
      setCsvDialogError(timedOut
        ? "CSV import timed out: the FinSight API did not respond. Restart FastAPI and try again."
        : cause instanceof Error ? cause.message : "Could not import this portfolio CSV.");
    } finally {
      setCsvUploading(false);
    }
    if (importedHoldings === null) return;

    setCsvDialogOpen(false);
    setSelectedCsvFile(null);
    await refreshPortfolio(importedHoldings, csvUnchanged);
  }

  function openCsvImportDialog() {
    setSelectedCsvFile(null);
    setCsvDialogError("");
    setCsvDialogOpen(true);
  }

  function closeCsvImportDialog() {
    if (csvUploading) return;
    setCsvDialogOpen(false);
    setSelectedCsvFile(null);
    setCsvDialogError("");
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setView("Overview"); }}>
          <span className="brand-mark"><Activity size={21} strokeWidth={2.5} /></span>
          <span>fin<span className="brand-accent">sight</span></span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <button className="workspace-switch"><span className="workspace-avatar">A</span><span>Adrian's portfolio<small>Personal account</small></span><ChevronDown size={15} /></button>
        <div className="nav-label">YOUR FINANCES</div>
        <nav className="nav-list" aria-label="Main navigation">
          {navItems.map(({ name, icon: Icon, description }) => (
            <button key={name} onClick={() => { setView(name); setMobileNav(false); }} className={`nav-item ${view === name ? "active" : ""}`}>
              <Icon size={18} /><span className="nav-item-copy"><strong>{name}</strong><small>{description}</small></span>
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
          <div className="topbar-actions">{!portfolio && <button className="button button-outline csv-import-button" type="button" disabled={csvUploading || portfolioRefreshing} onClick={openCsvImportDialog}><Upload size={15} />{csvUploading ? "Uploading…" : portfolioRefreshing ? "Refreshing…" : "Import CSV"}</button>}<div className="market-status"><span /> Markets open</div><button className="icon-button theme-toggle" type="button" aria-label={darkMode ? "Switch to light theme" : "Switch to dark theme"} aria-pressed={darkMode} title={darkMode ? "Switch to light theme" : "Switch to dark theme"} onClick={() => setDarkMode((enabled) => !enabled)}>{darkMode ? <Sun size={18} /> : <Moon size={18} />}</button><button className="icon-button notification-button" aria-label="Notifications"><Bell size={18} /><i /></button><div className="top-avatar">AM</div></div>
        </header>
        {error && <div className="error-banner" role="alert">{error}<button onClick={() => setError("")}>Dismiss</button></div>}
        {csvImportMessage && <div className={`csv-import-notice${portfolioRefreshing ? " is-refreshing" : ""}${csvRefreshFailed ? " is-warning" : ""}`} role="status">{portfolioRefreshing && <span className="loader" aria-hidden="true" />}<span>{csvImportMessage}</span>{csvRefreshFailed && <button className="button button-outline" onClick={() => void refreshPortfolio()}>Retry price refresh</button>}</div>}
        {!portfolio ? pageLoading ? <PageLoading /> : <div className="loading-state"><div className="load-error"><CircleHelp size={22} /><strong>{csvImportMessage ? "CSV imported" : "We couldn't load your portfolio"}</strong><span>{error || csvImportMessage || "Check that the FinSight API is running, then refresh the page."}</span><button className="button button-outline" onClick={() => window.location.reload()}>Try again</button></div></div> : (
          <div className="page-content">
            {view === "Overview" && <Overview portfolio={portfolio} analytics={analytics} watchlist={watchlist} onNavigate={setView} onToggleWatch={toggleWatch} onSaveHolding={saveHolding} onRemoveHolding={removeHolding} onImportCsv={openCsvImportDialog} csvImportBusy={csvUploading || portfolioRefreshing} />}
            {view === "Markets" && <Markets watchlist={watchlist} onToggleWatch={toggleWatch} />}
            {view === "Analytics" && <AnalyticsView analytics={analytics} />}
            {view === "Simulator" && <Simulator />}
            {view === "Reports" && <Reports portfolio={portfolio} />}
          </div>
        )}
        {csvDialogOpen && <div className="csv-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeCsvImportDialog(); }} onKeyDown={(event) => { if (event.key === "Escape") closeCsvImportDialog(); }}>
          <section className="csv-import-dialog" role="dialog" aria-modal="true" aria-labelledby="csv-dialog-title" aria-describedby="csv-dialog-description">
            <header className="csv-dialog-header"><div className="csv-dialog-icon"><Upload size={20} /></div><div><h2 id="csv-dialog-title">Import portfolio CSV</h2><p id="csv-dialog-description">Replace your holdings file and refresh your portfolio view.</p></div><button className="csv-dialog-close" type="button" aria-label="Close import dialog" onClick={closeCsvImportDialog} disabled={csvUploading}>×</button></header>
            <div className="csv-dialog-body">
              <p>This file supplies your positions, not current prices. After import, FinSight requests the latest available market prices and recalculates portfolio value, profit/loss, allocation, and performance. Price data may be delayed; this is not a streaming feed.</p>
              <div className="csv-schema-card"><strong>CSV structure</strong><pre>symbol,name,quantity,average_cost{"\n"}AAPL,"Apple Inc.",10,180.25</pre><ul><li><b>symbol</b>: ticker, such as AAPL</li><li><b>name</b>: optional display name</li><li><b>quantity</b>: number of shares</li><li><b>average_cost</b>: purchase cost per share (USD)</li></ul></div>
              <div className="csv-replace-note"><strong>What happens to the file?</strong><span>After validation, a different CSV replaces the file at the backend's <code>PORTFOLIO_CSV_PATH</code>. If its contents already match, the file is left untouched. It does not merge with MongoDB holdings. Keep a backup if you may need the previous file.</span></div>
              <input ref={csvFileInput} type="file" accept=".csv,text/csv" hidden onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) { setSelectedCsvFile(file); setCsvDialogError(""); } }} />
              <div className="csv-file-picker"><button ref={csvChooseButton} className="button button-outline" type="button" onClick={() => csvFileInput.current?.click()} disabled={csvUploading}><Upload size={15} />Choose CSV file</button><span>{selectedCsvFile ? selectedCsvFile.name : "UTF-8 .csv file · maximum 1 MB"}</span></div>
              {csvUploading && <div className="csv-upload-progress" role="status" aria-live="polite" aria-atomic="true"><span className="loader" aria-hidden="true" /><span>Uploading and validating your CSV… Please wait.</span></div>}
              {csvDialogError && <p className="csv-dialog-error" role="alert">{csvDialogError}</p>}
            </div>
            <footer className="csv-dialog-footer"><button className="button button-outline" type="button" onClick={closeCsvImportDialog} disabled={csvUploading}>Cancel</button><button className="button button-primary" type="button" onClick={() => { if (selectedCsvFile) void importPortfolioCsv(selectedCsvFile); }} disabled={!selectedCsvFile || csvUploading}><Upload size={15} />{csvUploading ? "Uploading…" : "Import and replace CSV"}</button></footer>
          </section>
        </div>}
        <footer className="app-footer"><span>FinSight AI <span className="footer-dot">•</span> Portfolio intelligence</span><span>Market data may be delayed. For informational purposes only.</span></footer>
      </main>
    </div>
  );
}

function PageTitle({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-title"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

function FeatureTabs({ label, items }: { label: string; items: { title: string; target: string }[] }) {
  return <nav className="feature-tabs" aria-label={label}>
    {items.map((item) => <a key={item.target} href={`#${item.target}`}>{item.title}</a>)}
  </nav>;
}

function Overview({ portfolio, analytics, watchlist, onNavigate, onToggleWatch, onSaveHolding, onRemoveHolding, onImportCsv, csvImportBusy }: {
  portfolio: Portfolio; analytics: Analytics | null; watchlist: string[];
  onNavigate: (view: View) => void; onToggleWatch: (symbol: string) => void;
  onSaveHolding: (holding: PortfolioHoldingInput) => Promise<void>;
  onRemoveHolding: (symbol: string) => Promise<void>;
  onImportCsv: () => void; csvImportBusy: boolean;
}) {
  const [period, setPeriod] = useState("1Y");
  const [showHoldingForm, setShowHoldingForm] = useState(false);
  const [holdingSymbol, setHoldingSymbol] = useState("");
  const [holdingQuantity, setHoldingQuantity] = useState("");
  const [holdingAverageCost, setHoldingAverageCost] = useState("");
  const [holdingSaving, setHoldingSaving] = useState(false);
  const [holdingError, setHoldingError] = useState("");
  const selectedReturn = portfolio.performance.find((item) => item.period === period)?.return_pct ?? portfolio.total_return_pct;

  async function submitHolding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setHoldingSaving(true);
    setHoldingError("");
    try {
      await onSaveHolding({
        symbol: holdingSymbol.trim().toUpperCase(),
        quantity: Number(holdingQuantity),
        average_cost: Number(holdingAverageCost),
      });
      setHoldingSymbol("");
      setHoldingQuantity("");
      setHoldingAverageCost("");
      setShowHoldingForm(false);
    } catch (cause) {
      setHoldingError(cause instanceof Error ? cause.message : "Could not save this holding.");
    } finally {
      setHoldingSaving(false);
    }
  }

  async function removeHolding(symbol: string) {
    if (!window.confirm(`Remove ${symbol} from your portfolio?`)) return;
    setHoldingError("");
    try {
      await onRemoveHolding(symbol);
    } catch (cause) {
      setHoldingError(cause instanceof Error ? cause.message : "Could not remove this holding.");
    }
  }

  return <>
    <PageTitle eyebrow={todayLabel} title="Good morning, Adrian" description="Here's what's happening with your portfolio today." action={<div className="overview-title-actions"><button className="button button-outline" onClick={onImportCsv} disabled={csvImportBusy}><Upload size={15} />{csvImportBusy ? "Updating…" : "Import CSV"}</button><button className="button button-outline" onClick={() => onNavigate("Reports")}><Download size={16} /> Export report</button></div>} />
    <FeatureTabs label="Portfolio dashboard sections" items={[
      { title: "At a glance", target: "portfolio-summary" },
      { title: "Performance", target: "portfolio-performance" },
      { title: "Allocation", target: "asset-allocation" },
      { title: "Holdings", target: "portfolio-holdings" },
    ]} />
    {!portfolio.holdings.length && <div className="demo-notice"><span className="notice-dot" /> No portfolio positions loaded <span>{portfolio.holdings_editable ? "Add your real holdings below, or set PORTFOLIO_CSV_PATH to a broker-exported CSV. Market-data providers supply prices, not your share counts or purchase costs." : "The configured PORTFOLIO_CSV_PATH file contains no positions."}</span></div>}
    {portfolio.holdings.length > 0 && <div className="demo-notice"><span className="notice-dot" /> Your portfolio positions · live prices via {portfolio.price_source} <span>{portfolio.source_errors.length ? "The configured provider failed; alternate live prices are being used. " : ""}{portfolio.price_as_of ? `Latest available data: ${portfolio.price_as_of}.` : "Prices are loaded from your configured market-data provider."}</span></div>}
    <section className="metric-grid" id="portfolio-summary">
      <MetricCard label="Total portfolio value" value={formatMoney(portfolio.total_value)} foot={<><span className="positive"><ArrowUpRight size={14} /> {formatMoney(portfolio.daily_change)}</span> today</>} icon={<Wallet size={17} />} />
      <MetricCard label="Total return" value={`${portfolio.total_return_pct >= 0 ? "+" : ""}${portfolio.total_return_pct}%`} foot={<><span className={portfolio.total_gain_loss >= 0 ? "positive" : "negative"}>{formatMoney(portfolio.total_gain_loss)}</span> all time</>} icon={<Activity size={17} />} positive={portfolio.total_gain_loss >= 0} />
      <MetricCard label="Invested capital" value={formatMoney(portfolio.total_cost)} foot={<><span>{portfolio.holdings.length} assets</span> across portfolio</>} icon={<BriefcaseBusiness size={17} />} />
      <MetricCard label="Sample risk score" value={analytics ? (analytics.annualized_volatility_pct < 20 ? "Moderate" : "Elevated") : "—"} foot={<><span className="risk-indicator" />{analytics?.annualized_volatility_pct ?? "—"}% annual volatility · sample returns</>} icon={<ShieldCheck size={17} />} />
    </section>

    <div className="dashboard-grid">
      <section className="panel performance-panel" id="portfolio-performance">
        <div className="panel-heading"><div><h2>Portfolio performance</h2><p>{period} value · {portfolio.history_is_demo ? "illustrative price history" : `market history via ${portfolio.price_source}`}</p></div><div className="segmented-control">{["1D", "1M", "1Y"].map((item) => <button key={item} className={period === item ? "selected" : ""} onClick={() => setPeriod(item)}>{item}</button>)}</div></div>
        <div className="chart-summary"><strong>{formatMoney(portfolio.total_value)}</strong><span className={selectedReturn >= 0 ? "positive" : "negative"}>{selectedReturn >= 0 ? "+" : ""}{selectedReturn}% <small>period return</small></span></div>
        {portfolio.holdings.length ? <div className="performance-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={portfolio.history_by_period[period]} margin={{ top: 10, right: 4, left: 0, bottom: 0 }}>
          <defs><linearGradient id="performanceFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#589ed6" stopOpacity={0.2} /><stop offset="95%" stopColor="#589ed6" stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid vertical={false} stroke="#e5eff7" /><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fill: "#71879a", fontSize: 13 }} interval="preserveStartEnd" minTickGap={36} tickFormatter={(value: string) => formatAxisDate(value, period)} /><YAxis tickLine={false} axisLine={false} tick={{ fill: "#71879a", fontSize: 13 }} tickFormatter={(value: number) => `$${Math.round(value / 1000)}k`} width={48} />
          <Tooltip formatter={(value) => formatPreciseMoney(Number(value))} contentStyle={{ border: "1px solid #e8ebf0", borderRadius: 9, fontSize: 14 }} />
          <Area type="monotone" dataKey="value" name="Portfolio value" stroke="#589ed6" strokeWidth={2.5} fill="url(#performanceFill)" activeDot={{ r: 4, fill: "#589ed6" }} />
        </AreaChart></ResponsiveContainer></div> : <div className="portfolio-empty">Add your holdings CSV to calculate portfolio performance.</div>}
        {portfolio.holdings.length > 0 && <ChartLegend items={[{ color: "#589ed6", label: "Portfolio value", detail: "USD" }]} />}
      </section>
      <section className="panel allocation-panel" id="asset-allocation">
        <div className="panel-heading"><div><h2>Asset allocation</h2><p>Portfolio distribution</p></div><button className="more-button" aria-label="Allocation options">···</button></div>
        <div className="allocation-chart">{portfolio.holdings.length > 0 && <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={portfolio.allocation} dataKey="value" nameKey="symbol" innerRadius={66} outerRadius={88} paddingAngle={4} stroke="none">{portfolio.allocation.map((item, index) => <Cell key={item.symbol} fill={colors[index % colors.length]} />)}</Pie><Tooltip formatter={(value) => formatPreciseMoney(Number(value))} /></PieChart></ResponsiveContainer>}<div className="donut-label"><strong>{portfolio.holdings.length}</strong><span>assets</span></div></div>
        <div className="allocation-legend">{portfolio.allocation.map((item, index) => <div key={item.symbol}><span className="legend-name"><i style={{ backgroundColor: colors[index % colors.length] }} />{item.symbol}</span><strong>{item.weight}% <small>of portfolio</small></strong></div>)}</div>
      </section>
    </div>

    <section className="panel holdings-panel" id="portfolio-holdings">
      <div className="panel-heading"><div><h2>Your holdings</h2><p>A closer look at your portfolio assets</p></div><div className="holding-actions">{portfolio.holdings_editable && <button className="button button-outline" onClick={() => { setShowHoldingForm((visible) => !visible); setHoldingError(""); }}><Plus size={16} /> Add holding</button>}<button className="text-button" onClick={() => onNavigate("Markets")}>Explore markets <span>→</span></button></div></div>
      {showHoldingForm && <form className="holding-entry-form" onSubmit={submitHolding}>
        <label>Symbol<input required maxLength={15} pattern="[A-Za-z0-9.^-]+" placeholder="AAPL" value={holdingSymbol} onChange={(event) => setHoldingSymbol(event.target.value)} /></label>
        <label>Shares<input required type="number" min="0.000001" step="any" value={holdingQuantity} onChange={(event) => setHoldingQuantity(event.target.value)} /></label>
        <label>Average cost per share<input required type="number" min="0.000001" step="any" value={holdingAverageCost} onChange={(event) => setHoldingAverageCost(event.target.value)} /></label>
        <div className="holding-form-actions"><button className="button button-primary" type="submit" disabled={holdingSaving}>{holdingSaving ? "Saving…" : "Save holding"}</button><button className="button button-outline" type="button" onClick={() => setShowHoldingForm(false)} disabled={holdingSaving}>Cancel</button></div>
        {holdingError && <p className="holding-form-error" role="alert">{holdingError}</p>}
      </form>}
      {holdingError && !showHoldingForm && <p className="holding-form-error" role="alert">{holdingError}</p>}
      <div className="table-wrap"><table><thead><tr><th>ASSET</th><th>PRICE</th><th>DAY CHANGE</th><th>SHARES</th><th>VALUE</th><th>RETURN</th><th>WEIGHT</th><th>WATCH</th><th>REMOVE</th></tr></thead><tbody>
        {portfolio.holdings.map((holding, index) => <tr key={holding.symbol}><td><div className="asset-cell"><span className={`ticker-icon ticker-${index}`}>{holding.symbol.slice(0, 1)}</span><span><strong>{holding.symbol}</strong><small>{holding.name}</small></span></div></td><td>{formatPreciseMoney(holding.price)}</td><td className={holding.change >= 0 ? "positive" : "negative"}>{holding.change >= 0 ? "+" : ""}{holding.change}%</td><td>{holding.quantity}</td><td className="strong-cell">{formatPreciseMoney(holding.value)}</td><td><span className={`return-pill ${holding.gain_loss >= 0 ? "up" : "down"}`}>{holding.gain_loss >= 0 ? "+" : ""}{(holding.gain_loss / holding.cost_basis * 100).toFixed(1)}%</span></td><td><div className="weight-cell"><span>{holding.weight}%</span><i><b style={{ width: `${holding.weight}%` }} /></i></div></td><td><button className={`watch-button ${watchlist.includes(holding.symbol) ? "watching" : ""}`} onClick={() => onToggleWatch(holding.symbol)} aria-label={`${watchlist.includes(holding.symbol) ? "Remove" : "Add"} ${holding.symbol} ${watchlist.includes(holding.symbol) ? "from" : "to"} watchlist`}>★</button></td><td>{portfolio.holdings_editable && <button className="delete-holding-button" onClick={() => void removeHolding(holding.symbol)} aria-label={`Remove ${holding.symbol} holding`} title={`Remove ${holding.symbol}`}><Trash2 size={16} /></button>}</td></tr>)}
        {!portfolio.holdings.length && <tr><td className="portfolio-empty-row" colSpan={9}>{portfolio.holdings_editable ? "No holdings loaded. Add a position above to see your portfolio here." : "No positions were found in the configured CSV file."}</td></tr>}
      </tbody></table></div>
    </section>
  </>;
}

function MetricCard({ label, value, foot, icon, positive }: { label: string; value: string; foot: ReactNode; icon: ReactNode; positive?: boolean }) {
  return <div className="metric-card"><div className="metric-top"><span>{label}</span><i>{icon}</i></div><strong className={positive === false ? "negative" : ""}>{value}</strong><div className="metric-foot">{foot}</div></div>;
}

function PageLoading() {
  return <section className="page-loading-panel" aria-live="polite" aria-busy="true">
    <div className="loading-icon"><Activity size={21} /></div>
    <div className="loading-copy"><strong>Preparing your portfolio view</strong><span>Gathering your balances, market context, and risk insights.</span></div>
    <div className="loading-skeletons"><i /><i /><i /></div>
    <div className="loader" />
  </section>;
}

function ChartLoading({ title, detail }: { title: string; detail: string }) {
  return <div className="chart-loading" role="status" aria-live="polite" aria-busy="true">
    <div className="chart-loading-icon"><BarChart3 size={19} /></div>
    <strong>{title}</strong>
    <span>{detail}</span>
    <div className="chart-skeleton"><i /><i /><i /><i /><i /><i /><i /></div>
  </div>;
}

function ChartLegend({ items }: { items: { color: string; label: string; detail: string }[] }) {
  return <div className="chart-legend" aria-label="Chart legend">{items.map((item) => <span key={item.label}><i style={{ backgroundColor: item.color }} />{item.label}<small>{item.detail}</small></span>)}</div>;
}

function formatAxisDate(value: string, period: string) {
  const date = new Date(`${value}T00:00:00`);
  const options: Intl.DateTimeFormatOptions = period === "1Y"
    ? { month: "short" }
    : period === "1M"
      ? { month: "numeric", day: "numeric" }
      : { weekday: "short" };
  return new Intl.DateTimeFormat("en-US", options).format(date);
}

function sourceLabel(source: string) {
  if (source === "alpha_vantage") return "Alpha Vantage";
  if (source === "stooq") return "Stooq";
  return "Yahoo Finance";
}

function Markets({ watchlist, onToggleWatch }: { watchlist: string[]; onToggleWatch: (symbol: string) => void }) {
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("yahoo");
  const [results, setResults] = useState<MarketSymbol[]>([]);
  const [selected, setSelected] = useState("AAPL");
  const [history, setHistory] = useState<PriceHistory | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [marketError, setMarketError] = useState("");
  const [comparisonSymbol, setComparisonSymbol] = useState("MSFT");
  const [comparison, setComparison] = useState<Awaited<ReturnType<typeof api.compare>> | null>(null);
  const [comparisonLoading, setComparisonLoading] = useState(true);
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      api.search(query, source).then((assets) => {
        if (active) setResults(assets);
      }).catch((cause: unknown) => {
        if (active) setMarketError(cause instanceof Error ? cause.message : "Search failed.");
      });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, source]);
  useEffect(() => {
    let active = true;
    setHistoryLoading(true);
    api.history(selected, source)
      .then((data) => { if (active) setHistory(data); })
      .catch((cause: unknown) => { if (active) setMarketError(cause instanceof Error ? cause.message : "Price history unavailable."); })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
  }, [selected, source]);
  useEffect(() => {
    let active = true;
    setComparisonLoading(true);
    api.compare([selected, comparisonSymbol], source)
      .then((data) => { if (active) setComparison(data); })
      .catch((cause: unknown) => { if (active) setMarketError(cause instanceof Error ? cause.message : "Asset comparison unavailable."); })
      .finally(() => { if (active) setComparisonLoading(false); });
    return () => { active = false; };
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
    <FeatureTabs label="Market explorer sections" items={[
      { title: "Search assets", target: "market-search" },
      { title: "Price history", target: "market-history" },
      { title: "Compare assets", target: "market-comparison" },
      { title: "Watchlist", target: "market-watchlist" },
    ]} />
    {marketError && <div className="error-banner" role="alert">{marketError}<button onClick={() => setMarketError("")}>Dismiss</button></div>}
    <div className="market-layout">
      <section className="panel market-main" id="market-search">
        <div className="search-row"><label className="search-box"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search stocks and ETFs…" aria-label="Search stocks and ETFs" /></label><select value={source} onChange={(event) => setSource(event.target.value)} aria-label="Market data source"><option value="yahoo">Yahoo Finance</option><option value="stooq">Stooq</option><option value="alpha_vantage">Alpha Vantage</option></select></div>
        <div className="source-key"><strong>About these prices</strong><span>Yahoo Finance uses the community yfinance library; Stooq provides historical prices; Alpha Vantage requires an API key. FRED provides macroeconomic series separately. Data may be delayed. If a price provider is unavailable, the chart switches to labeled illustrative data.</span></div>
        <div className="market-results">{results.map((asset) => <button key={asset.symbol} className={`market-result ${asset.symbol === selected ? "chosen" : ""}`} onClick={() => setSelected(asset.symbol)}><span className="ticker-icon">{asset.symbol.slice(0, 1)}</span><span className="market-name"><strong>{asset.symbol}</strong><small>{asset.name}{asset.is_demo ? " · sample quote" : ` · ${asset.source}`}</small></span><span className="market-price">{asset.price !== null && asset.price > 0 ? formatPreciseMoney(asset.price) : "—"}<small className={asset.price !== null && asset.price > 0 ? (asset.change_pct >= 0 ? "positive" : "negative") : "muted"}>{asset.price !== null && asset.price > 0 ? `${asset.change_pct >= 0 ? "+" : ""}${asset.change_pct}%` : "Quote unavailable"}</small></span></button>)}</div>
      </section>
      <section className="panel market-chart-panel">
        <div className="panel-heading"><div><div className="eyebrow">PRICE HISTORY</div><h2>{selected} <span className="asset-type">{selectedAsset?.type ?? "Asset"}</span></h2><p>{selectedAsset?.name ?? "Selected symbol"}</p></div><button className={`button ${watchlist.includes(selected) ? "button-saved" : "button-outline"}`} onClick={() => onToggleWatch(selected)}>{watchlist.includes(selected) ? "★ Saved" : <><Plus size={15} /> Watchlist</>}</button></div>
        {history?.is_demo && <div className="chart-data-note">Sample prices are illustrative, not live market quotes{history.source_error ? " (the selected provider wasn't available)." : "."}</div>}
        {history?.source && !history.is_demo && <div className="chart-source-note">Source: {history.source}. Historical prices can be delayed; check the provider for current quotes.</div>}
        <div className="market-chart" id="market-history">{historyLoading ? <ChartLoading title="Loading price history" detail={`Fetching ${selected} history from ${sourceLabel(source)}…`} /> : history ? <ResponsiveContainer width="100%" height="100%"><RechartsLineChart data={history.prices} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}><CartesianGrid vertical={false} stroke="#e5eff7" /><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fill: "#71879a", fontSize: 13 }} minTickGap={45} /><YAxis domain={["auto", "auto"]} tickLine={false} axisLine={false} tick={{ fill: "#71879a", fontSize: 13 }} width={54} /><Tooltip formatter={(value) => formatPreciseMoney(Number(value))} /><Line type="monotone" dataKey="close" name="Closing price" stroke="#4d9bd8" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} /></RechartsLineChart></ResponsiveContainer> : <ChartLoading title="Price history unavailable" detail="Try another data source or symbol." />}</div>
        <ChartLegend items={[{ color: "#4d9bd8", label: "Closing price", detail: "USD / share" }]} />
        {comparison?.assets.some((asset) => asset.is_demo) && <div className="chart-data-note">One or both comparison series use illustrative data because a price provider was unavailable.</div>}
        <div className="comparison-block" id="market-comparison"><div className="panel-heading"><div><h2>Compare performance</h2><p>Indexed performance: 100 is each asset's starting price.</p></div><select value={comparisonSymbol} onChange={(event) => setComparisonSymbol(event.target.value)} aria-label="Compare with asset">{results.filter((item) => item.symbol !== selected).map((item) => <option key={item.symbol} value={item.symbol}>{item.symbol}</option>)}</select></div>
          <div className="comparison-chart">{comparisonLoading ? <ChartLoading title="Preparing comparison" detail="Aligning both assets to the same starting point…" /> : <ResponsiveContainer width="100%" height="100%"><RechartsLineChart data={mergeComparison(comparison?.assets ?? [])}><CartesianGrid vertical={false} stroke="#e5eff7" /><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fill: "#71879a", fontSize: 13 }} minTickGap={45} /><YAxis domain={["auto", "auto"]} tickLine={false} axisLine={false} tick={{ fill: "#71879a", fontSize: 13 }} width={46} /><Tooltip formatter={(value) => [`${Number(value).toFixed(1)}`, "Indexed value"]} /><Line type="monotone" dataKey={selected} name={selected} stroke="#4d9bd8" strokeWidth={2.5} dot={false} /><Line type="monotone" dataKey={comparisonSymbol} name={comparisonSymbol} stroke="#26a89a" strokeWidth={2.5} dot={false} /></RechartsLineChart></ResponsiveContainer>}</div>
          <ChartLegend items={[{ color: "#4d9bd8", label: selected, detail: "start = 100" }, { color: "#26a89a", label: comparisonSymbol, detail: "start = 100" }]} />
        </div>
        <div className="watchlist-block" id="market-watchlist"><div className="panel-heading"><div><h2>Watchlist</h2><p>Your saved symbols</p></div></div><div className="watchlist-chips">{watchlist.length ? watchlist.map((symbol) => <button key={symbol} onClick={() => setSelected(symbol)}>{symbol}<span onClick={(event) => { event.stopPropagation(); onToggleWatch(symbol); }}>×</span></button>) : <span className="muted">Save an asset to keep it close.</span>}</div></div>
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
    <FeatureTabs label="Financial analytics sections" items={[
      { title: "Risk metrics", target: "risk-metrics" },
      { title: "Asset correlation", target: "asset-correlation" },
    ]} />
    <div className="demo-notice"><span className="notice-dot" /> Metrics and correlations use illustrative sample returns—not your account history. <span>{analytics.observation_count} sample observations</span></div>
    <section className="analytics-metrics" id="risk-metrics">{metrics.map((metric, index) => <div className="metric-card analytics-card" key={metric.label}><div className="metric-top"><span>{metric.label}</span><i>{index === 2 ? <ShieldCheck size={17} /> : <BarChart3 size={17} />}</i></div><strong>{metric.value}</strong><div className="metric-foot">{metric.caption}</div></div>)}</section>
    <section className="panel correlation-panel" id="asset-correlation"><div className="panel-heading"><div><h2>Asset correlation</h2><p>Correlation ranges from −1 (inverse) to +1 (move together).</p></div><span className="source-badge">SAMPLE</span></div><div className="correlation-table"><div className="correlation-row correlation-head"><span>ASSET PAIR</span><span>RELATIONSHIP</span><span>COEFFICIENT</span></div>{analytics.correlations.map((item) => <div className="correlation-row" key={`${item.asset_a}-${item.asset_b}`}><span><b>{item.asset_a}</b><span className="pair-link">↔</span><b>{item.asset_b}</b></span><span className="correlation-bar"><i><b style={{ width: `${Math.abs(item.correlation) * 100}%` }} /></i>{item.correlation > 0.7 ? "Strong positive" : "Moderate positive"}</span><strong>{item.correlation.toFixed(2)}</strong></div>)}</div></section>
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
  const [simulationLoading, setSimulationLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setSimulationLoading(true);
    api.simulate({ initial, monthly_contribution: monthly, annual_return: annualReturn, years })
      .then((data) => { if (active) setResult(data); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Simulation failed."); })
      .finally(() => { if (active) setSimulationLoading(false); });
    return () => { active = false; };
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
    <FeatureTabs label="Investment simulator sections" items={[
      { title: "Growth projection", target: "growth-projection" },
      { title: "Historical backtest", target: "historical-backtest" },
    ]} />
    <div className="simulator-layout"><section className="panel simulator-controls" id="scenario-inputs"><div className="panel-heading"><div><h2>Scenario inputs</h2><p>Adjust the assumptions for your projection.</p></div></div>
      <label className="field-label">Initial investment <span>{formatPreciseMoney(initial)}</span><input type="range" min="0" max="100000" step="1000" value={initial} onChange={(event) => setInitial(Number(event.target.value))} /><div className="range-limits"><small>$0</small><small>$100,000</small></div></label>
      <label className="field-label">Monthly contribution <span>{formatPreciseMoney(monthly)}</span><input type="range" min="0" max="5000" step="50" value={monthly} onChange={(event) => setMonthly(Number(event.target.value))} /><div className="range-limits"><small>$0</small><small>$5,000</small></div></label>
      <label className="field-label">Estimated annual return <span>{annualReturn}%</span><input type="range" min="-5" max="15" step="0.5" value={annualReturn} onChange={(event) => setAnnualReturn(Number(event.target.value))} /><div className="range-limits"><small>-5%</small><small>15%</small></div></label>
      <label className="field-label">Investment horizon <span>{years} years</span><input type="range" min="1" max="40" step="1" value={years} onChange={(event) => setYears(Number(event.target.value))} /><div className="range-limits"><small>1 year</small><small>40 years</small></div></label>
      {error && <p className="error-text">{error}</p>}
      <p className="simulator-disclaimer">Illustrative projection only. Returns are not guaranteed and actual outcomes will vary.</p>
    </section>
      <section className="panel simulator-result" id="growth-projection"><div className="panel-heading"><div><h2>Projected outcome</h2><p>Monthly compounding · contributions at month end</p></div><span className="source-badge">WHAT-IF</span></div>
        <div className="projection-value"><span>Estimated value in {years} years</span><strong>{result ? formatMoney(result.ending_value) : "—"}</strong><small className="positive">+{result ? formatMoney(result.estimated_growth) : "—"} estimated growth</small></div>
        <div className="projection-chart">{simulationLoading ? <ChartLoading title="Calculating your scenario" detail="Compounding your monthly contributions…" /> : result ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={result.series}><defs><linearGradient id="growthFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#589ed6" stopOpacity={0.2} /><stop offset="100%" stopColor="#589ed6" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#e5eff7" /><XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: "#71879a", fontSize: 13 }} tickFormatter={(month: number) => month ? `${month / 12}y` : "Now"} /><YAxis tickLine={false} axisLine={false} tick={{ fill: "#71879a", fontSize: 13 }} tickFormatter={(value: number) => `$${Math.round(value / 1000)}k`} width={50} /><Tooltip formatter={(value) => formatPreciseMoney(Number(value))} /><Area type="monotone" dataKey="value" name="Projected value" stroke="#589ed6" strokeWidth={2.5} fill="url(#growthFill)" /><Line type="monotone" dataKey="contributions" name="Total contributions" stroke="#91a8ba" strokeDasharray="4 4" dot={false} /></AreaChart></ResponsiveContainer> : <ChartLoading title="Scenario unavailable" detail="Change an input and we'll try again." />}</div>
        <ChartLegend items={[{ color: "#589ed6", label: "Projected value", detail: "estimated balance" }, { color: "#91a8ba", label: "Contributions", detail: "amount invested" }]} />
        <div className="projection-stats"><div><span>Projected value</span><strong>{result ? formatMoney(result.ending_value) : "—"}</strong></div><div><span>Total contributions</span><strong>{formatMoney(invested)}</strong></div></div>
      </section></div>
    <section className="panel backtest-panel" id="historical-backtest"><div className="panel-heading"><div><h2>Historical backtest</h2><p>Simulate investing in a historical price series with recurring contributions.</p></div><span className="source-badge">{backtestResult?.is_demo ? "ILLUSTRATIVE" : "HISTORICAL"}</span></div>
      <div className="backtest-controls"><label>Asset<select value={backtestSymbol} onChange={(event) => setBacktestSymbol(event.target.value)}><option>AAPL</option><option>MSFT</option><option>NVDA</option><option>VOO</option><option>QQQ</option></select></label><label>History<select value={backtestMonths} onChange={(event) => setBacktestMonths(Number(event.target.value))}><option value={6}>6 months</option><option value={12}>1 year</option><option value={24}>2 years</option><option value={60}>5 years</option></select></label><label>Data source<select value={backtestSource} onChange={(event) => setBacktestSource(event.target.value)}><option value="yahoo">Yahoo Finance</option><option value="stooq">Stooq</option><option value="alpha_vantage">Alpha Vantage</option></select></label><button className="button button-primary backtest-button" onClick={runBacktest} disabled={backtestLoading}>{backtestLoading ? "Running…" : "Run backtest"}</button></div>
      {backtestError && <p className="error-text">{backtestError}</p>}
      {backtestResult?.is_demo && <div className="chart-data-note">Backtest uses illustrative prices, not a live historical feed{backtestResult.source_error ? " (the selected provider wasn't available)." : "."}</div>}
      {backtestResult && !backtestResult.is_demo && <div className="chart-source-note">Historical price source: {backtestResult.source}. Past performance does not predict future returns.</div>}
      <div className="backtest-summary"><span>Ending value <b>{backtestResult ? formatPreciseMoney(backtestResult.ending_value) : "—"}</b></span><span>Invested <b>{backtestResult ? formatPreciseMoney(backtestResult.total_contributions) : "—"}</b></span><span>Return <b className={(backtestResult?.gain_loss ?? 0) >= 0 ? "positive" : "negative"}>{backtestResult ? `${backtestResult.return_pct >= 0 ? "+" : ""}${backtestResult.return_pct}%` : "—"}</b></span></div>
      <div className="projection-chart">{backtestLoading ? <ChartLoading title="Running historical backtest" detail={`Loading ${sourceLabel(backtestSource)} prices for ${backtestSymbol}…`} /> : backtestResult ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={backtestResult.series}><defs><linearGradient id="backtestFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#589ed6" stopOpacity={0.18} /><stop offset="100%" stopColor="#589ed6" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#e5eff7" /><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fill: "#71879a", fontSize: 13 }} minTickGap={45} /><YAxis tickLine={false} axisLine={false} tick={{ fill: "#71879a", fontSize: 13 }} tickFormatter={(value: number) => `$${Math.round(value / 1000)}k`} width={50} /><Tooltip formatter={(value) => formatPreciseMoney(Number(value))} /><Area type="monotone" dataKey="value" name="Portfolio value" stroke="#589ed6" strokeWidth={2.2} fill="url(#backtestFill)" /><Line type="monotone" dataKey="invested" name="Total invested" stroke="#91a8ba" strokeDasharray="4 4" dot={false} /></AreaChart></ResponsiveContainer> : <ChartLoading title="Ready when you are" detail="Choose a symbol and run the backtest to see how it performed." />}</div>
      <ChartLegend items={[{ color: "#589ed6", label: "Portfolio value", detail: "historical estimate" }, { color: "#91a8ba", label: "Total invested", detail: "contributions to date" }]} />
    </section>
  </>;
}

function Reports({ portfolio }: { portfolio: Portfolio }) {
  return <>
    <PageTitle eyebrow="YOUR DOCUMENTS" title="Reports" description="Download a snapshot of your portfolio and performance." />
    <FeatureTabs label="Report options" items={[
      { title: "Portfolio snapshot", target: "portfolio-report" },
      { title: "CSV export", target: "csv-export" },
      { title: "PDF report", target: "pdf-export" },
    ]} />
    {portfolio.holdings_are_demo && <div className="demo-notice"><span className="notice-dot" /> Reports use example holdings <span>Prices are sourced from {portfolio.price_source}; share quantities and cost basis remain samples.</span></div>}
    <section className="report-grid">
      <article className="panel report-card" id="portfolio-report"><div className="report-icon purple"><FileChartColumnIncreasing size={22} /></div><div><span className="eyebrow">PORTFOLIO PERFORMANCE</span><h2>Portfolio snapshot</h2><p>Holdings, cost basis, allocation, and unrealized return.</p></div><div className="report-actions"><a className="button button-outline" id="csv-export" href="/api/reports/portfolio.csv" download><Download size={15} /> CSV</a><a className="button button-primary" id="pdf-export" href="/api/reports/portfolio.pdf" download><Download size={15} /> PDF report</a></div><small className="report-updated">Includes {portfolio.holdings.length} assets · Generated on demand</small></article>
      <article className="panel report-info"><span className="info-icon"><Sparkles size={17} /></span><h2>Explore more insights</h2><p>Compare assets in Market Explorer and run historical contribution backtests in Simulator. Custom report date ranges are planned for a future release.</p><button className="text-button" onClick={() => window.print()}>Print this page <span>→</span></button></article>
    </section>
  </>;
}
