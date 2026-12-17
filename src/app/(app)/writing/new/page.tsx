"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import {
  WRITING_TASK1_TYPES,
  WRITING_TASK2_TYPES,
  WRITING_TOPIC_CATEGORIES,
} from "@/lib/constants/writing-types";
import { createWritingEntry } from "../actions";
import { createClient as createBrowserSupabase } from "@/lib/supabase/client";
import { ChevronLeft, ChevronRight, Sparkles, Loader2, Check, UploadCloud, X } from "lucide-react";
import { TeacherFeedbackPanel } from "@/components/writing/teacher-feedback-panel";
import { useDraftAutosave } from "@/hooks/use-draft-autosave";
import { DraftRestoreBanner, DraftSavedIndicator } from "@/components/ui/draft-status";
import type { TeacherFeedback } from "@/lib/types";

function countWords(html: string): number {
  const plain = html.replace(/<[^>]*>/g, " ");
  return plain.trim().split(/\s+/).filter(Boolean).length;
}

function roundToHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

export default function NewWritingEntryPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [taskType, setTaskType] = useState<"task1" | "task2">("task2");
  const [subType, setSubType] = useState("");
  const [topic, setTopic] = useState("");
  const [topicCategory, setTopicCategory] = useState("");
  const [questionText, setQuestionText] = useState("");

  const [essayContent, setEssayContent] = useState("");
  const [timeSpentMin, setTimeSpentMin] = useState<number>(40);
  const [taScore, setTaScore] = useState<number>(6);
  const [ccScore, setCcScore] = useState<number>(6);
  const [lrScore, setLrScore] = useState<number>(6);
  const [graScore, setGraScore] = useState<number>(6);
  const [feedback, setFeedback] = useState("");

  const [aiGrading, setAiGrading] = useState(false);
  const [aiGraded, setAiGraded] = useState(false);
  const [aiGradeError, setAiGradeError] = useState<string | null>(null);
  const [teacherFeedback, setTeacherFeedback] = useState<TeacherFeedback | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const wordCount = countWords(essayContent);
  const estimatedBand = roundToHalf((taScore + ccScore + lrScore + graScore) / 4);

  const subTypes = taskType === "task1" ? WRITING_TASK1_TYPES : WRITING_TASK2_TYPES;

  // Google-Forms-style draft autosave across both steps
  const draftValue = {
    date,
    taskType,
    subType,
    topic,
    topicCategory,
    questionText,
    essayContent,
    timeSpentMin,
    taScore,
    ccScore,
    lrScore,
    graScore,
    feedback,
    teacherFeedback,
    aiGraded,
  };
  const draftAutosave = useDraftAutosave({ key: "writing-entry:new", value: draftValue });

  function restoreDraft() {
    const d = draftAutosave.draft;
    if (!d) return;
    if (d.date) setDate(d.date);
    if (d.taskType) setTaskType(d.taskType);
    setSubType(d.subType ?? "");
    setTopic(d.topic ?? "");
    setTopicCategory(d.topicCategory ?? "");
    setQuestionText(d.questionText ?? "");
    setEssayContent(d.essayContent ?? "");
    setTimeSpentMin(d.timeSpentMin ?? 40);
    setTaScore(d.taScore ?? 6);
    setCcScore(d.ccScore ?? 6);
    setLrScore(d.lrScore ?? 6);
    setGraScore(d.graScore ?? 6);
    setFeedback(d.feedback ?? "");
    setTeacherFeedback(d.teacherFeedback ?? null);
    setAiGraded(d.aiGraded ?? false);
    draftAutosave.consumeDraft();
  }

  function handleTaskTypeSwitch(type: "task1" | "task2") {
    setTaskType(type);
    setSubType("");
  }

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  async function uploadImage(file?: File) {
    if (!file || uploadingImage) return;
    if (!file.type.startsWith("image/")) {
      setUploadError("Please select an image file");
      return;
    }
    setUploadError(null);
    setUploadingImage(true);
    try {
      const supabase = createBrowserSupabase();
      const filename = `writing-images/${crypto.randomUUID()}-${file.name}`;
      const { error: uploadError } = await supabase.storage
        .from("writing-images")
        .upload(filename, file, { contentType: file.type });
      if (uploadError) throw uploadError;
      const { data: publicData } = supabase.storage
        .from("writing-images")
        .getPublicUrl(filename);
      setImageUrl(publicData.publicUrl || null);
      setImagePreview(URL.createObjectURL(file));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadingImage(false);
    }
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.currentTarget.classList.add("bg-[var(--color-accent)]/5", "border-[var(--color-accent)]");
  }

  function handleDragLeave(e: React.DragEvent<HTMLDivElement>) {
    e.currentTarget.classList.remove("bg-[var(--color-accent)]/5", "border-[var(--color-accent)]");
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.currentTarget.classList.remove("bg-[var(--color-accent)]/5", "border-[var(--color-accent)]");
    void uploadImage(e.dataTransfer.files[0]);
  }

  function handleImagePaste(e: React.ClipboardEvent<HTMLDivElement>) {
    const file = Array.from(e.clipboardData.files).find(file => file.type.startsWith("image/"));
    if (!file) return;
    e.preventDefault();
    void uploadImage(file);
  }

  async function handleAIGrade() {
    setAiGrading(true);
    setAiGradeError(null);
    try {
      const res = await fetch("/api/ai/grade-writing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskType,
          subType,
          questionText,
          essayContent,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "AI grading failed");
      }
      const result = await res.json();
      setTaScore(result.ta ?? 6);
      setCcScore(result.cc ?? 6);
      setLrScore(result.lr ?? 6);
      setGraScore(result.gra ?? 6);
      if (result.feedback) setFeedback(result.feedback);
      setTeacherFeedback(result.teacherFeedback ?? null);
      setAiGraded(true);
    } catch (err) {
      setAiGradeError(err instanceof Error ? err.message : "AI grading failed");
    } finally {
      setAiGrading(false);
    }
  }

  async function handleSubmit() {
    setLoading(true);
    setError(null);
    try {
      await createWritingEntry({
        date,
        task_type: taskType,
        sub_type: subType,
        topic,
        topic_category: topicCategory,
        question_text: questionText,
        image_url: imageUrl ?? null,
        essay_content: essayContent,
        time_spent_min: timeSpentMin,
        ta_score: taScore,
        cc_score: ccScore,
        lr_score: lrScore,
        gra_score: graScore,
        feedback,
        teacher_feedback: teacherFeedback ?? undefined,
      });
      draftAutosave.clearDraft();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message || "Failed to save");
        setLoading(false);
        return;
      }
      // re-throw NEXT_REDIRECT (not an Error instance) so navigation proceeds
      throw err;
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in-up">
      <div>
        <button
          onClick={() => router.back()}
          className="text-sm text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-colors cursor-pointer mb-2 flex items-center gap-1"
        >
          <ChevronLeft className="w-4 h-4" /> Back
        </button>
        <div className="flex items-center gap-3">
          <h1 className="heading-lg">Log Writing Entry</h1>
          <DraftSavedIndicator status={draftAutosave.status} savedAt={draftAutosave.savedAt} />
        </div>
        <p className="text-[var(--color-ink-secondary)] mt-1">
          Step {step} of 2 &mdash;{" "}
          {step === 1 ? "Task Details" : "Essay & Assessment"}
        </p>
      </div>

      {draftAutosave.showRestore && (
        <DraftRestoreBanner savedAt={draftAutosave.savedAt} onRestore={restoreDraft} onDismiss={draftAutosave.clearDraft} />
      )}

      {/* Progress bar */}
      <div className="flex gap-2">
        {[1, 2].map((s) => (
          <div
            key={s}
            className="flex-1 h-1.5 rounded-full transition-colors"
            style={{
              backgroundColor: s <= step ? "#1B4D3E" : "var(--color-line)",
            }}
          />
        ))}
      </div>

      {error && (
        <p className="text-sm text-[var(--color-critical)] bg-red-500/10 rounded-md px-3 py-2">
          {error}
        </p>
      )}

      {/* STEP 1: Task Details */}
      {step === 1 && (
        <div className="card-base p-6 space-y-4">
          <Input
            label="Date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />

          {/* Task Type Toggle */}
          <div>
            <label className="block text-sm font-medium text-[var(--color-ink)] mb-2">
              Task Type
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleTaskTypeSwitch("task1")}
                className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  taskType === "task1"
                    ? "bg-[#1B4D3E] text-white"
                    : "bg-[var(--color-surface-hover)] text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]"
                }`}
              >
                Task 1
              </button>
              <button
                type="button"
                onClick={() => handleTaskTypeSwitch("task2")}
                className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  taskType === "task2"
                    ? "bg-[#1B4D3E] text-white"
                    : "bg-[var(--color-surface-hover)] text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)]"
                }`}
              >
                Task 2
              </button>
            </div>
          </div>

          {/* Sub-type Selector */}
          <div>
            <label className="block text-sm font-medium text-[var(--color-ink)] mb-2">
              {taskType === "task1" ? "Chart / Diagram Type" : "Essay Type"}
            </label>
            <div className="grid grid-cols-1 gap-2">
              {subTypes.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSubType(st.name)}
                  className={`flex items-start gap-3 px-3 py-2.5 rounded-lg text-left text-sm transition-colors cursor-pointer border ${
                    subType === st.name
                      ? "bg-[#1B4D3E]/10 border-[#1B4D3E] text-[var(--color-ink)]"
                      : "bg-[var(--color-card)] border-[var(--color-line)] text-[var(--color-ink-secondary)] hover:border-[#1B4D3E]/50"
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full border-2 shrink-0 mt-0.5 flex items-center justify-center ${
                    subType === st.name ? "border-[#1B4D3E] bg-[#1B4D3E]" : "border-[var(--color-line)]"
                  }`}>
                    {subType === st.name && <span className="w-1.5 h-1.5 rounded-full bg-white block" />}
                  </span>
                  <span>
                    <span className="font-medium text-[var(--color-ink)]">{st.name}</span>
                    <span className="block text-xs text-[var(--color-ink-muted)] mt-0.5">{st.description}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <Input
            label="Topic / Title"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={taskType === "task1" ? "e.g. Energy consumption by sector 2000-2020" : "e.g. Remote work benefits society"}
          />

          <Select
            label="Topic Category"
            value={topicCategory}
            onChange={(e) => setTopicCategory(e.target.value)}
          >
            <option value="">Select category...</option>
            {WRITING_TOPIC_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </Select>

          <div>
            <label className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
              Question Text
            </label>
            <textarea
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              rows={4}
              placeholder="Paste the full question or task prompt here..."
              className="w-full px-3 py-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-card)] text-[var(--color-ink)] text-sm placeholder:text-[var(--color-ink-muted)] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E] resize-y"
            />
          </div>

          {taskType === "task1" && (
            <div className="space-y-3">
              <label className="block text-sm font-medium text-[var(--color-ink)]">
                Question Image <span className="text-[var(--color-ink-muted)]">(optional)</span>
              </label>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={e => {
                  void uploadImage(e.target.files?.[0]);
                  e.target.value = "";
                }}
                disabled={uploadingImage}
                className="hidden"
              />
              {!imagePreview ? (
                <div
                  role="group"
                  aria-label="Question image"
                  tabIndex={0}
                  onClick={e => e.currentTarget.focus()}
                  onPaste={handleImagePaste}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className="relative border-2 border-dashed border-[var(--color-line)] rounded-lg p-8 text-center transition-colors cursor-pointer hover:border-[var(--color-accent)] focus-within:border-[var(--color-accent)] focus-within:bg-[var(--color-accent-light)]"
                >
                  <div className="flex flex-col items-center gap-3">
                    <UploadCloud className="w-10 h-10 text-[var(--color-accent)]" />
                    <div>
                      <p className="font-medium text-[var(--color-ink)]">Upload diagram or chart image</p>
                      <p className="text-xs text-[var(--color-ink-muted)] mt-1">
                        Click here to paste (Ctrl+V or Cmd+V), drag and drop, or{" "}
                        <button
                          type="button"
                          disabled={uploadingImage}
                          onClick={() => fileInputRef.current?.click()}
                          className="text-[var(--color-accent)] underline cursor-pointer"
                        >
                          choose a file
                        </button>
                      </p>
                    </div>
                    {uploadingImage && (
                      <div className="flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[var(--color-accent)]" />
                        <span className="text-sm text-[var(--color-ink-muted)]">Uploading...</span>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="relative rounded-lg overflow-hidden bg-[var(--color-surface-hover)] border border-[var(--color-line)]">
                    <img src={imagePreview} alt="Question preview" className="w-full h-auto max-h-64 object-cover" />
                    <button
                      onClick={() => {
                        setImagePreview(null);
                        setImageUrl(null);
                      }}
                      className="absolute top-2 right-2 p-1.5 bg-[var(--color-critical)] hover:bg-red-600 text-white rounded-lg transition-colors cursor-pointer"
                      title="Remove image"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="text-sm text-[var(--color-accent)] hover:underline cursor-pointer"
                  >
                    Change image
                  </button>
                </div>
              )}

              {uploadError && (
                <p className="text-sm text-[var(--color-critical)] bg-red-500/10 rounded-lg px-3 py-2">
                  {uploadError}
                </p>
              )}
            </div>
          )}

          <div className="flex justify-end">
            <Button
              onClick={() => setStep(2)}
              variant="primary"
              disabled={!subType}
            >
              Next <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 2: Essay & Assessment */}
      {step === 2 && (
        <div className="space-y-4">
          {/* Essay Content */}
          <div className="card-base p-6 space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-sm font-medium text-[var(--color-ink)]">
                Essay Content
              </label>
              <span className={`text-sm font-mono font-semibold ${
                wordCount < (taskType === "task1" ? 150 : 250)
                  ? "text-[var(--color-critical)]"
                  : "text-emerald-500"
              }`}>
                {wordCount} words
                {taskType === "task1" ? " / 150 min" : " / 250 min"}
              </span>
            </div>
            <RichTextEditor
              value={essayContent}
              onChange={setEssayContent}
              placeholder="Write or paste your essay here..."
              minHeight="280px"
            />
          </div>

          {/* Time & Criteria */}
          <div className="card-base p-6 space-y-5">
            <Input
              label="Time Spent (minutes)"
              type="number"
              min={1}
              max={120}
              value={timeSpentMin.toString()}
              onChange={(e) => setTimeSpentMin(Math.max(1, parseInt(e.target.value) || 1))}
            />

            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="heading-sm">Criteria Scores (1–9)</h3>
                <span className="text-sm font-mono font-semibold text-[var(--color-accent)]">
                  Band {estimatedBand.toFixed(1)}
                </span>
              </div>

              {/* AI Grade option */}
              <div className="mb-4 p-3 rounded-lg border border-dashed border-[var(--color-line)] bg-[var(--color-surface-hover)]">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-[var(--color-ink)]">
                      Don&apos;t know your score?
                    </p>
                    <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                      Let AI grade your essay and auto-fill the scores below.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAIGrade}
                    disabled={aiGrading || wordCount === 0}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
                  >
                    {aiGrading ? (
                      <>
                        <Loader2 className="animate-spin w-3.5 h-3.5" />
                        Grading...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        Grade with AI
                      </>
                    )}
                  </button>
                </div>

                {aiGraded && !aiGradeError && (
                  <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    AI graded — review and adjust scores before saving.
                  </p>
                )}
                {aiGradeError && (
                  <p className="mt-2 text-xs text-[var(--color-critical)]">
                    {aiGradeError}
                  </p>
                )}
              </div>

              <div className="space-y-4">
                {[
                  { label: "Task Achievement (TA)", short: "TA", value: taScore, setter: setTaScore },
                  { label: "Coherence & Cohesion (CC)", short: "CC", value: ccScore, setter: setCcScore },
                  { label: "Lexical Resource (LR)", short: "LR", value: lrScore, setter: setLrScore },
                  { label: "Grammatical Range & Accuracy (GRA)", short: "GRA", value: graScore, setter: setGraScore },
                ].map(({ label, short, value, setter }) => (
                  <div key={short}>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-sm text-[var(--color-ink)]">{label}</label>
                      <span className="text-sm font-mono font-semibold text-[var(--color-ink)]">{value}.0</span>
                    </div>
                    <div className="flex gap-1">
                      {Array.from({ length: 9 }, (_, i) => i + 1).map((score) => (
                        <button
                          key={score}
                          type="button"
                          onClick={() => setter(score)}
                          className={`flex-1 py-1.5 rounded text-xs font-mono font-medium transition-colors cursor-pointer ${
                            score <= value
                              ? "bg-[var(--color-accent)] text-white"
                              : "bg-[var(--color-surface-hover)] text-[var(--color-ink-muted)] hover:bg-[var(--color-accent)]/20"
                          }`}
                        >
                          {score}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                Feedback (optional)
              </label>
              <RichTextEditor
                value={feedback}
                onChange={setFeedback}
                placeholder="Examiner feedback, areas to improve, key mistakes..."
                minHeight="80px"
              />
            </div>
          </div>

          {teacherFeedback && (
            <TeacherFeedbackPanel feedback={teacherFeedback} />
          )}

          <div className="flex justify-between">
            <Button onClick={() => setStep(1)} variant="secondary">
              <ChevronLeft className="w-4 h-4" /> Back
            </Button>
            <Button onClick={handleSubmit} variant="primary" loading={loading} disabled={uploadingImage}>
              Save Entry
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
