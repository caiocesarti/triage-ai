"use client";

import { useState } from "react";
import Link from "next/link";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

export default function Home() {
  // Estado do Accordion de FAQ da Landing Page
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Estado do Modal de Simulação Rápida (Live Ingest Demo)
  const [showSimModal, setShowSimModal] = useState(false);
  const [simEmail, setSimEmail] = useState("customer.example@company.com");
  const [simSubject, setSimSubject] = useState("Question about second copy of invoice and cancellation");
  const [simBody, setSimBody] = useState("Hello, I am trying to pay my expired invoice but the link is broken. If this is not resolved today, I will cancel my plan!");
  const [isSimulating, setIsSimulating] = useState(false);
  const [simSuccess, setSimSuccess] = useState(false);

  const toggleFaq = (index: number) => {
    setOpenFaq(openFaq === index ? null : index);
  };

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSimulating(true);
    try {
      const res = await fetch(`${API_URL}/emails/ingest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: simEmail,
          subject: simSubject,
          body: simBody,
          source: "API",
        }),
      });
      if (res.ok) {
        setSimSuccess(true);
        setTimeout(() => {
          setSimSuccess(false);
          setShowSimModal(false);
        }, 3000);
      }
    } catch (error) {
      console.error("Erro na simulação:", error);
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans selection:bg-emerald-500/30 overflow-x-hidden relative">
      {/* ── Background Gradients & Ambient Glows (Idêntico ao Lexend Home 9) ── */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-[-10%] left-1/2 -translate-x-1/2 w-[1100px] h-[600px] bg-slate-500/5 rounded-full blur-[160px]" />
        <div className="absolute top-[35%] right-[-10%] w-[600px] h-[700px] bg-slate-500/5 rounded-full blur-[180px]" />
        <div className="absolute top-[70%] left-[-10%] w-[700px] h-[700px] bg-slate-500/5 rounded-full blur-[200px]" />
      </div>

      {/* ── Modal de Simulação Interativa (Live Demo) ── */}
      {showSimModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-slate-900 border border-white/10 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl relative">
            <button
              onClick={() => setShowSimModal(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white transition-colors"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-white/10 flex items-center justify-center text-emerald-400">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Simulate Email Ingestion</h3>
                <p className="text-xs text-emerald-400">Triggers a real Webhook for Bedrock triage</p>
              </div>
            </div>

            {simSuccess ? (
              <div className="py-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto text-2xl">
                  ✓
                </div>
                <h4 className="text-white font-bold text-lg">Email Successfully Ingested!</h4>
                <p className="text-slate-400 text-sm">
                  The email is now in the triage queue. Access the dashboard to see the semantic classification and the generated response.
                </p>
                <Link
                  href="/dashboard"
                  className="inline-block mt-4 px-6 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-full text-sm transition-all"
                >
                  Open Inbox
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSimulate} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                    Sender
                  </label>
                  <input
                    type="email"
                    value={simEmail}
                    onChange={(e) => setSimEmail(e.target.value)}
                    required
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                    Subject
                  </label>
                  <input
                    type="text"
                    value={simSubject}
                    onChange={(e) => setSimSubject(e.target.value)}
                    required
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                    Message
                  </label>
                  <textarea
                    value={simBody}
                    onChange={(e) => setSimBody(e.target.value)}
                    rows={4}
                    required
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-emerald-500 resize-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSimulating}
                  className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold rounded-xl transition-all shadow-lg shadow-black/40"
                >
                  {isSimulating ? "Sending to Bedrock..." : "Trigger Triage"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ── 1. Navbar Flutuante Estilo Lexend ── */}
      <header className="fixed w-full top-0 z-40 bg-slate-950/85 backdrop-blur-xl border-b border-white/5 transition-all">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center group">
            <img src="/logo.webp" alt="TriageAI Logo" className="h-14 w-auto max-w-[220px] rounded-xl object-contain group-hover:scale-105 transition-transform drop-shadow-lg" />
          </Link>

          {/* Links Centrais */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-semibold text-slate-300">
            <a href="#como-funciona" className="hover:text-emerald-400 transition-colors">How it Works</a>
            <a href="#recursos" className="hover:text-emerald-400 transition-colors">Features</a>
            <a href="#solucoes" className="hover:text-emerald-400 transition-colors">Solutions</a>
            <a href="#produtividade" className="hover:text-emerald-400 transition-colors">Productivity</a>
            <a href="#planos" className="hover:text-emerald-400 transition-colors">Pricing</a>
            <a href="#faq" className="hover:text-emerald-400 transition-colors">FAQ</a>
          </nav>

          {/* Botões à Direita */}
          <div className="flex items-center gap-4">
            <button
              onClick={() => setShowSimModal(true)}
              className="hidden lg:flex items-center gap-2 px-4 py-2 rounded-full border border-white/10 text-emerald-400 hover:bg-emerald-500/10 text-xs font-bold uppercase tracking-wider transition-all"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Test Webhook
            </button>

            <Link
              href="/login"
              className="px-6 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-full text-sm transition-all shadow-lg shadow-black/20 hover:scale-105 active:scale-95"
            >
              Go to Dashboard
            </Link>
          </div>
        </div>
      </header>

      {/* ── 2. Hero Section com Órbitas Con cêntricas e Floating Badges ── */}
      <section className="relative pt-36 pb-24 lg:pt-48 lg:pb-36 px-6 overflow-hidden z-10">
        {/* Órbitas circulares concêntricas tracejadas (Fiel ao design Lexend Home 9) */}
        <div className="w-[720px] h-[720px] absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-white/5 pointer-events-none" />
        <div className="w-[980px] h-[980px] absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-white/5 pointer-events-none" />
        <div className="w-[1240px] h-[1240px] absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-emerald-500/5 pointer-events-none" />

        {/* Floating App Integration Badges Orbitando */}
        <div className="hidden xl:block pointer-events-none">
          <div className="absolute top-[18%] right-[16%] w-14 h-14 rounded-full bg-slate-900/80 border border-white/10 backdrop-blur-md flex items-center justify-center text-emerald-300 font-bold text-xs shadow-lg animate-float">
            Zendesk
          </div>
          <div className="absolute top-[15%] left-[18%] w-14 h-14 rounded-full bg-slate-900/80 border border-white/10 backdrop-blur-md flex items-center justify-center text-emerald-300 font-bold text-xs shadow-lg animate-float-delayed">
            Gmail
          </div>
          <div className="absolute top-[48%] left-[8%] w-14 h-14 rounded-full bg-slate-900/80 border border-white/10 backdrop-blur-md flex items-center justify-center text-emerald-300 font-bold text-xs shadow-lg animate-float-slow">
            Bedrock
          </div>
          <div className="absolute top-[46%] right-[8%] w-14 h-14 rounded-full bg-slate-900/80 border border-white/10 backdrop-blur-md flex items-center justify-center text-emerald-300 font-bold text-xs shadow-lg animate-float">
            SES
          </div>
          <div className="absolute top-[75%] right-[22%] w-14 h-14 rounded-full bg-slate-900/80 border border-white/10 backdrop-blur-md flex items-center justify-center text-emerald-300 font-bold text-xs shadow-lg animate-float-delayed">
            Webhook
          </div>
          <div className="absolute top-[78%] left-[20%] w-14 h-14 rounded-full bg-slate-900/80 border border-white/10 backdrop-blur-md flex items-center justify-center text-emerald-300 font-bold text-xs shadow-lg animate-float-slow">
            DynamoDB
          </div>
        </div>

        <div className="max-w-5xl mx-auto flex flex-col items-center text-center relative z-10">
          {/* Pill Badge Superior */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/10 border border-white/10 text-emerald-400 text-xs font-bold uppercase tracking-widest mb-6 shadow-inner">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            GENERATIVE AI FOR CUSTOMER SUPPORT
          </div>

          {/* Headline Principal com Tipografia Impactante */}
          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold text-white tracking-tight leading-[1.12]">
            Intelligent email triage integrated with your{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400">
              support operation
            </span>
          </h1>

          {/* Subtítulo */}
          <p className="mt-8 text-lg lg:text-xl text-slate-300 leading-relaxed max-w-3xl">
            The intelligent platform that solves inbox chaos at a fraction of the cost of traditional Enterprise licenses. AI reads, categorizes urgency, and suggests the ideal response based on your business rules. Your team just needs to review and approve with <strong>1 single click</strong>.
          </p>

          {/* Botão de Chamada Principal & Prova Social */}
          <div className="mt-10 flex flex-col items-center gap-4">
            <Link
              href="/login"
              className="px-9 py-4 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-base rounded-full transition-all shadow-xl shadow-black/20 hover:scale-105 active:scale-95"
            >
              Start Free Trial
            </Link>

            {/* Avaliações & Trustproof */}
            <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-400 mt-2">
              <span className="font-bold text-white flex items-center gap-1">
                <span className="text-emerald-400">★★★★★</span> 4.9/5
              </span>
              <span>•</span>
              <span>Serverless Architecture on AWS Cloud</span>
              <span>•</span>
              <span className="text-emerald-400 font-medium">No credit card required</span>
            </div>
          </div>
        </div>

        {/* ── 4 Cartões Glassmorphic Horizontais (Idêntico ao Lexend Home 9) ── */}
        <div id="como-funciona" className="max-w-6xl mx-auto mt-20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 relative z-10">
          {[
            {
              icon: "🧠",
              title: "Safe and Accurate Responses",
              desc: "The AI strictly follows your company's content and rules. No hallucinations or off-brand responses.",
            },
            {
              icon: "📊",
              title: "Intelligent Inbox",
              desc: "Automatically prioritizes urgent tickets and alerts your team about customers at risk of churn.",
            },
            {
              icon: "⚡",
              title: "Human Control in 1 Click",
              desc: "Your team reviews, personalizes, and approves the response, which is automatically sent to the customer.",
            },
            {
              icon: "🛡️",
              title: "Tailored Costs",
              desc: "No need for expensive licenses. The platform scales with you, paying only for what you use.",
            },
          ].map((item, idx) => (
            <div
              key={idx}
              className="p-6 rounded-3xl bg-white/[0.02] hover:bg-white/[0.05] border border-white/5 border-t-white/10 backdrop-blur-2xl hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between min-h-[200px] shadow-2xl hover:shadow-emerald-500/10 group relative overflow-hidden"
            >
              {/* Brilho interno no hover */}
              <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
              
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-white/10 flex items-center justify-center text-2xl mb-5 group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300 relative z-10 shadow-inner">
                {item.icon}
              </div>
              <div className="relative z-10">
                <h3 className="text-base font-extrabold text-white mb-2 tracking-tight group-hover:text-emerald-300 transition-colors">{item.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed font-medium opacity-80 group-hover:opacity-100 transition-opacity">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Barra de Marcas / Plataformas Integráveis */}
        <div className="max-w-4xl mx-auto mt-20 text-center relative z-10">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest mb-6">
            Designed to integrate seamlessly with your ecosystem
          </p>
          <div className="flex flex-wrap items-center justify-center gap-8 sm:gap-14 opacity-60 grayscale hover:grayscale-0 transition-all text-sm font-bold text-slate-300">
            <span className="flex items-center gap-2">☁️ Amazon Web Services</span>
            <span className="flex items-center gap-2">🟢 Zendesk Support</span>
            <span className="flex items-center gap-2">📬 Google Gmail</span>
            <span className="flex items-center gap-2">☁️ Salesforce CRM</span>
            <span className="flex items-center gap-2">⚡ Webhook API REST</span>
          </div>
        </div>
      </section>

      {/* ── 3. Main Features Section (Grid 3x2 com Áreas Reservadas para Imagens) ── */}
      <section id="recursos" className="py-24 px-6 bg-slate-900/60 border-y border-white/5 relative z-10">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-emerald-500/10 border border-white/10 text-emerald-400 text-xs font-bold uppercase tracking-wider">
              Main Features
            </span>
            <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
              Scale your operation with{" "}
              <span className="text-emerald-400">Artificial Intelligence</span>
            </h2>
            <p className="text-slate-400 text-base sm:text-lg">
              AI handles the heavy lifting and suggests the perfect reply. Your team simply reviews and approves with 1 click.
            </p>
          </div>

          {/* Grid 3x2 de Recursos com Contêineres de Imagem Reservados */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
            {[
              {
                badge: "Triage & Classification",
                title: "Intelligent Reading and Triage",
                desc: "Artificial Intelligence analyzes the content of each email, categorizes the subject, and sets the priority in the queue within seconds.",
                tag: "Immediate Processing",
              },
              {
                badge: "Customer Retention",
                title: "Proactive Churn Risk Detection",
                desc: "Identifies cancellation threats, angry customers, or competitor mentions, flagging the ticket with an immediate priority alert.",
                tag: "Revenue Protection",
              },
              {
                badge: "Safe Responses",
                title: "Perfect and Reliable Drafts",
                desc: "The AI drafts a polite and empathetic response based strictly on your company's rules and guidelines.",
                tag: "Total Security",
              },
              {
                badge: "Team Control",
                title: "1-Click Approval",
                desc: "Your team stays in control: review the generated response and click approve to send the email directly to the customer.",
                tag: "Human Approval",
              },
              {
                badge: "Fast Onboarding",
                title: "Automatic PDF Import",
                desc: "Upload product manuals or contracts for the platform to read and generate your team's knowledge base in minutes.",
                tag: "Hassle-Free Setup",
              },
              {
                badge: "Multichannel Integration",
                title: "Connects with Your Current Tools",
                desc: "Receive tickets directly from your website, Gmail, or even basic Zendesk, and reply automatically without paying for expensive Enterprise licenses.",
                tag: "Open Integration",
              },
            ].map((feat, idx) => (
              <div
                key={idx}
                className="p-6 sm:p-8 rounded-3xl bg-slate-900/70 border border-white/5 backdrop-blur-xl flex flex-col justify-between space-y-6 hover:border-white/10 transition-all shadow-xl group"
              >
                {/* ── ÁREA RESERVADA PARA IMAGEM / MOCKUP ── */}
                <div className="w-full h-48 sm:h-56 rounded-2xl bg-slate-950 border border-white/10 overflow-hidden relative flex flex-col justify-between p-4 shadow-inner group-hover:border-white/10 transition-colors">
                  {/* Mockup Header (Traffic lights) */}
                  <div className="flex items-center justify-between border-b border-white/5 pb-2">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500/60" />
                      <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/60" />
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/60" />
                    </div>
                    <span className="text-[10px] font-mono text-emerald-400/60 uppercase">
                      preview_mockup_0{idx + 1}.png
                    </span>
                  </div>

                  {/* Espaço reservado para inserção de imagem */}
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-4 border border-dashed border-white/10 rounded-xl m-2 bg-emerald-500/[0.02]">
                    <div className="w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-400 mb-2">
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                    </div>
                    <span className="text-xs font-semibold text-slate-300">
                      Reserved Area for Image / Mockup
                    </span>
                    <span className="text-[10px] text-slate-500 mt-0.5">
                      (Pre-configured container ready for visual asset)
                    </span>
                  </div>
                </div>

                {/* Textos do Recurso */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
                      {feat.badge}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-400 bg-white/5 px-2.5 py-0.5 rounded-full border border-white/5">
                      {feat.tag}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-white mb-2 leading-snug">
                    {feat.title}
                  </h3>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    {feat.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Botão de Call-to-action Inferior da Seção */}
          <div className="mt-16 text-center">
            <Link
              href="/login"
              className="inline-flex items-center gap-3 px-8 py-4 rounded-full bg-slate-900 hover:bg-slate-800 border border-white/10 text-emerald-300 font-bold text-sm transition-all hover:scale-105 shadow-xl"
            >
              <span>Explore All Features in the Dashboard</span>
              <span>&rarr;</span>
            </Link>
          </div>
        </div>
      </section>

      {/* ── 4. Key Solutions Section (End-to-End Solutions) ── */}
      <section id="solucoes" className="py-24 px-6 relative z-10">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-emerald-500/10 border border-white/10 text-emerald-400 text-xs font-bold uppercase tracking-wider">
              Solutions & Architecture
            </span>
            <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
              <span className="text-emerald-400">End-to-end</span> solution for customer support management
            </h2>
            <p className="text-slate-400 text-base sm:text-lg">
              An agile platform that reduces queue time and empowers your team with pinpoint accuracy.
            </p>
          </div>

          {/* Grid 2x3 de Soluções com Ícones */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                icon: "⚡",
                title: "Ultra-fast and Reliable",
                desc: "Immediate triage and response suggestions in seconds, eliminating delays and customer frustration.",
              },
              {
                icon: "🌐",
                title: "All Messages in One Place",
                desc: "Receive emails from your website, forms, or systems like Zendesk in a single, centralized workflow.",
              },
              {
                icon: "🎯",
                title: "Faithful to Your Business Rules",
                desc: "Suggested responses are generated ensuring total compliance with your company's approved documents and standards.",
              },
              {
                icon: "🚨",
                title: "Churn Prevention",
                desc: "Immediately identifies messages from stressed customers so your team can act before they cancel the service.",
              },
              {
                icon: "🔒",
                title: "Data Sovereignty and Compliance",
                desc: "Your data is never used to train public models and remains strictly isolated and encrypted within our infrastructure.",
              },
              {
                icon: "💰",
                title: "Low-Cost Technology",
                desc: "Escape expensive per-seat subscriptions: you pay only fractions of a cent per processed message.",
              },
            ].map((sol, idx) => (
              <div
                key={idx}
                className="p-6 rounded-2xl bg-slate-900/60 border border-white/5 backdrop-blur-xl hover:border-white/10 transition-all flex items-start gap-4"
              >
                <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-white/10 flex items-center justify-center text-xl shrink-0">
                  {sol.icon}
                </div>
                <div>
                  <h3 className="text-base font-bold text-white mb-1.5">{sol.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{sol.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 4.5 Seção de Produtividade & Tempo Economizado (ROI Comparativo) ── */}
      <section id="produtividade" className="py-24 px-6 relative z-10">
        <div className="max-w-5xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-emerald-500/10 border border-white/10 text-emerald-400 text-xs font-bold uppercase tracking-wider">
              Time Saved & Productivity
            </span>
            <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
              Save up to <span className="text-emerald-400">130 hours of work</span> per month
            </h2>
            <p className="text-slate-400 text-base sm:text-lg">
              See the estimated impact of how TriageAI eliminates repetitive tasks and transforms your support team's daily routine.
            </p>
          </div>

          {/* Comparativo Lado a Lado: Antes vs Depois */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch mb-8">
            {/* Card 1: Suporte Manual Tradicional */}
            <div className="p-8 rounded-3xl bg-slate-900/80 border border-red-500/20 backdrop-blur-xl flex flex-col justify-between relative overflow-hidden shadow-xl">
              <div className="absolute top-0 right-0 w-32 h-32 bg-red-500/5 rounded-full blur-3xl pointer-events-none" />
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="px-3 py-1 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                    Traditional Manual Support
                  </span>
                </div>

                <div className="my-6">
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl sm:text-5xl font-black text-white">4 to 6 min</span>
                    <span className="text-slate-400 text-sm">/ per email</span>
                  </div>
                  <p className="text-xs text-red-400/80 font-medium mt-1">Average initial resolution time per agent</p>
                </div>

                <div className="border-t border-white/5 pt-6 space-y-3.5 text-xs sm:text-sm text-slate-300">
                  <div className="flex items-start gap-3">
                    <span className="text-red-400 font-bold shrink-0 mt-0.5">✕</span>
                    <span><strong>Exhaustive manual reading</strong> of repetitive messages in the inbox.</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="text-red-400 font-bold shrink-0 mt-0.5">✕</span>
                    <span><strong>Manual lookups of rules</strong> and policies in PDFs or spreadsheets.</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="text-red-400 font-bold shrink-0 mt-0.5">✕</span>
                    <span><strong>Manual typing of standard replies</strong>, increasing fatigue and risk of inconsistencies.</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="text-red-400 font-bold shrink-0 mt-0.5">✕</span>
                    <span>Backlogged queues and delays in responding to urgent cases or churning customers.</span>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-4 border-t border-white/5 text-center">
                <span className="text-xs text-slate-400 font-medium">
                  Hidden cost: Mental overload for the team and slow First Response Time (FRT)
                </span>
              </div>
            </div>

            {/* Card 2: Com o TriageAI */}
            <div className="p-8 rounded-3xl bg-gradient-to-b from-[#083034] to-[#061f22] border-2 border-white/10 backdrop-blur-xl flex flex-col justify-between relative shadow-2xl shadow-black/40">
              <div className="absolute top-0 right-0 w-48 h-48 bg-emerald-400/10 rounded-full blur-3xl pointer-events-none" />
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="px-3 py-1 rounded-full bg-emerald-400 text-slate-950 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 shadow-md">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-950 animate-pulse" />
                    With TriageAI
                  </span>
                  <span className="text-emerald-400 text-xs font-bold bg-emerald-500/10 px-2.5 py-1 rounded-full border border-white/10">
                    Up to 90% reduction
                  </span>
                </div>

                <div className="my-6">
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl sm:text-5xl font-black text-white">&lt; 30 sec</span>
                    <span className="text-emerald-300 text-sm">/ per email</span>
                  </div>
                  <p className="text-xs text-emerald-400 font-medium mt-1">Simply read and validate the ready-made response with 1 click</p>
                </div>

                <div className="border-t border-white/10 pt-6 space-y-3.5 text-xs sm:text-sm text-slate-200">
                  <div className="flex items-start gap-3">
                    <span className="text-emerald-400 font-bold shrink-0 mt-0.5">✓</span>
                    <span><strong>Super-fast triage:</strong> urgency, sentiment, and churn risk automatically detected.</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="text-emerald-400 font-bold shrink-0 mt-0.5">✓</span>
                    <span><strong>Ready-made suggested response:</strong> strictly drafted based on your business Knowledge Base.</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="text-emerald-400 font-bold shrink-0 mt-0.5">✓</span>
                    <span><strong>1-click approval:</strong> the agent just reviews, personalizes if desired, and approves.</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="text-emerald-400 font-bold shrink-0 mt-0.5">✓</span>
                    <span>Fast and standardized responses, increasing Customer Satisfaction (CSAT) and retaining at-risk accounts.</span>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-4 border-t border-white/10 text-center">
                <span className="text-xs text-emerald-300 font-semibold">
                  10x faster speed without losing the human touch and technical precision
                </span>
              </div>
            </div>
          </div>

          {/* Destaque Central Matemático (2.000 tickets = 130 horas economizadas) */}
          <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-emerald-950/60 via-[#072b2f] to-teal-950/60 border border-white/10 backdrop-blur-xl shadow-2xl flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-white/10 flex items-center justify-center text-3xl shrink-0">
                ⏱️
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  <h3 className="text-lg sm:text-xl font-bold text-white">
                    Estimated Time Saved
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
                  <strong className="text-white">Reference calculation:</strong> An agent spends on average <strong className="text-white">4 to 6 minutes</strong> reading, looking up internal rules, and typing a standard response. With TriageAI, we estimate the time drops to <strong className="text-emerald-400">under 30 seconds</strong> (just reading and validating the pre-built response). In an operation with <strong className="text-white">2,000 monthly tickets</strong>, this represents <strong className="text-emerald-400 font-bold">about 130 hours of work saved per month</strong>.
                </p>
              </div>
            </div>

            <div className="shrink-0 w-full md:w-auto">
              <Link
                href="/login"
                className="w-full md:w-auto inline-flex items-center justify-center px-7 py-3.5 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-sm transition-all shadow-lg shadow-black/40 hover:scale-105"
              >
                Try it Now &rarr;
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── 5. Pricing Section (Planos Transparentes em 3 Níveis) ── */}
      <section id="planos" className="py-24 px-6 bg-slate-900/60 border-y border-white/5 relative z-10">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-14 space-y-4">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-emerald-500/10 border border-white/10 text-emerald-400 text-xs font-bold uppercase tracking-wider">
              Plans & Access
            </span>
            <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
              Plans scaled for <span className="text-emerald-400">your operation</span>
            </h2>
            <p className="text-slate-400 text-sm sm:text-base">
              Immediate access to triage intelligence with no upfront costs and no credit card required.
            </p>
          </div>

          {/* Cards de Preço (3 Planos: Starter, Pro & Enterprise) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8 max-w-6xl mx-auto items-stretch">
            
            {/* Card 1: Starter */}
            <div className="p-8 rounded-3xl bg-slate-900/70 border border-white/10 backdrop-blur-xl flex flex-col justify-between shadow-xl">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold uppercase tracking-wider">
                    STARTER
                  </span>
                </div>
                <p className="text-sm text-slate-400 mb-6">
                  For small businesses and operations starting with artificial intelligence.
                </p>

                <div className="mb-6">
                  <span className="text-4xl sm:text-5xl font-extrabold text-white">$0</span>
                  <span className="text-slate-500 text-sm ml-2">/ forever</span>
                </div>

                <div className="border-t border-white/5 pt-6 space-y-3">
                  <span className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-2">
                    Included Features:
                  </span>
                  {[
                    "Up to 500 emails triaged per month",
                    "Classification with Amazon Bedrock Nova Lite",
                    "Knowledge Base with up to 30 FAQs",
                    "1-click Human-in-the-Loop dashboard",
                    "Sentiment and Churn Risk Detection",
                    "Ingestion via Gmail and REST API",
                    "1 agent with secure access",
                  ].map((item, i) => (
                    <div key={i} className="flex items-center gap-2.5 text-xs text-slate-300">
                      <span className="text-emerald-400 font-bold">✓</span>
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              <Link
                href="/login"
                className="mt-8 w-full py-3.5 rounded-full border border-white/10 hover:bg-emerald-500/10 text-emerald-300 font-bold text-sm text-center transition-all"
              >
                Get Free Access
              </Link>
            </div>

            {/* Card 2: Pro (Mais Popular / Recomendado) */}
            <div className="p-8 rounded-3xl bg-gradient-to-b from-[#083034] to-[#061f22] border-2 border-white/10 backdrop-blur-xl flex flex-col justify-between shadow-2xl relative">
              <div className="absolute -top-3.5 right-8 bg-emerald-400 text-slate-950 font-extrabold text-[11px] px-3.5 py-1 rounded-full uppercase tracking-wider shadow-lg">
                Most Popular
              </div>

              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="px-3 py-1 rounded-full bg-emerald-400 text-slate-950 text-xs font-bold uppercase tracking-wider">
                    PRO PLAN
                  </span>
                  <span className="text-emerald-400 text-[11px] font-semibold bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-white/10">
                    Open Access
                  </span>
                </div>
                <p className="text-sm text-slate-300 mb-6">
                  For service providers, e-commerce, and companies seeking high scale and agility.
                </p>

                <div className="mb-6">
                  <span className="text-4xl sm:text-5xl font-extrabold text-white">$0</span>
                  <span className="text-slate-400 text-sm ml-2">/ launch period</span>
                </div>

                <div className="border-t border-white/10 pt-6 space-y-3">
                  <span className="text-xs font-bold text-slate-200 uppercase tracking-wider block mb-2">
                    Everything in Starter, plus:
                  </span>
                  {[
                    "Up to 10,000 tickets triaged per month",
                    "Native Zendesk connector (Webhook with Secret Token)",
                    "Corporate connection with Google Workspace",
                    "Expanded Knowledge Base (unlimited FAQs)",
                    "Upload manuals and PDFs with AI extraction",
                    "Automated response sending via Amazon SES",
                    "Up to 5 simultaneous agents in the dashboard",
                    "Priority in the Bedrock inference queue",
                  ].map((item, i) => (
                    <div key={i} className="flex items-center gap-2.5 text-xs text-slate-200">
                      <span className="text-emerald-400 font-bold">✓</span>
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              <Link
                href="/login"
                className="mt-8 w-full py-3.5 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-sm text-center transition-all shadow-lg shadow-black/40 hover:scale-[1.02] active:scale-[0.98]"
              >
                Start Now
              </Link>
            </div>

            {/* Card 3: Enterprise */}
            <div className="p-8 rounded-3xl bg-slate-900/70 border border-white/10 backdrop-blur-xl flex flex-col justify-between shadow-xl">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="px-3 py-1 rounded-full bg-purple-500/20 text-purple-300 text-xs font-bold uppercase tracking-wider border border-purple-500/30">
                    ENTERPRISE
                  </span>
                </div>
                <p className="text-sm text-slate-400 mb-6">
                  For large operations with high demand and custom system integrations.
                </p>

                <div className="mb-6">
                  <span className="text-3xl sm:text-4xl font-extrabold text-white">Custom</span>
                  <span className="text-slate-500 text-sm ml-2">/ on-demand</span>
                </div>

                <div className="border-t border-white/5 pt-6 space-y-3">
                  <span className="text-xs font-bold text-slate-300 uppercase tracking-wider block mb-2">
                    Everything in Pro, plus:
                  </span>
                  {[
                    "Flexible volume above 10,000 tickets/month",
                    "Early access to Salesforce Service Cloud connector",
                    "Full access to high-performance REST API",
                    "Unlimited agents and operators",
                    "Dedicated data isolation in AWS tenant",
                    "Assisted Knowledge Base training",
                    "Contractual 99.9% availability SLA",
                    "Account manager and support via WhatsApp/Slack",
                  ].map((item, i) => (
                    <div key={i} className="flex items-center gap-2.5 text-xs text-slate-300">
                      <span className="text-emerald-400 font-bold">✓</span>
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              <Link
                href="/login"
                className="mt-8 w-full py-3.5 rounded-full border border-white/10 hover:bg-emerald-500/10 text-emerald-300 font-bold text-sm text-center transition-all"
              >
                Talk to an Expert
              </Link>
            </div>

          </div>
        </div>
      </section>



      {/* ── 7. FAQ Section (Accordion Duas Colunas - Estilo Lexend Home 9) ── */}
      <section id="faq" className="py-24 px-6 bg-slate-900/60 border-t border-white/5 relative z-10">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          {/* Coluna Esquerda: Título */}
          <div className="lg:col-span-5 space-y-4">
            <span className="inline-flex items-center px-4 py-1.5 rounded-full bg-emerald-500/10 border border-white/10 text-emerald-400 text-xs font-bold uppercase tracking-wider">
              Got Questions?
            </span>
            <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight">
              <span className="text-emerald-400">Frequently</span> asked questions
            </h2>
            <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
              Everything you need to know about the architecture, security, AI model, and how TriageAI works.
            </p>
            <div className="pt-4">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 text-sm font-bold text-emerald-400 hover:text-emerald-300 transition-colors"
              >
                <span>Still have questions? Talk to us</span>
                <span>&rarr;</span>
              </Link>
            </div>
          </div>

          {/* Coluna Direita: Accordion Interativo */}
          <div className="lg:col-span-7 space-y-4">
            {[
              {
                q: "What if the AI makes up incorrect information for my customer?",
                a: "That doesn't happen with TriageAI. Our AI is sandboxed and only allowed to use the rules you provide. If a customer asks something unprecedented outside your Knowledge Base, the AI won't guess: it alerts your team to take over the ticket.",
              },
              {
                q: "Is the response sent automatically to the customer, or can my team review it?",
                a: "You have total control. TriageAI acts as a super-fast assistant: it reads the email, defines the urgency, and writes the perfect reply. However, nothing leaves the system until your agent reviews it in the dashboard and clicks 'Approve'.",
              },
              {
                q: "Are my customers' emails secure and GDPR/LGPD compliant?",
                a: "Absolutely. The entire infrastructure runs privately and encrypted on AWS, ensuring full compliance with GDPR. Crucially, your emails and manuals are never used to train public AI models, keeping your corporate secrecy inviolable.",
              },
              {
                q: "Will I need to abandon Zendesk, Gmail, or my company's current CRM?",
                a: "Not at all! TriageAI doesn't want to replace your system, it wants to supercharge it. Our platform integrates behind the scenes (via Webhook) with the tools your team already masters. You keep working wherever you want, but with automation steroids.",
              },
              {
                q: "Why does your solution cost a fraction of traditional Enterprise licenses?",
                a: "We eliminated the heavy lifting of classic infrastructure. Because we were built natively on a modern on-demand architecture (Serverless AWS), we don't pass the costs of idle servers on to you. You don't pay abusive monthly fees per agent, just fractions of a cent for the processed volume.",
              },
            ].map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="rounded-2xl bg-slate-900/70 border border-white/5 overflow-hidden transition-all backdrop-blur-xl"
                >
                  <button
                    onClick={() => toggleFaq(idx)}
                    className="w-full px-6 py-5 text-left flex items-center justify-between gap-4 font-bold text-white text-sm sm:text-base hover:text-emerald-300 transition-colors"
                  >
                    <span>{faq.q}</span>
                    <span className={`w-6 h-6 rounded-full bg-emerald-500/10 border border-white/10 flex items-center justify-center text-emerald-400 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`}>
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                      </svg>
                    </span>
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-slate-300 text-xs sm:text-sm leading-relaxed border-t border-white/5 pt-3 animate-fade-in">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── 8. Pre-CTA Banner Final (Grande Caixa Verde Estilo Lexend) ── */}
      <section className="py-20 px-6 relative z-10">
        <div className="max-w-5xl mx-auto rounded-3xl bg-gradient-to-r from-[#083034] via-[#062427] to-[#083034] border border-emerald-400/40 p-10 sm:p-16 text-center relative overflow-hidden shadow-[0_0_60px_rgba(16,185,129,0.15)]">
          <div className="absolute top-0 right-0 w-80 h-80 bg-emerald-400/10 rounded-full blur-[100px] pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-80 h-80 bg-teal-400/10 rounded-full blur-[100px] pointer-events-none" />

          <div className="relative z-10 max-w-2xl mx-auto space-y-6">
            <span className="px-4 py-1.5 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold uppercase tracking-wider">
              Get Started Today
            </span>
            <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight">
              Ready to scale your support without growing your team?
            </h2>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
              Discover how Artificial Intelligence can reduce wait times and increase your customer satisfaction today.
            </p>

            <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                href="/login"
                className="px-9 py-4 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-base rounded-full transition-all shadow-[0_0_30px_rgba(52,211,153,0.4)] hover:scale-105 active:scale-95"
              >
                Access Free Dashboard
              </Link>
              <button
                onClick={() => setShowSimModal(true)}
                className="px-6 py-4 rounded-full border border-emerald-400/30 text-emerald-300 hover:bg-white/5 font-bold text-sm transition-all"
              >
                Simulate a Ticket
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── 9. Footer Completo no Padrão Lexend ── */}
      <footer className="py-14 px-6 bg-[#030e10] border-t border-white/5 relative z-10 text-xs text-slate-400">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-10 mb-12">
          {/* Coluna Marca */}
          <div className="md:col-span-4 space-y-4">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-slate-950 font-bold text-sm shadow-[0_0_15px_rgba(16,185,129,0.3)]">
                ⚡
              </div>
              <span className="text-xl font-bold text-white tracking-tight">
                Triage<span className="text-emerald-400">AI</span>
              </span>
            </Link>
            <p className="text-slate-400 text-xs leading-relaxed max-w-sm">
              Intelligent email triage SaaS for small and medium businesses. Built on AWS with Amazon Bedrock Nova Lite and Serverless architecture.
            </p>
            <div className="pt-2 text-[11px] text-emerald-400 font-semibold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              AWS Serverless & Bedrock Architecture Lab
            </div>
          </div>

          {/* Colunas de Links */}
          <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-8">
            <div>
              <h4 className="text-white font-bold mb-4 uppercase tracking-wider text-[11px]">Product</h4>
              <ul className="space-y-2.5">
                <li><a href="#como-funciona" className="hover:text-emerald-400 transition-colors">How it Works</a></li>
                <li><a href="#recursos" className="hover:text-emerald-400 transition-colors">Semantic Classification</a></li>
                <li><a href="#recursos" className="hover:text-emerald-400 transition-colors">Churn Risk</a></li>
                <li><a href="#solucoes" className="hover:text-emerald-400 transition-colors">Knowledge Base</a></li>
                <li><Link href="/dashboard" className="hover:text-emerald-400 transition-colors">Inbox</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-white font-bold mb-4 uppercase tracking-wider text-[11px]">AWS Architecture</h4>
              <ul className="space-y-2.5">
                <li><span className="text-slate-400">Amazon Bedrock Nova Lite</span></li>
                <li><span className="text-slate-400">Amazon DynamoDB</span></li>
                <li><span className="text-slate-400">AWS Lambda & API Gateway</span></li>
                <li><span className="text-slate-400">Amazon Cognito</span></li>
                <li><span className="text-slate-400">Amazon SES</span></li>
              </ul>
            </div>

            <div>
              <h4 className="text-white font-bold mb-4 uppercase tracking-wider text-[11px]">Quick Access</h4>
              <ul className="space-y-2.5">
                <li><Link href="/login" className="hover:text-emerald-400 transition-colors">Login / Trial</Link></li>
                <li><Link href="/dashboard/faq" className="hover:text-emerald-400 transition-colors">Manuals & FAQ</Link></li>
                <li><Link href="/dashboard/integrations" className="hover:text-emerald-400 transition-colors">API Playground</Link></li>
                <li><a href="#planos" className="hover:text-emerald-400 transition-colors">Pricing</a></li>
                <li><a href="#faq" className="hover:text-emerald-400 transition-colors">Support FAQ</a></li>
              </ul>
            </div>
          </div>
        </div>

        {/* Linha Inferior de Copyright */}
        <div className="max-w-6xl mx-auto pt-8 border-t border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4 text-slate-500 text-[11px]">
          <p>© 2026 TriageAI. All rights reserved. Official AWS Builder Center Submission.</p>
          <div className="flex items-center gap-4">
            <span className="hover:text-slate-400">Terms of Use</span>
            <span>•</span>
            <span className="hover:text-slate-400">Privacy Policy</span>
            <span>•</span>
            <span className="hover:text-slate-400">The Frugal Architect</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
