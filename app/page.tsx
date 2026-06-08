import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 text-white">
      {/* Nav */}
      <nav className="flex items-center justify-between px-8 py-5 border-b border-slate-700">
        <span className="text-xl font-bold tracking-tight text-emerald-400">CertiTrack</span>
        <span className="text-sm text-slate-400">Food Safety Compliance Platform</span>
      </nav>

      {/* Hero */}
      <div className="flex flex-col items-center justify-center text-center px-6 py-32">
        <div className="inline-block bg-emerald-500/10 text-emerald-400 text-sm font-medium px-4 py-1.5 rounded-full mb-6 border border-emerald-500/20">
          Beta — Australian food manufacturers
        </div>
        <h1 className="text-5xl font-extrabold tracking-tight max-w-3xl leading-tight mb-6">
          Know exactly what stands between you and your next certification
        </h1>
        <p className="text-lg text-slate-400 max-w-xl mb-10">
          Select the food safety standards you currently hold, choose your target, and get a
          prioritised gap report in seconds — powered by the CertiTrack Canonical Control Framework.
        </p>
        <Link
          href="/gap-analysis"
          className="bg-emerald-500 hover:bg-emerald-400 text-white font-semibold px-8 py-4 rounded-xl text-lg transition-colors shadow-lg shadow-emerald-500/20"
        >
          Start Gap Analysis →
        </Link>
        <p className="mt-4 text-sm text-slate-500">Free to use · No account required</p>
      </div>

      {/* Feature pills */}
      <div className="flex flex-wrap justify-center gap-4 px-8 pb-24">
        {[
          "40+ food safety standards",
          "158 canonical controls",
          "GFSI, ISO, AU Regulatory & Retailer schemes",
          "Export to PDF & CSV",
        ].map((f) => (
          <div key={f} className="bg-slate-800 border border-slate-700 px-4 py-2 rounded-lg text-sm text-slate-300">
            ✓ {f}
          </div>
        ))}
      </div>
    </main>
  );
}
