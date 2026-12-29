"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  ImagePlus,
  Languages,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { OptionKey, Question } from "@/lib/types";
import type { AdminExamRow } from "./AdminExamsTab";

interface AdminQuestionsTabProps {
  exams: AdminExamRow[];
  initialExamId?: string;
  onChanged: () => void;
}

const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];

interface BulkRowValidation {
  index: number;
  qNum: number;
  text: string;
  correctOption?: string;
  hasImage: boolean;
  hasHindi: boolean;
  marks?: number;
  errors: string[];
}

interface BulkValidationResult {
  empty: boolean;
  syntaxError: string | null;
  items: unknown[];
  rows: BulkRowValidation[];
  validCount: number;
  errorCount: number;
  imageCount: number;
  hindiCount: number;
}

interface UploadedAsset {
  url: string;
  name: string;
  uploadedAt: number;
}

function validateBulkJson(raw: string): BulkValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      empty: true,
      syntaxError: null,
      items: [],
      rows: [],
      validCount: 0,
      errorCount: 0,
      imageCount: 0,
      hindiCount: 0,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      empty: false,
      syntaxError:
        err instanceof Error
          ? `JSON syntax error: ${err.message}`
          : "Invalid JSON syntax. Please check brackets, commas, and quotes.",
      items: [],
      rows: [],
      validCount: 0,
      errorCount: 0,
      imageCount: 0,
      hindiCount: 0,
    };
  }

  if (!Array.isArray(parsed)) {
    return {
      empty: false,
      syntaxError: "Bulk JSON must be an array ([ ... ]) of question objects.",
      items: [],
      rows: [],
      validCount: 0,
      errorCount: 0,
      imageCount: 0,
      hindiCount: 0,
    };
  }

  if (parsed.length === 0) {
    return {
      empty: false,
      syntaxError: "JSON array is empty. Add at least 1 question object.",
      items: [],
      rows: [],
      validCount: 0,
      errorCount: 0,
      imageCount: 0,
      hindiCount: 0,
    };
  }

  if (parsed.length > 200) {
    return {
      empty: false,
      syntaxError: `Maximum 200 questions per bulk import (found ${parsed.length}).`,
      items: [],
      rows: [],
      validCount: 0,
      errorCount: 0,
      imageCount: 0,
      hindiCount: 0,
    };
  }

  const rows: BulkRowValidation[] = parsed.map((entry, idx) => {
    const qNum = idx + 1;
    const errors: string[] = [];

    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return {
        index: idx,
        qNum,
        text: "(Not an object)",
        hasImage: false,
        hasHindi: false,
        errors: [`Q${qNum}: must be a JSON object { ... }`],
      };
    }

    const obj = entry as Record<string, unknown>;
    const textVal = typeof obj.text === "string" ? obj.text.trim() : "";
    if (!textVal) {
      errors.push(`Q${qNum}: missing "text"`);
    } else if (textVal.length < 3) {
      errors.push(`Q${qNum}: "text" must be at least 3 characters`);
    }

    const optionsObj =
      obj.options && typeof obj.options === "object" && !Array.isArray(obj.options)
        ? (obj.options as Record<string, unknown>)
        : null;
    if (!optionsObj) {
      errors.push(`Q${qNum}: missing "options" object ({ A, B, C, D })`);
    } else {
      for (const k of OPTION_KEYS) {
        const optVal = typeof optionsObj[k] === "string" ? (optionsObj[k] as string).trim() : "";
        if (!optVal) {
          errors.push(`Q${qNum}: missing Option ${k}`);
        }
      }
    }

    const correctRaw = typeof obj.correctOption === "string" ? obj.correctOption.trim() : "";
    if (!OPTION_KEYS.includes(correctRaw as OptionKey)) {
      errors.push(
        `Q${qNum}: "correctOption" must be A, B, C, or D${correctRaw ? ` (got "${correctRaw}")` : ""}`
      );
    }

    if (obj.marks !== undefined) {
      if (typeof obj.marks !== "number" || !Number.isFinite(obj.marks) || obj.marks <= 0) {
        errors.push(`Q${qNum}: "marks" must be a positive number`);
      } else if (obj.marks > 100) {
        errors.push(`Q${qNum}: "marks" cannot exceed 100`);
      }
    }

    if (obj.explanation !== undefined && typeof obj.explanation !== "string") {
      errors.push(`Q${qNum}: "explanation" must be text`);
    } else if (typeof obj.explanation === "string" && obj.explanation.trim().length > 500) {
      errors.push(`Q${qNum}: "explanation" exceeds 500 characters`);
    }

    let hasImage = false;
    if (obj.imageUrl !== undefined) {
      if (typeof obj.imageUrl !== "string") {
        errors.push(`Q${qNum}: "imageUrl" must be a URL string`);
      } else {
        const imgTrim = obj.imageUrl.trim();
        if (imgTrim) {
          hasImage = true;
          if (!/^https?:\/\//i.test(imgTrim)) {
            errors.push(`Q${qNum}: "imageUrl" must start with http:// or https://`);
          } else if (imgTrim.length > 1000) {
            errors.push(`Q${qNum}: "imageUrl" exceeds 1000 characters`);
          }
        }
      }
    }

    let hasHindi = false;
    if (obj.textHi !== undefined) {
      if (typeof obj.textHi !== "string") {
        errors.push(`Q${qNum}: "textHi" must be text`);
      } else if (obj.textHi.trim()) {
        hasHindi = true;
        if (obj.textHi.trim().length > 2000) {
          errors.push(`Q${qNum}: "textHi" exceeds 2000 characters`);
        }
      }
    }

    if (obj.optionsHi !== undefined) {
      if (!obj.optionsHi || typeof obj.optionsHi !== "object" || Array.isArray(obj.optionsHi)) {
        errors.push(`Q${qNum}: "optionsHi" must be an object ({ A, B, C, D })`);
      } else {
        const hiObj = obj.optionsHi as Record<string, unknown>;
        for (const k of OPTION_KEYS) {
          if (hiObj[k] !== undefined) {
            if (typeof hiObj[k] !== "string") {
              errors.push(`Q${qNum}: "optionsHi.${k}" must be text`);
            } else if ((hiObj[k] as string).trim()) {
              hasHindi = true;
              if ((hiObj[k] as string).trim().length > 500) {
                errors.push(`Q${qNum}: "optionsHi.${k}" exceeds 500 characters`);
              }
            }
          }
        }
      }
    }

    if (obj.explanationHi !== undefined) {
      if (typeof obj.explanationHi !== "string") {
        errors.push(`Q${qNum}: "explanationHi" must be text`);
      } else if (obj.explanationHi.trim()) {
        hasHindi = true;
        if (obj.explanationHi.trim().length > 1000) {
          errors.push(`Q${qNum}: "explanationHi" exceeds 1000 characters`);
        }
      }
    }

    return {
      index: idx,
      qNum,
      text: textVal || "(Missing question text)",
      correctOption: OPTION_KEYS.includes(correctRaw as OptionKey) ? correctRaw : undefined,
      hasImage,
      hasHindi,
      marks: typeof obj.marks === "number" && Number.isFinite(obj.marks) ? obj.marks : undefined,
      errors,
    };
  });

  const validCount = rows.filter((r) => r.errors.length === 0).length;
  const errorCount = rows.length - validCount;
  const imageCount = rows.filter((r) => r.hasImage).length;
  const hindiCount = rows.filter((r) => r.hasHindi).length;

  return {
    empty: false,
    syntaxError: null,
    items: parsed,
    rows,
    validCount,
    errorCount,
    imageCount,
    hindiCount,
  };
}

