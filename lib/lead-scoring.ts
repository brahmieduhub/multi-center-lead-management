import type { Interaction, Lead } from "./types";

/** List ordering: legacy follow-up column vs rule-based call priority score. */
export type LeadSortMode = "followup" | "priority";

export type LeadScoringWeights = {
  stalenessPerDay: number;
  interactionCountWeight: number;
  connectedCallBonus: number;
  positiveInterestBonus: number;
  warmInterestBonus: number;
  followupDueBonus: number;
  newLeadBonus: number;
  cooldownPenalty: number;
  maxInteractionBonus: number;
  defaultSchoolWeight: number;
};

export type ResolvedLeadScoring = {
  cooldownDays: number;
  weights: LeadScoringWeights;
  schoolWeights: Record<number, number>;
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

const finiteOr = (raw: string | undefined, fallback: number) => {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
};

/** JSON map of school id → weight (0–100 typical), e.g. {"12":85,"15":60} */
export function parseSchoolWeightsFromEnv(): Record<number, number> {
  const raw = process.env.LEAD_SCORE_SCHOOL_WEIGHTS;
  if (!raw?.trim()) return {};
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<number, number> = {};
    for (const [k, v] of Object.entries(obj)) {
      const id = Number(k);
      const w = Number(v);
      if (Number.isFinite(id) && Number.isFinite(w)) out[id] = w;
    }
    return out;
  } catch {
    return {};
  }
}

export function getResolvedLeadScoring(): ResolvedLeadScoring {
  const cooldownDays = clamp(finiteOr(process.env.LEAD_SCORE_COOLDOWN_DAYS, 2), 1, 30);
  const weights: LeadScoringWeights = {
    stalenessPerDay: finiteOr(process.env.LEAD_SCORE_STALENESS_PER_DAY, 3),
    interactionCountWeight: finiteOr(process.env.LEAD_SCORE_INTERACTION_WEIGHT, 2),
    connectedCallBonus: finiteOr(process.env.LEAD_SCORE_CONNECTED_BONUS, 5),
    positiveInterestBonus: finiteOr(process.env.LEAD_SCORE_POSITIVE_BONUS, 12),
    warmInterestBonus: finiteOr(process.env.LEAD_SCORE_WARM_BONUS, 7),
    followupDueBonus: finiteOr(process.env.LEAD_SCORE_FOLLOWUP_BONUS, 28),
    newLeadBonus: finiteOr(process.env.LEAD_SCORE_NEW_LEAD_BONUS, 12),
    cooldownPenalty: finiteOr(process.env.LEAD_SCORE_COOLDOWN_PENALTY, -400),
    maxInteractionBonus: finiteOr(process.env.LEAD_SCORE_MAX_INTERACTION_BONUS, 35),
    defaultSchoolWeight: finiteOr(process.env.LEAD_SCORE_DEFAULT_SCHOOL_WEIGHT, 50)
  };
  return {
    cooldownDays,
    weights,
    schoolWeights: parseSchoolWeightsFromEnv()
  };
}

function sqlNum(n: number): string {
  if (!Number.isFinite(n)) return "0";
  return String(n);
}

/** Safe SQL literal for school weight CASE (values come from env / constants only). */
export function buildSchoolWeightCaseSql(
  schoolWeights: Record<number, number>,
  defaultWeight: number
): string {
  const entries = Object.entries(schoolWeights).filter(
    ([k, v]) => Number.isFinite(Number(k)) && Number.isFinite(v)
  );
  if (entries.length === 0) return sqlNum(defaultWeight);
  const cases = entries
    .map(([id, w]) => `WHEN leads.school_id = ${sqlNum(Number(id))} THEN ${sqlNum(Number(w))}`)
    .join(" ");
  return `CASE ${cases} ELSE ${sqlNum(defaultWeight)} END`;
}

/**
 * Postgres expression for numeric priority score (higher = call sooner).
 * - School tier weight (per-school overrides via env).
 * - Follow-up date due or overdue.
 * - Interaction engagement (capped): volume + connected + Positive/Warm signals.
 * - Staleness: days since last interaction strictly before the cooldown window (last N days excluded for recency),
 *   falling back to lead.created_at — so recent touches do not inflate “days waiting”.
 * - Cooldown penalty if any interaction in the last N days (discourage immediate repeat calls).
 * - Small boost for status `new`.
 */
