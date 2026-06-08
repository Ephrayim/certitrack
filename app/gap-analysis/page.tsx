"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Version {
  id: string;
  standard_id: string;
  version_label: string;
  short_name: string;
  full_name: string;
  family: string;
  jurisdiction: string[];
  gfsi_benchmarked: boolean;
  is_proprietary: boolean;
  source_status: string;
  has_mappings: boolean;
  group: string | null;
}

interface GapRow {
  canonical_id: string;
  title: string;
  description: string;
  domain: string;
  severity: number;
  target_match: string;
  target_clause: string;
  held_match: string;
  held_clause: string;
  caveat: boolean;
}

interface GapResult {
  held: string[];
  target: string;
  summary: {
    must_close: number;
    strengthen: number;
    stricter: number;
    already_satisfied: number;
    total_required: number;
    caveat_count: number;
  };
  must_close: GapRow[];
  strengthen: GapRow[];
  stricter: GapRow[];
  already_satisfied: GapRow[];
}

// ─── Family labels ─────────────────────────────────────────────────────────────

const FAMILY_LABELS: Record<string, string> = {
  "gfsi-scheme": "GFSI Schemes",
  iso: "ISO Standards",
  "retailer": "Retailer Schemes",
  "regulatory-national": "AU National Regulatory",
  "regulatory-state": "AU State Regulatory",
  "industry-scheme": "Industry Schemes",
  benchmark: "Benchmarks",
  qsr: "Quick Service Restaurants",
  foundational: "Foundational",
};

// ─── Severity badge ────────────────────────────────────────────────────────────

