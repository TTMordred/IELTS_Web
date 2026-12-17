"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { Mark } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { GraduationCap, Highlighter, Strikethrough, Undo2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { actionStyle, cleanEssay, ReviewScores, type Review } from "@/components/writing/review-shared";

type Assignment = Review & {
  topic: string | null;
  task_type: string;
  sub_type: string;
  question_text: string | null;
  image_url: string | null;
};

const colors = [
  ["Amber", "bg-amber-200"],
  ["Emerald", "bg-emerald-200"],
  ["Sky", "bg-sky-200"],
  ["Orange", "bg-orange-200"],
] as const;

const Highlight = Mark.create({
  name: "highlight",
  addAttributes: () => ({
    "data-highlight": {
      default: "Amber",
      parseHTML: element => colors.find(([name]) => name === element.getAttribute("data-highlight"))?.[0] ?? "Amber",
    },
  }),
  parseHTML: () => [{ tag: "mark" }],
  renderHTML: ({ HTMLAttributes }) => ["mark", HTMLAttributes, 0],
});

export default function WritingReviewPage() {
  const [assignment, setAssignment] = useState<{ token: string; data: Assignment }>();
  const [message, setMessage] = useState("Opening review…");
  useEffect(() => {
    let cancelled = false;
    async function load() {
      const token = location.hash.slice(1);
      if (!/^[a-f0-9-]{36}$/i.test(token)) {
        setMessage("This review link is incomplete.");
        return;
      }
      const { data, error } = await createClient().rpc("open_writing_review", { p_token: token });
      if (cancelled) return;
      if (error) setMessage("Unable to open review. Refresh to try again.");
      else if (!data) setMessage("This review link is invalid, expired or revoked.");
      else setAssignment({ token, data });
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  return (
    <main className="mx-auto w-full max-w-7xl p-4 sm:p-8 space-y-5">
      <div className="flex gap-2 items-center text-[var(--color-accent)]"><GraduationCap /><span className="section-label">IELTS Hub / Teacher review</span></div>
      {assignment ? <ReviewEditor {...assignment} /> : <p role="status">{message}</p>}
    </main>
  );
}

function ReviewEditor({ token, data }: { token: string; data: Assignment }) {
  const [draft, setDraft] = useState(data);
  const latest = useRef(data);
  const saved = useRef(data);
  const revision = useRef(data.revision);
  const saving = useRef(false);
  const [status, setStatus] = useState("Ready");
  const [blocked, setBlocked] = useState(false);

  function update(change: Partial<Review>) {
    latest.current = { ...latest.current, ...change };
    setDraft(latest.current);
    setStatus("Unsaved changes");
  }

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({ link: false }), Highlight],
    content: cleanEssay(data.essay),
    editorProps: { attributes: { "aria-label": "Reviewed essay" } },
    onUpdate: ({ editor }) => update({ essay: editor.getHTML() }),
  });

  const save = useCallback(async () => {
    if (saving.current || latest.current === saved.current) return;
    saving.current = true;
    const snapshot = latest.current;
    setStatus("Saving…");
    const { data: next, error } = await createClient().rpc("save_writing_review", {
      p_token: token, p_revision: revision.current, p_essay: snapshot.essay,
      p_feedback: snapshot.feedback, p_scores: snapshot.scores,
    });
    saving.current = false;
    if (error) setStatus("Save failed. Retrying…");
    else if (next === null) setBlocked(true);
    else {
      revision.current = next;
      saved.current = snapshot;
      setStatus(snapshot === latest.current ? "Saved" : "Unsaved changes");
    }
  }, [token]);

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (latest.current === saved.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    const timer = blocked ? undefined : setInterval(save, 800);
    return () => {
      window.removeEventListener("beforeunload", warn);
      clearInterval(timer);
    };
  }, [blocked, save]);

  return (
    <>
      <header className="space-y-2">
        <h1 className="heading-lg">{data.topic || "Untitled essay"}</h1>
        <p className="text-sm text-[var(--color-ink-secondary)]">{data.task_type === "task1" ? "Task 1" : "Task 2"} · {data.sub_type}</p>
      </header>
      {(data.question_text || data.image_url) && (
        <section className="card-base p-5 space-y-3">
          <h2 className="heading-md">Question</h2>
          <p className="whitespace-pre-wrap text-sm">{data.question_text}</p>
          {data.image_url && <img src={data.image_url} referrerPolicy="no-referrer" alt="Question" className="max-h-80 object-contain" />}
        </section>
      )}
      <div className="flex flex-wrap justify-between items-center gap-2">
        <p className="text-sm">Edits, scores and comments are shared automatically with the student.</p>
        <div className="flex items-center gap-3">
          <span role="status" className="text-sm">{blocked ? "Not saved" : status}</span>
          <button className={actionStyle} onClick={save} disabled={blocked}>Save now</button>
        </div>
      </div>
      {blocked && <p role="alert" className="text-red-700">The link expired, was revoked or another tab saved a newer version. Copy your edits before reopening the link.</p>}
      <div className="grid gap-5 md:grid-cols-[minmax(0,3fr)_minmax(320px,2fr)] items-start">
        <section className="card-base min-w-0 p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="heading-md">Essay Content</h2>
            <span className="font-mono text-sm text-[var(--color-accent)]">{editor?.getText().match(/\S+/g)?.length ?? 0} words</span>
          </div>
          <div className="rounded-xl border border-[var(--color-line)] overflow-hidden focus-within:border-[var(--color-accent)]">
            <div className="flex flex-wrap items-center gap-4 text-sm px-4 py-3 bg-[var(--color-surface-hover)] border-b border-[var(--color-line)] text-[var(--color-accent)]">
              <div role="group" aria-label="Highlight colors" className="inline-flex items-center gap-2">
                <button className="inline-flex items-center gap-1 cursor-pointer" onClick={() => editor?.chain().focus().toggleMark("highlight").run()}><Highlighter size={16}/>Highlight</button>
                {colors.map(([name, background]) => (
                  <button key={name} title={name + " highlight"} aria-label={name + " highlight"}
                    className={`size-6 rounded-full border border-black/20 cursor-pointer hover:ring-2 ring-[var(--color-accent)] ${background}`}
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => editor?.chain().focus().toggleMark("highlight", { "data-highlight": name }).run()}
                  />
                ))}
              </div>
              <button className="inline-flex items-center gap-1 cursor-pointer" onClick={() => editor?.chain().focus().toggleStrike().run()}><Strikethrough size={16}/>Strike</button>
              <button className="inline-flex items-center gap-1 cursor-pointer" onClick={() => editor?.chain().focus().undo().run()}><Undo2 size={16}/>Undo</button>
            </div>
            <EditorContent editor={editor} className="p-4 rte-content rte-display leading-7 break-words [&_mark]:bg-amber-200 [--rte-min-h:14rem] md:[--rte-min-h:28rem]" />
          </div>
        </section>
        <section className="card-base min-w-0 p-4 sm:p-6 space-y-5 md:sticky md:top-5">
          <label className="block">
            <span className="block heading-md mb-4">Feedback for Improvement</span>
            <textarea className="block w-full border border-[var(--color-line)] rounded-xl p-4 leading-7 focus:outline-[var(--color-accent)]" rows={9} maxLength={10000}
              value={draft.feedback} onChange={e => update({ feedback: e.target.value })} placeholder="What worked well? Give an example and suggest a specific change for the next draft." />
          </label>
          <ReviewScores task={data.task_type} scores={draft.scores} onChange={scores => update({scores})} />
        </section>
      </div>
    </>
  );
}
