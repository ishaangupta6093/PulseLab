"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Database,
  FileText,
  HeartPulse,
  Sparkles,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "../components/app-shell";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
const reviewStatuses = ["needs_review", "confirmed", "dismissed"] as const;
type ReviewStatus = (typeof reviewStatuses)[number];
type Dataset = { id: string; name: string; filename: string; count: number };
type Theme = {
  id: string;
  label: string;
  count: number;
  insight: { id: string; status: ReviewStatus } | null;
};
type Analysis = { themes: Theme[] };

const statusLabels: Record<ReviewStatus, string> = {
  needs_review: "Needs review",
  confirmed: "Confirmed",
  dismissed: "Dismissed",
};

export default function Home() {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [analyses, setAnalyses] = useState<Analysis[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${api}/datasets`);
      if (!response.ok) throw new Error("Could not load patient feedback collections.");
      const savedDatasets: Dataset[] = await response.json();
      setDatasets(savedDatasets);

      const savedAnalyses = await Promise.all(savedDatasets.map(async (dataset) => {
        const analysisResponse = await fetch(`${api}/datasets/${dataset.id}/themes?method=keywords`);
        if (!analysisResponse.ok) throw new Error("Could not load saved theme summaries.");
        return analysisResponse.json() as Promise<Analysis | null>;
      }));
      setAnalyses(savedAnalyses.filter((analysis): analysis is Analysis => analysis !== null));
    } catch (cause) {
      setError(cause instanceof TypeError
        ? "Could not reach the PulseLab API. Check that it is running and try again."
        : cause instanceof Error ? cause.message : "Could not load the care overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadOverview(); }, [loadOverview]);

  const feedbackCount = datasets.reduce((total, dataset) => total + dataset.count, 0);
  const insightCounts = useMemo(() => analyses.flatMap((analysis) => analysis.themes)
    .reduce<Record<ReviewStatus, number>>((counts, theme) => {
      if (theme.insight) counts[theme.insight.status] += 1;
      return counts;
    }, { needs_review: 0, confirmed: 0, dismissed: 0 }), [analyses]);
  const topThemes = useMemo(() => {
    const totals = new Map<string, number>();
    analyses.flatMap((analysis) => analysis.themes).forEach((theme) => {
      totals.set(theme.label, (totals.get(theme.label) ?? 0) + theme.count);
    });
    return [...totals].map(([label, count]) => ({ label, count }))
      .sort((first, second) => second.count - first.count || first.label.localeCompare(second.label))
      .slice(0, 5);
  }, [analyses]);
  const maxThemeCount = topThemes[0]?.count ?? 1;
  const totalInsights = reviewStatuses.reduce((total, status) => total + insightCounts[status], 0);

  return (
    <AppShell active="overview" pageLabel="Care overview"
      apiStatus={loading ? "checking" : error && datasets.length === 0 ? "unavailable" : "connected"}
      pageClassName="overview-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">PATIENT EXPERIENCE</p>
          <h1>Care starts with listening.</h1>
          <p className="subheading">A clear view of the feedback your team has collected and the themes it has surfaced.</p>
        </div>
        <Link className="button button-primary" href="/datasets"><Upload size={16} />Import feedback</Link>
      </div>

      <div className="metric-grid care-metrics" aria-live="polite">
        <Metric title="Feedback comments" value={loading ? "—" : feedbackCount.toLocaleString()} note="Across all collections" icon={<FileText size={17} />} />
        <Metric title="Collections" value={loading ? "—" : datasets.length.toLocaleString()} note="Patient feedback datasets" icon={<Database size={17} />} />
        <Metric title="Insights to review" value={loading ? "—" : insightCounts.needs_review.toLocaleString()} note="Drafts awaiting a care-team decision" icon={<ClipboardCheck size={17} />} tone="amber" />
        <Metric title="Confirmed insights" value={loading ? "—" : insightCounts.confirmed.toLocaleString()} note="Reviewed by your team" icon={<CheckCircle2 size={17} />} tone="green" />
      </div>

      <section className="panel care-welcome">
        <div className="care-welcome-copy">
          <span className="welcome-icon"><HeartPulse size={20} /></span>
          <div>
            <p className="eyebrow">PULSELAB CARE INSIGHTS</p>
            <h2>Make patient feedback easier to act on.</h2>
            <p>Surface recurring experience themes, review the original comments, and decide what your team should take forward.</p>
            <Link className="care-welcome-link" href="/datasets">Explore feedback <ArrowUpRight size={15} /></Link>
          </div>
        </div>
        <div className="care-orbit" aria-hidden="true"><span className="orbit-ring ring-a" /><span className="orbit-ring ring-b" /><span className="orbit-core"><HeartPulse size={24} /></span><span className="orbit-node node-a">Listen</span><span className="orbit-node node-b">Understand</span><span className="orbit-node node-c">Improve</span></div>
      </section>

      <div className="section-heading chart-section-heading">
        <div><h2>Experience signals</h2><p>Patterns from saved Shared words analyses</p></div>
        <Link className="text-button" href="/datasets">Open feedback library <ArrowUpRight size={14} /></Link>
      </div>

      <div className="dashboard-charts" aria-live="polite">
        <section className="panel chart-panel">
          <div className="chart-title-row"><div><span className="chart-icon"><Sparkles size={16} /></span><div><h3>Recurring themes</h3><p>Most common grouped comments</p></div></div><span className="chart-unit">COMMENTS</span></div>
          {loading && <p className="chart-empty" role="status">Loading saved theme summaries…</p>}
          {!loading && error && <p className="chart-empty">{error}</p>}
          {!loading && !error && topThemes.length === 0 && <div className="chart-empty"><p>No saved themes yet. Analyze a feedback collection to see recurring experience patterns here.</p><Link className="text-button" href="/datasets">Analyze feedback <ArrowUpRight size={14} /></Link></div>}
          {!loading && !error && topThemes.length > 0 && <div className="theme-chart-list">{topThemes.map((theme) => (
            <div className="theme-chart-row" key={theme.label}>
              <span className="theme-chart-label" title={theme.label}>{theme.label}</span>
              <span className="chart-track"><span className="chart-fill" style={{ width: `${Math.max(8, Math.round(theme.count / maxThemeCount * 100))}%` }} /></span>
              <strong>{theme.count}</strong>
            </div>
          ))}</div>}
          <div className="chart-footnote">Theme counts reflect grouped comments, not clinical outcomes.</div>
        </section>

        <section className="panel chart-panel review-panel">
          <div className="chart-title-row"><div><span className="chart-icon chart-icon-review"><ClipboardCheck size={16} /></span><div><h3>Insight review</h3><p>Current saved draft decisions</p></div></div><Link className="chart-more" href="/insights" aria-label="Open insight review"><ArrowUpRight size={16} /></Link></div>
          {loading && <p className="chart-empty" role="status">Loading review status…</p>}
          {!loading && !error && totalInsights === 0 && <div className="chart-empty"><p>No draft insights to review yet.</p><Link className="text-button" href="/datasets">Go to feedback <ArrowUpRight size={14} /></Link></div>}
          {!loading && !error && totalInsights > 0 && <>
            <div className="review-total"><strong>{totalInsights}</strong><span>saved insight drafts</span></div>
            <div className="review-bars">{reviewStatuses.map((status) => (
              <div className="review-bar-row" key={status}>
                <span className={`review-dot review-dot-${status}`} />
                <span className="review-label">{statusLabels[status]}</span>
                <span className="review-track"><span className={`review-fill review-fill-${status}`} style={{ width: `${Math.max(totalInsights ? 4 : 0, Math.round(insightCounts[status] / totalInsights * 100))}%` }} /></span>
                <strong>{insightCounts[status]}</strong>
              </div>
            ))}</div>
            <Link className="review-link" href="/insights">Review saved insights <ArrowUpRight size={14} /></Link>
          </>}
          {!loading && error && <p className="chart-empty">Review summaries could not be loaded.</p>}
        </section>
      </div>

      <div className="dashboard-bottom-grid">
        <section className="panel recent-panel">
          <div className="section-heading"><div><h2>Recent collections</h2><p>Feedback available to your team</p></div><Link className="text-button" href="/datasets">View all <ArrowUpRight size={14} /></Link></div>
          {loading && <p className="panel-message" role="status">Loading collections…</p>}
          {!loading && error && <div className="panel-error"><p role="alert">{error}</p><button className="button button-secondary" onClick={() => void loadOverview()}>Retry</button></div>}
          {!loading && !error && datasets.length === 0 && <div className="panel-empty"><span className="empty-icon"><Database size={17} /></span><div><h3>No feedback collections yet</h3><p>Import a CSV to start reviewing patient experience themes.</p></div><Link className="button button-primary" href="/datasets"><Upload size={15} />Import CSV</Link></div>}
          {!loading && !error && datasets.length > 0 && <ul className="overview-dataset-list">{datasets.slice(0, 5).map((dataset) => (
            <li key={dataset.id}><div><Link className="overview-dataset-link" href="/datasets">{dataset.name}</Link><span>{dataset.filename}</span></div><span>{dataset.count.toLocaleString()} comments</span></li>
          ))}</ul>}
        </section>
        <aside className="panel review-note">
          <span className="review-note-icon"><HeartPulse size={18} /></span>
          <p className="eyebrow">A HUMAN REVIEW MATTERS</p>
          <h2>Keep context close.</h2>
          <p>PulseLab groups comments to help your team find patterns. Read the supporting feedback before confirming an insight or choosing a follow-up.</p>
          <Link className="text-button" href="/insights">Open review workspace <ArrowUpRight size={14} /></Link>
        </aside>
      </div>

      <footer className="page-footer"><span>PulseLab <span className="footer-dot">·</span> Patient experience insights</span><span>Built for care teams who listen.</span></footer>
    </AppShell>
  );
}

function Metric({ title, value, note, icon, tone = "teal" }: {
  title: string; value: string; note: string; icon: React.ReactNode; tone?: "teal" | "amber" | "green";
}) {
  return <article className={`panel metric-card metric-${tone}`}><div className="metric-top"><span>{title}</span><span className="metric-icon">{icon}</span></div><div className="metric-value">{value}</div><div className="metric-note">{note}</div></article>;
}
