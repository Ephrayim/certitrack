/**
 * Gap analysis engine — TypeScript port of scripts/gap_analysis.py
 * Reads the CertiTrack JSON data and computes what a site needs to close to meet a target standard.
 */
import fs from "fs";
import path from "path";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Standard {
  id: string;
  name: string;
  short_name: string;
  owner?: string;
  family?: string;
  jurisdiction?: string[];
  domain_scope?: string[];
  gfsi_benchmarked?: boolean;
  is_proprietary?: boolean;
  website?: string;
  notes?: string;
}

export interface StandardVersion {
  id: string;
  standard_id: string;
  version_label: string;
  edition_sort?: number;
  status: string;
  source_status: string;
  published_date?: string;
  effective_date?: string;
  superseded_by?: string;
  clause_count?: number;
  notes?: string;
}

export interface CanonicalControl {
  id: string;
  parent_id?: string;
  code?: string;
  depth: number;
  class?: string;
  is_extension?: boolean;
  title: string;
  description?: string;
  category?: string;
  keywords?: string;
  gfsi_anchor?: string[];
  codex_anchor?: string[];
  default_severity_weight?: number;
  sort_order?: number;
  status?: string;
}

export interface Mapping {
  id: string;
  canonical_id: string;
  clause_id: string;
  version_id: string;
  match_type: string;
  strictness?: string;
  confidence?: string;
  coverage_pct?: number;
  verification_status?: string;
  rationale?: string;
}

export interface GapRow {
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

export interface GapResult {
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

// ─── Coverage ordinal (matches gap_analysis.py) ───────────────────────────────

const COV: Record<string, number> = {
  gap: 0,
  related: 1,
  narrower: 2,
  partial: 2,
  equivalent: 3,
  broader: 4,
};
const COVERED = 2; // >= COVERED means genuinely addressed

// ─── Data loaders ─────────────────────────────────────────────────────────────

const DATA = path.join(process.cwd(), "data");

function loadJSON<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, "utf-8")) as T;
}

export function loadStandards(): Standard[] {
  return loadJSON<Standard[]>(path.join(DATA, "standards", "standards.json"));
}

export function loadVersions(): StandardVersion[] {
  return loadJSON<StandardVersion[]>(path.join(DATA, "standards", "versions.json"));
}

export function loadCanonical(): CanonicalControl[] {
  return loadJSON<CanonicalControl[]>(path.join(DATA, "canonical", "canonical-controls.json"));
}

export function loadMappings(): Mapping[] {
  const dir = path.join(DATA, "mappings");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".mappings.json")).sort();
  const all: Mapping[] = [];
  for (const f of files) {
    const rows = loadJSON<Mapping[]>(path.join(dir, f));
    all.push(...rows);
  }
  return all;
}

// ─── Helper: best mapping per (version, canonical_id) pair ───────────────────

function bestByPair(maps: Mapping[]): Map<string, Mapping> {
  const best = new Map<string, Mapping>();
  for (const m of maps) {
    const k = `${m.version_id}||${m.canonical_id}`;
    const cur = best.get(k);
    if (!cur || (COV[m.match_type] ?? 0) > (COV[cur.match_type] ?? 0)) {
      best.set(k, m);
    }
  }
  return best;
}

// ─── Helper: human-readable clause ref ───────────────────────────────────────

function clauseRef(m: Mapping | undefined): string {
  if (!m) return "not covered";
  const suffix = m.clause_id.split("::").pop() ?? "";
  if (suffix === "__gap__") return "explicit gap";
  return suffix;
}

function matchLabel(m: Mapping | undefined): string {
  if (!m) return "none";
  if (m.clause_id.endsWith("::__gap__")) return "gap";
  return m.match_type;
}

// ─── Main gap analysis function ───────────────────────────────────────────────