export function sqlPriorityScoreExpression(cfg: ResolvedLeadScoring): string {
  const cd = cfg.cooldownDays;
  const w = cfg.weights;
  const schoolCase = buildSchoolWeightCaseSql(cfg.schoolWeights, w.defaultSchoolWeight);

  const interactionAgg = `
    LEAST(${sqlNum(w.maxInteractionBonus)}, COALESCE((
      SELECT
        ${sqlNum(w.interactionCountWeight)} * COUNT(*)::numeric
        + ${sqlNum(w.connectedCallBonus)} * COUNT(*) FILTER (WHERE call_level = 'connected')::numeric
        + ${sqlNum(w.positiveInterestBonus)} * COUNT(*) FILTER (WHERE interest_level = 'Positive')::numeric
        + ${sqlNum(w.warmInterestBonus)} * COUNT(*) FILTER (WHERE interest_level = 'Warm')::numeric
      FROM lead_interactions li
      WHERE li.lead_id = leads.id
    ), 0))
  `.replace(/\s+/g, " ");

  const staleness = `
    FLOOR(GREATEST(0,
      EXTRACT(EPOCH FROM (
        NOW() - COALESCE(
          (
            SELECT MAX(li.created_at)
            FROM lead_interactions li
            WHERE li.lead_id = leads.id
              AND li.created_at < NOW() - (${cd}::int * INTERVAL '1 day')
          ),
          leads.created_at
        )
      )) / 86400.0
    ))::int * ${sqlNum(w.stalenessPerDay)}
  `.replace(/\s+/g, " ");

  const cooldownCase = `
    CASE WHEN EXISTS (
      SELECT 1 FROM lead_interactions li
      WHERE li.lead_id = leads.id
        AND li.created_at >= NOW() - (${cd}::int * INTERVAL '1 day')
    ) THEN ${sqlNum(w.cooldownPenalty)} ELSE 0 END
  `.replace(/\s+/g, " ");

  return `
    (
      (${schoolCase})
      + CASE WHEN leads.followup_date IS NOT NULL AND leads.followup_date <= CURRENT_DATE
          THEN ${sqlNum(w.followupDueBonus)} ELSE 0 END
      + (${interactionAgg})
      + (${staleness})
      + CASE WHEN leads.status = 'new' THEN ${sqlNum(w.newLeadBonus)} ELSE 0 END
      + (${cooldownCase})
    )
  `.replace(/\s+/g, " ");
}

function parseIsoMs(iso: string): number {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

/** Memory store: mirror Postgres scoring rules in TS. */
export function computeLeadPriorityScore(
  lead: Lead,
  interactions: Interaction[],
  cfg: ResolvedLeadScoring
): number {
  const w = cfg.weights;
  const now = Date.now();
  const cooldownMs = cfg.cooldownDays * 86400000;

  let school = w.defaultSchoolWeight;
  if (lead.schoolId != null && cfg.schoolWeights[lead.schoolId] != null) {
    school = cfg.schoolWeights[lead.schoolId]!;
  }

  let follow = 0;
  if (lead.followupDate) {
    const todayUtc = new Date().toISOString().slice(0, 10);
    if (lead.followupDate <= todayUtc) follow = w.followupDueBonus;
  }

  let interactionPts = 0;
  for (const i of interactions) {
    interactionPts += w.interactionCountWeight;
    if (i.callLevel === "connected") interactionPts += w.connectedCallBonus;
    if (i.interestLevel === "Positive") interactionPts += w.positiveInterestBonus;
    if (i.interestLevel === "Warm") interactionPts += w.warmInterestBonus;
  }
  interactionPts = Math.min(w.maxInteractionBonus, interactionPts);

  const recentTouch = interactions.some((i) => now - parseIsoMs(i.createdAt) < cooldownMs);
  let preCooldownMs = 0;
  for (const i of interactions) {
    if (now - parseIsoMs(i.createdAt) >= cooldownMs) {
      preCooldownMs = Math.max(preCooldownMs, parseIsoMs(i.createdAt));
    }
  }
  const effectiveLast = preCooldownMs > 0 ? preCooldownMs : parseIsoMs(lead.createdAt);
  const stalenessDays = Math.max(0, Math.floor((now - effectiveLast) / 86400000));
  const stalenessPts = stalenessDays * w.stalenessPerDay;

  const newBoost = lead.status === "new" ? w.newLeadBonus : 0;
  const cooldownPts = recentTouch ? w.cooldownPenalty : 0;

  return school + follow + interactionPts + stalenessPts + newBoost + cooldownPts;
}
