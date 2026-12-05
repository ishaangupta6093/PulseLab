"use client";

import Link from "next/link";
import { ArrowUpRight, Check, ClipboardCheck, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "../../components/app-shell";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
const statuses = ["needs_review", "confirmed", "dismissed"] as const;
type Status = (typeof statuses)[number];
type Dataset = { id: string; name: string; filename: string; count: number };
type Quote = { id: string; text: string; line: number | null };
type Insight = { id: string; title: string; description: string; status: Status; percentage: number };
type Theme = { id: string; label: string; count: number; quotes: Quote[]; insight: Insight | null };
type Analysis = { id: string; themes: Theme[] };
type ReviewItem = { dataset: Dataset; runId: string; theme: Theme; insight: Insight };

const statusLabels: Record<Status, string> = {
  needs_review: "Needs review",
  confirmed: "Confirmed",
  dismissed: "Dismissed",
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${api}${path}`, init);
  if (!response.ok) {
    let detail: unknown;
    try { detail = (await response.json()).detail; } catch { /* use fallback */ }
    throw new Error(typeof detail === "string" ? detail : `PulseLab could not complete this request (${response.status}).`);
  }
  return response.json();
}

export default function InsightsPage() {
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [filter, setFilter] = useState<Status | "all">("all");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const datasets = await request<Dataset[]>("/datasets");
      const analyses = await Promise.all(datasets.map(async (dataset) => ({
        dataset,
        analysis: await request<Analysis | null>(`/datasets/${dataset.id}/themes?method=keywords`),
      })));
      setItems(analyses.flatMap(({ dataset, analysis }) => analysis
        ? analysis.themes.flatMap((theme) => theme.insight
          ? [{ dataset, runId: analysis.id, theme, insight: theme.insight }]
          : [])
        : []));
    } catch (cause) {
      setError(cause instanceof TypeError
        ? "Could not reach the PulseLab API. Check that it is running and try again."
        : cause instanceof Error ? cause.message : "Could not load saved insights.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const counts = useMemo(() => items.reduce<Record<Status, number>>((result, item) => {
    result[item.insight.status] += 1;
    return result;
  }, { needs_review: 0, confirmed: 0, dismissed: 0 }), [items]);
  const visibleItems = filter === "all" ? items : items.filter((item) => item.insight.status === filter);

  async function update(item: ReviewItem, status: Status) {
    setBusyId(item.insight.id);
    setError("");
    try {
      const saved = await request<{ id: string; status: Status }>(
        `/datasets/${item.dataset.id}/runs/${item.runId}/insights/${item.insight.id}`,
        { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) },
      );
      setItems((current) => current.map((currentItem) => currentItem.insight.id === saved.id
        ? { ...currentItem, insight: { ...currentItem.insight, status: saved.status } }
        : currentItem));
    } catch (cause) {
      setError(cause instanceof TypeError
        ? "Could not reach the PulseLab API. Your review decision was not saved."
        : cause instanceof Error ? cause.message : "The review decision could not be saved.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <AppShell active="insights" pageLabel="Insight review" apiStatus={loading ? "checking" : error ? "unavailable" : "connected"} pageClassName="insights-page">
      <div className="page-heading">
        <div><p className="eyebrow">PATIENT EXPERIENCE</p><h1>Insight review</h1>
          <p className="subheading">Review evidence from across your feedback collections and record your team’s decision.</p></div>
        <Link className="button button-secondary" href="/datasets">Feedback library <ArrowUpRight size={15} /></Link>
      </div>

      <div className="metric-grid insights-metrics" aria-live="polite">
        <article className="panel metric-card"><div className="metric-top">Needs review <span className="metric-icon"><ClipboardCheck size={16} /></span></div><div className="metric-value">{loading ? "—" : counts.needs_review}</div><div className="metric-note">Drafts awaiting a decision</div></article>
        <article className="panel metric-card"><div className="metric-top">Confirmed <span className="metric-icon"><Check size={16} /></span></div><div className="metric-value">{loading ? "—" : counts.confirmed}</div><div className="metric-note">Accepted by the care team</div></article>
        <article className="panel metric-card"><div className="metric-top">Dismissed <span className="metric-icon"><X size={16} /></span></div><div className="metric-value">{loading ? "—" : counts.dismissed}</div><div className="metric-note">Not taken forward</div></article>
      </div>

      <section className="panel insights-review-panel">
        <div className="insights-list-heading"><div><h2>Saved insights</h2><p>Every decision can be changed later.</p></div>
          <label className="insights-filter">Show<select aria-label="Filter insights by status" value={filter} onChange={(event) => setFilter(event.target.value as Status | "all")}>
            <option value="all">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
          </select></label>
        </div>
        {loading && <p className="insights-state" role="status">Loading insights across collections…</p>}
        {error && <div className="insights-error" role="alert"><span>{error}</span><button className="button button-secondary" onClick={() => void load()}>Retry</button></div>}
        {!loading && !error && items.length === 0 && <div className="insights-state"><span className="insights-empty-icon"><ClipboardCheck size={20} /></span><h3>No saved insights yet</h3><p>Import feedback, find themes, then create insights for your care team to review.</p><Link className="button button-primary" href="/datasets">Open feedback library</Link></div>}
        {!loading && !error && items.length > 0 && visibleItems.length === 0 && <p className="insights-state">There are no insights with this status.</p>}
        {!loading && visibleItems.map((item) => (
          <article className="review-insight-card" key={item.insight.id}>
            <div className="review-insight-top"><div><span className="review-dataset-name">{item.dataset.name}</span><span className="review-separator">·</span><span className="review-theme-name">{item.theme.label}</span></div>
              <span className={`insight-status insight-status-${item.insight.status}`}>{statusLabels[item.insight.status]}</span></div>
            <h3>{item.insight.title}</h3><p className="review-insight-description">{item.insight.description}</p>
            <div className="review-insight-meta"><span>{item.theme.count} supporting comments</span><span>{new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(item.insight.percentage)}% of collection</span></div>
            <div className="review-quotes">{item.theme.quotes.map((quote) => <blockquote key={quote.id}><p>“{quote.text}”</p>{quote.line !== null && <footer>CSV line {quote.line}</footer>}</blockquote>)}</div>
            <div className="review-insight-actions">
              {item.insight.status !== "needs_review" && <button className="button button-secondary" disabled={busyId === item.insight.id} onClick={() => void update(item, "needs_review")}><RotateCcw size={14} />Return to review</button>}
              {item.insight.status !== "dismissed" && <button className="button button-secondary" disabled={busyId === item.insight.id} onClick={() => void update(item, "dismissed")}><X size={14} />Dismiss</button>}
              {item.insight.status !== "confirmed" && <button className="button button-primary" disabled={busyId === item.insight.id} onClick={() => void update(item, "confirmed")}><Check size={14} />Confirm insight</button>}
            </div>
          </article>
        ))}
      </section>
      <footer className="page-footer"><span>PulseLab · Patient experience insights</span><span>Review source comments before deciding.</span></footer>
    </AppShell>
  );
}