function SeverityBadge({ sev }: { sev: number }) {
  const colors =
    sev >= 5
      ? "bg-red-500/20 text-red-400 border-red-500/30"
      : sev >= 4
      ? "bg-orange-500/20 text-orange-400 border-orange-500/30"
      : sev >= 3
      ? "bg-yellow-500/20 text-yellow-400 border-yellow-500/30"
      : "bg-slate-500/20 text-slate-400 border-slate-500/30";
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded border ${colors}`}>
      Sev {sev}
    </span>
  );
}

// ─── Gap table ─────────────────────────────────────────────────────────────────

function GapTable({ rows, showHeld }: { rows: GapRow[]; showHeld: boolean }) {
  if (rows.length === 0) return <p className="text-slate-500 text-sm py-4">None</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
        <thead>
          <tr className="border-b border-slate-700 text-slate-400 text-xs uppercase">
            <th className="py-2 pr-4">Domain</th>
            <th className="py-2 pr-4">Control</th>
            <th className="py-2 pr-4">Severity</th>
            {showHeld && <th className="py-2 pr-4">Your coverage</th>}
            <th className="py-2">Target requires</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.canonical_id} className="border-b border-slate-800 hover:bg-slate-800/40">
              <td className="py-3 pr-4 font-mono text-xs text-emerald-400 whitespace-nowrap">
                {r.domain}
              </td>
              <td className="py-3 pr-4">
                <div className="font-medium text-white flex items-center gap-2">
                  {r.caveat && <span title="Low confidence / placeholder mapping">⚠</span>}
                  {r.title}
                </div>
                <div className="text-slate-400 text-xs mt-0.5 line-clamp-2">{r.description}</div>
                <div className="text-slate-500 text-xs mt-0.5 font-mono">{r.canonical_id}</div>
              </td>
              <td className="py-3 pr-4">
                <SeverityBadge sev={r.severity} />
              </td>
              {showHeld && (
                <td className="py-3 pr-4 text-slate-400 text-xs">
                  {r.held_match === "none" ? (
                    <span className="text-red-400">Not covered</span>
                  ) : (
                    <>
                      <span className="capitalize">{r.held_match}</span>
                      {r.held_clause && r.held_clause !== "not covered" && (
                        <span className="text-slate-500"> ({r.held_clause})</span>
                      )}
                    </>
                  )}
                </td>
              )}
              <td className="py-3 text-slate-400 text-xs capitalize">
                {r.target_match}
                {r.target_clause && (
                  <span className="text-slate-500"> ({r.target_clause})</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Collapsible section ───────────────────────────────────────────────────────

function Section({
  title,
  count,
  color,
  children,
  defaultOpen = false,
}: {
  title: string;
  count: number;
  color: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-slate-700 rounded-xl overflow-hidden mb-4">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-5 py-4 bg-slate-800/60 hover:bg-slate-800 transition-colors"
      >
        <div className="flex items-center gap-3">
          <span className={`text-sm font-semibold ${color}`}>{title}</span>
          <span className="bg-slate-700 text-slate-300 text-xs font-medium px-2 py-0.5 rounded-full">
            {count}
          </span>
        </div>
        <span className="text-slate-400 text-xs">{open ? "▲ collapse" : "▼ expand"}</span>
      </button>
      {open && <div className="px-5 py-4">{children}</div>}
    </div>
  );
}

// ─── CSV export ────────────────────────────────────────────────────────────────

function exportCSV(result: GapResult, versions: Version[]) {
  const vMap = Object.fromEntries(versions.map((v) => [v.id, v]));
  const heldLabels = result.held.map((h) => vMap[h]?.short_name ?? h).join(", ");
  const targetLabel = vMap[result.target]?.short_name ?? result.target;

  const rows = [
    ["Category", "Domain", "Canonical ID", "Control Title", "Severity", "Your Coverage", "Target Requires", "Caveat"],
    ...result.must_close.map((r) => ["MUST CLOSE", r.domain, r.canonical_id, r.title, r.severity, r.held_match, r.target_match, r.caveat ? "Yes" : ""]),
    ...result.strengthen.map((r) => ["STRENGTHEN", r.domain, r.canonical_id, r.title, r.severity, r.held_match, r.target_match, r.caveat ? "Yes" : ""]),
    ...result.stricter.map((r) => ["STRICTER", r.domain, r.canonical_id, r.title, r.severity, r.held_match, r.target_match, r.caveat ? "Yes" : ""]),
    ...result.already_satisfied.map((r) => ["SATISFIED", r.domain, r.canonical_id, r.title, r.severity, r.held_match, r.target_match, r.caveat ? "Yes" : ""]),
  ];

  const csv = [
    `# CertiTrack Gap Analysis`,
    `# Held: ${heldLabels}`,
    `# Target: ${targetLabel}`,
    `# Generated: ${new Date().toLocaleDateString("en-AU")}`,
    "",
    rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n"),
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `CertiTrack-gap-${result.target}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Main component ────────────────────────────────────────────────────────────

export default function GapAnalysisPage() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [versions, setVersions] = useState<Version[]>([]);
  const [loading, setLoading] = useState(true);
  const [familyFilter, setFamilyFilter] = useState<string>("all");
  const [held, setHeld] = useState<string[]>([]);
  const [target, setTarget] = useState<string>("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<GapResult | null>(null);
  const [error, setError] = useState<string>("");

  // Load versions on mount
  useEffect(() => {
    fetch("/api/versions")
      .then((r) => r.json())
      .then((data) => {
        setVersions(data);
        setLoading(false);
      })
      .catch(() => {
        setError("Failed to load standards list.");
        setLoading(false);
      });
  }, []);

  // Families for filter tabs
  const families = Array.from(new Set(versions.map((v) => v.family))).sort();

  const filteredVersions = versions.filter(
    (v) => familyFilter === "all" || v.family === familyFilter
  );

  // Only show versions with mappings for held selection
  const mappedVersions = filteredVersions.filter((v) => v.has_mappings);

  // FSANZ group helpers
  const fsanzIds = versions.filter((v) => v.group === "fsanz-group" && v.has_mappings).map((v) => v.id);
  const fsanzSelected = fsanzIds.every((id) => held.includes(id));
  const fsanzPartial = !fsanzSelected && fsanzIds.some((id) => held.includes(id));

  function toggleFsanzGroup() {
    if (fsanzSelected) {
      setHeld((prev) => prev.filter((h) => !fsanzIds.includes(h)));
    } else {
      setHeld((prev) => Array.from(new Set([...prev, ...fsanzIds])));
    }
  }

  function toggleHeld(id: string) {
    setHeld((prev) => (prev.includes(id) ? prev.filter((h) => h !== id) : [...prev, id]));
  }

  async function runAnalysis() {
    setRunning(true);
    setError("");
    try {
      const res = await fetch("/api/gap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ held, target }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Analysis failed");
      setResult(data);
      setStep(3);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setRunning(false);
    }
  }

  const vMap = Object.fromEntries(versions.map((v) => [v.id, v]));

  // ─── Step 1: Choose held standards ──────────────────────────────────────────

  if (step === 1) {
    return (
      <div className="min-h-screen bg-slate-900 text-white">
        <nav className="flex items-center justify-between px-8 py-5 border-b border-slate-700">
          <Link href="/" className="text-xl font-bold tracking-tight text-emerald-400">CertiTrack</Link>
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <span className="text-white font-medium">1. Current standards</span>
            <span>→</span><span>2. Target</span>
            <span>→</span><span>3. Gap Report</span>
          </div>
        </nav>

        <div className="max-w-5xl mx-auto px-6 py-10">
          <h2 className="text-2xl font-bold mb-2">Which standards do you currently hold?</h2>
          <p className="text-slate-400 mb-6">Select all certifications your site currently has. You can select multiple.</p>

          {/* Family filter */}
          <div className="flex flex-wrap gap-2 mb-6">
            <button
              onClick={() => setFamilyFilter("all")}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${familyFilter === "all" ? "bg-emerald-500 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}
            >
              All
            </button>
            {families.map((f) => (
              <button
                key={f}
                onClick={() => setFamilyFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${familyFilter === f ? "bg-emerald-500 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}
              >
                {FAMILY_LABELS[f] ?? f}
              </button>
            ))}
          </div>

          {loading ? (
            <p className="text-slate-400">Loading standards…</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-8">
              {/* FSANZ group card — only show when "all" or "regulatory-national" filter active */}
              {(familyFilter === "all" || familyFilter === "regulatory-national") && (
                <div className={`rounded-xl border transition-all ${
                  fsanzSelected
                    ? "border-emerald-500 bg-emerald-500/10"
                    : fsanzPartial
                    ? "border-emerald-500/50 bg-emerald-500/5"
                    : "border-slate-700 bg-slate-800/40"
                }`}>
                  {/* Group header — click to select/deselect all */}
                  <button
                    onClick={toggleFsanzGroup}
                    className="w-full text-left p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-white">FSANZ Food Standards Code</div>
                        <div className="text-xs text-slate-400 mt-0.5">AU National Regulatory</div>
                        <div className="text-xs text-slate-500 mt-1">{fsanzIds.length} standards · click to select all</div>
                        {fsanzPartial && (
                          <div className="text-xs text-emerald-400 mt-1">{fsanzIds.filter(id => held.includes(id)).length} of {fsanzIds.length} selected</div>
                        )}
                      </div>
                      <div className={`w-5 h-5 rounded border flex-shrink-0 flex items-center justify-center mt-0.5 ${
                        fsanzSelected ? "bg-emerald-500 border-emerald-500" :
                        fsanzPartial ? "bg-emerald-500/30 border-emerald-500/50" :
                        "border-slate-500"
                      }`}>
                        {fsanzSelected && <span className="text-white text-xs font-bold">✓</span>}
                        {fsanzPartial && <span className="text-white text-xs font-bold">–</span>}
                      </div>
                    </div>
                  </button>
                  {/* Individual FSANZ standards — always visible */}
                  <div className="border-t border-slate-700/50 px-4 pb-3 pt-2 flex flex-col gap-1.5">
                    {versions.filter((v) => v.group === "fsanz-group" && v.has_mappings).map((v) => {
                      const sel = held.includes(v.id);
                      return (
                        <button
                          key={v.id}
                          onClick={() => toggleHeld(v.id)}
                          className={`text-left text-xs flex items-center justify-between px-2 py-1.5 rounded-lg transition-colors ${
                            sel ? "bg-emerald-500/20 text-emerald-300" : "text-slate-400 hover:bg-slate-700/50"
                          }`}
                        >
                          <span>{v.short_name} — <span className="text-slate-500">{v.full_name.replace("FSANZ Standard ", "")}</span></span>
                          <span className={`ml-2 w-3.5 h-3.5 rounded border flex items-center justify-center flex-shrink-0 ${sel ? "bg-emerald-500 border-emerald-500" : "border-slate-500"}`}>
                            {sel && <span className="text-white" style={{fontSize:"8px", fontWeight:"bold"}}>✓</span>}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              {/* All non-FSANZ standards */}
              {mappedVersions.filter((v) => !v.group).map((v) => {
                const selected = held.includes(v.id);
                return (
                  <button
                    key={v.id}
                    onClick={() => toggleHeld(v.id)}
                    className={`text-left p-4 rounded-xl border transition-all ${
                      selected
                        ? "border-emerald-500 bg-emerald-500/10"
                        : "border-slate-700 bg-slate-800/40 hover:border-slate-500"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-white">{v.short_name}</div>
                        <div className="text-xs text-slate-400 mt-0.5">{v.version_label}</div>
                        {v.gfsi_benchmarked && (
                          <div className="text-xs text-emerald-400 mt-1">✓ GFSI Benchmarked</div>
                        )}
                        {v.is_proprietary && (
                          <div className="text-xs text-yellow-400 mt-1">⚠ Placeholder data</div>
                        )}
                      </div>
                      <div className={`w-5 h-5 rounded border flex-shrink-0 flex items-center justify-center mt-0.5 ${selected ? "bg-emerald-500 border-emerald-500" : "border-slate-500"}`}>
                        {selected && <span className="text-white text-xs font-bold">✓</span>}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between">
            <p className="text-slate-400 text-sm">
              {held.length === 0 ? "No standards selected yet" : (() => {
                const fsanzCount = held.filter(id => fsanzIds.includes(id)).length;
                const nonFsanzCount = held.length - fsanzCount;
                const parts = [];
                if (nonFsanzCount > 0) parts.push(`${nonFsanzCount} standard${nonFsanzCount > 1 ? "s" : ""}`);
                if (fsanzCount > 0) parts.push(`FSANZ (${fsanzCount}/${fsanzIds.length})`);
                return parts.join(" + ") + " selected";
              })()}
            </p>
            <button
              onClick={() => setStep(2)}
              disabled={held.length === 0}
              className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold px-6 py-3 rounded-xl transition-colors"
            >
              Next: Choose target →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ─── Step 2: Choose target standard ─────────────────────────────────────────

  if (step === 2) {
    const targetOptions = versions.filter((v) => v.has_mappings && !held.includes(v.id));
    const filteredTargets = targetOptions.filter(
      (v) => familyFilter === "all" || v.family === familyFilter
    );

    return (
      <div className="min-h-screen bg-slate-900 text-white">
        <nav className="flex items-center justify-between px-8 py-5 border-b border-slate-700">
          <Link href="/" className="text-xl font-bold tracking-tight text-emerald-400">CertiTrack</Link>
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <button onClick={() => setStep(1)} className="text-emerald-400 hover:underline">1. Current standards</button>
            <span>→</span><span className="text-white font-medium">2. Target</span>
            <span>→</span><span>3. Gap Report</span>
          </div>
        </nav>

        <div className="max-w-5xl mx-auto px-6 py-10">
          <h2 className="text-2xl font-bold mb-2">What standard do you want to achieve?</h2>
          <p className="text-slate-400 mb-2">
            Currently held: <span className="text-emerald-400">{held.map((h) => vMap[h]?.short_name ?? h).join(", ")}</span>
          </p>
          <p className="text-slate-400 mb-6">Select the certification you&apos;re working towards.</p>

          {/* Family filter */}
          <div className="flex flex-wrap gap-2 mb-6">
            <button onClick={() => setFamilyFilter("all")} className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${familyFilter === "all" ? "bg-emerald-500 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}>All</button>
            {families.map((f) => (
              <button key={f} onClick={() => setFamilyFilter(f)} className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${familyFilter === f ? "bg-emerald-500 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}>
                {FAMILY_LABELS[f] ?? f}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-8">
            {filteredTargets.map((v) => {
              const selected = target === v.id;
              return (
                <button
                  key={v.id}
                  onClick={() => setTarget(v.id)}
                  className={`text-left p-4 rounded-xl border transition-all ${
                    selected
                      ? "border-emerald-500 bg-emerald-500/10"
                      : "border-slate-700 bg-slate-800/40 hover:border-slate-500"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-white">{v.short_name}</div>
                      <div className="text-xs text-slate-400 mt-0.5">{v.version_label}</div>
                      <div className="text-xs text-slate-500 mt-0.5 line-clamp-2">{v.full_name}</div>
                      {v.gfsi_benchmarked && <div className="text-xs text-emerald-400 mt-1">✓ GFSI Benchmarked</div>}
                      {v.is_proprietary && <div className="text-xs text-yellow-400 mt-1">⚠ Placeholder data</div>}
                    </div>
                    <div className={`w-5 h-5 rounded-full border flex-shrink-0 flex items-center justify-center mt-0.5 ${selected ? "bg-emerald-500 border-emerald-500" : "border-slate-500"}`}>
                      {selected && <span className="text-white text-xs font-bold">●</span>}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

          <div className="flex items-center justify-between">
            <button onClick={() => setStep(1)} className="text-slate-400 hover:text-white text-sm transition-colors">← Back</button>
            <button
              onClick={runAnalysis}
              disabled={!target || running}
              className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold px-6 py-3 rounded-xl transition-colors flex items-center gap-2"
            >
              {running ? "Analysing…" : "Run Gap Analysis →"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ─── Step 3: Gap Report ──────────────────────────────────────────────────────

  if (step === 3 && result) {
    const heldLabels = result.held.map((h) => vMap[h]?.short_name ?? h).join(", ");
    const targetLabel = vMap[result.target]?.short_name ?? result.target;

    return (
      <div className="min-h-screen bg-slate-900 text-white">
        <nav className="flex items-center justify-between px-8 py-5 border-b border-slate-700">
          <Link href="/" className="text-xl font-bold tracking-tight text-emerald-400">CertiTrack</Link>
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <button onClick={() => setStep(1)} className="text-emerald-400 hover:underline">1. Current standards</button>
            <span>→</span>
            <button onClick={() => setStep(2)} className="text-emerald-400 hover:underline">2. Target</button>
            <span>→</span><span className="text-white font-medium">3. Gap Report</span>
          </div>
        </nav>

        <div className="max-w-5xl mx-auto px-6 py-10">
          {/* Header */}
          <div className="mb-8">
            <h2 className="text-2xl font-bold mb-1">Gap Report</h2>
            <p className="text-slate-400">
              <span className="text-white">{heldLabels}</span>
              <span className="mx-2">→</span>
              <span className="text-emerald-400 font-semibold">{targetLabel}</span>
            </p>
          </div>

          {/* Summary bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
            {[
              { label: "Must Close", count: result.summary.must_close, color: "text-red-400", bg: "bg-red-500/10 border-red-500/20" },
              { label: "Strengthen", count: result.summary.strengthen, color: "text-orange-400", bg: "bg-orange-500/10 border-orange-500/20" },
              { label: "Stricter", count: result.summary.stricter, color: "text-yellow-400", bg: "bg-yellow-500/10 border-yellow-500/20" },
              { label: "Already Satisfied", count: result.summary.already_satisfied, color: "text-emerald-400", bg: "bg-emerald-500/10 border-emerald-500/20" },
            ].map((s) => (
              <div key={s.label} className={`rounded-xl border p-4 text-center ${s.bg}`}>
                <div className={`text-3xl font-bold ${s.color}`}>{s.count}</div>
                <div className="text-xs text-slate-400 mt-1">{s.label}</div>
              </div>
            ))}
          </div>

          {/* Caveat banner */}
          {result.summary.caveat_count > 0 && (
            <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl px-5 py-3 mb-6 text-sm text-yellow-300">
              ⚠ {result.summary.caveat_count} row{result.summary.caveat_count > 1 ? "s" : ""} marked ⚠ rely on low-confidence or placeholder mappings (e.g. proprietary standards not yet fully loaded). Treat these as provisional.
            </div>
          )}

          {/* Export buttons */}
          <div className="flex gap-3 mb-8">
            <button
              onClick={() => exportCSV(result, versions)}
              className="bg-slate-700 hover:bg-slate-600 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors flex items-center gap-2"
            >
              ↓ Download CSV
            </button>
          </div>

          {/* Sections */}
          <Section title="MUST CLOSE — target requires, you don't cover" count={result.summary.must_close} color="text-red-400" defaultOpen>
            <GapTable rows={result.must_close} showHeld />
          </Section>
          <Section title="STRENGTHEN — you have weak coverage, target needs full" count={result.summary.strengthen} color="text-orange-400">
            <GapTable rows={result.strengthen} showHeld />
          </Section>
          <Section title="STRICTER UNDER TARGET — both cover, but target sets a higher bar" count={result.summary.stricter} color="text-yellow-400">
            <GapTable rows={result.stricter} showHeld />
          </Section>
          <Section title="ALREADY SATISFIED" count={result.summary.already_satisfied} color="text-emerald-400">
            <GapTable rows={result.already_satisfied} showHeld={false} />
          </Section>

          <div className="mt-8">
            <button
              onClick={() => { setStep(1); setHeld([]); setTarget(""); setResult(null); }}
              className="text-slate-400 hover:text-white text-sm transition-colors"
            >
              ← Start a new analysis
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
