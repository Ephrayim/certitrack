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

export type GapCategory = "must_close" | "strengthen" | "stricter" | "already_satisfied";

export interface GapRow {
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
const COVERED = 2;      // target must reach this to be included in analysis
const SATISFIED = 3;    // held must reach this to count as already satisfied (equivalent or broader)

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

// Pure-word placeholders that haven't been resolved to real clause numbers yet
const PLACEHOLDER_SUFFIXES = new Set([
  "fsms","mgt","op","qms","sup","trace","per","prod","legal","cust",
  "def","env","fm","haccp","reg","san","pest","prp","all",
  // version-prefixed generic refs that weren't resolved to specific clauses
  "iso22000-8","iso22000-7","iso22000-6","iso22000-5","iso22000-4",
]);

function clauseRef(m: Mapping | undefined): string {
  if (!m) return "not covered";
  const suffix = m.clause_id.split("::").pop() ?? "";
  if (suffix === "__gap__") return "explicit gap";
  if (PLACEHOLDER_SUFFIXES.has(suffix.toLowerCase())) return "not covered";
  // Make ISO/TS 22002-1 refs human-readable: "22002-1.10" → "(ISO/TS 22002-1 §10)"
  const ts22002 = suffix.match(/^22002-1\.(.+)$/);
  if (ts22002) return `(ISO/TS 22002-1 §${ts22002[1]})`;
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
  const allVersions = loadVersions();
  const versions = Object.fromEntries(allVersions.map((v) => [v.id, v]));
  const standards = Object.fromEntries(loadStandards().map((s) => [s.id, s]));
  const canonical = loadCanonical();
  const mappings = loadMappings();

  // Build parent-title lookup: "CCF-HACCP.01" → "HACCP Foundations"
  const parentTitles = Object.fromEntries(
    canonical.filter((c) => c.depth === 1).map((c) => [c.id, c.title])
  );

  // Prestige ranking for held-standard tiebreaking (higher = more encompassing)
  const FAMILY_PRESTIGE: Record<string, number> = {
    "gfsi-scheme":        7,
    "iso":                6,
    "retailer":           5,
    "qsr":                5,
    "benchmark":          4,
    "industry-scheme":    3,
    "foundational":       2,
    "regulatory-national":1,
    "regulatory-state":   1,
  };

  function versionPrestige(versionId: string): number {
    const stdId = versions[versionId]?.standard_id ?? "";
    const family = standards[stdId]?.family ?? "";
    return FAMILY_PRESTIGE[family] ?? 0;
  }

  function shortName(versionId: string): string {
    const stdId = versions[versionId]?.standard_id ?? "";
    // All FSANZ sub-standards display as one name
    if (stdId.startsWith("fsanz")) return "FSANZ";
    return standards[stdId]?.short_name ?? versionId;
  }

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

    // Best coverage from any held standard — prestige tiebreaker when scores equal
    let hlevel = 0;
    let hmap: Mapping | undefined;
    let hVersionId = "";
    for (const h of heldIds) {
      const [lv, mm] = getCov(h, c.id);
      const beats =
        lv > hlevel ||
        (lv === hlevel && lv > 0 && versionPrestige(h) > versionPrestige(hVersionId));
      if (beats) {
        hlevel = lv;
        hmap = mm;
        hVersionId = h;
      }
    }

    const caveat =
      !!tmap &&
      (["low", "unverified"].includes(tmap.confidence ?? "") ||
        ["placeholder", "needs-review"].includes(tmap.verification_status ?? ""));

    if (caveat) caveat_count++;

    const domain = c.id.split(".")[0].replace("CCF-", "");
    // Parent id is first two segments: "CCF-HACCP.01.03" → "CCF-HACCP.01"
    const parentId = c.id.split(".").slice(0, 2).join(".");
    const section_title = parentTitles[parentId] ?? domain;

    const gap_category: GapCategory =
      hlevel === 0 ? "must_close"
      : hlevel < SATISFIED ? "strengthen"       // related, partial, narrower → needs work
      : (tmap?.strictness === "clause-stricter" && (!hmap || hmap.strictness !== "clause-stricter"))
        ? "stricter"
        : "already_satisfied";                  // equivalent or broader → genuinely satisfied

    const row: GapRow = {
      canonical_id: c.id,
      title: c.title,
      description: c.description ?? "",
      domain,
      section_title,
      gap_category,
      severity: c.default_severity_weight ?? 3,
      target_match: matchLabel(tmap),
      target_clause: clauseRef(tmap),
      held_match: matchLabel(hmap),
      held_clause: clauseRef(hmap),
      held_version_id: hVersionId,
      held_short_name: hVersionId ? shortName(hVersionId) : "",
      held_rationale: hmap?.rationale ?? "",
      caveat,
    };

    if (gap_category === "must_close") {
      must_close.push(row);
    } else if (gap_category === "strengthen") {
      strengthen.push(row);
    } else if (gap_category === "stricter") {
      stricter.push(row);
    } else {
      already_satisfied.push(row);
    }
  }

