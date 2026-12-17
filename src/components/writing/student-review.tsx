"use client";

import { useEffect, useState } from "react";
import { Copy, GraduationCap, Link2Off, Share2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { actionStyle, cleanEssay, ReviewScores, type Review } from "./review-shared";

type StudentCopy = Review & { token: string | null };

export function StudentReview({ entryId, task, children }: { entryId: string; task: string; children: React.ReactNode }) {
  const [review, setReview] = useState<StudentCopy | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const active = !!review?.token && !!review.expires_at;
  const url = active ? window.location.origin + "/writing-review#" + review.token : "";

  useEffect(() => {
    if (busy) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      const { data, error } = await createClient().from("writing_reviews")
        .select("essay,feedback,scores,revision,token,expires_at").eq("entry_id", entryId).maybeSingle();
      if (stopped) return;
      setOffline(!!error);
      if (!error) {
        setReview(data?.expires_at && Date.parse(data.expires_at) <= Date.now()
          ? { ...data, token: null } : data);
        setReady(true);
      }
      if (error || (data?.token && Date.parse(data.expires_at) > Date.now())) {
        timer = setTimeout(refresh, error || document.hidden ? 5000 : 1500);
      }
    }
    void refresh();
    return () => { stopped = true; clearTimeout(timer); };
  }, [entryId, busy]);

  async function share(enable: boolean) {
    setBusy(true);
    const { data, error } = await createClient().rpc("share_writing", { p_entry: entryId, p_active: enable });
    if (error) toast.error("Could not change sharing. Please try again.");
    else setReview(data);
    setBusy(false);
  }

  return (
    <section className="space-y-4">
      <div className="card-base p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h2 className="heading-md flex items-center gap-2"><GraduationCap className="text-[var(--color-accent)]" size={20} />Teacher review</h2>
          {active ? (
            <button disabled={busy} onClick={() => share(false)} className="inline-flex items-center gap-2 text-sm text-red-700 cursor-pointer">
              <Link2Off size={16} />Revoke link
            </button>
          ) : (
            <button disabled={busy || !ready} onClick={() => share(true)} className={actionStyle}>
              <Share2 size={16} />{review ? "Create new link" : "Share with teacher"}
            </button>
          )}
        </div>
        <p className="text-sm text-[var(--color-ink-secondary)]">
          Anyone with the link can edit the review and grade this essay for 7 days. Your original essay and scores stay unchanged.
        </p>
        {offline && <p role="alert" className="text-sm text-amber-700">Review unavailable. Retrying…</p>}
        {active && (
          <div className="space-y-2">
            <div className="flex gap-2">
              <input readOnly aria-label="Teacher link" value={url} onFocus={e => e.target.select()} className="min-w-0 flex-1 text-sm border border-[var(--color-line)] rounded-lg px-3" />
              <button className={actionStyle} onClick={async () => {
                try { await navigator.clipboard.writeText(url); toast.success("Link copied"); }
                catch { toast.error("Select the link and copy it manually."); }
              }}><Copy size={16} />Copy link</button>
            </div>
            <p className="text-xs text-[var(--color-ink-secondary)]">Expires {new Date(review.expires_at!).toLocaleString()} · {offline ? "Reconnecting" : "Watching for edits"}</p>
            {["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname) && (
              <p className="text-xs text-amber-700">This local link only works on this computer.</p>
            )}
          </div>
        )}
      </div>
      {review && review.revision > 0 ? (
        <>
          <div data-comparison className="grid gap-4 lg:grid-cols-2">
            {children}
            <article className="card-base p-5 min-w-0 border-t-2 border-t-[var(--color-accent)]">
              <h2 className="heading-md mb-3 text-[var(--color-accent)]">Teacher’s revision</h2>
              <div className="rte-display text-sm leading-7 break-words [&_mark]:bg-amber-200" dangerouslySetInnerHTML={{ __html: cleanEssay(review.essay) }} />
            </article>
          </div>
          <div className="card-base grid gap-5 p-5 lg:grid-cols-2">
            {review.feedback && <div className="min-w-0"><h3 className="heading-sm mb-2">Feedback for Improvement</h3><p className="text-sm leading-6 whitespace-pre-wrap break-words">{review.feedback}</p></div>}
            <ReviewScores scores={review.scores} task={task} />
          </div>
        </>
      ) : children}
    </section>
  );
}
