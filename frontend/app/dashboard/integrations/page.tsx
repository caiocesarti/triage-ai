"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";
const INGEST_URL = `${API_URL}/emails/ingest`;

interface Toast {
  id: string;
  type: "success" | "info" | "error";
  message: string;
}

interface TestResult {
  success: boolean;
  status: number;
  durationMs: number;
  data: any;
  error?: string;
}

export default function IntegrationsPage() {
  // Estado das integrações persistido no localStorage
  const [zendeskConnected, setZendeskConnected] = useState(false);
  const [gmailConnected, setGmailConnected] = useState(true);
  const [salesforceStatus, setSalesforceStatus] = useState<"beta" | "requested">("beta");
  
  // Modais
  const [activeModal, setActiveModal] = useState<"zendesk" | "gmail" | "salesforce" | "api" | null>(null);
  
  // Placeholder local de visualização (em produção o secret fica no AWS Secrets Manager)
  const [webhookSecret, setWebhookSecret] = useState("demo_webhook_token_placeholder");
  
  // Estado de testes em tempo real
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  // Formulário do Salesforce
  const [sfOrgId, setSfOrgId] = useState("");
  const [sfEmail, setSfEmail] = useState("");
  const [sfVolume, setSfVolume] = useState("500-2000");

  // Formulário do Playground de API
  const [apiSource, setApiSource] = useState<"API" | "ZENDESK" | "GMAIL" | "SALESFORCE">("API");
  const [apiFrom, setApiFrom] = useState("cliente.vip@empresa.com.br");
  const [apiSubject, setApiSubject] = useState("Urgent question about billing and plan upgrade");
  const [apiBody, setApiBody] = useState("Hello support team! I would like to understand this month's invoice details and how to migrate to the Enterprise plan. Looking forward to your reply.");

  // Toasts
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Carrega estado persistido
  useEffect(() => {
    try {
      const saved = localStorage.getItem("triageai_integrations_v2");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.zendesk === "boolean") setZendeskConnected(parsed.zendesk);
        if (typeof parsed.gmail === "boolean") setGmailConnected(parsed.gmail);
        if (parsed.salesforce) setSalesforceStatus(parsed.salesforce);
        if (parsed.webhookSecret) setWebhookSecret(parsed.webhookSecret);
      }
    } catch {
      // Ignora erro de parse
    }
  }, []);

  // Salva estado quando mudar
  const saveState = (zd: boolean, gm: boolean, sf: "beta" | "requested", secret?: string) => {
    try {
      localStorage.setItem(
        "triageai_integrations_v2",
        JSON.stringify({
          zendesk: zd,
          gmail: gm,
          salesforce: sf,
          webhookSecret: secret || webhookSecret,
        })
      );
    } catch {
      // Ignora falha de quota
    }
  };

  const showToast = (message: string, type: "success" | "info" | "error" = "success") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    showToast(`${label} copied to clipboard!`, "info");
  };

  // Dispara teste real contra POST /emails/ingest
  const executeIngestTest = async (payload: {
    source: string;
    sourceId?: string;
    from: string;
    subject: string;
    body: string;
    tenantId?: string;
  }) => {
    setIsTesting(true);
    setTestResult(null);
    const start = performance.now();

    try {
      const targetUrl = typeof window !== "undefined" ? "/api/ingest" : INGEST_URL;
      const res = await fetch(targetUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const durationMs = Math.round(performance.now() - start);
      const data = await res.json();

      if (res.ok) {
        setTestResult({
          success: true,
          status: res.status,
          durationMs,
          data,
        });
        showToast(`Event successfully ingested into AWS DynamoDB! (${durationMs}ms)`, "success");
      } else {
        setTestResult({
          success: false,
          status: res.status,
          durationMs,
          data,
          error: data.error || "Unknown error returned by API",
        });
        showToast(`Ingestion error (${res.status}): ${data.error || "Failed"}`, "error");
      }
    } catch (err: any) {
      const durationMs = Math.round(performance.now() - start);
      setTestResult({
        success: false,
        status: 0,
        durationMs,
        data: null,
        error: err?.message || "Network failure connecting to API",
      });
      showToast("Could not reach AWS endpoint. Check your connection.", "error");
    } finally {
      setIsTesting(false);
    }
  };

  const activeCount = (zendeskConnected ? 1 : 0) + (gmailConnected ? 1 : 0);

  return (
    <div className="max-w-6xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500 pb-16">
      
      {/* Toast Notifications */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl shadow-2xl border text-sm font-medium transition-all animate-in slide-in-from-bottom-2 ${
              toast.type === "success"
                ? "bg-emerald-950/90 border-white/10 text-emerald-200"
                : toast.type === "error"
                ? "bg-red-950/90 border-red-500/40 text-red-200"
                : "bg-slate-900/95 border-white/10 text-emerald-200"
            }`}
          >
            {toast.type === "success" && (
              <svg className="w-5 h-5 text-emerald-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            )}
            {toast.type === "error" && (
              <svg className="w-5 h-5 text-red-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            )}
            {toast.type === "info" && (
              <svg className="w-5 h-5 text-emerald-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            )}
            <span>{toast.message}</span>
          </div>
        ))}
      </div>

      {/* Header & Status Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-2 flex-wrap">
            <h1 className="text-3xl font-bold text-white tracking-tight">Partner Integrations</h1>
            <span className="bg-emerald-500/10 text-emerald-300 text-xs font-semibold px-2.5 py-1 rounded-full border border-white/10">
              AI Middleware
            </span>
            <span className="bg-amber-500/10 text-amber-300 text-xs font-semibold px-2.5 py-1 rounded-full border border-amber-500/20">
              Conceptual UI · localStorage
            </span>
          </div>
          <p className="text-slate-400 text-sm max-w-2xl leading-relaxed">
            TriageAI acts as an intelligent pre-processing hub. Connect your favorite support tool or use our API to automate triage with Bedrock in seconds.
          </p>
        </div>

        {/* Quick Endpoint Pill */}
        <div className="flex items-center gap-3 bg-slate-900/70 border border-white/10 rounded-xl px-4 py-2.5 shadow-lg shrink-0 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs text-slate-400 font-mono">AWS sa-east-1</span>
          </div>
          <div className="h-4 w-px bg-emerald-500/20" />
          <button
            onClick={() => copyToClipboard(INGEST_URL, "Ingestion Endpoint")}
            className="flex items-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300 font-mono transition-colors"
            title="Copy Ingestion URL"
          >
            <span>/emails/ingest</span>
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          </button>
        </div>
      </div>

      {/* Metrics Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="bg-slate-900/70 border border-white/10 rounded-xl p-4 flex items-center gap-4 backdrop-blur-sm">
          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-white/10 flex items-center justify-center text-emerald-400">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div>
            <p className="text-xs text-slate-400">Active Connectors</p>
            <p className="text-lg font-bold text-white">{activeCount} of 3 Active</p>
          </div>
        </div>

        <div className="bg-slate-900/70 border border-white/10 rounded-xl p-4 flex items-center gap-4 backdrop-blur-sm">
          <div className="w-10 h-10 rounded-lg bg-slate-500/5 border border-teal-500/20 flex items-center justify-center text-teal-300">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <div>
            <p className="text-xs text-slate-400">Triage Engine</p>
            <p className="text-lg font-bold text-white">Amazon Bedrock (Nova Lite)</p>
          </div>
        </div>

        <div className="bg-slate-900/70 border border-white/10 rounded-xl p-4 flex items-center gap-4 backdrop-blur-sm">
          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-white/10 flex items-center justify-center text-emerald-400">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div>
            <p className="text-xs text-slate-400">Average Ingestion Time</p>
            <p className="text-lg font-bold text-emerald-400">~120ms (Serverless)</p>
          </div>
        </div>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* 1. Zendesk Card */}
        <div className="bg-slate-900/70 border border-white/10 rounded-2xl p-6 flex flex-col hover:border-white/10 transition-all duration-300 shadow-xl shadow-black/30 group backdrop-blur-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center shadow-lg shadow-black/40 group-hover:scale-105 transition-transform">
              <span className="text-xl font-black text-white">Z</span>
            </div>
            {zendeskConnected ? (
              <span className="bg-emerald-500/10 text-emerald-400 text-xs font-semibold px-3 py-1 rounded-full border border-white/10 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Connected
              </span>
            ) : (
              <span className="bg-emerald-500/10 text-emerald-300 text-xs font-semibold px-3 py-1 rounded-full border border-white/10">
                Beta Access
              </span>
            )}
          </div>
          
          <h3 className="text-lg font-bold text-white mb-2">Zendesk</h3>
          <p className="text-sm text-slate-400 mb-6 flex-1 leading-relaxed">
            Integrate TriageAI as a webhook in your Zendesk for automatic ticket triage and answer suggestions with Bedrock Nova Lite.
          </p>
          
          <div className="mt-auto space-y-2">
            <button
              onClick={() => {
                setActiveModal("zendesk");
                setTestResult(null);
              }}
              className="w-full py-2.5 px-4 rounded-xl font-medium text-sm border border-white/10 bg-slate-950 hover:bg-emerald-500/10 hover:border-white/10 transition-all text-white flex items-center justify-center gap-2 shadow-sm"
            >
              <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <span>Configure Webhook</span>
            </button>
          </div>
        </div>

        {/* 2. Gmail Card */}
        <div className="bg-slate-900/70 border border-white/10 rounded-2xl p-6 flex flex-col hover:border-white/10 transition-all duration-300 shadow-xl shadow-black/30 group backdrop-blur-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-red-500 to-rose-600 flex items-center justify-center shadow-lg shadow-red-500/20 group-hover:scale-105 transition-transform">
              <span className="text-xl font-black text-white">M</span>
            </div>
            {gmailConnected ? (
              <span className="bg-emerald-500/10 text-emerald-400 text-xs font-semibold px-3 py-1 rounded-full border border-white/10 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Connected
              </span>
            ) : (
              <span className="bg-slate-500/10 text-slate-400 text-xs font-semibold px-3 py-1 rounded-full border border-slate-500/20">
                Disconnected
              </span>
            )}
          </div>
          
          <h3 className="text-lg font-bold text-white mb-2">Gmail (Workspace)</h3>
          <p className="text-sm text-slate-400 mb-6 flex-1 leading-relaxed">
            Connect your support inbox via Google Workspace to process emails automatically without manual intervention.
          </p>
          
          <div className="mt-auto space-y-2">
            <button
              onClick={() => {
                setActiveModal("gmail");
                setTestResult(null);
              }}
              className={`w-full py-2.5 px-4 rounded-xl font-medium text-sm transition-all flex items-center justify-center gap-2 ${
                gmailConnected
                  ? "border border-white/10 bg-slate-950 hover:bg-emerald-500/10 text-white"
                  : "bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold shadow-lg shadow-black/40 active:scale-[0.98]"
              }`}
            >
              {gmailConnected ? (
                <>
                  <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span>Manage Connection</span>
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                  </svg>
                  <span>Connect Now</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 3. Salesforce Card */}
        <div className="bg-slate-900/70 border border-white/10 rounded-2xl p-6 flex flex-col hover:border-white/10 transition-all duration-300 shadow-xl shadow-black/30 group backdrop-blur-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/20 group-hover:scale-105 transition-transform">
              <span className="text-xl font-black text-white">S</span>
            </div>
            {salesforceStatus === "requested" ? (
              <span className="bg-amber-500/10 text-amber-400 text-xs font-semibold px-3 py-1 rounded-full border border-amber-500/20">
                Awaiting Homologation
              </span>
            ) : (
              <span className="bg-emerald-500/10 text-emerald-300 text-xs font-semibold px-3 py-1 rounded-full border border-white/10">
                Beta Access
              </span>
            )}
          </div>
          
          <h3 className="text-lg font-bold text-white mb-2">Salesforce Service Cloud</h3>
          <p className="text-sm text-slate-400 mb-6 flex-1 leading-relaxed">
            Receive and respond to open cases in Salesforce through TriageAI's automated intelligence and triage.
          </p>
          
          <div className="mt-auto space-y-2">
            <button
              onClick={() => setActiveModal("salesforce")}
              className={`w-full py-2.5 px-4 rounded-xl font-medium text-sm transition-all flex items-center justify-center gap-2 ${
                salesforceStatus === "requested"
                  ? "bg-slate-950 text-slate-300 border border-white/10 hover:bg-emerald-500/10"
                  : "bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-white/10 font-semibold"
              }`}
            >
              <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              <span>{salesforceStatus === "requested" ? "Request Status" : "Request Beta Access"}</span>
            </button>
          </div>
        </div>

      </div>

      {/* API & Webhooks Generic Banner */}
      <div className="mt-10 bg-gradient-to-r from-emerald-950/40 via-teal-950/30 to-[#072427]/80 border border-white/10 rounded-2xl p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-2xl backdrop-blur-sm">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.8)]" />
            <h4 className="text-xl font-bold text-white tracking-tight">Is your platform not listed above?</h4>
          </div>
          <p className="text-slate-300 text-sm max-w-2xl leading-relaxed">
            TriageAI has a <strong className="text-white">full RESTful API</strong> and generic webhooks. You can integrate it with any CRM, internal ERP, Hubspot, Freshdesk or custom system in a few minutes.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0 w-full md:w-auto">
          <button
            onClick={() => {
              setActiveModal("api");
              setTestResult(null);
            }}
            className="w-full md:w-auto px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-all shadow-lg shadow-black/40 hover:shadow-black/40 flex items-center justify-center gap-2 active:scale-[0.98]"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
            </svg>
            <span>View Documentation & Playground</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODAL: ZENDESK                                                            */}
      {/* ========================================================================= */}
      {activeModal === "zendesk" && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-white/10 rounded-2xl p-6 max-w-2xl w-full shadow-2xl shadow-black/60 max-h-[90vh] overflow-y-auto space-y-6">
            
            <div className="flex items-center justify-between pb-4 border-b border-white/5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center text-white font-black text-lg shadow-md shadow-black/40">
                  Z
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Zendesk Webhook Configuration</h3>
                  <p className="text-xs text-slate-400">Notify TriageAI on every new ticket opened in Zendesk</p>
                </div>
              </div>
              <button
                onClick={() => setActiveModal(null)}
                className="text-slate-400 hover:text-white p-2 rounded-lg transition-colors"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Status Toggle Bar */}
            <div className="bg-slate-950/90 border border-white/10 rounded-xl p-4 flex items-center justify-between">
              <div>
                <span className="text-sm font-semibold text-white block">Integration Status</span>
                <span className="text-xs text-slate-400">
                  {zendeskConnected ? "Receiving and processing events automatically" : "Temporarily paused"}
                </span>
              </div>
              <button
                onClick={() => {
                  const next = !zendeskConnected;
                  setZendeskConnected(next);
                  saveState(next, gmailConnected, salesforceStatus);
                  showToast(next ? "Zendesk activated successfully!" : "Zendesk disconnected.", next ? "success" : "info");
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  zendeskConnected
                    ? "bg-emerald-500/20 text-emerald-300 border border-white/10 hover:bg-emerald-500/30"
                    : "bg-slate-900 text-slate-300 border border-white/10 hover:bg-emerald-500/10"
                }`}
              >
                {zendeskConnected ? "Connected (Active)" : "Activate Connection"}
              </button>
            </div>

            {/* Ingestion URL */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-emerald-400/80 uppercase tracking-wider">
                Webhook URL Endpoint (POST)
              </label>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={INGEST_URL}
                  className="flex-1 bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-emerald-300 font-mono select-all focus:outline-none"
                />
                <button
                  onClick={() => copyToClipboard(INGEST_URL, "Endpoint")}
                  className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-emerald-500/10 border border-white/10 text-white text-xs font-semibold transition-all flex items-center gap-1.5"
                >
                  <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  <span>Copy</span>
                </button>
              </div>
            </div>

            {/* Secret Token */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-emerald-400/80 uppercase tracking-wider">
                  Validation Secret Token
                </label>
                <button
                  onClick={() => {
                    const newSecret = `demo_token_${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 8)}`;
                    setWebhookSecret(newSecret);
                    saveState(zendeskConnected, gmailConnected, salesforceStatus, newSecret);
                    showToast("New validation token generated!", "info");
                  }}
                  className="text-xs text-emerald-400 hover:underline flex items-center gap-1"
                >
                  Regenerate
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={webhookSecret}
                  className="flex-1 bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-slate-300 font-mono select-all focus:outline-none"
                />
                <button
                  onClick={() => copyToClipboard(webhookSecret, "Secret Token")}
                  className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-emerald-500/10 border border-white/10 text-white text-xs font-semibold transition-all flex items-center gap-1.5"
                >
                  <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  <span>Copy</span>
                </button>
              </div>
            </div>

            {/* Payload Template */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-emerald-400/80 uppercase tracking-wider">
                  Zendesk Trigger Body (JSON Payload)
                </label>
                <button
                  onClick={() => copyToClipboard(`{
  "source": "ZENDESK",
  "sourceId": "{{ticket.id}}",
  "from": "{{ticket.requester.email}}",
  "subject": "{{ticket.title}}",
  "body": "{{ticket.description}}"
}`, "Payload JSON")}
                  className="text-xs text-emerald-400 hover:underline"
                >
                  Copy Template
                </button>
              </div>
              <pre className="p-3.5 bg-slate-950 border border-white/10 rounded-xl text-xs font-mono text-emerald-300 overflow-x-auto leading-relaxed">
{`{
  "source": "ZENDESK",
  "sourceId": "{{ticket.id}}",
  "from": "{{ticket.requester.email}}",
  "subject": "{{ticket.title}}",
  "body": "{{ticket.description}}"
}`}
              </pre>
            </div>

            {/* Live Test Trigger */}
            <div className="bg-slate-950/90 border border-white/10 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    Simulate Zendesk Trigger (Live Test)
                  </h4>
                  <p className="text-xs text-slate-400">
                    Sends a real test ticket to the AWS endpoint and records it in DynamoDB
                  </p>
                </div>
                <button
                  disabled={isTesting}
                  onClick={() => executeIngestTest({
                    source: "ZENDESK",
                    sourceId: `ZD-${Math.floor(10000 + Math.random() * 90000)}`,
                    from: "suporte.cliente@empresa.com",
                    subject: "[Zendesk #849] Undue charge on corporate credit card",
                    body: "Hello, we received a duplicate charge on this month's invoice. We need an urgent refund, as it impacts our accounting closing. Thank you.",
                  })}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition-all shadow-lg shadow-black/40 flex items-center gap-1.5 shrink-0 active:scale-[0.98]"
                >
                  {isTesting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                      </svg>
                      <span>Trigger Test</span>
                    </>
                  )}
                </button>
              </div>

              {testResult && (
                <div className={`p-3 rounded-xl border text-xs font-mono transition-all ${
                  testResult.success 
                    ? "bg-emerald-950/40 border-white/10 text-emerald-300"
                    : "bg-red-950/40 border-red-500/30 text-red-300"
                }`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold">
                      Status HTTP {testResult.status} ({testResult.durationMs}ms)
                    </span>
                    {testResult.success && (
                      <Link href="/dashboard" className="text-emerald-400 hover:underline font-sans font-semibold">
                        View in Inbox →
                      </Link>
                    )}
                  </div>
                  <pre className="overflow-x-auto text-[11px]">
                    {JSON.stringify(testResult.data || testResult.error, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setActiveModal(null)}
                className="px-5 py-2.5 rounded-xl border border-white/10 bg-slate-950 hover:bg-emerald-500/10 text-slate-300 text-xs font-semibold transition-all"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: GMAIL                                                              */}
      {/* ========================================================================= */}
      {activeModal === "gmail" && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-white/10 rounded-2xl p-6 max-w-2xl w-full shadow-2xl shadow-black/60 max-h-[90vh] overflow-y-auto space-y-6">
            
            <div className="flex items-center justify-between pb-4 border-b border-white/5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-500 to-rose-600 flex items-center justify-center text-white font-black text-lg shadow-md shadow-red-500/20">
                  M
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Gmail & Google Workspace Connection</h3>
                  <p className="text-xs text-slate-400">Automatic ingestion of customer emails</p>
                </div>
              </div>
              <button
                onClick={() => setActiveModal(null)}
                className="text-slate-400 hover:text-white p-2 rounded-lg transition-colors"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Connect Box */}
            <div className="bg-slate-950/90 border border-white/10 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white">Google Connector Status</h4>
                  <p className="text-xs text-slate-400">
                    {gmailConnected 
                      ? "Account connected: support@example.com" 
                      : "No Google Workspace account currently connected"}
                  </p>
                </div>
                <button
                  onClick={() => {
                    const next = !gmailConnected;
                    setGmailConnected(next);
                    saveState(zendeskConnected, next, salesforceStatus);
                    showToast(next ? "Google Workspace connected successfully!" : "Account disconnected.", next ? "success" : "info");
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                    gmailConnected
                      ? "bg-red-500/10 text-red-300 border border-red-500/30 hover:bg-red-500/20"
                      : "bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold shadow-lg shadow-black/40 active:scale-[0.98]"
                  }`}
                >
                  {gmailConnected ? "Disconnect Account" : "Connect Google Workspace"}
                </button>
              </div>
            </div>

            {/* Method A: Email Forwarding */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold flex items-center justify-center">1</span>
                <h4 className="text-sm font-semibold text-white">Recommended Method: Automatic Forwarding</h4>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Configure a simple forwarding rule in your Gmail to TriageAI's intelligent routing address. Does not require elevated permissions.
              </p>
              <div className="flex gap-2">
                <input
                  readOnly
                  value="inbox+triage@example.com"
                  className="flex-1 bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-xs text-emerald-300 font-mono select-all focus:outline-none"
                />
                <button
                  onClick={() => copyToClipboard("inbox+triage@example.com", "Ingestion Email")}
                  className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-emerald-500/10 border border-white/10 text-white text-xs font-semibold transition-all flex items-center gap-1.5"
                >
                  <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  <span>Copy</span>
                </button>
              </div>
              <div className="p-3 bg-slate-950 border border-white/5 rounded-xl text-xs text-slate-400 space-y-1.5">
                <p>📌 <strong>How to enable in Gmail:</strong></p>
                <p>1. Go to <em>Settings &gt; See all settings &gt; Forwarding and POP/IMAP</em>.</p>
                <p>2. Click on <em>Add a forwarding address</em> and paste the email above.</p>
                <p>3. Create a filter for incoming messages to your institutional support email.</p>
              </div>
            </div>

            {/* Test Trigger */}
            <div className="bg-slate-950/90 border border-white/10 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    Simulate Received Email from Gmail
                  </h4>
                  <p className="text-xs text-slate-400">
                    Triggers a test message simulating the Google Workspace inbox
                  </p>
                </div>
                <button
                  disabled={isTesting}
                  onClick={() => executeIngestTest({
                    source: "GMAIL",
                    sourceId: `GM-${Date.now().toString().slice(-6)}`,
                    from: "rodrigo.mendonca@gmail.com",
                    subject: "Subscription cancellation and question about refund",
                    body: "Good morning, I would like to request the cancellation of my account and know if the proportional amount for this month will be refunded on the invoice. My login is rodrigo.mendonca.",
                  })}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition-all shadow-lg shadow-black/40 flex items-center gap-1.5 shrink-0 active:scale-[0.98]"
                >
                  {isTesting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                      </svg>
                      <span>Trigger Email</span>
                    </>
                  )}
                </button>
              </div>

              {testResult && (
                <div className={`p-3 rounded-xl border text-xs font-mono transition-all ${
                  testResult.success 
                    ? "bg-emerald-950/40 border-white/10 text-emerald-300"
                    : "bg-red-950/40 border-red-500/30 text-red-300"
                }`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold">
                      Status HTTP {testResult.status} ({testResult.durationMs}ms)
                    </span>
                    {testResult.success && (
                      <Link href="/dashboard" className="text-emerald-400 hover:underline font-sans font-semibold">
                        View in Inbox →
                      </Link>
                    )}
                  </div>
                  <pre className="overflow-x-auto text-[11px]">
                    {JSON.stringify(testResult.data || testResult.error, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setActiveModal(null)}
                className="px-5 py-2.5 rounded-xl border border-white/10 hover:bg-white/5 text-slate-300 text-xs font-semibold transition-all"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: SALESFORCE                                                         */}
      {/* ========================================================================= */}
      {activeModal === "salesforce" && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-white/10 rounded-2xl p-6 max-w-lg w-full shadow-2xl shadow-black/60 max-h-[90vh] overflow-y-auto space-y-6">
            
            <div className="flex items-center justify-between pb-4 border-b border-white/5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-black text-lg shadow-md shadow-blue-500/20">
                  S
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Salesforce Service Cloud</h3>
                  <p className="text-xs text-slate-400">AppExchange Managed Package (Early Access)</p>
                </div>
              </div>
              <button
                onClick={() => setActiveModal(null)}
                className="text-slate-400 hover:text-white p-2 rounded-lg transition-colors"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {salesforceStatus === "requested" ? (
              <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-5 space-y-3 text-center">
                <div className="w-12 h-12 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <h4 className="text-base font-bold text-white">Request Under Review</h4>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Your organization has been included in the priority queue for the Salesforce managed package release. Our integrations team will contact you via corporate email.
                </p>
                <button
                  onClick={() => {
                    setSalesforceStatus("beta");
                    saveState(zendeskConnected, gmailConnected, "beta");
                    showToast("Status restored to Beta Access.", "info");
                  }}
                  className="text-xs text-slate-400 hover:text-white underline pt-2"
                >
                  Cancel or resend request
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!sfEmail || !sfOrgId) {
                    showToast("Please fill in all required fields.", "error");
                    return;
                  }
                  setSalesforceStatus("requested");
                  saveState(zendeskConnected, gmailConnected, "requested");
                  showToast("Request submitted successfully! Release queue confirmed.", "success");
                }}
                className="space-y-4"
              >
                <div>
                  <label className="block text-xs font-semibold text-emerald-400/80 uppercase tracking-wider mb-1.5">
                    Salesforce Admin Email *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="admin@suaempresa.com"
                    value={sfEmail}
                    onChange={(e) => setSfEmail(e.target.value)}
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400/50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-emerald-400/80 uppercase tracking-wider mb-1.5">
                    Salesforce Organization ID (15 or 18 digits) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="ex: 00D80000000abcde"
                    value={sfOrgId}
                    onChange={(e) => setSfOrgId(e.target.value)}
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400/50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-emerald-400/80 uppercase tracking-wider mb-1.5">
                    Estimated Monthly Case Volume
                  </label>
                  <select
                    value={sfVolume}
                    onChange={(e) => setSfVolume(e.target.value)}
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400/50"
                  >
                    <option value="ate-500">Up to 500 cases/month</option>
                    <option value="500-2000">500 to 2,000 cases/month</option>
                    <option value="2000-10000">2,000 to 10,000 cases/month</option>
                    <option value="mais-10000">Over 10,000 cases/month (Enterprise)</option>
                  </select>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-all shadow-lg shadow-black/40 active:scale-[0.98]"
                  >
                    Send Homologation Request
                  </button>
                </div>
              </form>
            )}

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setActiveModal(null)}
                className="px-5 py-2.5 rounded-xl border border-white/10 bg-slate-950 hover:bg-emerald-500/10 text-slate-300 text-xs font-semibold transition-all"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: API DOCUMENTATION & INTERACTIVE PLAYGROUND                         */}
      {/* ========================================================================= */}
      {activeModal === "api" && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-white/10 rounded-2xl p-6 max-w-4xl w-full shadow-2xl shadow-black/60 max-h-[92vh] overflow-y-auto space-y-6">
            
            <div className="flex items-center justify-between pb-4 border-b border-white/5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-slate-950 font-black text-lg shadow-md shadow-black/40">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">API Documentation & Ingestion Console</h3>
                  <p className="text-xs text-slate-400">TriageAI REST Endpoints on AWS (sa-east-1)</p>
                </div>
              </div>
              <button
                onClick={() => setActiveModal(null)}
                className="text-slate-400 hover:text-white p-2 rounded-lg transition-colors"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Interactive Playground Section */}
            <div className="bg-slate-950/90 border border-white/10 rounded-2xl p-5 space-y-4 shadow-inner">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.8)]" />
                  <h4 className="text-sm font-bold text-white">Interactive Playground: Ticket Ingestion (POST)</h4>
                </div>
                <span className="text-xs font-mono text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded border border-white/10">
                  POST /emails/ingest
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-emerald-400/80 uppercase tracking-wider mb-1">
                    Source (source)
                  </label>
                  <select
                    value={apiSource}
                    onChange={(e) => setApiSource(e.target.value as any)}
                    className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
                  >
                    <option value="API">API (Custom / ERP)</option>
                    <option value="ZENDESK">ZENDESK</option>
                    <option value="GMAIL">GMAIL</option>
                    <option value="SALESFORCE">SALESFORCE</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-emerald-400/80 uppercase tracking-wider mb-1">
                    Sender Email (from) *
                  </label>
                  <input
                    type="email"
                    value={apiFrom}
                    onChange={(e) => setApiFrom(e.target.value)}
                    className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-400/80 uppercase tracking-wider mb-1">
                  Subject (subject) *
                </label>
                <input
                  type="text"
                  value={apiSubject}
                  onChange={(e) => setApiSubject(e.target.value)}
                  className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-400/80 uppercase tracking-wider mb-1">
                  Message Body (body) *
                </label>
                <textarea
                  rows={3}
                  value={apiBody}
                  onChange={(e) => setApiBody(e.target.value)}
                  className="w-full bg-slate-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400 resize-y"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  disabled={isTesting || !apiFrom || !apiSubject || !apiBody}
                  onClick={() => executeIngestTest({
                    source: apiSource,
                    from: apiFrom,
                    subject: apiSubject,
                    body: apiBody,
                  })}
                  className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition-all shadow-lg shadow-black/40 flex items-center gap-2 active:scale-[0.98]"
                >
                  {isTesting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
                      <span>Executing Call...</span>
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                      </svg>
                      <span>Trigger HTTP POST Call</span>
                    </>
                  )}
                </button>

                {testResult?.success && (
                  <Link
                    href="/dashboard"
                    className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold underline flex items-center gap-1"
                  >
                    <span>View message in Inbox</span>
                    <span>→</span>
                  </Link>
                )}
              </div>

              {/* Console Output */}
              {testResult && (
                <div className={`p-4 rounded-xl border font-mono text-xs transition-all ${
                  testResult.success
                    ? "bg-emerald-950/30 border-white/10 text-emerald-300"
                    : "bg-red-950/30 border-red-500/30 text-red-300"
                }`}>
                  <div className="flex items-center justify-between pb-2 border-b border-white/5 mb-2">
                    <span className="font-bold">HTTP Response: {testResult.status}</span>
                    <span>Latency: {testResult.durationMs}ms</span>
                  </div>
                  <pre className="overflow-x-auto text-[11px] leading-relaxed">
                    {JSON.stringify(testResult.data || { error: testResult.error }, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            {/* Code Snippets Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-white">Code Example (cURL)</h4>
                <button
                  onClick={() => copyToClipboard(`curl -X POST "${INGEST_URL}" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer <WEBHOOK_TOKEN>" \\
  -d '{
    "source": "API",
    "from": "cliente@exemplo.com",
    "subject": "Question about support",
    "body": "Text of the message received for automatic triage..."
  }'`, "cURL Command")}
                  className="text-xs text-emerald-400 hover:underline flex items-center gap-1"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                  <span>Copy cURL</span>
                </button>
              </div>
              <pre className="p-4 bg-slate-950 border border-white/10 rounded-xl text-xs font-mono text-emerald-300 overflow-x-auto leading-relaxed">
{`curl -X POST "${INGEST_URL}" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer <WEBHOOK_TOKEN>" \\
  -d '{
    "source": "API",
    "from": "cliente@exemplo.com",
    "subject": "Question about support",
    "body": "Text of the message received for automatic triage..."
  }'`}
              </pre>
            </div>

            {/* Endpoints Table */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-white">Main API Endpoints</h4>
              <div className="border border-white/10 rounded-xl overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-slate-950 text-emerald-400/80 font-semibold border-b border-white/5">
                    <tr>
                      <th className="p-3">Method</th>
                      <th className="p-3">Path</th>
                      <th className="p-3">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-500/10 text-slate-300">
                    <tr>
                      <td className="p-3 font-mono font-bold text-emerald-400">POST</td>
                      <td className="p-3 font-mono text-white">/emails/ingest</td>
                      <td className="p-3">Ingestion of emails/tickets into DynamoDB</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-mono font-bold text-teal-400">GET</td>
                      <td className="p-3 font-mono text-white">/emails</td>
                      <td className="p-3">Listing of ordered tickets with filters</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-mono font-bold text-emerald-400">POST</td>
                      <td className="p-3 font-mono text-white">/emails/{'{emailId}'}/classify</td>
                      <td className="p-3">Classifies sentiment, urgency, and generates response via Amazon Bedrock Nova Lite</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-mono font-bold text-emerald-400">POST</td>
                      <td className="p-3 font-mono text-white">/emails/{'{emailId}'}/approve</td>
                      <td className="p-3">Persists operator approval in DynamoDB (outbound dispatch stub in prototype)</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Footer */}
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setActiveModal(null)}
                className="px-5 py-2.5 rounded-xl border border-white/10 bg-slate-950 hover:bg-emerald-500/10 text-slate-300 text-xs font-semibold transition-all"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