  // Sort each group by target clause number (natural), then section title
  const clauseSortKey = (clause: string): number[] => {
    if (!clause || clause === "not covered" || clause === "explicit gap") return [9999];
    const ts22002 = clause.match(/22002-1\s*§?(\d+)/);
    if (ts22002) return [22002, 1, parseInt(ts22002[1], 10)];
    const clean = clause.replace(/[()§]/g, "");
    return clean.split(/[.\-]/).map((s) => {
      const n = parseInt(s, 10);
      return isNaN(n) ? 0 : n;
    });
  };
  const compareClause = (a: string, b: string): number => {
    const ka = clauseSortKey(a);
    const kb = clauseSortKey(b);
    for (let i = 0; i < Math.max(ka.length, kb.length); i++) {
      const diff = (ka[i] ?? 0) - (kb[i] ?? 0);
      if (diff !== 0) return diff;
    }
    return a.localeCompare(b);
  };
  const sortRows = (rows: GapRow[]) =>
    [...rows].sort((a, b) =>
      compareClause(a.target_clause, b.target_clause) || a.section_title.localeCompare(b.section_title)
    );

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

// ─── Grouping & display-order config ─────────────────────────────────────────

// Explicit stringency-based display order for standalone cards.
// Lower number = shown first. Regulatory groups always rendered last in UI.
const DISPLAY_ORDER: Record<string, number> = {
  "codex-2020":            10,  // Codex HACCP — foundational baseline
  "gfsi-bmr-2024":         125, // GFSI Benchmark Requirements — reference doc, not a site cert
  "iso9001-2015":          30,  // ISO 9001 QMS
  "iso22000-2018":         40,  // ISO 22000 Food Safety
  "fssc-v6":               50,  // FSSC 22000 (GFSI)
  "sqf-ed9":               60,  // SQF Edition 9 (GFSI)
  "brcgs-issue9":          70,  // BRCGS Issue 9 (GFSI)
  "aib-consolidated":      80,  // AIB Consolidated (GFSI-aligned)
  "wws-wse-2024":          90,  // Woolworths WSE (retailer)
  "wws-wqa-v8":            100, // Woolworths WQA (retailer)
  "coles-cfmsr-v3":        110, // Coles CFMSR (retailer)
  "mcd-sqms-current":      120, // McDonald's SQMS (QSR)
};

// Group membership — versions in a group are hidden as standalone cards
const GROUP_MAP: Record<string, string> = {
  // FSANZ national standards — one toggle card, no sub-checkboxes
  "fsanz-1.2.3-current":       "fsanz",
  "fsanz-3.2.1-current":       "fsanz",
  "fsanz-3.2.2-current":       "fsanz",
  "fsanz-3.2.2a-current":      "fsanz",
  "fsanz-3.2.3-current":       "fsanz",
  "fsanz-4.2.2-current":       "fsanz",
  "fsanz-4.2.3-current":       "fsanz",
  "fsanz-4.2.4-current":       "fsanz",
  // State dairy regulatory
  "vic-dfsv-dairy-current":    "state-dairy",
  "nsw-fa-dairy-current":      "state-dairy",
  "qld-safefood-dairy-current":"state-dairy",
  "sa-dairysafe-current":      "state-dairy",
  "tas-dairy-current":         "state-dairy",
  // State & national meat regulatory
  "vic-primesafe-meat-current":"state-meat",
  "nsw-fa-meat-current":       "state-meat",
  "qld-safefood-meat-current": "state-meat",
  "sa-pirsa-meat-current":     "state-meat",
  "tas-meat-current":          "state-meat",
  "daff-export-meat-current":  "state-meat",
  "as4696-2023":               "state-meat",
  // State general food regulatory
  "act-food-current":          "state-food",
  "nt-food-current":           "state-food",
  "wa-food-current":           "state-food",
};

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
      group: GROUP_MAP[v.id] ?? null,
      displayOrder: DISPLAY_ORDER[v.id] ?? 999,
    }))
    .sort((a, b) => a.displayOrder - b.displayOrder || a.short_name.localeCompare(b.short_name));
}
