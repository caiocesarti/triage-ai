"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { fetchApi } from "@/utils/api";

interface EmailDetail {
  emailId: string;
  source?: string;
  sourceId?: string | null;
  from: string;
  subject: string;
  body: string;
  status: string;
  urgencia?: string;
  categoria?: string;
  resposta_sugerida?: string | null;
  confianca?: string;
  resposta_final?: string;
  sentimento?: string;
  nome_cliente?: string | null;
  churn_risk?: boolean;
  acao_recomendada?: string;
  receivedAt: string;
  classifiedAt?: string;
  approvedAt?: string;
}

// ─── Discard Confirmation Modal ──────────────────────────────────────────
function ConfirmDeleteModal({
  isOpen,
  onConfirm,
  onCancel,
  loading,
}: {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  loading: boolean;
}) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-fade-in">
      <div className="bg-slate-900 border border-white/10 rounded-2xl p-6 max-w-sm w-full shadow-2xl shadow-black/60">
        <div className="w-12 h-12 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center justify-center mx-auto mb-4 text-red-400">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7V4h6v3M4 7h16" />
          </svg>
        </div>
        <h3 className="text-white font-bold text-center text-lg mb-2">Discard Ticket?</h3>
        <p className="text-slate-400 text-center text-sm mb-6 leading-relaxed">
          This message will be permanently removed from the dashboard and will not receive a reply.
        </p>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            disabled={loading}
            className="flex-1 px-4 py-2.5 rounded-xl border border-white/10 bg-slate-950 text-slate-300 hover:bg-emerald-500/10 hover:text-white text-sm font-medium transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className="flex-1 px-4 py-2.5 rounded-xl bg-red-500 hover:bg-red-400 text-white text-sm font-bold transition-colors shadow-lg shadow-red-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? "Discarding..." : "Yes, Discard"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Formatting Helpers ───────────────────────────────────────────────────
