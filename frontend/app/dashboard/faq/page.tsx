"use client";

import { useEffect, useState, useCallback } from "react";
import { fetchApi } from "@/utils/api";

interface FaqItem {
  faqId: string;
  question: string;
  answer: string;
  status: "active" | "draft";
  source?: "manual" | "pdf";
  sourceKey?: string;
  createdAt: string;
  updatedAt?: string;
}

type UploadState = "idle" | "requesting-url" | "uploading" | "processing" | "done" | "error";

// ─── Confirmation Modal ────────────────────────────────────────────────────────
function ConfirmModal({
  message,
  onConfirm,
  onCancel,
}: {
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-white/10 rounded-2xl p-6 max-w-sm w-full shadow-2xl shadow-black/60">
        <div className="w-12 h-12 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center justify-center mx-auto mb-4">
          <svg className="w-6 h-6 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
        </div>
        <p className="text-white text-center font-medium mb-6">{message}</p>
        <div className="flex gap-3">
          <button onClick={onCancel} className="flex-1 px-4 py-2.5 rounded-xl border border-white/10 bg-slate-950 text-slate-300 hover:bg-emerald-500/10 hover:text-white text-sm font-semibold transition-all">
            Cancel
          </button>
          <button onClick={onConfirm} className="flex-1 px-4 py-2.5 rounded-xl bg-red-500 hover:bg-red-400 text-white text-sm font-bold transition-all shadow-lg shadow-red-500/20">
            Remove
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Edit Modal ────────────────────────────────────────────────────────────────
function EditModal({
  item,
  onSave,
  onClose,
}: {
  item: FaqItem;
  onSave: (faqId: string, q: string, a: string) => Promise<void>;
  onClose: () => void;
}) {
  const [question, setQuestion] = useState(item.question);
  const [answer, setAnswer] = useState(item.answer);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    await onSave(item.faqId, question, answer);
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-white/10 rounded-2xl p-6 max-w-2xl w-full shadow-2xl shadow-black/60">
        <div className="flex items-center justify-between mb-6 pb-3 border-b border-white/5">
          <h3 className="text-lg font-bold text-white">Edit FAQ Item</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-emerald-400/80 uppercase tracking-wider mb-2">Question</label>
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400/50 transition-all text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-emerald-400/80 uppercase tracking-wider mb-2">Answer</label>
            <textarea
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              rows={5}
              className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400/50 transition-all resize-y text-sm leading-relaxed"
            />
          </div>
        </div>
        <div className="flex justify-end gap-3 mt-6 pt-3 border-t border-white/5">
          <button onClick={onClose} className="px-5 py-2.5 rounded-xl border border-white/10 bg-slate-950 text-slate-300 hover:bg-emerald-500/10 hover:text-white text-sm font-semibold transition-all">
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !question.trim() || !answer.trim()}
            className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-sm font-bold transition-all shadow-lg shadow-black/40"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function FaqPage() {
  const [faqItems, setFaqItems] = useState<FaqItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Form
  const [showForm, setShowForm] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [saving, setSaving] = useState(false);

  // Upload
  const [showUpload, setShowUpload] = useState(false);
  const [uploadState, setUploadState] = useState<UploadState>("idle");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  // Filter & Pagination state
  const [activeTab, setActiveTab] = useState<"active" | "draft">("active");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Selection & Action state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activating, setActivating] = useState<string | null>(null);
  const [bulkActivating, setBulkActivating] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<FaqItem | null>(null);
  const [editingItem, setEditingItem] = useState<FaqItem | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  useEffect(() => { fetchFaq(); }, []);

  // Reset pagination on filter change
  useEffect(() => {
    setCurrentPage(1);
    setSelectedIds(new Set());
  }, [activeTab, searchQuery, pageSize]);

  const fetchFaq = async () => {
    try {
      setLoading(true);
      const res = await fetchApi(`/faq?status=all`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setFaqItems(data.faq || []);
    } catch {
      setError("Could not load knowledge base.");
    } finally {
      setLoading(false);
    }
  };

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(""), 4000);
  };

  // ── Create FAQ ──
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetchApi(`/faq`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, answer }),
      });
      if (!res.ok) throw new Error();
      setQuestion(""); setAnswer(""); setShowForm(false);
      showSuccess("FAQ added successfully!");
      await fetchFaq();
    } catch {
      setError("Error saving FAQ.");
    } finally {
      setSaving(false);
    }
  };

  // ── Edit FAQ ──
  const handleEdit = async (faqId: string, q: string, a: string) => {
    try {
      const res = await fetchApi(`/faq/${faqId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, answer: a }),
      });
      if (!res.ok) throw new Error();
      showSuccess("FAQ updated successfully.");
      setEditingItem(null);
      await fetchFaq();
    } catch {
      setError("Error updating FAQ.");
    }
  };

  // ── Upload PDF ──
  const handleFileUpload = useCallback(async (file: File) => {
    if (!file || file.type !== "application/pdf") { setError("Only PDF files are accepted."); return; }
    if (file.size > 10 * 1024 * 1024) { setError("File must be under 10 MB."); return; }

    setError("");
    setUploadState("requesting-url");
    setUploadProgress(0);

    try {
      const urlRes = await fetchApi(`/faq/upload-url`);
      if (!urlRes.ok) throw new Error("Failed to get upload URL.");
      const { url, fields } = await urlRes.json();

      setUploadState("uploading");
      await uploadWithProgress(url, fields, file, setUploadProgress);

      setUploadState("processing");
      showSuccess("PDF uploaded! AI is extracting questions and answers...");

      // Polling progressivo
      const prevDrafts = faqItems.filter((i) => i.status === "draft").length;
      let attempts = 0;
      while (attempts < 6) {
        await new Promise((r) => setTimeout(r, 4000));
        attempts++;
        try {
          const res = await fetchApi(`/faq?status=all`);
          if (res.ok) {
            const data = await res.json();
            const items: FaqItem[] = data.faq || [];
            setFaqItems(items);
            const currentDrafts = items.filter((i) => i.status === "draft").length;
            if (currentDrafts > prevDrafts) {
              break;
            }
          }
        } catch {}
      }

      setUploadState("done");
      showSuccess("Processing complete! Review drafts before activating.");
      setActiveTab("draft");
      setShowUpload(false);
    } catch (err: any) {
      setUploadState("error");
      setError(err.message || "Error uploading file.");
    } finally {
      setTimeout(() => setUploadState("idle"), 1500);
    }
  }, [faqItems]);

  const uploadWithProgress = (url: string, fields: Record<string, string>, file: File, onProgress: (p: number) => void) =>
    new Promise<void>((resolve, reject) => {
      const formData = new FormData();
      Object.entries(fields).forEach(([k, v]) => formData.append(k, v));
      formData.append("file", file);

      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`S3 error: ${xhr.status}`)));
      xhr.onerror = () => reject(new Error("Network error during file upload."));
      xhr.send(formData);
    });

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFileUpload(file);
  }, [handleFileUpload]);

  // ── Activate single ──
  const handleActivate = async (faqId: string) => {
    setActivating(faqId);
    try {
      const res = await fetchApi(`/faq/${faqId}/activate`, { method: "PATCH" });
      if (!res.ok) throw new Error();
      showSuccess("Item activated successfully!");
      setSelectedIds((prev) => { const n = new Set(prev); n.delete(faqId); return n; });
      await fetchFaq();
    } catch {
      setError("Error activating item.");
    } finally {
      setActivating(null);
    }
  };

  // ── Bulk activate ──
  const handleBulkActivate = async () => {
    if (selectedIds.size === 0) return;
    setBulkActivating(true);
    try {
      const res = await fetchApi(`/faq/bulk-activate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ faqIds: Array.from(selectedIds) }),
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || "Unknown API error");
      }
      const data = await res.json();
      showSuccess(`${data.activated} item(s) activated successfully!`);
      setSelectedIds(new Set());
      await fetchFaq();
      setActiveTab("active");
    } catch (err: any) {
      setError(err.message || "Error activating selected items.");
    } finally {
      setBulkActivating(false);
    }
  };

  // ── Delete ──
  const handleDelete = async (item: FaqItem) => {
    setConfirmDelete(null);
    setDeleting(item.faqId);
    try {
      const res = await fetchApi(`/faq/${item.faqId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      showSuccess("Item removed.");
      setSelectedIds((prev) => { const n = new Set(prev); n.delete(item.faqId); return n; });
      await fetchFaq();
    } catch {
      setError("Error removing item.");
    } finally {
      setDeleting(null);
    }
  };

  // ── Selection helpers ──
  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectAll = (items: FaqItem[]) => {
    if (selectedIds.size === items.length && items.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((i) => i.faqId)));
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // ── Filtered & Paginated items ──
  const activeItems = faqItems.filter((i) => i.status === "active");
  const draftItems  = faqItems.filter((i) => i.status === "draft");
  const displayed   = (activeTab === "active" ? activeItems : draftItems);
  const filtered    = displayed.filter((i) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return i.question.toLowerCase().includes(q) || i.answer.toLowerCase().includes(q);
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginatedItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const startIdx = filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIdx = Math.min(currentPage * pageSize, filtered.length);

  const uploadLabel: Record<UploadState, string> = {
    idle: "Drag a PDF here or click to select",
    "requesting-url": "Preparing upload...",
    uploading: `Uploading... ${uploadProgress}%`,
    processing: "Processing with AI...",
    done: "Done!",
    error: "Upload error",
  };

  return (
    <div className="max-w-5xl mx-auto">
      {/* ── Modals ── */}
      {confirmDelete && (
        <ConfirmModal
          message={`Permanently remove "${confirmDelete.question.slice(0, 60)}${confirmDelete.question.length > 60 ? "…" : ""}"?`}
          onConfirm={() => handleDelete(confirmDelete)}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
      {editingItem && (
        <EditModal
          item={editingItem}
          onSave={handleEdit}
          onClose={() => setEditingItem(null)}
        />
      )}

      {/* ── Header (Estilo Inbox) ── */}
      <div className="flex items-center justify-between mb-8 gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight flex items-center gap-3">
            <svg className="w-8 h-8 text-emerald-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
            Knowledge Base
          </h1>
          <p className="text-slate-400 mt-1 flex items-center gap-2 text-sm">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            {faqItems.length} cataloged item(s) · {activeItems.length} active · {draftItems.length} drafts
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowUpload(!showUpload)}
            className={`px-4 py-2 rounded-xl border text-sm font-semibold transition-all flex items-center gap-2 shadow-sm ${
              showUpload
                ? "bg-emerald-500/20 border-white/10 text-emerald-300"
                : "bg-slate-900 hover:bg-emerald-500/10 border-white/10 text-slate-200"
            }`}
          >
            <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            Import PDF
          </button>

          <button
            onClick={() => { setShowForm(!showForm); setQuestion(""); setAnswer(""); }}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 shadow-sm ${
              showForm
                ? "bg-slate-950 text-slate-300 hover:bg-emerald-500/10 border border-white/10"
                : "bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold shadow-lg shadow-black/40 active:scale-[0.98]"
            }`}
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={showForm ? "M6 18L18 6M6 6l12 12" : "M12 4v16m8-8H4"} />
            </svg>
            {showForm ? "Cancel" : "Add Manual"}
          </button>
        </div>
      </div>

      {/* ── Alerts ── */}
      {successMsg && (
        <div className="mb-5 bg-emerald-500/10 border border-white/10 rounded-xl px-4 py-3 text-emerald-400 text-sm flex items-center gap-2 animate-fade-in">
          <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
          {successMsg}
        </div>
      )}
      {error && (
        <div className="mb-5 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-red-400 text-sm flex items-center gap-2">
          <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
          {error}
          <button onClick={() => setError("")} className="ml-auto text-red-500 hover:text-red-300">✕</button>
        </div>
      )}

      {/* ── Upload Zone (Compacta e Recolhível) ── */}
      {showUpload && (
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => { if (uploadState === "idle") document.getElementById("pdf-input")?.click(); }}
          className={`mb-6 border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
            isDragging ? "border-emerald-400 bg-emerald-500/10 scale-[1.005]" :
            uploadState !== "idle" ? "border-white/10 bg-slate-900/40 cursor-default" :
            "border-white/10 bg-slate-900/60 hover:border-white/10 hover:bg-slate-900"
          }`}
        >
          <input id="pdf-input" type="file" accept="application/pdf" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileUpload(f); e.target.value = ""; }} />
          <div className="flex items-center justify-center gap-3">
            {uploadState === "uploading" ? (
              <div className="flex items-center gap-4 w-full max-w-sm">
                <div className="flex-1 bg-slate-950 rounded-full h-2.5 overflow-hidden border border-white/10">
                  <div className="h-full bg-emerald-500 rounded-full transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
                </div>
                <span className="text-emerald-400 text-sm font-medium whitespace-nowrap">{uploadProgress}%</span>
              </div>
            ) : uploadState === "processing" ? (
              <div className="flex items-center gap-3">
                <div className="w-5 h-5 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" />
                <p className="text-emerald-300 text-sm font-medium">Processing PDF with Amazon Bedrock...</p>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-white/10 flex items-center justify-center text-emerald-400">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                </div>
                <div className="text-left">
                  <p className="text-slate-200 text-sm font-medium">{uploadLabel[uploadState]}</p>
                  <p className="text-slate-400 text-xs">PDF · max 10 MB · AI automatically extracts Q&A to drafts</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Formulário Manual ── */}
      {showForm && (
        <div className="mb-6 bg-slate-900/80 border border-white/10 rounded-2xl p-6 shadow-2xl backdrop-blur-xl">
          <h3 className="text-base font-bold text-white mb-4">New Manual Entry</h3>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-emerald-400/80 uppercase tracking-wider mb-2">Customer Question</label>
              <input type="text" value={question} onChange={(e) => setQuestion(e.target.value)}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400/50 transition-all text-sm"
                placeholder="E.g.: How do I cancel my subscription?" required />
            </div>
            <div>
              <label className="block text-xs font-semibold text-emerald-400/80 uppercase tracking-wider mb-2">Standard Answer</label>
              <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={3}
                className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400/50 transition-all resize-y text-sm leading-relaxed"
                placeholder="E.g.: Go to Settings > Subscription > Cancel..." required />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-xl text-slate-400 hover:text-white text-xs">
                Cancel
              </button>
              <button type="submit" disabled={saving}
                className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold rounded-xl transition-all text-xs shadow-lg shadow-black/40">
                {saving ? "Saving..." : "Add to Base"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Filtros e Barra de Busca (Estilo Inbox) ── */}
      <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
        {/* Tabs de Status */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-hide bg-slate-900/70 p-1.5 rounded-xl border border-white/5 w-fit backdrop-blur-sm">
          <button
            onClick={() => setActiveTab("active")}
            className={`px-3 py-1.5 text-sm font-medium rounded-lg whitespace-nowrap transition-all flex items-center gap-2 ${
              activeTab === "active"
                ? "bg-slate-950 text-white shadow-sm border border-white/10"
                : "text-slate-400 hover:bg-emerald-500/10 hover:text-emerald-200"
            }`}
          >
            Active
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
              activeTab === "active" ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-950 text-slate-500"
            }`}>
              {activeItems.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("draft")}
            className={`px-3 py-1.5 text-sm font-medium rounded-lg whitespace-nowrap transition-all flex items-center gap-2 ${
              activeTab === "draft"
                ? "bg-slate-950 text-white shadow-sm border border-white/10"
                : "text-slate-400 hover:bg-emerald-500/10 hover:text-emerald-200"
            }`}
          >
            Drafts (AI)
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
              activeTab === "draft" ? "bg-amber-500/20 text-amber-300" : "bg-slate-950 text-slate-500"
            }`}>
              {draftItems.length}
            </span>
          </button>
        </div>

        {/* Busca */}
        <div className="relative flex-1 max-w-md min-w-[240px]">
          <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            placeholder="Search by question or answer..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-900/70 border border-white/10 rounded-xl pl-9 pr-8 py-2 text-sm text-slate-100 placeholder-slate-400 focus:outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400/50 transition-all"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          )}
        </div>
      </div>

      {/* ── Barra de Ação em Massa (Rascunhos) ── */}
      {activeTab === "draft" && selectedIds.size > 0 && (
        <div className="mb-4 bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-2.5 flex items-center justify-between gap-4">
          <span className="text-amber-400 text-xs font-semibold">
            {selectedIds.size} draft(s) selected
          </span>
          <div className="flex items-center gap-2">
            <button onClick={() => setSelectedIds(new Set())} className="text-slate-400 hover:text-white text-xs transition-colors">
              Clear selection
            </button>
            <button
              onClick={handleBulkActivate}
              disabled={bulkActivating}
              className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 shadow-md shadow-black/40"
            >
              {bulkActivating ? (
                <><div className="w-3 h-3 rounded-full border-2 border-slate-950 border-t-transparent animate-spin" /> Activating...</>
              ) : (
                <>✓ Activate {selectedIds.size} selected</>
              )}
            </button>
          </div>
        </div>
      )}

      {/* ── Contêiner Principal com Design Idêntico ao Inbox ── */}
      {loading ? (
        <div className="flex items-center justify-center py-32">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-slate-900/70 border border-white/10 rounded-2xl p-16 text-center backdrop-blur-xl shadow-2xl">
          <div className="w-16 h-16 bg-slate-950 rounded-full flex items-center justify-center mx-auto mb-4 border border-white/10">
            <span className="text-2xl">{searchQuery ? "🔍" : activeTab === "active" ? "📚" : "📄"}</span>
          </div>
          <h3 className="text-lg font-bold text-white mb-2">
            {searchQuery ? "No results found" : activeTab === "active" ? "No active items" : "No drafts"}
          </h3>
          <p className="text-slate-400 text-sm max-w-sm mx-auto">
            {searchQuery
              ? "Try searching with different keywords."
              : activeTab === "active"
              ? "Add a manual entry or import a PDF for the AI to automatically extract answers."
              : "Import a PDF above to extract questions and answers in draft mode."}
          </p>
        </div>
      ) : (
        <div className="bg-slate-900/70 border border-white/10 rounded-2xl shadow-2xl overflow-hidden backdrop-blur-xl flex flex-col h-[calc(100vh-19rem)] min-h-[440px]">
          {/* Table Header */}
          <div className="grid grid-cols-12 gap-4 px-6 py-3 border-b border-white/5 bg-slate-950/80 text-xs font-semibold text-emerald-400/80 uppercase tracking-wider items-center select-none">
            <div className="col-span-12 sm:col-span-6 flex items-center gap-3">
              {activeTab === "draft" && (
                <input
                  type="checkbox"
                  checked={selectedIds.size === paginatedItems.length && paginatedItems.length > 0}
                  onChange={() => toggleSelectAll(paginatedItems)}
                  className="rounded border-white/10 bg-slate-950 accent-emerald-500 cursor-pointer"
                />
              )}
              <span>Question</span>
            </div>
            <div className="col-span-12 sm:col-span-3 hidden sm:block">Answer</div>
            <div className="col-span-6 sm:col-span-1 text-center hidden sm:block">Source</div>
            <div className="col-span-6 sm:col-span-2 text-right">Action</div>
          </div>

          {/* Table Body com Scroll Interno Limitado */}
          <div className="overflow-y-auto custom-scrollbar flex-1">
            <div className="flex flex-col divide-y divide-emerald-500/10">
              {paginatedItems.map((item) => {
                const isExpanded = expandedIds.has(item.faqId);
                const isSelected = selectedIds.has(item.faqId);

                return (
                  <div
                    key={item.faqId}
                    className={`transition-colors ${
                      isSelected ? "bg-emerald-500/10" : "hover:bg-emerald-500/5"
                    }`}
                  >
                    {/* Linha Principal da Tabela */}
                    <div
                      onClick={() => toggleExpand(item.faqId)}
                      className="grid grid-cols-12 gap-4 px-6 py-3.5 items-center cursor-pointer group"
                    >
                      {/* Coluna Pergunta */}
                      <div className="col-span-12 sm:col-span-6 flex items-center gap-3 min-w-0">
                        {activeTab === "draft" && (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              e.stopPropagation();
                              toggleSelect(item.faqId);
                            }}
                            onClick={(e) => e.stopPropagation()}
                            className="rounded border-white/10 bg-slate-950 accent-emerald-500 shrink-0 cursor-pointer"
                          />
                        )}
                        <svg
                          className={`w-4 h-4 text-slate-400 group-hover:text-emerald-400 transition-transform shrink-0 ${
                            isExpanded ? "rotate-90 text-emerald-400" : ""
                          }`}
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                        <span className="text-slate-100 font-medium text-sm group-hover:text-emerald-300 transition-colors truncate">
                          {item.question}
                        </span>
                      </div>

                      {/* Coluna Resposta Preview */}
                      <div className="col-span-12 sm:col-span-3 hidden sm:block min-w-0">
                        <span className="text-slate-400 text-xs truncate block">
                          {item.answer}
                        </span>
                      </div>

                      {/* Coluna Origem */}
                      <div className="col-span-6 sm:col-span-1 text-center hidden sm:flex justify-center">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-semibold rounded border uppercase tracking-wider ${
                            item.source === "pdf"
                              ? "bg-emerald-500/10 text-emerald-300 border-white/10"
                              : "bg-slate-950 text-slate-400 border-white/10"
                          }`}
                        >
                          {item.source === "pdf" ? "PDF" : "Manual"}
                        </span>
                      </div>

                      {/* Coluna Ações */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="col-span-6 sm:col-span-2 flex items-center justify-end gap-1.5 shrink-0"
                      >
                        {item.status === "draft" && (
                          <button
                            onClick={() => handleActivate(item.faqId)}
                            disabled={activating === item.faqId}
                            title="Activate Draft"
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 text-xs font-semibold transition-colors border border-white/10 flex items-center gap-1"
                          >
                            {activating === item.faqId ? (
                              <div className="w-3 h-3 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" />
                            ) : (
                              "✓ Activate"
                            )}
                          </button>
                        )}
                        <button
                          onClick={() => setEditingItem(item)}
                          title="Edit Item"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-emerald-500/10 transition-colors"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536M9 13l6.586-6.586a2 2 0 112.828 2.828L11.828 15.828a4 4 0 01-1.414.828l-3 1 1-3a4 4 0 01.828-1.414z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => setConfirmDelete(item)}
                          disabled={deleting === item.faqId}
                          title="Delete Item"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7V4h6v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>

                    {/* Detalhe Expandido Inline (Accordion) */}
                    {isExpanded && (
                      <div className="px-6 pb-4 pt-1 bg-slate-950/40 border-t border-white/5 animate-fade-in">
                        <div className="bg-slate-950/90 rounded-xl p-4 border border-white/10 shadow-inner">
                          <div className="text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-2">
                            Full Answer Registered:
                          </div>
                          <p className="text-slate-100 text-sm leading-relaxed whitespace-pre-wrap font-sans">
                            {item.answer}
                          </p>
                          <div className="mt-3 pt-3 border-t border-white/5 flex items-center justify-between text-[11px] text-slate-400 flex-wrap gap-2">
                            <span>
                              Registered on {new Date(item.createdAt).toLocaleDateString("en-US")} at {new Date(item.createdAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
                              {item.updatedAt && ` · Updated on ${new Date(item.updatedAt).toLocaleDateString("en-US")}`}
                            </span>
                            <span className="capitalize">
                              Source: {item.source === "pdf" ? "PDF Document" : "Manual Entry"}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Footer com Paginação para Produção em Grande Escala */}
          <div className="px-6 py-3 border-t border-white/5 bg-slate-950/90 flex items-center justify-between text-xs text-slate-400 flex-wrap gap-3 select-none">
            <div className="flex items-center gap-2">
              <span>
                Showing <strong className="text-white">{startIdx}–{endIdx}</strong> of <strong className="text-white">{filtered.length}</strong> items
              </span>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-slate-400">Per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="bg-slate-900 border border-white/10 text-slate-200 rounded-lg px-2.5 py-1 focus:outline-none focus:border-emerald-400 text-xs"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-1 rounded-lg border border-white/10 bg-slate-900 hover:bg-emerald-500/10 text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors font-medium"
                >
                  Previous
                </button>
                <span className="px-2 font-semibold text-white">
                  {currentPage} / {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="px-3 py-1 rounded-lg border border-white/10 bg-slate-900 hover:bg-emerald-500/10 text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors font-medium"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
