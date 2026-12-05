"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "../../components/app-shell";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
const skipLabels = {
  column_count: "wrong number of columns",
  empty_feedback: "empty feedback",
  duplicate_feedback: "duplicate feedback",
};

type Skips = Record<keyof typeof skipLabels, number>;
type Preview = { headers: string[]; rows: string[][]; total: number };
type Dataset = { id: string; name: string; filename: string; count: number };
type Detail = Omit<Dataset, "count"> & {
  rows: { id: string; text: string; line: number | null }[];
  has_more: boolean;
};
type ImportResult = { id: string; accepted: number; skipped: Skips };
const reviewLabels = {
  needs_review: "Needs review",
  confirmed: "Confirmed",
  dismissed: "Dismissed",
};
type ReviewStatus = keyof typeof reviewLabels;
type Insight = {
  id: string;
  title: string;
  description: string;
  status: ReviewStatus;
  percentage: number;
};
type Analysis = {
  id: string;
  review_count: number;
  ungrouped_count: number;
  themes: {
    id: string;
    label: string;
    count: number;
    quotes: Detail["rows"];
    insight: Insight | null;
  }[];
};

function skippedRows(skips: Skips) {
  return (Object.keys(skipLabels) as (keyof Skips)[])
    .filter((key) => skips[key] > 0)
    .map((key) => `${skips[key]} ${skipLabels[key]}`)
    .join(", ");
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(api + path, init);
  if (!response.ok) {
    let payload: { detail?: unknown };
    try {
      payload = await response.json();
    } catch {
      throw new Error(`PulseLab returned an unexpected response (${response.status}).`);
    }
    const detail = payload?.detail;
    if (detail && typeof detail === "object" && "skipped" in detail) {
      const importError = detail as { message?: string; skipped: Skips };
      throw new Error(`${importError.message ?? "No feedback rows could be imported."} Skipped: ${skippedRows(importError.skipped)}.`);
    }
    throw new Error(typeof detail === "string" ? detail : "PulseLab could not complete the request.");
  }
  return response.json();
}

