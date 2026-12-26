import { useEffect, useMemo, useState } from "react";
import {
  Search, Gamepad2, Monitor, TicketPercent, TrendingDown, Menu,
  RefreshCw, ShieldCheck, Bell, ArrowUpRight, SlidersHorizontal
} from "lucide-react";
import { getActiveDeals, getVerifiedCoupons } from "./lib/deals";
import { isSupabaseConfigured } from "./lib/supabase";
import DealCard from "./components/DealCard";
import type { Coupon, Deal } from "./types";

type Filter = "ALL" | "PC" | "XBOX";
type Sort = "recent" | "discount" | "price";

const filterFromHash = (): Filter | null =>
  ({ "#pc": "PC", "#xbox": "XBOX", "#deals": "ALL" } as const)[window.location.hash as "#pc"] ?? null;

export default function App() {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>(() => filterFromHash() ?? "ALL");
  const [sort, setSort] = useState<Sort>("recent");
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  async function loadDeals() {
    if (!isSupabaseConfigured) {
      setError("Connect Supabase to load live deals. No sample or fabricated offers are displayed.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      setDeals(await getActiveDeals());
    } catch (err) {
      setError((err as { message?: string })?.message || "Unable to load deals.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDeals();
    // A coupon failure must not hide the deal feed.
    getVerifiedCoupons().then(setCoupons).catch(() => setCoupons([]));
  }, []);

  useEffect(() => {
    // #pc and #xbox are filters, not page sections, so apply them and scroll to the deal grid.
    function applyHash() {
      const next = filterFromHash();
      if (!next) return;
      setFilter(next);
      if (window.location.hash !== "#deals") document.getElementById("deals")?.scrollIntoView();
    }
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, []);

  function chooseFilter(next: Filter) {
    setFilter(next);
    history.replaceState(null, "", next === "ALL" ? "#deals" : `#${next.toLowerCase()}`);
  }

  const filteredDeals = useMemo(() => deals.filter((deal) => {
    const matchesPlatform = filter === "ALL" || deal.platform === filter;
    const matchesQuery = `${deal.title} ${deal.store_name}`.toLowerCase().includes(query.toLowerCase());
    return matchesPlatform && matchesQuery;
  }).sort((a, b) => {
    if (sort === "discount") return (b.discount_percent ?? 0) - (a.discount_percent ?? 0);
    if (sort === "price") return a.sale_price - b.sale_price;
    return 0; // Already ordered by last check in the query.
  }), [deals, filter, query, sort]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark"><Gamepad2 /></span><span>GAME<span className="brand-accent">DEALS</span></span></a>
        <button className="mobile-menu" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Toggle navigation" aria-expanded={mobileOpen}><Menu /></button>
        <nav className={mobileOpen ? "nav-links open" : "nav-links"} onClick={() => setMobileOpen(false)}>
          <a className={filter === "ALL" ? "active" : ""} href="#deals">Discover</a>
          <a className={filter === "PC" ? "active" : ""} href="#pc">PC Deals</a>
          <a className={filter === "XBOX" ? "active" : ""} href="#xbox">Xbox Deals</a>
          <a href="#coupons">Coupons</a>
          <a href="#how-it-works">How it works</a>
        </nav>
        <a className="header-cta" href="#deals">Explore deals <ArrowUpRight size={16} /></a>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow"><span className="pulse" /> INDEPENDENT GAMING DEAL TRACKER</div>
            <h1>Great games.<br /><span>Better prices.</span></h1>
            <p>Find real PC and Xbox discounts from gaming stores. Check the discount, go straight to the store, and keep more money for your next game.</p>
            <div className="hero-actions">
              <a className="primary-button" href="#deals">Browse live deals <ArrowUpRight size={17} /></a>
              <a className="secondary-button" href="#how-it-works">How it works</a>
            </div>
            <div className="trust-row"><span><ShieldCheck size={15} /> Source-attributed offers</span><span><RefreshCw size={15} /> Check times shown</span></div>
          </div>
          <div className="hero-art" aria-label="Gaming controller illustration">
            <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
            <div className="art-glow" /><Gamepad2 className="hero-controller" strokeWidth={1.1} />
            <div className="floating-tag tag-top"><TrendingDown size={16} /> Price drops</div>
            <div className="floating-tag tag-bottom"><TicketPercent size={16} /> Coupon watch</div>
          </div>
        </section>

        <section className="feature-strip">
          <div><Monitor /><span><b>PC storefronts</b><small>Steam and supported retailers</small></span></div>
          <div><Gamepad2 /><span><b>Xbox offers</b><small>Console and PC where supported</small></span></div>
          <div><TicketPercent /><span><b>Coupon tracking</b><small>Clear verification status</small></span></div>
          <div><Bell /><span><b>Price alerts</b><small>Coming later</small></span></div>
        </section>

        <section className="deals-section" id="deals">
          <div className="section-heading">
            <div><div className="eyebrow">THE LATEST FINDS</div><h2>Current game deals</h2><p>Offers are loaded from connected data sources, not demo listings.</p></div>
            <button className="refresh-button" onClick={() => void loadDeals()} disabled={loading}><RefreshCw size={15} className={loading ? "spin" : ""} /> Refresh</button>
          </div>
          <div className="deal-toolbar">
            <div className="search-box"><Search size={17} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search games or stores..." aria-label="Search games or stores" /></div>
            <div className="filters" aria-label="Platform filters">
              {(["ALL", "PC", "XBOX"] as Filter[]).map((item) =>
                <button key={item} className={filter === item ? "filter active" : "filter"} aria-pressed={filter === item} onClick={() => chooseFilter(item)}>{item === "ALL" ? "All deals" : item}</button>
              )}
              <select className="sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort deals">
                <option value="recent">Recently checked</option>
                <option value="discount">Biggest discount</option>
                <option value="price">Lowest price</option>
              </select>
            </div>
          </div>

          {!isSupabaseConfigured && <div className="notice"><ShieldCheck size={19} /><div><b>Live data connection required</b><p>{error}</p></div></div>}
          {isSupabaseConfigured && error && <div className="notice error"><ShieldCheck size={19} /><div><b>Deal feed unavailable</b><p>{error}</p></div></div>}
          {loading && <div className="loading-state"><RefreshCw className="spin" /> Loading current offers…</div>}
          {!loading && !error && filteredDeals.length === 0 &&
            <div className="empty-state"><SlidersHorizontal size={26} /><h3>No current offers found</h3><p>{filter === "XBOX" && !deals.some((d) => d.platform === "XBOX")
              ? "Xbox deals are not available yet: no authorized Xbox data source is connected."
              : deals.length > 0 ? "Nothing matches your search. Try another game, store or platform."
              : "No active deals yet. Check back after the next store sync."}</p></div>}
          {!loading && filteredDeals.length > 0 &&
            <div className="deal-grid">{filteredDeals.map((deal) => <DealCard key={deal.id} deal={deal} />)}</div>}
          <div className="feed-footnote">Prices and availability can change at the retailer. Always confirm the final price at checkout.</div>
        </section>

        <section className="info-section" id="how-it-works">
          <div className="eyebrow">BUILT FOR GAMERS</div><h2>Less searching. More playing.</h2>
          <div className="info-grid">
            <div><span className="step">01</span><Search /><h3>Discover</h3><p>Browse offers collected from connected gaming storefronts and authorized deal feeds.</p></div>
            <div><span className="step">02</span><ShieldCheck /><h3>Check</h3><p>See when prices were last checked and whether a coupon has actually been verified.</p></div>
            <div><span className="step">03</span><ArrowUpRight /><h3>Buy</h3><p>Open the deal on the retailer's own store page and confirm the price before you pay.</p></div>
          </div>
        </section>
        <section className="coupon-banner" id="coupons">
          <div><div className="eyebrow">COUPON WATCH</div><h2>Real codes. Clear status.</h2><p>Coupon listings will only be shown when supplied by an approved source or verified by an administrator.</p>
            {coupons.length > 0
              ? <ul className="coupon-list">{coupons.map((c) =>
                  <li key={c.id}><code>{c.code}</code><span>{[c.store?.name, c.description, c.expires_at && `Ends ${new Date(c.expires_at).toLocaleDateString("en-US")}`].filter(Boolean).join(" · ")}</span></li>)}</ul>
              : <p>No verified codes right now.</p>}
          </div>
          <TicketPercent size={68} strokeWidth={1.2} />
        </section>
      </main>
      <footer><a className="brand" href="#"><span className="brand-mark"><Gamepad2 /></span><span>GAME<span className="brand-accent">DEALS</span></span></a><span>Independent gaming deal discovery.</span><span>Prices and offers are provided by third-party sources.</span></footer>
    </div>
  );
}
