import Link from "next/link";
import {
  Activity,
  BarChart3,
  CircleHelp,
  Database,
  HeartPulse,
  Settings2,
  Sparkles,
  Users,
} from "lucide-react";

type AppShellProps = {
  active: "overview" | "datasets" | "insights";
  pageLabel: string;
  apiStatus?: "checking" | "connected" | "unavailable";
  pageClassName?: string;
  children: React.ReactNode;
};

export function AppShell({
  active,
  pageLabel,
  apiStatus = "connected",
  pageClassName = "",
  children,
}: AppShellProps) {
  const statusLabel = {
    checking: "Checking connection",
    connected: "Care workspace connected",
    unavailable: "API unavailable",
  }[apiStatus];

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link className="brand" href="/" aria-label="PulseLab care overview">
          <span className="brand-mark"><HeartPulse size={17} strokeWidth={2.2} /></span>
          <span>pulselab</span>
        </Link>
        <button className="workspace-switch" type="button">
          <span className="workspace-avatar">C</span>
          <span className="workspace-copy"><b>Care team</b><small>Local workspace</small></span>
          <Activity size={15} />
        </button>
        <div className="nav-caption">CARE WORKSPACE</div>
        <nav className="nav-list" aria-label="Main navigation">
          <Link className={`nav-item${active === "overview" ? " active" : ""}`} href="/">
            <BarChart3 size={17} />Overview
          </Link>
          <Link className={`nav-item${active === "datasets" ? " active" : ""}`} href="/datasets">
            <Database size={17} />Patient feedback
          </Link>
          <Link className={`nav-item${active === "insights" ? " active" : ""}`} href="/insights">
            <Sparkles size={17} />Insights review
          </Link>
        </nav>
        <div className="sidebar-bottom">
          <a className="nav-item" href="#team"><Users size={17} />Care team</a>
          <a className="nav-item" href="#settings"><Settings2 size={17} />Settings</a>
          <a className="nav-item" href="#help"><CircleHelp size={17} />Help center</a>
          <div className="profile">
            <div className="profile-avatar">CT</div>
            <div className="profile-copy"><b>Care team</b><small>Patient experience</small></div>
            <span className="more-dots" aria-label="More options">···</span>
          </div>
        </div>
      </aside>
      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumbs"><span>Care workspace</span><span className="crumb-slash">/</span><b>{pageLabel}</b></div>
          <div className="topbar-right">
            <span className={`status-dot${apiStatus === "unavailable" ? " status-dot-error" : ""}`} />
            <span>{statusLabel}</span>
            <span className="avatar-small" aria-label="Care team account">CT</span>
          </div>
        </header>
        <section className={`page-wrap ${pageClassName}`.trim()}>{children}</section>
      </main>
    </div>
  );
}
