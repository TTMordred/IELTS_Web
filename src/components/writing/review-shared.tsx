"use client";

import DOMPurify from "dompurify";

export type Review = {
  essay: string;
  feedback: string;
  scores: (number | null)[];
  revision: number;
  expires_at: string | null;
};

export function cleanEssay(html: string) {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ["p", "br", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "b", "em", "i", "u", "s", "mark", "ul", "ol", "li", "blockquote", "code", "pre", "hr"],
    ALLOWED_ATTR: ["data-highlight"],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
}

export const actionStyle = "inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] px-4 py-2 text-white text-sm font-medium cursor-pointer disabled:opacity-50";

export function ReviewScores({ task, scores, onChange }: {
  task: string;
  scores: Review["scores"];
  onChange?: (scores: Review["scores"]) => void;
}) {
  const criteria = [task === "task1" ? "Task Achievement" : "Task Response", "Coherence & Cohesion", "Lexical Resource", "Grammar Range & Accuracy"];
  const band = scores.every(s => s !== null)
    ? (Math.round(scores.reduce((sum, s) => sum + s, 0) / 2) / 2).toFixed(1)
    : "—";

  return (
    <div className="space-y-3">
      <div className="flex justify-between items-center">
        <h3 className="heading-sm">Teacher scores</h3>
        <span className="rounded-lg bg-[var(--color-accent-light)] text-[var(--color-accent)] px-3 py-1 font-semibold">Band {band}</span>
      </div>
      <div className="grid gap-3 grid-cols-2">
        {criteria.map((label, i) => (
          <label key={label} className="text-xs text-[var(--color-ink-secondary)] flex flex-col gap-1">
            {label}
            {onChange ? (
              <select className="border border-[var(--color-line)] rounded-lg bg-white p-2 text-sm" value={scores[i] ?? ""}
                onChange={e => onChange(scores.map((s, j) => j === i ? (e.target.value === "" ? null : Number(e.target.value)) : s))}>
                <option value="">Unscored</option>
                {Array.from({length: 19}, (_, n) => <option key={n} value={n / 2}>{(n / 2).toFixed(1)}</option>)}
              </select>
            ) : <strong className="text-base text-[var(--color-ink)]">{scores[i]?.toFixed(1) ?? "—"}</strong>}
          </label>
        ))}
      </div>
    </div>
  );
}
