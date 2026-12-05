"use client";

import Link from "next/link";
import { Activity, ArrowUpRight, BarChart3, ChevronDown, CircleHelp, Layers3, Plus, Settings2, Sparkles, Upload, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
type Dataset = { id: string; name: string; filename: string; count: number };

const navigation = [
  { label: "Overview", icon: BarChart3, active: true },
  { label: "Datasets", icon: Layers3, active: false },
  { label: "Insights", icon: Sparkles, active: false },
];

export default function Home() {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDatasets = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${api}/datasets`);
      if (!response.ok) throw new Error("Could not load saved datasets.");
      setDatasets(await response.json());
    } catch (cause) {
      setError(cause instanceof TypeError
        ? "Could not reach the PulseLab API. Check that it is running and try again."
        : cause instanceof Error ? cause.message : "Could not load saved datasets.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadDatasets(); }, [loadDatasets]);
  const feedbackCount = datasets.reduce((total, dataset) => total + dataset.count, 0);

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Activity size={17} strokeWidth={2.4} /></div><span>pulselab</span></div>
        <button className="workspace-switch"><span className="workspace-avatar">N</span><span className="workspace-copy"><b>Northstar Studio</b><small>Free workspace</small></span><ChevronDown size={15} /></button>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="nav-list" aria-label="Main navigation">
          {navigation.map(({ label, icon: Icon, active }) => <Link className={`nav-item${active ? " active" : ""}`} href={label === "Datasets" || label === "Insights" ? "/datasets" : "#"} key={label}><Icon size={17} />{label}</Link>)}
        </nav>
        <div className="sidebar-bottom"><a className="nav-item" href="#"><Users size={17} />Team</a><a className="nav-item" href="#"><Settings2 size={17} />Settings</a><a className="nav-item" href="#"><CircleHelp size={17} />Help center</a><div className="profile"><div className="profile-avatar">PL</div><div className="profile-copy"><b>Your account</b><small>Personal workspace</small></div><MoreDots /></div></div>
      </aside>

      <main className="main-content">
        <header className="topbar"><div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><b>Overview</b></div><div className="topbar-right"><span className={`status-dot${error ? " status-dot-error" : ""}`} />{loading ? "Checking API…" : error ? "API unavailable" : "API connected"}<button className="avatar-small">IS</button></div></header>
        <section className="page-wrap">
          <div className="page-heading"><div><p className="eyebrow">WORKSPACE OVERVIEW</p><h1>Your customer signal, in focus.</h1><p className="subheading">Bring feedback together and find the patterns that matter.</p></div><Link className="button button-primary" href="/datasets"><Plus size={16} />New dataset</Link></div>

          <div className="metric-grid overview-metrics">
            <Metric title="Feedback rows" value={loading ? "—" : feedbackCount.toLocaleString()} note="Across your saved datasets" icon={<Layers3 size={17} />} />
            <Metric title="Saved datasets" value={loading ? "—" : datasets.length.toLocaleString()} note="Feedback collections in this workspace" icon={<Sparkles size={17} />} />
          </div>

          <section className="panel welcome-panel"><div className="welcome-content"><div className="welcome-icon"><Sparkles size={19} /></div><div><p className="eyebrow">YOUR CUSTOMER SIGNAL, IN FOCUS</p><h2>Make sense of every customer voice.</h2><p className="welcome-copy">Bring customer feedback together and uncover the patterns that help your team build better products.</p><Link className="button button-primary" href="/datasets"><Upload size={16} />Upload feedback</Link></div></div><div className="welcome-art" aria-hidden="true"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-center"><Activity size={29}/></div><div className="art-node node-one">Customer voice</div><div className="art-node node-two">Product signal</div><div className="art-node node-three">Clear direction</div></div></section>

          <div className="section-heading"><div><h2>Datasets</h2><p>Manage your uploaded feedback collections</p></div><Link className="text-button" href="/datasets">View all <ArrowUpRight size={14}/></Link></div>
          <section className="panel overview-datasets" aria-live="polite">
            {loading && <p role="status">Loading saved datasets…</p>}
            {!loading && error && <div className="overview-load-error"><p role="alert">{error}</p><button className="button button-secondary" onClick={() => void loadDatasets()}>Retry</button></div>}
            {!loading && !error && datasets.length === 0 && <div className="empty-state"><div className="empty-icon"><Layers3 size={18}/></div><h3>Your datasets will appear here</h3><p>Import a CSV to review customer feedback and find shared themes.</p><Link className="button button-primary" href="/datasets"><Upload size={15}/>Upload feedback</Link></div>}
            {!loading && !error && datasets.length > 0 && <ul className="overview-dataset-list">{datasets.slice(0, 5).map((dataset) => <li key={dataset.id}><div><Link className="overview-dataset-link" href="/datasets">{dataset.name}</Link><span>{dataset.filename}</span></div><span>{dataset.count.toLocaleString()} rows</span></li>)}</ul>}
          </section>
          <footer className="page-footer"><span>PulseLab <span className="footer-dot">·</span> Consumer intelligence</span><span>Built for teams who listen.</span></footer>
        </section>
      </main>
    </div>
  );
}

function Metric({ title, value, note, icon }: { title: string; value: string; note: string; icon: React.ReactNode }) {
  return <article className="panel metric-card"><div className="metric-top"><span>{title}</span><span className="metric-icon">{icon}</span></div><div className="metric-value">{value}</div><div className="metric-note">{note}</div></article>;
}

function MoreDots() { return <span className="more-dots" aria-label="More options">···</span>; }
