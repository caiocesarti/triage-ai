"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { fetchApi } from "@/utils/api";

interface Email {
  emailId: string;
  from: string;
  subject: string;
  status: string;
  urgencia?: string;
  categoria?: string;
  confianca?: string;
  sentimento?: string;
  nome_cliente?: string;
  churn_risk?: boolean;
  acao_recomendada?: string;
  receivedAt: string;
}

const sentimentEmoji: Record<string, string> = {
  irritado: "😠",
  frustrado: "😟",
  neutro: "😐",
  satisfeito: "😊",
};

export default function DashboardPage() {
  const [emails, setEmails] = useState<Email[]>([]);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [simMsg, setSimMsg] = useState("");
  const [error, setError] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");

  useEffect(() => {
    fetchEmails();
  }, []);

  const fetchEmails = async () => {
    try {
      setLoading(true);
      const res = await fetchApi(`/emails`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setEmails(data.emails || []);
    } catch (err) {
      console.error("Error fetching emails:", err);
      setError("Could not load emails. Check API connection.");
    } finally {
      setLoading(false);
    }
  };

  const handleSimulate = async () => {
    setSimulating(true);
    setError("");
    setSimMsg("");
    try {
      const res = await fetchApi(`/emails/simulate`, { method: "POST" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setSimMsg(`${data.created} emails received and ${data.classified} triaged by AI.`);
      await fetchEmails();
      setTimeout(() => setSimMsg(""), 5000);
    } catch {
      setError("Error simulating emails. Check if backend and Bedrock are accessible.");
    } finally {
      setSimulating(false);
    }
  };

  const handleDeleteEmail = async (e: React.MouseEvent, emailId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm("Are you sure you want to discard this email?")) return;
    
    try {
      const res = await fetchApi(`/emails/${emailId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setEmails(emails.filter(em => em.emailId !== emailId));
    } catch {
      setError("Error discarding message.");
    }
  };

  const getUrgencyStyles = (urgencia?: string) => {
    switch (urgencia?.toLowerCase()) {
      case "alta": return "bg-red-500/10 text-red-400 border-red-500/30";
      case "media": return "bg-amber-500/10 text-amber-400 border-amber-500/30";
      case "baixa": return "bg-emerald-500/10 text-emerald-400 border-white/10";
      default: return "bg-slate-500/10 text-slate-400 border-slate-500/30";
    }
  };

  const getStatusStyles = (status: string) => {
    switch (status) {
      case "pending": return "bg-amber-500/10 text-amber-400 border-amber-500/30";
      case "classified": return "bg-emerald-500/10 text-emerald-400 border-white/10";
      case "approved": return "bg-emerald-500/20 text-emerald-300 border-white/10";
      case "sent": return "bg-teal-500/15 text-teal-300 border-teal-500/30";
      default: return "bg-slate-800 text-slate-400 border-slate-700";
    }
  };

  const translateStatus = (status: string) => {
    const map: Record<string, string> = {
      pending: "Pending",
      classified: "Classified (AI)",
      approved: "Approved",
      sent: "Sent",
    };
    return map[status] || status;
  };

  const churnCount = emails.filter(e => e.churn_risk).length;

  const filteredEmails = emails.filter((email) => {
    if (activeFilter === "all") return true;
    if (activeFilter === "churn") return email.churn_risk === true;
    if (activeFilter === "pending") return email.status === "pending";
    if (activeFilter === "alta" || activeFilter === "media" || activeFilter === "baixa") {
      return email.urgencia?.toLowerCase() === activeFilter;
    }
    return true;
  });

  return (
    <div className="max-w-5xl mx-auto">
      {/* ── Header ── */}
      <div className="flex items-center justify-between mb-8 gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight flex items-center gap-3">
            Inbox
            {churnCount > 0 && (
              <span className="animate-pulse flex items-center gap-1.5 bg-red-500/15 border border-red-500/30 text-red-400 text-sm font-semibold px-3 py-1 rounded-full">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-ping inline-block" />
                {churnCount} churn risk{churnCount > 1 ? "s" : ""}
              </span>
            )}
          </h1>
          <p className="text-slate-400 mt-1 flex items-center gap-2 text-sm">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
            Monitoring new messages ({emails.length})
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Botão Simular Cenários */}
          <button
            onClick={handleSimulate}
            disabled={simulating}
            title="Injects 4 realistic test emails and classifies them with Amazon Bedrock — for live demo"
            className={`group relative px-4 py-2.5 rounded-xl border text-sm font-bold transition-all flex items-center gap-2 shadow-lg ${
              simulating
                ? "bg-emerald-500/20 border-white/10 text-emerald-400 cursor-wait"
                : "bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-black/40 hover:scale-[1.02] active:scale-[0.98]"
            }`}
          >
            {simulating ? (
              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
            ) : (
              <svg className="w-4 h-4 text-slate-950" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            )}
            {simulating ? "Generating with AI..." : "Simulate Scenarios"}
          </button>

          {/* Botão Sincronizar */}
          <button
            onClick={fetchEmails}
            className="px-4 py-2.5 bg-slate-950 hover:bg-slate-900 text-sm font-semibold text-slate-200 rounded-xl border border-white/10 transition-all flex items-center gap-2 shadow-sm"
          >
            <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Sync
          </button>
        </div>
      </div>

      {/* ── Filtros ── */}
      {!loading && !error && emails.length > 0 && (
        <div className="flex items-center gap-1.5 mb-6 overflow-x-auto pb-2 scrollbar-hide bg-slate-950/80 p-1.5 rounded-2xl border border-white/5 w-fit backdrop-blur-xl">
          {[
            { id: "all", label: "All", count: emails.length },
            { id: "pending", label: "Pending", count: emails.filter(e => e.status === "pending").length },
            { id: "churn", label: "Churn Risk", count: churnCount, isDanger: true },
            { id: "alta", label: "High Priority", count: emails.filter(e => e.urgencia?.toLowerCase() === "alta").length },
            { id: "media", label: "Medium", count: emails.filter(e => e.urgencia?.toLowerCase() === "media").length },
            { id: "baixa", label: "Low", count: emails.filter(e => e.urgencia?.toLowerCase() === "baixa").length },
          ].map(f => (
            <button
              key={f.id}
              onClick={() => setActiveFilter(f.id)}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-xl whitespace-nowrap transition-all flex items-center gap-2 ${
                activeFilter === f.id
                  ? f.isDanger ? "bg-red-500/20 text-red-400 border border-red-500/40 shadow-sm" : "bg-emerald-500 text-slate-950 shadow-md font-extrabold"
                  : "text-slate-400 hover:bg-emerald-500/10 hover:text-white"
              }`}
            >
              {f.label} 
              <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                activeFilter === f.id 
                  ? f.isDanger ? "bg-red-500/30 text-red-300" : "bg-emerald-950 text-emerald-300" 
                  : "bg-black/40 text-slate-500"
              }`}>
                {f.count}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* ── Mensagem do Simulador ── */}
      {simMsg && (
        <div className="mb-5 bg-emerald-500/10 border border-white/10 rounded-2xl px-4 py-3 text-emerald-300 text-sm font-semibold flex items-center gap-3 shadow-lg shadow-emerald-500/5 animate-fade-in">
          <svg className="w-4 h-4 flex-shrink-0 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
          {simMsg}
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center py-32">
          <div className="w-9 h-9 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
        </div>
      )}

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-6 flex gap-4 items-start">
           <span className="text-2xl">⚠️</span>
           <div>
             <h3 className="text-red-400 font-semibold mb-1">Connection Error</h3>
             <p className="text-red-400/80 text-sm">{error}</p>
           </div>
        </div>
      )}

      {!loading && !error && emails.length === 0 && (
        <div className="bg-slate-900/70 border border-white/5 rounded-3xl p-16 text-center backdrop-blur-xl">
          <div className="w-20 h-20 bg-emerald-500/10 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner border border-white/10">
            <span className="text-3xl">✨</span>
          </div>
          <h3 className="text-xl font-bold text-white mb-2">Inbox Zero!</h3>
          <p className="text-slate-400 max-w-sm mx-auto mb-6 text-sm">Your team is caught up. When new emails arrive, Bedrock will triage them automatically.</p>
          <button
            onClick={handleSimulate}
            disabled={simulating}
            className="inline-flex items-center gap-2 px-6 py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-bold rounded-full transition-all shadow-lg shadow-black/40"
          >
            <svg className="w-4 h-4 text-slate-950" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            Simulate demo emails
          </button>
        </div>
      )}

      {!loading && emails.length > 0 && filteredEmails.length === 0 && (
        <div className="text-center py-12 bg-slate-900/40 rounded-2xl border border-white/5">
          <p className="text-slate-400">No tickets found for this filter.</p>
        </div>
      )}

      {!loading && filteredEmails.length > 0 && (
        <div className="bg-slate-900/70 border border-white/10 rounded-2xl shadow-2xl overflow-hidden backdrop-blur-xl flex flex-col h-[calc(100vh-19rem)] min-h-[440px]">
          {/* Table Header */}
          <div className="grid grid-cols-12 gap-4 px-6 py-3.5 border-b border-white/5 bg-slate-950/90 text-xs font-bold text-slate-400 uppercase tracking-wider">
            <div className="col-span-1 sm:col-span-3">Sender</div>
            <div className="col-span-8 sm:col-span-5">Subject</div>
            <div className="col-span-1 sm:col-span-2 text-center hidden sm:block">Urgency / Status</div>
            <div className="col-span-2 sm:col-span-2 text-right">Action</div>
          </div>
          <div className="overflow-y-auto custom-scrollbar flex-1">
            <div className="flex flex-col divide-y divide-emerald-500/10">
              {filteredEmails.map((email) => {
                const initial = email.from.charAt(0).toUpperCase();
                const isChurn = email.churn_risk === true;
              return (
                <Link
                  key={email.emailId}
                  href={`/dashboard/${email.emailId}`}
                  className={`group grid grid-cols-1 sm:grid-cols-12 gap-4 px-6 py-4 items-center hover:bg-emerald-500/[0.04] transition-colors relative ${
                    isChurn ? "border-l-[3px] border-l-red-500 pl-[21px]" : ""
                  }`}
                >
                  {/* Sender Column (col-span-3) */}
                  <div className="col-span-1 sm:col-span-3 flex items-center gap-3 min-w-0">
                    <div className="flex-shrink-0">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs border group-hover:border-emerald-500/50 transition-colors shadow-inner ${
                        isChurn
                          ? "bg-gradient-to-br from-red-950 to-[#072427] border-red-500/30 text-red-300"
                          : "bg-gradient-to-br from-emerald-950 to-[#031315] border-white/10 text-emerald-300"
                      }`}>
                        {initial}
                      </div>
                    </div>
                    <div className="min-w-0 flex flex-col">
                      <span className="text-white font-medium text-sm truncate">
                        {email.nome_cliente || email.from}
                      </span>
                      {email.nome_cliente && (
                        <span className="text-slate-400 text-xs truncate">{email.from}</span>
                      )}
                    </div>
                  </div>

                  {/* Subject Column (col-span-5) */}
                  <div className="col-span-1 sm:col-span-5 min-w-0 flex flex-col">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-slate-100 font-semibold text-sm truncate group-hover:text-emerald-300 transition-colors">
                        {email.subject}
                      </span>
                      {email.status === "pending" && (
                         <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 flex-shrink-0 animate-ping" />
                      )}
                    </div>
                    
                    <div className="flex items-center gap-2 text-xs text-slate-400 flex-wrap">
                      <span className="text-slate-500 font-mono">{new Date(email.receivedAt).toLocaleTimeString("pt-BR", {hour: "2-digit", minute: "2-digit"})}</span>
                      {email.categoria && (
                        <>
                          <span className="w-1 h-1 rounded-full bg-emerald-500/30" />
                          <span className="flex items-center gap-1 text-slate-300 font-medium">
                            {email.categoria.replace(/_/g, " ")}
                          </span>
                        </>
                      )}
                      {email.sentimento && (
                        <>
                          <span className="w-1 h-1 rounded-full bg-emerald-500/30" />
                          <span className="flex items-center gap-1" title={`Sentimento: ${email.sentimento}`}>
                            {sentimentEmoji[email.sentimento] || "😐"}
                          </span>
                        </>
                      )}
                    </div>
                    {/* Ação Recomendada */}
                    {email.acao_recomendada && (
                      <p className={`mt-1 text-[11px] font-medium flex items-center gap-1.5 truncate ${
                        isChurn ? "text-red-400/90 font-semibold" : "text-emerald-400/80"
                      }`}>
                        <svg className="w-3 h-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        {email.acao_recomendada}
                      </p>
                    )}
                  </div>

                  {/* Urgency / Status Column (col-span-2) */}
                  <div className="col-span-1 sm:col-span-2 hidden sm:flex flex-col items-center justify-center gap-1.5">
                    {email.urgencia && (
                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded-lg border uppercase tracking-wider ${getUrgencyStyles(email.urgencia)}`}>
                        {email.urgencia}
                      </span>
                    )}
                    <span className={`px-2 py-0.5 text-[10px] font-bold rounded-lg border uppercase tracking-wider ${getStatusStyles(email.status)}`}>
                      {translateStatus(email.status)}
                    </span>
                  </div>

                  {/* Action Column (col-span-2) */}
                  <div className="col-span-2 sm:col-span-2 flex items-center justify-end gap-3 flex-shrink-0">
                    {isChurn && (
                      <span className="animate-pulse flex items-center gap-1 bg-red-500/10 border border-red-500/30 text-red-400 text-[10px] font-bold px-2 py-0.5 rounded-lg uppercase tracking-wide">
                        🚨 Churn
                      </span>
                    )}
                    <button
                      onClick={(e) => handleDeleteEmail(e, email.emailId)}
                      title="Discard Message"
                      className="p-1.5 rounded-xl text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors bg-slate-950 border border-white/5"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7V4h6v3M4 7h16" />
                      </svg>
                    </button>
                    <svg className="w-5 h-5 text-emerald-500/40 group-hover:text-emerald-400 transition-colors hidden sm:block" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </Link>
              );
              })}
            </div>
          </div>

          {/* Table Footer */}
          <div className="px-6 py-3 border-t border-white/5 bg-slate-950/90 flex items-center justify-between text-xs text-slate-400 flex-wrap gap-3 select-none">
            <div className="flex items-center gap-2">
              <span>
                Showing <strong className="text-white">{filteredEmails.length}</strong> of <strong className="text-white">{emails.length}</strong> emails
              </span>
              {churnCount > 0 && (
                <span className="ml-2 text-red-400 bg-red-500/10 border border-red-500/30 px-2.5 py-0.5 rounded-full text-[10px] font-bold">
                  {churnCount} with churn risk
                </span>
              )}
            </div>
            <div className="flex items-center gap-4 text-slate-400 text-[11px]">
              <span className="flex items-center gap-1.5 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Real-time triage via Bedrock Nova Lite
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