function formatCategory(cat?: string) {
  if (!cat) return "General";
  const map: Record<string, string> = {
    cobranca_incorreta: "Incorrect Billing",
    cobranca: "Billing",
    suporte_tecnico: "Technical Support",
    suporte: "Technical Support",
    cancelamento: "Cancellation",
    duvida_comercial: "Sales Inquiry",
    comercial: "Sales",
    elogio_sugestao: "Compliment / Suggestion",
    reclamacao: "Complaint",
    financeiro: "Financial",
  };
  const key = cat.toLowerCase().trim();
  return map[key] || cat.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function getSentimentInfo(sentiment?: string) {
  const s = sentiment?.toLowerCase().trim();
  switch (s) {
    case "satisfeito":
    case "positivo":
      return { emoji: "😊", label: "Satisfied", color: "text-emerald-400", bg: "bg-emerald-500/10 border-white/10" };
    case "frustrado":
      return { emoji: "😟", label: "Frustrated", color: "text-amber-400", bg: "bg-amber-500/10 border-amber-500/20" };
    case "irritado":
    case "negativo":
      return { emoji: "😠", label: "Angry", color: "text-red-400", bg: "bg-red-500/10 border-red-500/20" };
    default:
      return { emoji: "😐", label: "Neutral", color: "text-slate-300", bg: "bg-emerald-500/10 border-white/10" };
  }
}

export default function EmailDetailPage() {
  const params = useParams();
  const router = useRouter();
  const emailId = params.emailId as string;

  const [email, setEmail] = useState<EmailDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editedResponse, setEditedResponse] = useState("");
  const [classifying, setClassifying] = useState(false);
  const [approving, setApproving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [copiedId, setCopiedId] = useState(false);
  const [copiedBody, setCopiedBody] = useState(false);
  const [copiedReply, setCopiedReply] = useState(false);

  useEffect(() => {
    fetchEmail();
  }, [emailId]);

  const fetchEmail = async () => {
    try {
      setLoading(true);
      const res = await fetchApi(`/emails/${emailId}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setEmail(data);
      setEditedResponse(data.resposta_sugerida || "");
    } catch (err) {
      console.error("Error fetching email:", err);
      setError("Could not load the email.");
    } finally {
      setLoading(false);
    }
  };

  const handleClassify = async () => {
    setClassifying(true);
    setError("");
    try {
      // Agora chamamos diretamente o API Gateway através do fetchApi (ele já lida com Auth e Cors)
      const res = await fetchApi(`/emails/${emailId}/classify`, {
        method: "POST",
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP ${res.status}`);
      }
      await fetchEmail();
      setSuccessMsg("Classification completed successfully via Amazon Bedrock Nova Lite.");
      setTimeout(() => setSuccessMsg(""), 3500);
    } catch (err: any) {
      setError(err?.message || "Error classifying. AI might be unavailable or quota exceeded.");
    } finally {
      setClassifying(false);
    }
  };

  const handleApprove = async () => {
    setApproving(true);
    setError("");
    try {
      const res = await fetchApi(`/emails/${emailId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resposta_final: editedResponse }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await fetchEmail();
      setSuccessMsg("Response approved by operator and saved in DynamoDB (dispatch stub in prototype).");
      setTimeout(() => setSuccessMsg(""), 4000);
    } catch {
      setError("Error approving response.");
    } finally {
      setApproving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError("");
    try {
      const res = await fetchApi(`/emails/${emailId}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      router.push("/dashboard");
    } catch {
      setError("Error discarding email.");
      setDeleting(false);
      setShowDeleteModal(false);
    }
  };

  const copyToClipboard = (text: string, setter: (val: boolean) => void) => {
    navigator.clipboard.writeText(text);
    setter(true);
    setTimeout(() => setter(false), 2000);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-36 gap-3">
        <div className="w-9 h-9 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" />
        <span className="text-slate-400 text-sm">Loading ticket...</span>
      </div>
    );
  }

  if (!email) {
    return (
      <div className="text-center py-32 bg-slate-900/70 rounded-2xl border border-white/10 p-8 max-w-md mx-auto backdrop-blur-xl shadow-2xl">
        <div className="w-12 h-12 bg-slate-950 border border-white/10 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-400">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h2 className="text-lg font-bold text-white mb-1">Message not found</h2>
        <p className="text-slate-400 text-xs mb-6">The requested ticket does not exist or has been removed.</p>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-white/10 rounded-xl text-sm font-semibold transition-colors"
        >
          &larr; Back to Inbox
        </Link>
      </div>
    );
  }

  const sentiment = getSentimentInfo(email.sentimento);
  const isResolved = email.status === "approved" || email.status === "sent";
  const initial = (email.nome_cliente || email.from).charAt(0).toUpperCase();

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12 animate-fade-in">
      <ConfirmDeleteModal
        isOpen={showDeleteModal}
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteModal(false)}
        loading={deleting}
      />

      {/* ── Header & Breadcrumbs ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/5">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-emerald-400 transition-colors mb-2 group"
          >
            <svg
              className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1 text-emerald-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Back to Inbox
          </Link>

          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
              Ticket <span className="font-mono text-emerald-400 font-semibold">#{emailId.split("-")[0]}</span>
            </h1>

            <button
              onClick={() => copyToClipboard(emailId, setCopiedId)}
              title="Copy full ID"
              className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-emerald-500/10 border border-white/10 text-slate-400 hover:text-emerald-300 text-[11px] font-mono transition-colors flex items-center gap-1.5 shadow-sm"
            >
              {copiedId ? (
                <>
                  <svg className="w-3 h-3 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <svg className="w-3 h-3 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  <span>Copy ID</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Badges de Status no Topo */}
        <div className="flex items-center gap-2 flex-wrap">
          {email.churn_risk && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-bold uppercase tracking-wider animate-pulse">
              <span>🚨</span> Churn Risk
            </span>
          )}

          {email.urgencia && (
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold uppercase tracking-wider border ${
                email.urgencia === "alta"
                  ? "bg-red-500/10 border-red-500/30 text-red-400"
                  : email.urgencia === "media"
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-400"
                  : "bg-emerald-500/10 border-white/10 text-emerald-400"
              }`}
            >
              Urgency {email.urgencia}
            </span>
          )}

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold uppercase tracking-wider border ${
              isResolved
                ? "bg-emerald-500/10 border-white/10 text-emerald-400"
                : email.status === "pending"
                ? "bg-amber-500/10 border-amber-500/30 text-amber-400"
                : "bg-slate-500/5 border-teal-500/30 text-teal-300"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isResolved
                  ? "bg-emerald-400"
                  : email.status === "pending"
                  ? "bg-amber-400 animate-pulse"
                  : "bg-teal-400 animate-pulse"
              }`}
            />
            {isResolved
              ? "Resolved"
              : email.status === "pending"
              ? "Awaiting AI"
              : "Ready for Review"}
          </span>
        </div>
      </div>

      {/* ── Notificações Flutuantes ── */}
      {successMsg && (
        <div className="bg-emerald-500/10 border border-white/10 rounded-xl px-4 py-3 text-emerald-300 text-sm font-medium flex items-center gap-3 animate-fade-in shadow-lg shadow-emerald-500/5">
          <svg className="w-5 h-5 flex-shrink-0 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          {successMsg}
        </div>
      )}

      {error && (
        <div className="bg-red-500/10 border border-red-500/25 rounded-xl px-4 py-3 text-red-300 text-sm font-medium flex items-center gap-3 animate-fade-in shadow-lg shadow-red-500/5">
          <svg className="w-5 h-5 flex-shrink-0 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
          {error}
        </div>
      )}

      {/* ── Grid Principal de 2 Colunas ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ══════════════════════════════════════════════════════════════════════════
            COLUNA ESQUERDA (7 colunas): Mensagem do Cliente + Insights de IA
        ══════════════════════════════════════════════════════════════════════════ */}
        <div className="lg:col-span-7 space-y-6">
          {/* Card: E-mail Original do Cliente */}
          <div className="bg-slate-900/70 border border-white/10 rounded-2xl p-6 backdrop-blur-xl shadow-xl space-y-5">
            {/* Remetente & Horário */}
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/5">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center text-white font-bold text-base shadow-inner shrink-0 ${
                    email.churn_risk
                      ? "bg-gradient-to-br from-red-600 to-rose-900 border border-red-500/30"
                      : "bg-gradient-to-br from-emerald-500 to-teal-700 border border-emerald-400/30"
                  }`}
                >
                  {initial}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-white text-sm truncate">
                      {email.nome_cliente || email.from}
                    </span>
                    {email.source && (
                      <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-slate-950 text-emerald-300 border border-white/10">
                        {email.source}
                      </span>
                    )}
                  </div>
                  <div className="text-slate-400 text-xs truncate mt-0.5">{email.from}</div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-slate-300 text-xs font-medium">
                  {new Date(email.receivedAt).toLocaleDateString("pt-BR", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                  })}
                </div>
                <div className="text-slate-400 text-[11px]">
                  {new Date(email.receivedAt).toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>
              </div>
            </div>

            {/* Assunto */}
            <div>
              <span className="text-[11px] font-semibold text-emerald-400/80 uppercase tracking-wider block mb-1">
                Email Subject
              </span>
              <h2 className="text-lg font-bold text-white leading-snug">{email.subject}</h2>
            </div>

            {/* Corpo da Mensagem (Tipografia Clean e Confortável) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold text-emerald-400/80 uppercase tracking-wider">
                  Message Content
                </span>
                <button
                  onClick={() => copyToClipboard(email.body, setCopiedBody)}
                  className="text-xs text-slate-400 hover:text-emerald-400 transition-colors flex items-center gap-1.5"
                >
                  {copiedBody ? (
                    <>
                      <svg className="w-3.5 h-3.5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      <span className="text-emerald-400 font-medium">Copied</span>
                    </>
                  ) : (
                    <>
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                      </svg>
                      <span>Copy Text</span>
                    </>
                  )}
                </button>
              </div>

              <div className="bg-slate-950/90 border border-white/10 rounded-xl p-5 shadow-inner">
                <p className="text-slate-100 text-sm leading-relaxed whitespace-pre-wrap font-sans selection:bg-emerald-500/30">
                  {email.body}
                </p>
              </div>
            </div>
          </div>

          {/* Card: Insights de Triagem & IA Bedrock */}
          <div
            className={`border rounded-2xl p-6 backdrop-blur-xl shadow-xl transition-all ${
              email.churn_risk
                ? "bg-red-950/20 border-red-500/30 shadow-[0_0_30px_rgba(239,68,68,0.1)]"
                : "bg-slate-900/70 border-white/10"
            }`}
          >
            <div className="flex items-center justify-between mb-5 pb-3 border-b border-white/5">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-white/10 flex items-center justify-center text-emerald-400">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">AI Triage Intelligence</h3>
                  <p className="text-[11px] text-slate-400">Real-time semantic classification</p>
                </div>
              </div>

              <span className="text-[10px] font-mono text-emerald-300 bg-slate-950 border border-white/10 px-2.5 py-1 rounded-md">
                Bedrock Nova Lite · us-east-1
              </span>
            </div>

            {/* Grid 2x2 de Métricas Clean */}
            <div className="grid grid-cols-2 gap-3.5">
              {/* Sentimento */}
              <div className="bg-slate-950/80 border border-white/10 rounded-xl p-3.5">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Customer Sentiment
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-xl leading-none">{sentiment.emoji}</span>
                  <span className={`text-sm font-bold ${sentiment.color}`}>{sentiment.label}</span>
                </div>
              </div>

              {/* Risco de Churn */}
              <div className="bg-slate-950/80 border border-white/10 rounded-xl p-3.5">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Cancellation Risk (Churn)
                </span>
                <div className="flex items-center gap-2">
                  {email.churn_risk ? (
                    <>
                      <span className="w-2 h-2 rounded-full bg-red-400 animate-pulse" />
                      <span className="text-sm font-bold text-red-400">🚨 High Risk Detected</span>
                    </>
                  ) : (
                    <>
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      <span className="text-sm font-bold text-emerald-400">✅ Low Risk</span>
                    </>
                  )}
                </div>
              </div>

              {/* Confiança IA */}
              <div className="bg-slate-950/80 border border-white/10 rounded-xl p-3.5">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Confidence Level
                </span>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-sm font-bold capitalize ${
                      email.confianca === "alta"
                        ? "text-emerald-400"
                        : email.confianca === "media"
                        ? "text-amber-400"
                        : "text-slate-300"
                    }`}
                  >
                    {email.confianca || "—"}
                  </span>
                </div>
              </div>

              {/* Categoria Formatada */}
              <div className="bg-slate-950/80 border border-white/10 rounded-xl p-3.5">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Mapped Category
                </span>
                <div className="text-sm font-bold text-slate-100 truncate">
                  {formatCategory(email.categoria)}
                </div>
              </div>
            </div>

            {/* Ação Recomendada ao Atendente */}
            {email.acao_recomendada && (
              <div
                className={`mt-4 rounded-xl p-4 border flex items-start gap-3 ${
                  email.churn_risk
                    ? "bg-red-500/10 border-red-500/25 text-red-300"
                    : "bg-emerald-500/10 border-white/10 text-emerald-200"
                }`}
              >
                <div className="p-1 rounded-md bg-white/5 shrink-0 mt-0.5">
                  <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider block opacity-75 mb-0.5">
                    Suggested Action for Operator
                  </span>
                  <p className="text-sm font-medium leading-snug">{email.acao_recomendada}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════════════════
            COLUNA DIREITA (5 colunas): Central de Resposta do Atendente (HITL)
        ══════════════════════════════════════════════════════════════════════════ */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-slate-900/70 border border-white/10 rounded-2xl p-6 backdrop-blur-xl shadow-2xl relative overflow-hidden flex flex-col">
            {/* Topbar do Card */}
            <div className="flex items-center justify-between mb-5 pb-3 border-b border-white/5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center text-white shadow-md shadow-black/40">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Response Center</h3>
                  <p className="text-[11px] text-slate-400">Human Validation and Dispatch</p>
                </div>
              </div>

              {email.status === "pending" && (
                <button
                  onClick={handleClassify}
                  disabled={classifying}
                  className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-lg transition-all shadow-md shadow-black/40 disabled:opacity-50 flex items-center gap-1.5 active:scale-95"
                >
                  {classifying ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                      Classifying...
                    </>
                  ) : (
                    "Trigger Bedrock"
                  )}
                </button>
              )}
            </div>

            {/* Resumo da Classificação (Prioridade e Categoria) */}
            {email.status !== "pending" && (
              <div className="grid grid-cols-2 gap-3 mb-5">
                <div className="bg-slate-950/80 border border-white/10 rounded-xl p-3">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                    Priority
                  </span>
                  <div
                    className={`text-sm font-bold capitalize ${
                      email.urgencia === "alta"
                        ? "text-red-400"
                        : email.urgencia === "media"
                        ? "text-amber-400"
                        : "text-emerald-400"
                    }`}
                  >
                    {email.urgencia || "—"}
                  </div>
                </div>

                <div className="bg-slate-950/80 border border-white/10 rounded-xl p-3">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                    Category
                  </span>
                  <div className="text-sm font-bold text-slate-100 truncate">
                    {formatCategory(email.categoria)}
                  </div>
                </div>
              </div>
            )}

            {/* Editor de Rascunho Sugerido */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="font-semibold text-white text-xs">
                    {isResolved ? "Sent Response" : "AI Suggestion (Editable)"}
                  </span>
                </div>

                {editedResponse && (
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => copyToClipboard(editedResponse, setCopiedReply)}
                      className="text-slate-400 hover:text-emerald-400 transition-colors flex items-center gap-1 text-[11px]"
                    >
                      {copiedReply ? (
                        <>
                          <svg className="w-3 h-3 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          <span className="text-emerald-400 font-medium">Copied</span>
                        </>
                      ) : (
                        <>
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                          </svg>
                          <span>Copy</span>
                        </>
                      )}
                    </button>

                    {!isResolved && email.resposta_sugerida && editedResponse !== email.resposta_sugerida && (
                      <button
                        onClick={() => setEditedResponse(email.resposta_sugerida || "")}
                        className="text-slate-400 hover:text-amber-400 transition-colors text-[11px]"
                        title="Restore original AI suggestion"
                      >
                        Restore
                      </button>
                    )}
                  </div>
                )}
              </div>

              {email.status === "classified" && !email.resposta_sugerida && !editedResponse ? (
                <div className="bg-slate-950/80 border border-white/10 rounded-xl p-6 text-center">
                  <p className="text-slate-300 text-xs mb-1">
                    This message was classified as a notification or no automated response needed.
                  </p>
                  <p className="text-slate-500 text-[11px]">You can draft a manual response below if you wish.</p>
                </div>
              ) : (
                <div className="relative">
                  <textarea
                    value={editedResponse}
                    onChange={(e) => setEditedResponse(e.target.value)}
                    disabled={isResolved}
                    rows={10}
                    placeholder="Draft or personalize the response here..."
                    className="w-full bg-slate-950/90 border border-white/10 rounded-xl p-4 text-slate-100 text-sm leading-relaxed focus:outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400/50 transition-all font-sans placeholder-slate-500 disabled:opacity-80 resize-y min-h-[190px]"
                  />
                  <div className="text-[10px] text-slate-500 text-right mt-1">
                    {editedResponse.length} characters
                  </div>
                </div>
              )}
            </div>

            {/* Barra de Ações: Descartar / Aprovar */}
            {!isResolved ? (
              <div className="mt-6 pt-5 border-t border-white/5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(true)}
                  disabled={deleting}
                  className="py-3 px-4 rounded-xl border border-white/10 bg-slate-950 hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400 text-slate-400 text-xs font-semibold transition-all flex items-center justify-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7V4h6v3M4 7h16" />
                  </svg>
                  Discard
                </button>

                <button
                  type="button"
                  onClick={handleApprove}
                  disabled={approving || (!editedResponse && !email.resposta_sugerida)}
                  className="py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-bold text-xs transition-all shadow-lg shadow-black/40 hover:shadow-black/40 active:scale-[0.98] disabled:opacity-40 flex items-center justify-center gap-2"
                >
                  {approving ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                      </svg>
                      Approve and Send
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="mt-6 pt-5 border-t border-white/5 text-center">
                <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-emerald-500/10 border border-white/10 text-emerald-400 mb-2">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h4 className="text-sm font-bold text-emerald-400">Response Approved</h4>
                <p className="text-slate-400 text-xs mt-0.5">
                  Approved by operator and recorded in DynamoDB (outbound dispatch is a stub in this lab).
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