export function runGapAnalysis(
  heldIds: string[],
  targetId: string,
  domainFilter?: string
): GapResult {
  const versions = Object.fromEntries(loadVersions().map((v) => [v.id, v]));
  const canonical = loadCanonical();
  const mappings = loadMappings();

  // Validate inputs
  for (const vid of [...heldIds, targetId]) {
    if (!versions[vid]) throw new Error(`Unknown version id: '${vid}'. Use /api/versions to list available.`);
  }

  const best = bestByPair(mappings);

  function getCov(versionId: string, canonicalId: string): [number, Mapping | undefined] {
    const m = best.get(`${versionId}||${canonicalId}`);
    return m ? [COV[m.match_type] ?? 0, m] : [0, undefined];
  }

  // Filter to leaf controls (depth=2), optionally by domain
  let leaves = canonical.filter((c) => c.depth === 2);
  if (domainFilter) {
    const domPrefix = `CCF-${domainFilter.toUpperCase()}`;
    leaves = leaves.filter((c) => c.id.split(".")[0] === domPrefix);
  }
  leaves.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

  const must_close: GapRow[] = [];
  const strengthen: GapRow[] = [];
  const stricter: GapRow[] = [];
  const already_satisfied: GapRow[] = [];
  let caveat_count = 0;

  for (const c of leaves) {
    const [tlevel, tmap] = getCov(targetId, c.id);

    // Skip if target doesn't genuinely require this control
    if (tlevel < COVERED) continue;

    // Best coverage from any held standard
    let hlevel = 0;
    let hmap: Mapping | undefined;
    for (const h of heldIds) {
      const [lv, mm] = getCov(h, c.id);
      if (lv > hlevel) {
        hlevel = lv;
        hmap = mm;
      }
    }

    const caveat =
      !!tmap &&
      (["low", "unverified"].includes(tmap.confidence ?? "") ||
        ["placeholder", "needs-review"].includes(tmap.verification_status ?? ""));

    if (caveat) caveat_count++;

    const domain = c.id.split(".")[0].replace("CCF-", "");

    const row: GapRow = {
      canonical_id: c.id,
      title: c.title,
      description: c.description ?? "",
      domain,
      severity: c.default_severity_weight ?? 3,
      target_match: matchLabel(tmap),
      target_clause: clauseRef(tmap),
      held_match: matchLabel(hmap),
      held_clause: clauseRef(hmap),
      caveat,
    };

    if (hlevel === 0) {
      must_close.push(row);
    } else if (hlevel === 1) {
      strengthen.push(row);
    } else if (
      tmap?.strictness === "clause-stricter" &&
      (!hmap || hmap.strictness !== "clause-stricter")
    ) {
      stricter.push(row);
    } else {
      already_satisfied.push(row);
    }
  }

  // Sort each group by severity descending, then sort_order
  const sortRows = (rows: GapRow[]) =>
    rows.sort((a, b) => b.severity - a.severity || a.canonical_id.localeCompare(b.canonical_id));

  return {
    held: heldIds,
    target: targetId,
    summary: {
      must_close: must_close.length,
      strengthen: strengthen.length,
      stricter: stricter.length,
      already_satisfied: already_satisfied.length,
      total_required: must_close.length + strengthen.length + stricter.length + already_satisfied.length,
      caveat_count,
    },
    must_close: sortRows(must_close),
    strengthen: sortRows(strengthen),
    stricter: sortRows(stricter),
    already_satisfied: sortRows(already_satisfied),
  };
}

// ─── Helper: list available versions for the UI ───────────────────────────────

export function listVersions() {
  const standards = Object.fromEntries(loadStandards().map((s) => [s.id, s]));
  const versions = loadVersions();
  const mappings = loadMappings();
  const mappedVersions = new Set(mappings.map((m) => m.version_id));

  return versions
    .filter((v) => v.status === "in-force")
    .map((v) => ({
      id: v.id,
      standard_id: v.standard_id,
      version_label: v.version_label,
      short_name: standards[v.standard_id]?.short_name ?? v.standard_id,
      full_name: standards[v.standard_id]?.name ?? v.standard_id,
      family: standards[v.standard_id]?.family ?? "other",
      jurisdiction: standards[v.standard_id]?.jurisdiction ?? [],
      gfsi_benchmarked: standards[v.standard_id]?.gfsi_benchmarked ?? false,
      is_proprietary: v.source_status === "placeholder-proprietary",
      source_status: v.source_status,
      has_mappings: mappedVersions.has(v.id),
      // Group FSANZ standards under one card
      group: v.standard_id.startsWith("fsanz") ? "fsanz-group" : null,
    }))
    .sort((a, b) => a.short_name.localeCompare(b.short_name));
}
