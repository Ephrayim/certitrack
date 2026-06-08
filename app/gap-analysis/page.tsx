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
  displayOrder: number;
}

type GapCategory = "must_close" | "strengthen" | "stricter" | "already_satisfied";

interface GapRow {
  canonical_id: string;
  title: string;
  description: string;
  domain: string;
  section_title: string;
  gap_category: GapCategory;
  severity: number;
  target_match: string;
  target_clause: string;
  held_match: string;
  held_clause: string;
  held_version_id: string;
  held_short_name: string;
  held_rationale: string;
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


// ─── Natural sort for clause numbers (e.g. "2.1.1" < "10.3") ─────────────────

function clauseSortKey(clause: string): number[] {
  if (!clause || clause === "not covered" || clause === "explicit gap") return [9999];
  // "(ISO/TS 22002-1 §10)" → treat as [22002, 1, 10]
  const tsMatch = clause.match(/22002-1\s*§?(\d+)/);
  if (tsMatch) return [22002, 1, parseInt(tsMatch[1], 10)];
  // Strip any leading/trailing punctuation then split on . or -
  const clean = clause.replace(/[()§]/g, "");
  return clean.split(/[.\-]/).map((s) => {
    const n = parseInt(s, 10);
    return isNaN(n) ? 0 : n;
  });
}

function compareClause(a: string, b: string): number {
  const ka = clauseSortKey(a);
  const kb = clauseSortKey(b);
  for (let i = 0; i < Math.max(ka.length, kb.length); i++) {
    const diff = (ka[i] ?? 0) - (kb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return a.localeCompare(b);
}

const GAP_CATEGORY_ORDER: Record<GapCategory, number> = {
  must_close: 0, strengthen: 1, stricter: 2, already_satisfied: 3,
};

function sortRows(rows: GapRow[]): GapRow[] {
  return [...rows].sort((a, b) => {
    // 1. Gap type order
    const catDiff = GAP_CATEGORY_ORDER[a.gap_category] - GAP_CATEGORY_ORDER[b.gap_category];
    if (catDiff !== 0) return catDiff;
    // 2. Target clause number (natural) — follows the standard's own structure
    const clauseDiff = compareClause(a.target_clause, b.target_clause);
    if (clauseDiff !== 0) return clauseDiff;
    // 3. Section title as tiebreaker
    return a.section_title.localeCompare(b.section_title);
  });
}

// ─── Gap status helpers ────────────────────────────────────────────────────────

const GAP_STATUS: Record<GapCategory, { label: string; color: string; bg: string }> = {
  must_close:        { label: "Not covered",        color: "text-red-400",    bg: "bg-red-500/10 border-red-500/30" },
  strengthen:        { label: "Needs strengthening", color: "text-orange-400", bg: "bg-orange-500/10 border-orange-500/30" },
  stricter:          { label: "Stricter requirement", color: "text-yellow-400", bg: "bg-yellow-500/10 border-yellow-500/30" },
  already_satisfied: { label: "Satisfied",           color: "text-emerald-400", bg: "bg-emerald-500/10 border-emerald-500/30" },
};

const MATCH_QUALIFIER: Record<string, string> = {
  narrower: "narrower coverage",
  partial:  "partial coverage",
  broader:  "broader than required",
  related:  "related only",
  equivalent: "",
  gap: "",
  none: "",
};

// ─── Unified gap report table ──────────────────────────────────────────────────

function GapReportTable({ rows, targetShortName, showSatisfied }: {
  rows: GapRow[];
  targetShortName: string;
  showSatisfied: boolean;
}) {
  const visible = sortRows(
    showSatisfied ? rows : rows.filter((r) => r.gap_category !== "already_satisfied")
  );
  if (visible.length === 0) return <p className="text-slate-500 text-sm py-4">No rows to display.</p>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
        <thead>
          <tr className="border-b border-slate-700 text-slate-400 text-xs uppercase">
            <th className="py-2 pr-4 w-40">Target Section</th>
            <th className="py-2 pr-4">Requirement</th>
            <th className="py-2 w-40">Gap Assessment</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((r) => {
            const status = GAP_STATUS[r.gap_category];
            const qualifier = MATCH_QUALIFIER[r.held_match] ?? "";
            const hasHeldClause = r.held_short_name && r.held_clause &&
              r.held_clause !== "not covered" && r.held_clause !== "explicit gap";

            return (
              <tr key={r.canonical_id} className="border-b border-slate-800 hover:bg-slate-800/30 align-top">
                {/* Col 1: Target Section */}
                <td className="py-3 pr-4 text-xs text-emerald-400">
                  {targetShortName} — {r.section_title}
                </td>

                {/* Col 2: Requirement */}
                <td className="py-3 pr-4">
                  <div className="font-medium text-white flex items-center gap-1.5">
                    {r.caveat && <span className="text-yellow-400" title="Low-confidence mapping">⚠</span>}
                    {r.title}
                  </div>
                  {r.description && (
                    <div className="text-slate-400 text-xs mt-0.5 line-clamp-2">{r.description}</div>
                  )}
                  {/* Target clause ref */}
                  {r.target_clause && r.target_clause !== "not covered" && (
                    <div className="text-slate-500 text-xs mt-1 font-mono">
                      Target: {targetShortName} {r.target_clause}
                    </div>
                  )}
                  {/* Held clause ref + qualifier */}
                  {hasHeldClause ? (
                    <div className="text-slate-500 text-xs mt-0.5 font-mono">
                      Current: {r.held_short_name} {r.held_clause}
                      {qualifier && <span className="text-slate-600"> ({qualifier})</span>}
                    </div>
                  ) : r.gap_category !== "must_close" ? null : (
                    <div className="text-slate-600 text-xs mt-0.5 font-mono">Current: not covered</div>
                  )}
                </td>

                {/* Col 3: Gap Assessment */}
                <td className="py-3">
                  <span className={`inline-block text-xs font-medium px-2.5 py-1 rounded-lg border ${status.bg} ${status.color}`}>
                    {status.label}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ─── CSV export ────────────────────────────────────────────────────────────────

function collapseHeldLabels(ids: string[], vMap: Record<string, Version>): string {
  const hasFsanz = ids.some((id) => vMap[id]?.group === "fsanz");
  const nonFsanz = ids.filter((id) => vMap[id]?.group !== "fsanz");
  const parts = nonFsanz.map((id) => vMap[id]?.short_name ?? id);
  if (hasFsanz) parts.push("FSANZ Food Standards Code");
  return parts.join(", ");
}

function exportCSV(result: GapResult, versions: Version[]) {
  const vMap = Object.fromEntries(versions.map((v) => [v.id, v]));
  const heldLabels = collapseHeldLabels(result.held, vMap);
  const targetLabel = vMap[result.target]?.short_name ?? result.target;

  // Arrays arrive pre-sorted by clause number from the API; just concatenate in category order
  const allRows = [
    ...result.must_close,
    ...result.strengthen,
    ...result.stricter,
    ...result.already_satisfied,
  ];

  const GAP_LABEL: Record<GapCategory, string> = {
    must_close: "Not covered",
    strengthen: "Needs strengthening",
    stricter: "Stricter requirement",
    already_satisfied: "Satisfied",
  };

  const MATCH_QUALIFIER_CSV: Record<string, string> = {
    narrower:   "narrower coverage",
    partial:    "partial coverage",
    broader:    "broader than required",
    related:    "related only",
    equivalent: "equivalent",
    gap:        "",
    none:       "",
  };

  const header = [
    "Gap Assessment",
    "Target Standard",
    "Target Section",
    "Target Reference",
    "Target Requirement",
    "Target Requirement Detail",
    "Current Standard",
    "Current Reference",
    "Current Requirement Detail",
    "Coverage Match",
    "Low Confidence",
  ];

  const dataRows = allRows.map((r) => {
    const hasHeld = r.held_clause && r.held_clause !== "not covered" && r.held_clause !== "explicit gap";
    return [
      GAP_LABEL[r.gap_category],
      targetLabel,
      r.section_title,
      r.target_clause && r.target_clause !== "not covered" ? `${targetLabel} ${r.target_clause}` : "",
      r.title,
      r.description,
      r.held_short_name || "",
      hasHeld ? `${r.held_short_name} ${r.held_clause}` : "",
      hasHeld ? (r.held_rationale || "") : "",
      MATCH_QUALIFIER_CSV[r.held_match] ?? "",
      r.caveat ? "Yes" : "",
    ];
  });

  const csv = [
    `# CertiTrack Gap Analysis`,
    `# Held: ${heldLabels}`,
    `# Target: ${targetLabel}`,
    `# Generated: ${new Date().toLocaleDateString("en-AU")}`,
    "",
    [header, ...dataRows]
      .map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n"),
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `CertiTrack-gap-${result.target}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── PDF export ───────────────────────────────────────────────────────────────

async function exportPDF(result: GapResult, versions: Version[], showSatisfied: boolean) {
  const { default: jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");

  const vMap = Object.fromEntries(versions.map((v) => [v.id, v]));
  const heldLabels = collapseHeldLabels(result.held, vMap);
  const targetLabel = vMap[result.target]?.short_name ?? result.target;

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  const GAP_LABEL: Record<GapCategory, string> = {
    must_close:        "Not covered",
    strengthen:        "Needs strengthening",
    stricter:          "Stricter requirement",
    already_satisfied: "Satisfied",
  };

  // ── Cover / header ─────────────────────────────────────────────────────────
  const TEAL  = [16, 185, 129] as const;   // emerald-500
  const DARK  = [15,  23,  42] as const;   // slate-900
  const LIGHT = [248, 250, 252] as const;  // slate-50

  // Header bar
  doc.setFillColor(...TEAL);
  doc.rect(0, 0, 297, 22, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text("CertiTrack — Gap Analysis Report", 14, 14);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(new Date().toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" }), 283, 14, { align: "right" });

  // Meta block
  doc.setTextColor(...DARK);
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("Current standards:", 14, 32);
  doc.setFont("helvetica", "normal");
  doc.text(heldLabels, 60, 32);
  doc.setFont("helvetica", "bold");
  doc.text("Target standard:", 14, 39);
  doc.setFont("helvetica", "normal");
  doc.text(targetLabel, 60, 39);

  // Summary pills
  const pills: [string, number, readonly [number,number,number]][] = [
    ["Not covered",        result.summary.must_close,        [239, 68,  68 ]],
    ["Needs strengthening",result.summary.strengthen,        [249, 115, 22 ]],
    ["Stricter requirement",result.summary.stricter,         [234, 179, 8  ]],
    ["Satisfied",          result.summary.already_satisfied, [16,  185, 129]],
  ];
  let px = 14;
  for (const [label, count, color] of pills) {
    doc.setFillColor(...color);
    doc.roundedRect(px, 46, 62, 10, 2, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text(`${count}  ${label}`, px + 4, 52.5);
    px += 66;
  }

  // ── Table ──────────────────────────────────────────────────────────────────
  const allRows = [
    ...result.must_close,
    ...result.strengthen,
    ...result.stricter,
    ...(showSatisfied ? result.already_satisfied : []),
  ];

  const MATCH_QUALIFIER_PDF: Record<string, string> = {
    narrower: "narrower coverage",
    partial:  "partial coverage",
    broader:  "broader than required",
    related:  "related only",
    equivalent: "",
    gap: "", none: "",
  };

  const GAP_COLORS: Record<GapCategory, readonly [number,number,number]> = {
    must_close:        [239, 68,  68 ],
    strengthen:        [249, 115, 22 ],
    stricter:          [234, 179, 8  ],
    already_satisfied: [16,  185, 129],
  };

  const tableRows = allRows.map((r) => {
    const hasHeld = r.held_clause && r.held_clause !== "not covered" && r.held_clause !== "explicit gap";
    const qualifier = MATCH_QUALIFIER_PDF[r.held_match] ?? "";
    const currentRef = hasHeld
      ? `${r.held_short_name} ${r.held_clause}${qualifier ? ` (${qualifier})` : ""}`
      : "—";
    return [
      GAP_LABEL[r.gap_category],
      `${targetLabel} — ${r.section_title}`,
      `${r.title}${r.description ? "\n" + r.description : ""}`,
      currentRef,
    ];
  });

  autoTable(doc, {
    startY: 62,
    head: [["Gap Assessment", "Target Section", "Requirement", "Current Coverage"]],
    body: tableRows,
    styles: {
      fontSize: 7.5,
      cellPadding: 3,
      overflow: "linebreak",
      valign: "top",
    },
    headStyles: {
      fillColor: [...DARK] as [number,number,number],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 32 },
      1: { cellWidth: 48 },
      2: { cellWidth: 115 },
      3: { cellWidth: 68 },
    },
    didParseCell: (data) => {
      if (data.section === "body" && data.column.index === 0) {
        const row = allRows[data.row.index];
        if (row) {
          const [r, g, b] = GAP_COLORS[row.gap_category];
          data.cell.styles.textColor = [r, g, b];
          data.cell.styles.fontStyle = "bold";
        }
      }
    },
    margin: { left: 14, right: 14 },
    alternateRowStyles: { fillColor: [241, 245, 249] },
  });

  // Page numbers
  const pageCount = (doc as unknown as { internal: { getNumberOfPages: () => number } }).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(`CertiTrack — ${targetLabel} gap report  ·  Page ${i} of ${pageCount}`, 148.5, 205, { align: "center" });
  }

  doc.save(`CertiTrack-gap-${result.target}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

// ─── Main component ────────────────────────────────────────────────────────────

export default function GapAnalysisPage() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [versions, setVersions] = useState<Version[]>([]);
  const [loading, setLoading] = useState(true);
  const [familyFilter, setFamilyFilter] = useState<string>("all");
  const [held, setHeld] = useState<string[]>([]);
  const [targets, setTargets] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<GapResult[]>([]);
  const [activeTab, setActiveTab] = useState<number>(0);
  const [showSatisfied, setShowSatisfied] = useState(false);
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

  // Expandable state for group cards
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  function toggleGroupExpand(g: string) {
    setExpandedGroups((prev) => ({ ...prev, [g]: !prev[g] }));
  }

  // Families for filter tabs
  const families = Array.from(new Set(versions.map((v) => v.family))).sort();

  const filteredVersions = versions.filter(
    (v) => familyFilter === "all" || v.family === familyFilter
  );

  // Only show versions with mappings for held selection (standalone, non-grouped)
  const standaloneVersions = filteredVersions.filter((v) => v.has_mappings && !v.group);

  // Group helpers
  const GROUP_CONFIG = [
    {
      key: "fsanz",
      label: "FSANZ Food Standards Code",
      subtitle: "AU National Regulatory",
      note: "Applies to all Australian food businesses — one click selects all",
      family: "regulatory-national",
      single: true, // no sub-checkboxes, one toggle
    },
    {
      key: "state-dairy",
      label: "State Dairy Regulations",
      subtitle: "AU State Regulatory",
      note: "Tick your relevant state(s)",
      family: "regulatory-state",
      single: false,
    },
    {
      key: "state-meat",
      label: "State & National Meat Regulations",
      subtitle: "AU State / National Regulatory",
      note: "Tick your relevant state(s) / licence",
      family: "regulatory-state",
      single: false,
    },
    {
      key: "state-food",
      label: "State Food / General Regulations",
      subtitle: "AU State Regulatory",
      note: "Tick your relevant state(s)",
      family: "regulatory-state",
      single: false,
    },
  ];

  function groupIds(key: string) {
    return versions.filter((v) => v.group === key && v.has_mappings).map((v) => v.id);
  }
  function groupSelected(key: string) {
    const ids = groupIds(key);
    return ids.length > 0 && ids.every((id) => held.includes(id));
  }
  function groupPartial(key: string) {
    const ids = groupIds(key);
    return !groupSelected(key) && ids.some((id) => held.includes(id));
  }
  function toggleGroup(key: string) {
    const ids = groupIds(key);
    if (groupSelected(key)) {
      setHeld((prev) => prev.filter((h) => !ids.includes(h)));
    } else {
      setHeld((prev) => Array.from(new Set([...prev, ...ids])));
    }
  }

  function toggleHeld(id: string) {
    setHeld((prev) => (prev.includes(id) ? prev.filter((h) => h !== id) : [...prev, id]));
  }

  // Which group cards to show based on filter
  function shouldShowGroup(gc: typeof GROUP_CONFIG[0]) {
    return familyFilter === "all" || familyFilter === gc.family;
  }

  // Summary text for selected count
  function selectionSummary() {
    if (held.length === 0) return "No standards selected yet";
    const parts: string[] = [];
    const standaloneSel = held.filter((id) => !versions.find((v) => v.id === id)?.group);
    if (standaloneSel.length > 0) parts.push(`${standaloneSel.length} standard${standaloneSel.length > 1 ? "s" : ""}`);
    for (const gc of GROUP_CONFIG) {
      const ids = groupIds(gc.key);
      const selCount = ids.filter((id) => held.includes(id)).length;
      if (selCount > 0) {
        if (gc.single) {
          parts.push(gc.label.split(" ")[0]);
        } else {
          parts.push(`${gc.label.split(" ")[0]} (${selCount}/${ids.length})`);
        }
      }
    }
    return parts.join(" + ") + " selected";
  }

  function toggleTarget(id: string) {
    setTargets((prev) => prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]);
  }

  async function runAnalysis() {
    setRunning(true);
    setError("");
    try {
      const responses = await Promise.all(
        targets.map((t) =>
          fetch("/api/gap", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ held, target: t }),
          }).then(async (res) => {
            const data = await res.json();
            if (!res.ok) throw new Error(data.error ?? `Analysis failed for ${t}`);
            return data as GapResult;
          })
        )
      );
      setResults(responses);
      setActiveTab(0);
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
            <>
              {/* Standalone standard cards (ordered by stringency) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
                {standaloneVersions.map((v) => {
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

              {/* Regulatory group cards — always at bottom */}
              {GROUP_CONFIG.filter(shouldShowGroup).map((gc) => {
                const ids = groupIds(gc.key);
                if (ids.length === 0) return null;
                const allSel = groupSelected(gc.key);
                const partSel = groupPartial(gc.key);
                const expanded = expandedGroups[gc.key] ?? false;
                const memberVersions = versions.filter((v) => v.group === gc.key && v.has_mappings);

                return (
                  <div key={gc.key} className={`rounded-xl border mb-3 transition-all ${
                    allSel ? "border-emerald-500 bg-emerald-500/10"
                    : partSel ? "border-emerald-500/40 bg-emerald-500/5"
                    : "border-slate-700 bg-slate-800/40"
                  }`}>
                    {/* Card header row */}
                    <div className="flex items-stretch">
                      {/* Toggle button (select/deselect all) */}
                      <button
                        onClick={() => toggleGroup(gc.key)}
                        className="flex-1 text-left p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-white">{gc.label}</div>
                            <div className="text-xs text-slate-400 mt-0.5">{gc.subtitle}</div>
                            <div className="text-xs text-slate-500 mt-1">{gc.note}</div>
                            {partSel && (
                              <div className="text-xs text-emerald-400 mt-1">
                                {ids.filter((id) => held.includes(id)).length} of {ids.length} selected
                              </div>
                            )}
                          </div>
                          <div className={`w-5 h-5 rounded border flex-shrink-0 flex items-center justify-center mt-0.5 ${
                            allSel ? "bg-emerald-500 border-emerald-500"
                            : partSel ? "bg-emerald-500/30 border-emerald-500/50"
                            : "border-slate-500"
                          }`}>
                            {allSel && <span className="text-white text-xs font-bold">✓</span>}
                            {partSel && <span className="text-white text-xs font-bold">–</span>}
                          </div>
                        </div>
                      </button>
                      {/* Expand toggle (only for multi-select groups) */}
                      {!gc.single && (
                        <button
                          onClick={() => toggleGroupExpand(gc.key)}
                          className="px-4 border-l border-slate-700/50 text-slate-400 hover:text-white text-xs transition-colors"
                          title={expanded ? "Collapse" : "Expand to pick individual states"}
                        >
                          {expanded ? "▲" : "▼"}
                        </button>
                      )}
                    </div>

                    {/* Sub-checkboxes (expandable, multi-select groups only) */}
                    {!gc.single && expanded && (
                      <div className="border-t border-slate-700/50 px-4 pb-3 pt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {memberVersions.map((v) => {
                          const sel = held.includes(v.id);
                          return (
                            <button
                              key={v.id}
                              onClick={() => toggleHeld(v.id)}
                              className={`text-left text-xs flex items-center justify-between px-2 py-1.5 rounded-lg transition-colors ${
                                sel ? "bg-emerald-500/20 text-emerald-300" : "text-slate-400 hover:bg-slate-700/50"
                              }`}
                            >
                              <span>{v.short_name}</span>
                              <span className={`ml-2 w-3.5 h-3.5 rounded border flex items-center justify-center flex-shrink-0 ${sel ? "bg-emerald-500 border-emerald-500" : "border-slate-500"}`}>
                                {sel && <span className="text-white" style={{fontSize:"8px", fontWeight:"bold"}}>✓</span>}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}

          <div className="flex items-center justify-between mt-6 mb-2">
            <p className="text-slate-400 text-sm">{selectionSummary()}</p>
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
          <h2 className="text-2xl font-bold mb-2">What standards do you want to achieve?</h2>
          <p className="text-slate-400 mb-2">
            Currently held: <span className="text-emerald-400">{collapseHeldLabels(held, vMap)}</span>
          </p>
          <p className="text-slate-400 mb-6">Select one or more certifications you&apos;re working towards. You&apos;ll get a separate gap report for each.</p>

          {/* Family filter */}
          <div className="flex flex-wrap gap-2 mb-6">
            <button onClick={() => setFamilyFilter("all")} className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${familyFilter === "all" ? "bg-emerald-500 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}>All</button>
            {families.map((f) => (
              <button key={f} onClick={() => setFamilyFilter(f)} className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${familyFilter === f ? "bg-emerald-500 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}>
                {FAMILY_LABELS[f] ?? f}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
            {filteredTargets.map((v) => {
              const selected = targets.includes(v.id);
              return (
                <button
                  key={v.id}
                  onClick={() => toggleTarget(v.id)}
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
                    <div className={`w-5 h-5 rounded border flex-shrink-0 flex items-center justify-center mt-0.5 ${selected ? "bg-emerald-500 border-emerald-500" : "border-slate-500"}`}>
                      {selected && <span className="text-white text-xs font-bold">✓</span>}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {targets.length > 0 && (
            <p className="text-sm text-emerald-400 mb-4">
              {targets.length} target{targets.length > 1 ? "s" : ""} selected: {targets.map((t) => vMap[t]?.short_name ?? t).join(", ")}
            </p>
          )}

          {error && <p className="text-red-400 text-sm mb-4">{error}</p>}

          <div className="flex items-center justify-between">
            <button onClick={() => setStep(1)} className="text-slate-400 hover:text-white text-sm transition-colors">← Back</button>
            <button
              onClick={runAnalysis}
              disabled={targets.length === 0 || running}
              className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold px-6 py-3 rounded-xl transition-colors flex items-center gap-2"
            >
              {running ? "Analysing…" : `Run Gap Analysis${targets.length > 1 ? ` (${targets.length} reports)` : ""} →`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ─── Step 3: Gap Report ──────────────────────────────────────────────────────

  if (step === 3 && results.length > 0) {
    const result = results[activeTab];
    const heldLabels = collapseHeldLabels(result.held, vMap);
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
          <div className="mb-6">
            <h2 className="text-2xl font-bold mb-1">Gap Report</h2>
            <p className="text-slate-400">
              Held: <span className="text-white">{heldLabels}</span>
            </p>
          </div>

          {/* Tabs — one per target */}
          {results.length > 1 && (
            <div className="flex flex-wrap gap-2 mb-6">
              {results.map((r, i) => (
                <button
                  key={r.target}
                  onClick={() => setActiveTab(i)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    activeTab === i
                      ? "bg-emerald-500 text-white"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {vMap[r.target]?.short_name ?? r.target}
                  <span className={`ml-2 text-xs ${activeTab === i ? "text-emerald-100" : "text-slate-500"}`}>
                    {r.summary.must_close > 0 ? `${r.summary.must_close} must-close` : "✓ no gaps"}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Active target label */}
          <p className="text-slate-400 mb-6">
            Target: <span className="text-emerald-400 font-semibold">{targetLabel}</span>
          </p>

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
              ⚠ {result.summary.caveat_count} row{result.summary.caveat_count > 1 ? "s" : ""} have low-confidence mappings (proprietary standards not yet fully loaded). Treat these as provisional.
            </div>
          )}

          {/* Toolbar */}
          <div className="flex items-center justify-between mb-4">
            <label className="flex items-center gap-2 text-sm text-slate-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showSatisfied}
                onChange={(e) => setShowSatisfied(e.target.checked)}
                className="w-4 h-4 accent-emerald-500"
              />
              Show already satisfied ({result.summary.already_satisfied})
            </label>
            <div className="flex items-center gap-2">
              <button
                onClick={() => exportPDF(result, versions, showSatisfied)}
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors flex items-center gap-2"
              >
                ↓ Download PDF
              </button>
              <button
                onClick={() => exportCSV(result, versions)}
                className="bg-slate-700 hover:bg-slate-600 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors flex items-center gap-2"
              >
                ↓ Download CSV
              </button>
            </div>
          </div>

          {/* Unified gap table */}
          <GapReportTable
            rows={[
              ...result.must_close,
              ...result.strengthen,
              ...result.stricter,
              ...result.already_satisfied,
            ]}
            targetShortName={targetLabel}
            showSatisfied={showSatisfied}
          />

          <div className="mt-8">
            <button
              onClick={() => { setStep(1); setHeld([]); setTargets([]); setResults([]); setActiveTab(0); }}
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