export default function DatasetsPage() {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [column, setColumn] = useState("");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  // The semantic model is optional; Shared words works in a fresh checkout.
  const [method, setMethod] = useState("keywords");
  const [offset, setOffset] = useState(0);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);

  const showError = useCallback((cause: unknown) => {
    setError(cause instanceof TypeError
      ? "Could not reach the PulseLab API. Check that the API is running and try again."
      : cause instanceof Error ? cause.message : "PulseLab could not complete the request.");
  }, []);

  useEffect(() => {
    request<Dataset[]>("/datasets").then(setDatasets).catch(showError).finally(() => setLoading(false));
  }, [showError]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      showError(cause);
    } finally {
      setBusy(false);
    }
  }

  async function openDataset(id: string, start = 0) {
    const selected = await request<Detail>(`/datasets/${id}?offset=${start}`);
    if (id !== detail?.id) {
      setAnalysis(null);
      setDetail(selected);
      setOffset(start);
      setAnalysisLoading(true);
      try {
        setAnalysis(await request<Analysis | null>(`/datasets/${id}/themes?method=${method}`));
      } finally {
        setAnalysisLoading(false);
      }
      return;
    }
    setDetail(selected);
    setOffset(start);
  }

  return (
    <AppShell active="datasets" pageLabel="Patient feedback"
      apiStatus={loading ? "checking" : error && datasets.length === 0 ? "unavailable" : "connected"}
      pageClassName="dataset-page">
      <div className="page-heading dataset-page-heading">
        <div>
          <p className="eyebrow">PATIENT EXPERIENCE</p>
          <h1>Feedback library</h1>
          <p className="subheading">Import comments, review supporting feedback, and prepare themes for your care team.</p>
        </div>
      </div>
      <section className="panel dataset-panel">
        <h2>Import feedback</h2>
        <label htmlFor="csv-file">CSV file</label>
        <input key={fileInputKey} id="csv-file" type="file" accept=".csv,text/csv" disabled={busy}
          onChange={(event) => {
            const selected = event.target.files?.[0] ?? null;
            setFile(selected);
            setName(selected?.name.replace(/\.csv$/i, "").slice(0, 200) ?? "");
            setPreview(null);
            setColumn("");
            setResult(null);
            setError("");
          }} />
        <p className="subheading">UTF-8 CSV with headers, up to 5 MB and 10,000 rows.</p>
        <button className="button button-secondary" disabled={busy || !file}
          onClick={() => file && run(async () => {
            setPreview(await request<Preview>("/datasets/preview", { method: "POST", body: file }));
          })}>Preview CSV</button>
        {preview && file && (
          <form className="dataset-fields" onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              const params = new URLSearchParams({ name: name.trim(), filename: file.name, column });
              const imported = await request<ImportResult>(`/datasets?${params}`, { method: "POST", body: file });
              setResult(imported);
              setPreview(null);
              setFile(null);
              setFileInputKey((key) => key + 1);
              setDatasets(await request<Dataset[]>("/datasets"));
              await openDataset(imported.id);
            });
          }}>
            <h3>Preview · {preview.total} data rows</h3>
            <div className="dataset-table">
              <table>
                <thead><tr>{preview.headers.map((header, index) => <th key={index}>{header}</th>)}</tr></thead>
                <tbody>{preview.rows.map((row, index) => (
                  <tr key={index}>{preview.headers.map((_, cell) => <td key={cell}>{row[cell]}</td>)}</tr>
                ))}</tbody>
              </table>
            </div>
            <label htmlFor="dataset-name">Dataset name</label>
            <input id="dataset-name" value={name} maxLength={200} required onChange={(event) => setName(event.target.value)} />
            <label htmlFor="feedback-column">Feedback column</label>
            <select id="feedback-column" required value={column} onChange={(event) => setColumn(event.target.value)}>
              <option value="">Select a column</option>
              {preview.headers.map((header, index) => (
                <option key={index} value={index}>{index + 1}. {header}</option>
              ))}
            </select>
            <button className="button button-primary" disabled={busy}>Import dataset</button>
          </form>
        )}
        {result && <p role="status">{result.accepted} imported. {skippedRows(result.skipped) ? `Skipped: ${skippedRows(result.skipped)}.` : "No rows skipped."}</p>}
      </section>
      {error && <p role="alert" className="dataset-error">{error}</p>}
      <section className="panel dataset-panel">
        <h2>Saved datasets</h2>
        {loading && <p role="status">Loading datasets…</p>}
        {!loading && error && datasets.length === 0 && <button className="button button-secondary" disabled={busy}
          onClick={() => run(async () => setDatasets(await request<Dataset[]>("/datasets")))}>Retry loading datasets</button>}
        {!loading && !error && datasets.length === 0 && <>
          <p>No datasets yet. Preview a CSV above to get started.</p>
          <a className="text-button" href="#csv-file">Choose a CSV file</a>
        </>}
        {datasets.length > 0 && <ul className="dataset-list">
          {datasets.map((dataset) => (
            <li key={dataset.id}>
              <button className="text-button" disabled={busy}
                onClick={() => run(() => openDataset(dataset.id))}>{dataset.name}</button>
              <span>{dataset.count} rows · {dataset.filename}</span>
            </li>
          ))}
        </ul>}
      </section>
      {busy && <p role="status" className="subheading">Working…</p>}
      {detail && <section className="panel dataset-panel" id="insights">
        <h2>{detail.name}</h2>
        <p className="subheading">{detail.filename}</p>
        <div className="dataset-table">
          <table>
            <thead><tr><th>CSV line</th><th>Feedback</th></tr></thead>
            <tbody>{detail.rows.map((row) => <tr key={row.id}><td>{row.line}</td><td>{row.text}</td></tr>)}</tbody>
          </table>
        </div>
        {(offset > 0 || detail.has_more) && <div className="dataset-pagination">
          <button className="button button-secondary" disabled={busy || offset === 0}
            onClick={() => run(() => openDataset(detail.id, offset - 50))}>Previous</button>
          <span>Page {offset / 50 + 1}</span>
          <button className="button button-secondary" disabled={busy || !detail.has_more}
            onClick={() => run(() => openDataset(detail.id, offset + 50))}>Next</button>
        </div>}
      </section>}
      {detail && <section className="panel dataset-panel">
        <h2>Feedback themes</h2>
        <label htmlFor="theme-method">Matching method</label>
        <select id="theme-method" disabled={busy} value={method} onChange={(event) => {
          const selected = event.target.value;
          setMethod(selected);
          setAnalysis(null);
          void run(async () => {
            setAnalysisLoading(true);
            try {
              setAnalysis(await request<Analysis | null>(`/datasets/${detail.id}/themes?method=${selected}`));
            } finally {
              setAnalysisLoading(false);
            }
          });
        }}>
          <option value="keywords">Shared words</option>
          <option value="semantic">Similar meaning</option>
        </select>
        <p className="subheading">
          {method === "semantic" ? "Matches comments by meaning using a local English-language model." : "Uses overlapping keywords."}
          {" "}Supports 2 to 1,000 feedback rows.
        </p>
        {analysisLoading && <p role="status">Loading saved theme analysis…</p>}
        {!analysisLoading && !analysis && !error && <p className="subheading">No saved analysis for this method yet.</p>}
        <button className="button button-primary" disabled={busy || analysisLoading}
          onClick={() => run(async () => {
            setAnalysis(await request<Analysis>(`/datasets/${detail.id}/themes?method=${method}`, { method: "POST" }));
          })}>{analysis ? "Run again" : "Find themes"}</button>
        {analysis && <>
          <p role="status">
            {analysis.themes.length} themes across {analysis.review_count} comments.
            {" "}{analysis.ungrouped_count} ungrouped.
          </p>
          {analysis.themes.length === 0 && <p>No recurring themes met the grouping threshold.</p>}
          {analysis.themes.length > 0 && analysis.themes.every((theme) => !theme.insight) && (
            <button className="button button-secondary" disabled={busy}
              onClick={() => run(async () => {
                const path = `/datasets/${detail.id}/runs/${analysis.id}/insights`;
                setAnalysis(await request<Analysis>(path, { method: "POST" }));
              })}>Create insights for review</button>
          )}
          {analysis.themes.some((theme) => theme.insight) && (
            <p className="subheading">Read the source comments before deciding whether they support each insight.</p>
          )}
          {analysis.themes.map((theme) => (
            <article key={theme.id} className="theme">
              <h3>{theme.insight?.title ?? theme.label}</h3>
              <p>{theme.insight?.description ?? `${theme.count} of ${analysis.review_count} comments`}</p>
              {theme.insight && (
                <p role="status" className={`insight-status insight-status-${theme.insight.status}`}>
                  {reviewLabels[theme.insight.status]}
                  {" · "}{new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })
                    .format(theme.insight.percentage)}% of this dataset
                </p>
              )}
              {theme.quotes.map((quote) => (
                <blockquote key={quote.id}>
                  <p>{quote.text}</p>
                  {quote.line !== null && <footer>CSV line {quote.line}</footer>}
                </blockquote>
              ))}
              {theme.insight && (
                <div className="dataset-pagination insight-actions">
                  {([
                    ["confirmed", "Confirm"],
                    ["dismissed", "Dismiss"],
                    ["needs_review", "Return to review"],
                  ] as const).map(([status, label]) => {
                    const insight = theme.insight;
                    if (!insight || insight.status === status) return null;
                    return (
                      <button key={status} className="button button-secondary" disabled={busy}
                        onClick={() => run(async () => {
                          const path = `/datasets/${detail.id}/runs/${analysis.id}/insights/${insight.id}`;
                          const saved = await request<Pick<Insight, "id" | "status">>(path, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ status }),
                          });
                          setAnalysis({
                            ...analysis,
                            themes: analysis.themes.map((item) => item.insight?.id === saved.id
                              ? { ...item, insight: { ...item.insight, status: saved.status } }
                              : item),
                          });
                        })}>{label}</button>
                    );
                  })}
                </div>
              )}
            </article>
          ))}
        </>}
      </section>}
    </AppShell>
  );
}