export function AdminQuestionsTab({
  exams,
  initialExamId,
  onChanged,
}: AdminQuestionsTabProps) {
  const [selectedExamId, setSelectedExamId] = useState(
    initialExamId || exams[0]?.id || ""
  );
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingIdRef = useRef<string | null>(null);
  useEffect(() => {
    editingIdRef.current = editingId;
  }, [editingId]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkJson, setBulkJson] = useState("");
  const [importingBulk, setImportingBulk] = useState(false);
  const [deletingQId, setDeletingQId] = useState<string | null>(null);
  const [deleteQTarget, setDeleteQTarget] = useState<Question | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [reuseOpen, setReuseOpen] = useState(false);
  const [sourceExamId, setSourceExamId] = useState("");
  const [sourceQuestions, setSourceQuestions] = useState<Question[]>([]);
  const [loadingSource, setLoadingSource] = useState(false);
  const [selectedCopyIds, setSelectedCopyIds] = useState<Set<string>>(new Set());
  const [sourceSearch, setSourceSearch] = useState("");
  const [copyMode, setCopyMode] = useState<"append" | "replace">("append");
  const [copyMarksOverride, setCopyMarksOverride] = useState<string>("1");
  const [copying, setCopying] = useState(false);
  const [examMarksInput, setExamMarksInput] = useState<number>(1);
  const [applyingMarks, setApplyingMarks] = useState(false);
  const [bulkOverrideEnabled, setBulkOverrideEnabled] = useState(true);
  const [bulkOverrideMarks, setBulkOverrideMarks] = useState<number>(1);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    text: "",
    A: "",
    B: "",
    C: "",
    D: "",
    correctOption: "A" as OptionKey,
    marks: 1,
    explanation: "",
    imageUrl: "",
    textHi: "",
    AHi: "",
    BHi: "",
    CHi: "",
    DHi: "",
    explanationHi: "",
  });
  const [showHindiForm, setShowHindiForm] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [bulkUploadingImage, setBulkUploadingImage] = useState(false);
  const [bulkDragOver, setBulkDragOver] = useState(false);
  const [bulkUploadError, setBulkUploadError] = useState<string | null>(null);
  const [uploadedAssets, setUploadedAssets] = useState<UploadedAsset[]>([]);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [bulkPreviewFilter, setBulkPreviewFilter] = useState<"all" | "errors" | "valid">("all");
  const [bulkPreviewOpen, setBulkPreviewOpen] = useState(true);

  const bulkValidation = useMemo(() => validateBulkJson(bulkJson), [bulkJson]);

  useEffect(() => {
    if (initialExamId) setSelectedExamId(initialExamId);
  }, [initialExamId]);

  const loadQuestions = useCallback(async (examId: string) => {
    if (!examId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/exams/${examId}/questions`, { cache: "no-store" });
      const json = await res.json();
      const loaded: Question[] = json.questions ?? [];
      setQuestions(loaded);
      if (loaded.length > 0) {
        const currentMark = loaded[0].marks;
        setExamMarksInput(currentMark);
        setBulkOverrideMarks(currentMark);
        setCopyMarksOverride(String(currentMark));
        setForm((f) => (editingIdRef.current ? f : { ...f, marks: currentMark }));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQuestions(selectedExamId);
  }, [selectedExamId, loadQuestions]);

  const resetForm = (marksOverride?: number) => {
    const defaultMark = marksOverride ?? (questions[0]?.marks || examMarksInput || 1);
    setEditingId(null);
    setShowHindiForm(false);
    setForm({
      text: "",
      A: "",
      B: "",
      C: "",
      D: "",
      correctOption: "A",
      marks: defaultMark,
      explanation: "",
      imageUrl: "",
      textHi: "",
      AHi: "",
      BHi: "",
      CHi: "",
      DHi: "",
      explanationHi: "",
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExamId) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const optionsHiDraft: Partial<Record<OptionKey, string>> = {};
      if (form.AHi.trim()) optionsHiDraft.A = form.AHi.trim();
      if (form.BHi.trim()) optionsHiDraft.B = form.BHi.trim();
      if (form.CHi.trim()) optionsHiDraft.C = form.CHi.trim();
      if (form.DHi.trim()) optionsHiDraft.D = form.DHi.trim();
      const hasAnyOptionsHi = Object.keys(optionsHiDraft).length > 0;

      const payload = {
        text: form.text.trim(),
        options: {
          A: form.A.trim(),
          B: form.B.trim(),
          C: form.C.trim(),
          D: form.D.trim(),
        },
        correctOption: form.correctOption,
        marks: Number(form.marks) > 0 ? Number(form.marks) : examMarksInput || 1,
        explanation: form.explanation.trim() || undefined,
        imageUrl: form.imageUrl.trim() || (editingId ? null : undefined),
        textHi: form.textHi.trim() || (editingId ? null : undefined),
        optionsHi: hasAnyOptionsHi
          ? {
              A: form.AHi.trim(),
              B: form.BHi.trim(),
              C: form.CHi.trim(),
              D: form.DHi.trim(),
            }
          : editingId
            ? null
            : undefined,
        explanationHi: form.explanationHi.trim() || (editingId ? null : undefined),
      };
      const url = editingId
        ? `/api/admin/exams/${selectedExamId}/questions/${editingId}`
        : `/api/admin/exams/${selectedExamId}/questions`;
      const res = await fetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to save question.");
        return;
      }
      setMessage(editingId ? "Question updated!" : "Question added to answer bank!");
      resetForm();
      loadQuestions(selectedExamId);
      onChanged();
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (q: Question) => {
    setEditingId(q.id);
    const hasHindi = Boolean(
      q.textHi || q.explanationHi || (q.optionsHi && Object.keys(q.optionsHi).length > 0)
    );
    setShowHindiForm(hasHindi);
    setForm({
      text: q.text,
      A: q.options.A,
      B: q.options.B,
      C: q.options.C,
      D: q.options.D,
      correctOption: q.correctOption,
      marks: q.marks,
      explanation: q.explanation ?? "",
      imageUrl: q.imageUrl ?? "",
      textHi: q.textHi ?? "",
      AHi: q.optionsHi?.A ?? "",
      BHi: q.optionsHi?.B ?? "",
      CHi: q.optionsHi?.C ?? "",
      DHi: q.optionsHi?.D ?? "",
      explanationHi: q.explanationHi ?? "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteConfirm = async () => {
    if (!deleteQTarget) return;
    const qId = deleteQTarget.id;
    setDeletingQId(qId);
    try {
      await fetch(`/api/admin/exams/${selectedExamId}/questions/${qId}`, {
        method: "DELETE",
      });
      setDeleteQTarget(null);
      await loadQuestions(selectedExamId);
      onChanged();
    } finally {
      setDeletingQId(null);
    }
  };

  const uploadBulkAssetFile = async (file: File) => {
    setBulkUploadError(null);
    if (!file.type.startsWith("image/")) {
      setBulkUploadError("Please upload a PNG, JPG, WEBP, or GIF image.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setBulkUploadError("Image must be 3 MB or smaller.");
      return;
    }
    setBulkUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/questions/image", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setBulkUploadError(json.error ?? "Failed to upload diagram.");
        return;
      }
      if (json.url) {
        setUploadedAssets((prev) => [
          { url: String(json.url), name: file.name, uploadedAt: Date.now() },
          ...prev.slice(0, 14),
        ]);
      }
    } catch {
      setBulkUploadError("Network error while uploading image.");
    } finally {
      setBulkUploadingImage(false);
    }
  };

  const handleCopyAssetUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      window.setTimeout(() => {
        setCopiedUrl((prev) => (prev === url ? null : prev));
      }, 1800);
    } catch {
      setBulkUploadError("Could not auto-copy. Please select and copy the URL manually.");
    }
  };

  const handleBulkImport = async () => {
    setError(null);
    setMessage(null);
    if (bulkValidation.empty) {
      setError("Paste a JSON array of questions first.");
      return;
    }
    if (bulkValidation.syntaxError) {
      setError(bulkValidation.syntaxError);
      return;
    }
    if (bulkValidation.errorCount > 0) {
      const firstErr = bulkValidation.rows.find((r) => r.errors.length > 0)?.errors[0];
      setBulkPreviewFilter("errors");
      setBulkPreviewOpen(true);
      setError(
        `Please fix ${bulkValidation.errorCount} question row(s) before importing.${firstErr ? ` First issue: ${firstErr}` : ""}`
      );
      return;
    }
    setImportingBulk(true);
    try {
      const res = await fetch(`/api/admin/exams/${selectedExamId}/questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bulk: bulkValidation.items,
          ...(bulkOverrideEnabled && bulkOverrideMarks > 0
            ? { overrideMarks: Number(bulkOverrideMarks) }
            : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Bulk import failed.");
        return;
      }
      setBulkOpen(false);
      setBulkJson("");
      setBulkPreviewFilter("all");
      setMessage(`Imported ${json.addedCount} questions successfully!`);
      await loadQuestions(selectedExamId);
      onChanged();
    } catch {
      setError("Network error while importing questions.");
    } finally {
      setImportingBulk(false);
    }
  };

  const handleDeleteAll = async () => {
    if (!selectedExamId) return;
    setResetting(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/exams/${selectedExamId}/questions`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to reset question bank.");
        return;
      }
      setResetOpen(false);
      resetForm();
      setMessage(
        `Deleted all ${json.deletedCount ?? questions.length} question(s). Question bank reset cleanly — you can upload a fresh set now.`
      );
      await loadQuestions(selectedExamId);
      onChanged();
    } catch {
      setError("Network error while resetting question bank.");
    } finally {
      setResetting(false);
    }
  };

  const loadSourceQuestions = useCallback(async (examId: string) => {
    if (!examId) {
      setSourceQuestions([]);
      setSelectedCopyIds(new Set());
      return;
    }
    setLoadingSource(true);
    try {
      const res = await fetch(`/api/admin/exams/${examId}/questions`, { cache: "no-store" });
      const json = await res.json();
      const list: Question[] = json.questions ?? [];
      setSourceQuestions(list);
      setSelectedCopyIds(new Set(list.map((q) => q.id)));
    } finally {
      setLoadingSource(false);
    }
  }, []);

  const openReuseModal = () => {
    setError(null);
    setSourceSearch("");
    setCopyMode("append");
    const candidates = exams.filter((e) => e.id !== selectedExamId);
    const defaultSrc =
      candidates.find((e) => e.questionCount > 0)?.id ?? candidates[0]?.id ?? "";
    setSourceExamId(defaultSrc);
    setReuseOpen(true);
    if (defaultSrc) {
      loadSourceQuestions(defaultSrc);
    } else {
      setSourceQuestions([]);
      setSelectedCopyIds(new Set());
    }
  };

  const toggleCopyId = (id: string) => {
    setSelectedCopyIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleApplyMarksToAll = async (overrideValue?: number) => {
    const targetMarks = overrideValue ?? examMarksInput;
    if (!selectedExamId || !Number.isFinite(targetMarks) || targetMarks <= 0) {
      setError("Enter a valid marks value greater than 0.");
      return;
    }
    setExamMarksInput(targetMarks);
    setBulkOverrideMarks(targetMarks);
    setCopyMarksOverride(String(targetMarks));
    setForm((f) => (editingId ? f : { ...f, marks: targetMarks }));

    if (questions.length === 0) {
      setMessage(`Default marks set to ${targetMarks} mark${targetMarks === 1 ? "" : "s"}/Q for new questions.`);
      return;
    }

    setApplyingMarks(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/exams/${selectedExamId}/questions/marks`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marks: targetMarks }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to update marks for all questions.");
        return;
      }
      setMessage(
        `Updated all ${json.updatedCount} question(s) to ${targetMarks} mark${targetMarks === 1 ? "" : "s"}/Q! New total marks: ${json.totalMarks}.`
      );
      await loadQuestions(selectedExamId);
      onChanged();
    } catch {
      setError("Network error while updating marks.");
    } finally {
      setApplyingMarks(false);
    }
  };

  const handleCopyFromPastExam = async () => {
    if (!selectedExamId || !sourceExamId || selectedCopyIds.size === 0) return;
    setCopying(true);
    setError(null);
    setMessage(null);
    try {
      const parsedCopyMarks = Number(copyMarksOverride);
      const res = await fetch(`/api/admin/exams/${selectedExamId}/questions/copy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceExamId,
          mode: copyMode,
          questionIds: Array.from(selectedCopyIds),
          ...(Number.isFinite(parsedCopyMarks) && parsedCopyMarks > 0
            ? { marksOverride: parsedCopyMarks }
            : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to copy questions.");
        return;
      }
      setReuseOpen(false);
      setMessage(
        `${copyMode === "replace" ? "Replaced bank with" : "Copied"} ${json.copiedCount} question(s) from ${json.sourceExamCode} — ${json.sourceExamTitle}!`
      );
      await loadQuestions(selectedExamId);
      onChanged();
    } catch {
      setError("Network error while copying questions.");
    } finally {
      setCopying(false);
    }
  };

  const totalMarks = questions.reduce((sum, q) => sum + q.marks, 0);
  const selectedExam = exams.find((e) => e.id === selectedExamId);
  const otherExams = exams.filter((e) => e.id !== selectedExamId);
  const filteredSourceQs = sourceQuestions.filter((q) =>
    sourceSearch.trim()
      ? q.text.toLowerCase().includes(sourceSearch.toLowerCase())
      : true
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-[260px] flex-1">
          <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Select Exam for Question Bank
          </label>
          <select
            value={selectedExamId}
            onChange={(e) => {
              setSelectedExamId(e.target.value);
              resetForm();
            }}
            className="w-full max-w-md rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-[#0B1221]"
          >
            {exams.map((exam) => (
              <option key={exam.id} value={exam.id}>
                {exam.code} — {exam.title} ({exam.questionCount} Qs)
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={otherExams.length === 0 || !selectedExamId}
            onClick={openReuseModal}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-bold text-[#2B4EFF] hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Copy className="h-4 w-4" /> Reuse from Past Exam
          </button>
          <button
            type="button"
            onClick={() => setBulkOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-[#0B1221] hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" /> Bulk Import JSON
          </button>
          <button
            type="button"
            disabled={questions.length === 0 || !selectedExamId}
            onClick={() => setResetOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="h-4 w-4" /> Delete All / Reset
          </button>
        </div>
      </div>

      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" /> {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700">
          {error}
        </div>
      )}

      {/* Exam-Wide Marks per Question Bar */}
      {selectedExamId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm">
          <div>
            <p className="text-xs font-extrabold text-emerald-950">
              Marks per Question — Exam-Wide Control
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-800/80">
              {questions.length === 0
                ? `New questions will default to ${examMarksInput} mark${examMarksInput === 1 ? "" : "s"}/Q.`
                : new Set(questions.map((q) => q.marks)).size > 1
                  ? `Currently mixed marks across ${questions.length} questions (${totalMarks} total). Apply a uniform value below.`
                  : `Currently ${questions[0].marks} mark${questions[0].marks === 1 ? "" : "s"}/Q × ${questions.length} Qs = ${totalMarks} Total Marks.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {[1, 2, 4].map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={applyingMarks}
                onClick={() => handleApplyMarksToAll(preset)}
                className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition disabled:opacity-50 ${
                  examMarksInput === preset
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100"
                }`}
              >
                {preset} {preset === 1 ? "Mark" : "Marks"}
              </button>
            ))}
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0.25}
                max={100}
                step="0.25"
                value={examMarksInput}
                onChange={(e) => setExamMarksInput(Math.max(0.25, Number(e.target.value) || 0.25))}
                aria-label="Custom marks per question"
                className="w-20 rounded-xl border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-extrabold text-[#0B1221] outline-none focus:border-emerald-600"
              />
              <button
                type="button"
                disabled={applyingMarks}
                onClick={() => handleApplyMarksToAll()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1221] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {applyingMarks && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Apply to All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Question Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-extrabold text-[#0B1221]">
            {editingId ? "Edit Question & Answer Key" : "Add Question with Options & Answer"}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={() => resetForm()}
              className="text-xs font-semibold text-slate-500 hover:text-[#0B1221]"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Question Text *</label>
            <textarea
              rows={2}
              required
              value={form.text}
              onChange={(e) => setForm((f) => ({ ...f, text: e.target.value }))}
              placeholder="Enter the MCQ question..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#2B4EFF]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Question Diagram / Image <span className="font-normal text-slate-400">(Optional — Geometry, Puzzles, DI Charts)</span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="url"
                value={form.imageUrl}
                onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))}
                placeholder="Paste https:// image URL or upload file →"
                className="min-w-[200px] flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs outline-none focus:border-[#2B4EFF]"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-[#2B4EFF] hover:bg-indigo-100">
                {uploadingImage ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
                {uploadingImage ? "Uploading..." : "Upload Image"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  disabled={uploadingImage}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setUploadingImage(true);
                    setError(null);
                    try {
                      const fd = new FormData();
                      fd.append("file", file);
                      const res = await fetch("/api/admin/questions/image", {
                        method: "POST",
                        body: fd,
                      });
                      const json = await res.json();
                      if (!res.ok) {
                        setError(json.error ?? "Failed to upload diagram.");
                      } else {
                        setForm((f) => ({ ...f, imageUrl: json.url }));
                      }
                    } catch {
                      setError("Network error while uploading image.");
                    } finally {
                      setUploadingImage(false);
                      e.target.value = "";
                    }
                  }}
                />
              </label>
              {form.imageUrl && (
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, imageUrl: "" }))}
                  className="rounded-xl bg-rose-50 px-2.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                >
                  Remove
                </button>
              )}
            </div>
            {form.imageUrl && (
              <div className="mt-2 inline-block rounded-xl border border-slate-200 bg-slate-50 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={form.imageUrl}
                  alt="Question diagram preview"
                  className="max-h-40 rounded-lg object-contain"
                />
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {OPTION_KEYS.map((key) => (
              <div key={key}>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Option {key} *
                </label>
                <input
                  type="text"
                  required
                  value={form[key]}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                  placeholder={`Option ${key}`}
                  className={`w-full rounded-xl border px-3.5 py-2 text-sm outline-none focus:border-[#2B4EFF] ${
                    form.correctOption === key
                      ? "border-emerald-400 bg-emerald-50/40"
                      : "border-slate-300"
                  }`}
                />
              </div>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-emerald-700">
                Correct Answer *
              </label>
              <select
                value={form.correctOption}
                onChange={(e) =>
                  setForm((f) => ({ ...f, correctOption: e.target.value as OptionKey }))
                }
                className="w-full rounded-xl border border-emerald-400 bg-emerald-50 px-3 py-2 text-sm font-extrabold text-emerald-800"
              >
                {OPTION_KEYS.map((k) => (
                  <option key={k} value={k}>
                    Option {k}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Marks *</label>
              <input
                type="number"
                min={0.25}
                max={100}
                step="0.25"
                required
                value={form.marks}
                onChange={(e) => setForm((f) => ({ ...f, marks: Number(e.target.value) }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Explanation <span className="font-normal text-slate-400">(Shown after result publish)</span>
              </label>
              <input
                type="text"
                value={form.explanation}
                onChange={(e) => setForm((f) => ({ ...f, explanation: e.target.value }))}
                placeholder="Optional step-by-step solution"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Optional Hindi Translation (Bilingual EN | हिंदी) */}
          <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-3.5">
            <button
              type="button"
              onClick={() => setShowHindiForm((v) => !v)}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <span className="inline-flex items-center gap-2 text-xs font-extrabold text-[#1E38CC]">
                <Languages className="h-4 w-4" />
                Hindi Translation (Optional — EN | हिंदी toggle)
                {(form.textHi || form.AHi || form.BHi || form.CHi || form.DHi || form.explanationHi) && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                    Added
                  </span>
                )}
              </span>
              {showHindiForm ? (
                <ChevronUp className="h-4 w-4 text-[#2B4EFF]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#2B4EFF]" />
              )}
            </button>

            {showHindiForm && (
              <div className="mt-3 space-y-3 border-t border-indigo-100 pt-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Question Text in Hindi <span className="font-normal text-slate-400">(textHi)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={form.textHi}
                    onChange={(e) => setForm((f) => ({ ...f, textHi: e.target.value }))}
                    placeholder="हिंदी में प्रश्न लिखें..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-[#2B4EFF]"
                  />
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {OPTION_KEYS.map((key) => {
                    const fieldKey = `${key}Hi` as "AHi" | "BHi" | "CHi" | "DHi";
                    return (
                      <div key={key}>
                        <label className="mb-1 block text-[11px] font-bold text-slate-600">
                          Option {key} (Hindi)
                        </label>
                        <input
                          type="text"
                          value={form[fieldKey]}
                          onChange={(e) => setForm((f) => ({ ...f, [fieldKey]: e.target.value }))}
                          placeholder={`विकल्प ${key}`}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-[#2B4EFF]"
                        />
                      </div>
                    );
                  })}
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    Explanation in Hindi <span className="font-normal text-slate-400">(explanationHi — optional)</span>
                  </label>
                  <input
                    type="text"
                    value={form.explanationHi}
                    onChange={(e) => setForm((f) => ({ ...f, explanationHi: e.target.value }))}
                    placeholder="वैकल्पिक हिंदी व्याख्या..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-[#2B4EFF]"
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving || !selectedExamId}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1E38CC] disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {editingId ? "Update Question" : "Add Question"}
          </button>
        </div>
      </form>

      {/* Questions List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-[#0B1221]">
            Saved Questions ({questions.length}) • Total Marks: {totalMarks}
          </h3>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#2B4EFF]" /> Loading questions...
          </div>
        ) : questions.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            No questions added for this exam yet. Use the form above to add MCQs with answers!
          </div>
        ) : (
          questions.map((q) => (
            <div
              key={q.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-bold text-[#0B1221]">
                  <span className="mr-2 font-mono text-xs text-[#2B4EFF]">Q{q.order}.</span>
                  {q.text}
                </p>
                <div className="flex shrink-0 items-center gap-1.5">
                  {(q.textHi || (q.optionsHi && Object.keys(q.optionsHi).length > 0)) && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 border border-amber-200">
                      <Languages className="h-3 w-3" /> HI
                    </span>
                  )}
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-[#2B4EFF]">
                    {q.marks}m
                  </span>
                  <button
                    type="button"
                    onClick={() => handleEdit(q)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#2B4EFF]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={deletingQId === q.id}
                    onClick={() => setDeleteQTarget(q)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                  >
                    {deletingQId === q.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-600" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
              {q.imageUrl && (
                <div className="mt-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={q.imageUrl}
                    alt={`Diagram for Q${q.order}`}
                    className="max-h-44 rounded-xl border border-slate-200 bg-slate-50 p-1.5 object-contain"
                  />
                </div>
              )}
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {OPTION_KEYS.map((k) => {
                  const isCorrect = q.correctOption === k;
                  return (
                    <div
                      key={k}
                      className={`rounded-xl border px-3 py-1.5 text-xs ${
                        isCorrect
                          ? "border-emerald-400 bg-emerald-50 font-bold text-emerald-900"
                          : "border-slate-200 bg-slate-50 text-slate-700"
                      }`}
                    >
                      <span className="mr-1.5 font-mono font-bold">{k}.</span>
                      {q.options[k]} {isCorrect && "✓ (Correct Answer)"}
                    </div>
                  );
                })}
              </div>
              {q.textHi && (
                <p className="mt-1.5 rounded-lg bg-amber-50/70 px-2.5 py-1.5 text-xs font-semibold text-amber-950 border border-amber-100">
                  <span className="mr-1.5 text-[10px] font-extrabold uppercase text-amber-700">HI:</span>
                  {q.textHi}
                </p>
              )}
              {q.explanation && (
                <p className="mt-2 text-xs text-slate-500">
                  <strong>Explanation:</strong> {q.explanation}
                </p>
              )}
              {q.explanationHi && (
                <p className="mt-1 text-xs text-slate-500">
                  <strong>व्याख्या (HI):</strong> {q.explanationHi}
                </p>
              )}
            </div>
          ))
        )}
      </div>

      {/* Confirm Single Question Delete Modal */}
      {deleteQTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
            <h3 className="text-lg font-extrabold text-[#0B1221]">Delete Q{deleteQTarget.order}?</h3>
            <p className="mt-2 line-clamp-2 text-xs text-slate-600">{deleteQTarget.text}</p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                disabled={deletingQId === deleteQTarget.id}
                onClick={() => setDeleteQTarget(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingQId === deleteQTarget.id}
                onClick={handleDeleteConfirm}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {deletingQId === deleteQTarget.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk JSON Import Modal */}
      {bulkOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/70 p-3 backdrop-blur-sm sm:p-4">
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-3xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-lg font-extrabold text-[#0B1221]">
                  Bulk Import Questions (JSON)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Supports optional <code className="font-mono text-[11px]">imageUrl</code> diagrams &amp; Hindi bilingual fields (<code className="font-mono text-[11px]">textHi</code>, <code className="font-mono text-[11px]">optionsHi</code>, <code className="font-mono text-[11px]">explanationHi</code>).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="rounded-xl bg-slate-100 p-2 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              {/* Quick Drag-and-Drop Image Upload & Copy URL Tool */}
              <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1E38CC]">
                    <ImagePlus className="h-4 w-4" />
                    Quick Diagram Uploader — Upload &amp; Copy HTTPS URL
                  </span>
                  <span className="text-[11px] text-slate-500">
                    PNG / JPG / WEBP / GIF • Max 3 MB
                  </span>
                </div>

                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setBulkDragOver(true);
                  }}
                  onDragLeave={() => setBulkDragOver(false)}
                  onDrop={async (e) => {
                    e.preventDefault();
                    setBulkDragOver(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) await uploadBulkAssetFile(file);
                  }}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-3 text-center transition ${
                    bulkDragOver
                      ? "border-[#2B4EFF] bg-indigo-100/70"
                      : "border-indigo-200 bg-white hover:border-[#2B4EFF]/70 hover:bg-indigo-50/40"
                  }`}
                >
                  {bulkUploadingImage ? (
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-[#2B4EFF]">
                      <Loader2 className="h-4 w-4 animate-spin" /> Uploading to Supabase Storage...
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-slate-600">
                      <strong className="text-[#2B4EFF]">Click to choose</strong> or drag &amp; drop a diagram image here to get a ready-to-paste <code className="font-mono text-[11px]">imageUrl</code>
                    </span>
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    disabled={bulkUploadingImage}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file) await uploadBulkAssetFile(file);
                      e.target.value = "";
                    }}
                  />
                </label>

                {bulkUploadError && (
                  <p className="mt-2 text-[11px] font-bold text-rose-600">{bulkUploadError}</p>
                )}

                {uploadedAssets.length > 0 && (
                  <div className="mt-2.5 space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {uploadedAssets.map((asset) => {
                      const isCopied = copiedUrl === asset.url;
                      return (
                        <div
                          key={`${asset.url}-${asset.uploadedAt}`}
                          className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={asset.url}
                            alt={asset.name}
                            className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 bg-slate-50 object-contain"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11px] font-bold text-[#0B1221]">
                              {asset.name}
                            </p>
                            <p className="truncate font-mono text-[10px] text-slate-500">
                              {asset.url}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyAssetUrl(asset.url)}
                            className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                              isCopied
                                ? "bg-emerald-600 text-white"
                                : "bg-[#2B4EFF] text-white hover:bg-[#1E38CC]"
                            }`}
                          >
                            {isCopied ? (
                              <>
                                <Check className="h-3 w-3" /> Copied!
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" /> Copy URL
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Example Format */}
              <div>
                <p className="text-xs text-slate-500">
                  Example JSON format (<code className="font-mono text-[11px]">imageUrl</code>, <code className="font-mono text-[11px]">textHi</code>, <code className="font-mono text-[11px]">optionsHi</code>, <code className="font-mono text-[11px]">explanationHi</code> are all optional):
                </p>
                <pre className="mt-1.5 overflow-x-auto rounded-xl bg-slate-900 p-3 font-mono text-[11px] text-emerald-300">
{`[
  {
    "text": "What is 2 + 2 * 3?",
    "textHi": "2 + 2 * 3 का मान क्या है?",
    "imageUrl": "https://example.com/diagram.png",
    "options": { "A": "8", "B": "12", "C": "10", "D": "6" },
    "optionsHi": { "A": "8", "B": "12", "C": "10", "D": "6" },
    "correctOption": "A",
    "marks": 4,
    "explanation": "Multiplication comes before addition.",
    "explanationHi": "जोड़ से पहले गुणा किया जाता है।"
  }
]`}
                </pre>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5">
                <label className="flex items-center gap-2 text-xs font-bold text-emerald-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bulkOverrideEnabled}
                    onChange={(e) => setBulkOverrideEnabled(e.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-600"
                  />
                  Apply exam marks per question to all imported items:
                </label>
                <input
                  type="number"
                  min={0.25}
                  max={100}
                  step="0.25"
                  disabled={!bulkOverrideEnabled}
                  value={bulkOverrideMarks}
                  onChange={(e) => setBulkOverrideMarks(Math.max(0.25, Number(e.target.value) || 0.25))}
                  className="w-20 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-extrabold text-[#0B1221] disabled:opacity-50"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">
                    Paste JSON Array
                  </label>
                  {bulkJson.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setBulkJson("");
                        setBulkPreviewFilter("all");
                      }}
                      className="text-[11px] font-semibold text-slate-500 hover:text-rose-600"
                    >
                      Clear JSON
                    </button>
                  )}
                </div>
                <textarea
                  rows={8}
                  value={bulkJson}
                  onChange={(e) => setBulkJson(e.target.value)}
                  placeholder="Paste JSON array here..."
                  className={`w-full rounded-xl border p-3 font-mono text-xs outline-none transition ${
                    bulkValidation.syntaxError || bulkValidation.errorCount > 0
                      ? "border-rose-400 bg-rose-50/20 focus:border-rose-500"
                      : !bulkValidation.empty
                        ? "border-emerald-400 bg-emerald-50/20 focus:border-emerald-500"
                        : "border-slate-300 focus:border-[#2B4EFF]"
                  }`}
                />
              </div>

              {/* Live Row-by-Row Validation & Pre-Import Preview */}
              {!bulkValidation.empty && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
                  {bulkValidation.syntaxError ? (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{bulkValidation.syntaxError}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold">
                          <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-slate-800">
                            {bulkValidation.rows.length} Total
                          </span>
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-800">
                            {bulkValidation.validCount} Valid
                          </span>
                          {bulkValidation.errorCount > 0 && (
                            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-rose-800">
                              {bulkValidation.errorCount} With Errors
                            </span>
                          )}
                          {bulkValidation.imageCount > 0 && (
                            <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-indigo-800">
                              {bulkValidation.imageCount} With Diagrams
                            </span>
                          )}
                          {bulkValidation.hindiCount > 0 && (
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800">
                              {bulkValidation.hindiCount} Bilingual (HI)
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setBulkPreviewOpen((v) => !v)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-[#0B1221]"
                        >
                          {bulkPreviewOpen ? "Hide Preview" : "Show Preview"}
                          {bulkPreviewOpen ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>

                      {bulkPreviewOpen && (
                        <>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(
                              [
                                { id: "all", label: `All (${bulkValidation.rows.length})` },
                                { id: "errors", label: `Errors (${bulkValidation.errorCount})` },
                                { id: "valid", label: `Valid (${bulkValidation.validCount})` },
                              ] as const
                            ).map((tab) => (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => setBulkPreviewFilter(tab.id)}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                                  bulkPreviewFilter === tab.id
                                    ? tab.id === "errors"
                                      ? "bg-rose-600 text-white"
                                      : "bg-[#0B1221] text-white"
                                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                                }`}
                              >
                                {tab.label}
                              </button>
                            ))}
                          </div>

                          <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                            {bulkValidation.rows
                              .filter((row) => {
                                if (bulkPreviewFilter === "errors") return row.errors.length > 0;
                                if (bulkPreviewFilter === "valid") return row.errors.length === 0;
                                return true;
                              })
                              .map((row) => {
                                const hasErr = row.errors.length > 0;
                                return (
                                  <div
                                    key={row.index}
                                    className={`rounded-xl border px-3 py-2 text-xs ${
                                      hasErr
                                        ? "border-rose-300 bg-rose-50"
                                        : "border-emerald-200 bg-white"
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <p className="min-w-0 flex-1 font-semibold text-[#0B1221]">
                                        <span
                                          className={`mr-1.5 font-mono text-[11px] font-extrabold ${
                                            hasErr ? "text-rose-700" : "text-[#2B4EFF]"
                                          }`}
                                        >
                                          Q{row.qNum}.
                                        </span>
                                        <span className="line-clamp-1 inline">{row.text}</span>
                                      </p>
                                      <div className="flex shrink-0 items-center gap-1">
                                        {row.hasImage && (
                                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-[#2B4EFF]">
                                            IMG
                                          </span>
                                        )}
                                        {row.hasHindi && (
                                          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                            HI
                                          </span>
                                        )}
                                        {row.correctOption && (
                                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                                            Ans: {row.correctOption}
                                          </span>
                                        )}
                                        {hasErr ? (
                                          <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                                        ) : (
                                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                        )}
                                      </div>
                                    </div>
                                    {hasErr && (
                                      <ul className="mt-1 space-y-0.5 text-[11px] font-bold text-rose-700">
                                        {row.errors.map((errMsg, i) => (
                                          <li key={i}>• {errMsg}</li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                );
                              })}
                            {bulkPreviewFilter === "errors" && bulkValidation.errorCount === 0 && (
                              <p className="py-4 text-center text-xs font-bold text-emerald-700">
                                No errors found — all {bulkValidation.rows.length} questions look ready to import!
                              </p>
                            )}
                          </div>
                        </>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-6 py-4">
              <div className="text-[11px] font-semibold">
                {!bulkValidation.empty && bulkValidation.errorCount > 0 ? (
                  <span className="text-rose-700">
                    Fix {bulkValidation.errorCount} row error(s) above before importing.
                  </span>
                ) : !bulkValidation.empty && bulkValidation.syntaxError ? (
                  <span className="text-rose-700">Fix JSON syntax error to continue.</span>
                ) : !bulkValidation.empty ? (
                  <span className="text-emerald-700">
                    ✓ Ready to import {bulkValidation.validCount} question(s)
                  </span>
                ) : (
                  <span className="text-slate-400">Up to 200 questions per batch</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBulkOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    importingBulk ||
                    bulkValidation.empty ||
                    Boolean(bulkValidation.syntaxError) ||
                    bulkValidation.errorCount > 0
                  }
                  onClick={handleBulkImport}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B4EFF] px-5 py-2 text-xs font-bold text-white hover:bg-[#1E38CC] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {importingBulk && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {importingBulk
                    ? "Importing..."
                    : !bulkValidation.empty && bulkValidation.errorCount === 0 && !bulkValidation.syntaxError
                      ? `Import ${bulkValidation.validCount} Question${bulkValidation.validCount === 1 ? "" : "s"}`
                      : "Import Questions"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Reuse Question Set from Past / Existing Exam Modal */}
      {reuseOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-[#0B1221]">
                  Reuse Question Set from Past Exam
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Copy all or selected questions into{" "}
                  <strong className="text-[#2B4EFF]">
                    {selectedExam ? `${selectedExam.code} — ${selectedExam.title}` : "this exam"}
                  </strong>
                  . Original past exam questions stay untouched.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReuseOpen(false)}
                className="rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Source Exam (Conducted / Saved)
                </label>
                <select
                  value={sourceExamId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSourceExamId(id);
                    loadSourceQuestions(id);
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#0B1221]"
                >
                  {otherExams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.code} — {ex.title} ({ex.questionCount} Qs • {ex.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Import Mode</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCopyMode("append")}
                    className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                      copyMode === "append"
                        ? "bg-[#2B4EFF] text-white"
                        : "border border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    Append to Bank
                  </button>
                  <button
                    type="button"
                    onClick={() => setCopyMode("replace")}
                    className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                      copyMode === "replace"
                        ? "bg-rose-600 text-white"
                        : "border border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    Replace Existing
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2">
              <label className="text-xs font-bold text-emerald-900">
                Marks per copied question <span className="font-normal text-emerald-700">(leave blank to keep original)</span>
              </label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 4].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setCopyMarksOverride(String(p))}
                    className={`rounded-lg px-2 py-1 text-[11px] font-extrabold ${
                      copyMarksOverride === String(p)
                        ? "bg-emerald-600 text-white"
                        : "border border-emerald-300 bg-white text-emerald-800"
                    }`}
                  >
                    {p}
                  </button>
                ))}
                <input
                  type="number"
                  min={0.25}
                  max={100}
                  step="0.25"
                  value={copyMarksOverride}
                  onChange={(e) => setCopyMarksOverride(e.target.value)}
                  placeholder="Keep"
                  className="w-16 rounded-lg border border-emerald-300 bg-white px-2 py-1 text-xs font-extrabold text-[#0B1221]"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={sourceSearch}
                  onChange={(e) => setSourceSearch(e.target.value)}
                  placeholder="Filter source questions..."
                  className="w-full rounded-xl border border-slate-300 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-[#2B4EFF]"
                />
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-500">
                  Selected: <strong>{selectedCopyIds.size}</strong> / {sourceQuestions.length}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCopyIds(new Set(filteredSourceQs.map((q) => q.id)))}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-200"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCopyIds(new Set())}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-200"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="mt-3 flex-1 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50/70 p-2 space-y-1.5 min-h-[180px] max-h-[340px]">
              {loadingSource ? (
                <div className="flex h-36 items-center justify-center text-xs text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#2B4EFF]" />
                  Loading stored questions...
                </div>
              ) : filteredSourceQs.length === 0 ? (
                <div className="flex h-36 items-center justify-center text-xs text-slate-500">
                  No questions found in this source exam.
                </div>
              ) : (
                filteredSourceQs.map((q) => {
                  const checked = selectedCopyIds.has(q.id);
                  return (
                    <label
                      key={q.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-xs transition ${
                        checked
                          ? "border-[#2B4EFF]/50 bg-indigo-50/70"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCopyId(q.id)}
                        className="mt-0.5 h-3.5 w-3.5 rounded accent-[#2B4EFF]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-[#0B1221]">
                          <span className="mr-1.5 font-mono text-[11px] text-slate-400">
                            Q{q.order}.
                          </span>
                          {q.text}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Ans: <strong className="text-emerald-700">{q.correctOption}</strong> •{" "}
                          {q.marks}m
                        </p>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            {copyMode === "replace" && (
              <p className="mt-2 text-[11px] font-semibold text-rose-600">
                Warning: Replace mode will delete all {questions.length} current question(s) in{" "}
                {selectedExam?.code} before copying the selected set.
              </p>
            )}

            <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={copying}
                onClick={() => setReuseOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={copying || selectedCopyIds.size === 0 || !sourceExamId}
                onClick={handleCopyFromPastExam}
                className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold text-white disabled:opacity-50 ${
                  copyMode === "replace"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-[#2B4EFF] hover:bg-[#1E38CC]"
                }`}
              >
                {copying ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Copying...
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    {copyMode === "replace" ? "Replace with" : "Copy"} {selectedCopyIds.size} Q(s)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete All / Reset Question Bank Modal */}
      {resetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
              <Trash2 className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-lg font-extrabold text-[#0B1221]">
              Delete All Questions?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              This will permanently delete all <strong>{questions.length} question(s)</strong> from{" "}
              <strong>{selectedExam ? `${selectedExam.code} — ${selectedExam.title}` : "this exam"}</strong>{" "}
              so you can upload a fresh question bank. This action cannot be undone.
            </p>
            <div className="mt-6 flex gap-2.5">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setResetOpen(false)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleDeleteAll}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-2.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {resetting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Deleting...
                  </>
                ) : (
                  "Yes, Delete All"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
