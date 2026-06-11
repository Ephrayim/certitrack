import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 text-white">

      {/* Nav */}
      <nav className="flex items-center justify-between px-8 py-5 border-b border-slate-700">
        <span className="text-xl font-bold tracking-tight text-emerald-400">CertifyGap</span>
        <Link
          href="/gap-analysis"
          className="bg-emerald-500 hover:bg-emerald-400 text-white font-semibold px-5 py-2.5 rounded-xl text-sm transition-colors shadow-lg shadow-emerald-500/20"
        >
          Start Free Analysis →
        </Link>
      </nav>

      {/* Hero */}
      <section className="flex flex-col items-center justify-center text-center px-6 py-28">
        <div className="inline-block bg-emerald-500/10 text-emerald-400 text-sm font-medium px-4 py-1.5 rounded-full mb-6 border border-emerald-500/20">
          Beta · Free for Australian food businesses
        </div>
        <h1 className="text-5xl font-extrabold tracking-tight max-w-3xl leading-tight mb-6">
          Upgrade your food safety certification — without the guesswork
        </h1>
        <p className="text-lg text-slate-400 max-w-2xl mb-10">
          CertifyGap maps your current certifications against your target standard and shows you — clause by clause — exactly what needs to close, what needs strengthening, and what you already have covered.
        </p>
        <Link
          href="/gap-analysis"
          className="bg-emerald-500 hover:bg-emerald-400 text-white font-semibold px-8 py-4 rounded-xl text-lg transition-colors shadow-lg shadow-emerald-500/20"
        >
          Run My Gap Analysis →
        </Link>
        <p className="mt-4 text-sm text-slate-500">
          No account needed · Results in under 30 seconds · Covers 40+ standards
        </p>
      </section>

      {/* How It Works */}
      <section className="px-8 pb-24 max-w-5xl mx-auto">
        <h2 className="text-2xl font-bold text-center mb-12">
          From certifications held to audit-ready in three steps
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {[
            {
              step: "1",
              title: "Select what you hold",
              body: "Pick the food safety standards your site is currently certified or compliant against. Mix and match.",
            },
            {
              step: "2",
              title: "Choose your target",
              body: "Select the standard you're pursuing — SQF, BRCGS, FSSC 22000, a retailer scheme, or an AU regulatory requirement.",
            },
            {
              step: "3",
              title: "Get your gap report",
              body: "Instantly see every requirement ranked by severity: must-close gaps, areas to strengthen, and requirements already satisfied.",
            },
          ].map(({ step, title, body }) => (
            <div key={step} className="bg-slate-800/60 border border-slate-700 rounded-2xl p-6">
              <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-400 font-bold flex items-center justify-center text-lg mb-4">
                {step}
              </div>
              <h3 className="font-semibold text-white mb-2">{title}</h3>
              <p className="text-slate-400 text-sm leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Who It's For */}
      <section className="px-8 pb-24 max-w-5xl mx-auto">
        <h2 className="text-2xl font-bold text-center mb-12">
          Built for the people who run food safety
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {[
            {
              icon: "🏭",
              title: "Food Safety Managers",
              body: "Stop manually cross-referencing standard documents. Get a prioritised action list you can hand straight to your team.",
            },
            {
              icon: "📋",
              title: "Auditors & Consultants",
              body: "Scope a client's upgrade path in minutes, not hours. Export gap reports to PDF or CSV for your engagement deliverables.",
            },
            {
              icon: "📊",
              title: "Operations & Compliance Teams",
              body: "Preparing for a retailer audit or expanding into a new market? Know your compliance position before you commit.",
            },
          ].map(({ icon, title, body }) => (
            <div key={title} className="bg-slate-800/60 border border-slate-700 rounded-2xl p-6">
              <div className="text-3xl mb-4">{icon}</div>
              <h3 className="font-semibold text-white mb-2">{title}</h3>
              <p className="text-slate-400 text-sm leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Supported Standards */}
      <section className="px-8 pb-24 max-w-5xl mx-auto">
        <h2 className="text-2xl font-bold text-center mb-3">
          Covers the standards that matter in Australian food manufacturing
        </h2>
        <p className="text-center text-slate-400 text-sm mb-12">
          Don&apos;t see your standard? More being added regularly.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[
            {
              family: "GFSI Schemes",
              standards: ["SQF Edition 9", "BRCGS Food Safety Issue 9", "FSSC 22000 v6", "ISO 22000:2018"],
            },
            {
              family: "ISO Standards",
              standards: ["ISO 22000:2018", "ISO 9001:2015"],
            },
            {
              family: "Retailer Schemes",
              standards: ["Woolworths WSE 2024", "Coles CFMSR v3", "McDonald's SQMS"],
            },
            {
              family: "AU Regulatory & Industry",
              standards: ["FSANZ 3.2.1", "FSANZ 3.2.2", "AIB Consolidated", "Codex Alimentarius 2020"],
            },
          ].map(({ family, standards }) => (
            <div key={family} className="bg-slate-800/60 border border-slate-700 rounded-2xl p-6">
              <h3 className="text-emerald-400 font-semibold text-sm uppercase tracking-wide mb-3">{family}</h3>
              <ul className="space-y-1.5">
                {standards.map((s) => (
                  <li key={s} className="text-slate-300 text-sm flex items-center gap-2">
                    <span className="text-emerald-500">✓</span> {s}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="px-8 pb-24 max-w-5xl mx-auto">
        <h2 className="text-2xl font-bold text-center mb-12">
          Everything you need to plan your certification upgrade
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[
            {
              icon: "🔍",
              title: "Clause-by-clause mapping",
              body: "Every gap is tied to a specific clause in your target standard — no vague summaries.",
            },
            {
              icon: "⚠️",
              title: "Severity ranking",
              body: "Requirements are ranked so you tackle the highest-risk gaps first.",
            },
            {
              icon: "📄",
              title: "Export to PDF & CSV",
              body: "Share reports with auditors, leadership, or your certification body.",
            },
            {
              icon: "🆓",
              title: "Free & no login required",
              body: "Run as many analyses as you need, instantly, with no account.",
            },
          ].map(({ icon, title, body }) => (
            <div key={title} className="bg-slate-800/60 border border-slate-700 rounded-2xl p-6 flex gap-4">
              <div className="text-2xl mt-0.5">{icon}</div>
              <div>
                <h3 className="font-semibold text-white mb-1">{title}</h3>
                <p className="text-slate-400 text-sm leading-relaxed">{body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA Banner */}
      <section className="mx-8 mb-24 rounded-2xl bg-emerald-600/20 border border-emerald-500/30 px-8 py-16 text-center max-w-5xl md:mx-auto">
        <h2 className="text-3xl font-bold mb-3">Ready to see your gaps?</h2>
        <p className="text-slate-400 mb-8">
          It takes less than 60 seconds to get a prioritised gap report for your site.
        </p>
        <Link
          href="/gap-analysis"
          className="bg-emerald-500 hover:bg-emerald-400 text-white font-semibold px-8 py-4 rounded-xl text-lg transition-colors shadow-lg shadow-emerald-500/20"
        >
          Start Your Free Gap Analysis →
        </Link>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-700 px-8 py-8 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-slate-500">
        <span className="font-semibold text-slate-400">CertifyGap · Food Safety Compliance Platform</span>
        <span>Beta product · Standards data updated regularly</span>
      </footer>

    </main>
  );
}
