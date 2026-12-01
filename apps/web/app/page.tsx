import { Activity, ArrowUpRight, BarChart3, ChevronDown, CircleHelp, Layers3, Plus, Settings2, Sparkles, Upload, Users } from "lucide-react";

const navigation = [
  { label: "Overview", icon: BarChart3, active: true },
  { label: "Datasets", icon: Layers3, active: false },
  { label: "Insights", icon: Sparkles, active: false },
];

export default function Home() {
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Activity size={17} strokeWidth={2.4} /></div><span>pulselab</span></div>
        <button className="workspace-switch"><span className="workspace-avatar">N</span><span className="workspace-copy"><b>Northstar Studio</b><small>Free workspace</small></span><ChevronDown size={15} /></button>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="nav-list" aria-label="Main navigation">
          {navigation.map(({ label, icon: Icon, active }) => <a className={`nav-item${active ? " active" : ""}`} href="#" key={label}><Icon size={17} />{label}{label === "Insights" && <span className="nav-count">0</span>}</a>)}
        </nav>
        <div className="sidebar-bottom"><a className="nav-item" href="#"><Users size={17} />Team</a><a className="nav-item" href="#"><Settings2 size={17} />Settings</a><a className="nav-item" href="#"><CircleHelp size={17} />Help center</a><div className="profile"><div className="profile-avatar">PL</div><div className="profile-copy"><b>Your account</b><small>Personal workspace</small></div><MoreDots /></div></div>
      </aside>

      <main className="main-content">
        <header className="topbar"><div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><b>Overview</b></div><div className="topbar-right"><span className="status-dot" />All systems operational<button className="avatar-small">IS</button></div></header>
        <section className="page-wrap">
          <div className="page-heading"><div><p className="eyebrow">WORKSPACE OVERVIEW</p><h1>Your customer signal, in focus.</h1><p className="subheading">Bring feedback together and find the patterns that matter.</p></div><button className="button button-primary"><Plus size={16} />New dataset</button></div>

          <div className="metric-grid">
            <Metric title="Feedback analyzed" value="0" note="Upload your first dataset" icon={<Layers3 size={17} />} />
            <Metric title="Key insights" value="0" note="Insights will appear here" icon={<Sparkles size={17} />} />
            <Metric title="Issues to review" value="0" note="Nothing needs your attention" icon={<Activity size={17} />} />
          </div>

          <section className="panel welcome-panel"><div className="welcome-content"><div className="welcome-icon"><Sparkles size={19} /></div><div><p className="eyebrow">YOUR CUSTOMER SIGNAL, IN FOCUS</p><h2>Make sense of every customer voice.</h2><p className="welcome-copy">Bring customer feedback together and uncover the patterns that help your team build better products.</p><button className="button button-primary"><Upload size={16} />Upload feedback</button></div></div><div className="welcome-art" aria-hidden="true"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-center"><Activity size={29}/></div><div className="art-node node-one">Customer voice</div><div className="art-node node-two">Product signal</div><div className="art-node node-three">Clear direction</div></div></section>

          <div className="section-heading"><div><h2>Recent datasets</h2><p>Your uploaded feedback collections</p></div><button className="text-button">View all <ArrowUpRight size={14}/></button></div>
          <section className="panel empty-state"><div className="empty-icon"><Layers3 size={20}/></div><h3>No datasets yet</h3><p>Upload a CSV of customer reviews to start finding meaningful patterns.</p><button className="button button-secondary"><Upload size={15}/>Upload your first dataset</button><span className="file-hint">CSV files up to 50 MB</span></section>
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
