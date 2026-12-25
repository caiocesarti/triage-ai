"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useState, useEffect } from "react";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  
  const isInbox = pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  const isExactInbox = pathname === "/dashboard";
  const isFaq = pathname === "/dashboard/faq";
  const isIntegrations = pathname === "/dashboard/integrations";

  const router = useRouter();
  const [user, setUser] = useState<{ email: string; name: string }>({
    email: "operator@example.com",
    name: "Operator",
  });

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.authenticated && data.user) {
          setUser(data.user);
        }
      })
      .catch(() => {});
  }, []);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {}
    router.push("/login");
  };

  return (
    <div className="min-h-screen bg-slate-950 flex text-slate-200 font-sans selection:bg-emerald-500/30">
      
      {/* Sidebar */}
      <aside className="w-64 border-r border-white/5 bg-slate-950/95 backdrop-blur-xl flex flex-col fixed h-full z-20">
        <div className="p-6">
          <Link href="/dashboard" className="flex items-center group">
            <img src="/logo.webp" alt="TriageAI Logo" className="h-12 w-auto max-w-[180px] rounded-xl object-contain drop-shadow-lg group-hover:scale-105 transition-transform" />
          </Link>
        </div>

        <nav className="flex-1 px-4 py-4 space-y-2">
          <div className="text-[11px] font-bold text-emerald-500/60 uppercase tracking-widest mb-4 px-2">Main Menu</div>
          
          <Link 
            href="/dashboard" 
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all border font-semibold text-sm ${
              isExactInbox 
                ? "bg-emerald-500/15 text-emerald-300 border-white/10 shadow-md shadow-black/40" 
                : "text-slate-400 border-transparent hover:bg-emerald-500/5 hover:text-white"
            }`}
          >
            <svg className={`w-5 h-5 ${isExactInbox ? "text-emerald-400" : "text-slate-400"}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            <span>Inbox</span>
            <span className="ml-auto bg-emerald-500/20 text-emerald-400 text-xs px-2 py-0.5 rounded-full border border-white/10 font-bold">New</span>
          </Link>
          
          <Link 
            href="/dashboard/faq" 
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all border font-semibold text-sm ${
              isFaq 
                ? "bg-emerald-500/15 text-emerald-300 border-white/10 shadow-md shadow-black/40" 
                : "text-slate-400 border-transparent hover:bg-emerald-500/5 hover:text-white"
            }`}
          >
            <svg className={`w-5 h-5 ${isFaq ? "text-emerald-400" : "text-slate-400"}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
            <span>Knowledge Base</span>
          </Link>

          <Link 
            href="/dashboard/integrations" 
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all border font-semibold text-sm ${
              isIntegrations 
                ? "bg-emerald-500/15 text-emerald-300 border-white/10 shadow-md shadow-black/40" 
                : "text-slate-400 border-transparent hover:bg-emerald-500/5 hover:text-white"
            }`}
          >
            <svg className={`w-5 h-5 ${isIntegrations ? "text-emerald-400" : "text-slate-400"}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
            </svg>
            <span>Integrations</span>
          </Link>
        </nav>

        <div className="p-4 mt-auto">
          <div className="bg-slate-900/70 rounded-2xl p-3 flex items-center justify-between border border-white/10 gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-slate-950 font-bold text-xs shrink-0 shadow-md">
                {user.email.substring(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">{user.name}</p>
                <p className="text-[10px] text-emerald-400/80 truncate font-mono">{user.email}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Logout"
              className="p-1.5 rounded-lg hover:bg-red-500/15 text-slate-400 hover:text-red-400 transition-colors shrink-0"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Layout Area */}
      <div className="flex-1 ml-64 flex flex-col min-h-screen relative">
        {/* Topbar */}
        <header className="h-16 border-b border-white/5 bg-slate-950/85 backdrop-blur-xl flex items-center justify-between px-8 sticky top-0 z-10">
          <div className="flex items-center gap-2 text-sm text-slate-400 font-medium">
            <span>Environment</span>
            <span className="mx-2 text-emerald-500/30">/</span>
            <span className="text-white font-semibold">
              {isFaq ? "Knowledge Base" : isIntegrations ? "Integrations" : "Inbox"}
            </span>
          </div>
          
          <div className="flex items-center gap-4">
             <button className="relative p-2 text-slate-400 hover:text-white transition-colors">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                <span className="absolute top-1 right-1 w-2 h-2 bg-emerald-400 rounded-full animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.8)]"></span>
             </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-8 relative overflow-hidden">
          {/* Ambient Glows estilo Landing Page */}
          <div className="absolute top-[5%] right-[5%] w-[500px] h-[500px] bg-slate-500/5 rounded-full blur-[160px] pointer-events-none" />
          <div className="absolute bottom-[10%] left-[10%] w-[500px] h-[500px] bg-teal-500/8 rounded-full blur-[180px] pointer-events-none" />
          <div className="relative z-10">
            {children}
          </div>
        </main>

        {/* Dashboard Footer */}
        <footer className="border-t border-white/5 bg-slate-950/85 backdrop-blur-md px-8 py-3.5 flex items-center justify-between text-xs text-slate-400 mt-auto z-10 flex-wrap gap-3 select-none">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-emerald-400 font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Operational Systems
            </span>
            <span className="text-emerald-500/20 hidden sm:inline">|</span>
            <span className="text-slate-400 hidden sm:inline">
              AWS <strong className="text-slate-200">sa-east-1</strong> · Bedrock <strong className="text-slate-200">us-east-1</strong> (Nova Lite)
            </span>
          </div>

          <div className="flex items-center gap-4 text-[11px] text-slate-500">
            <span>© 2026 TriageAI</span>
            <span className="text-emerald-500/30">•</span>
            <span className="bg-emerald-500/10 text-emerald-400 px-2.5 py-0.5 rounded-full border border-white/10 font-semibold">
              AWS Serverless Architecture Lab
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
