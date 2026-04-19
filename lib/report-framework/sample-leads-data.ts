import type { FactRow } from "./types";

/**
 * One row per lead — matches a typical reporting view over `leads` + `branches` + `schools`.
 * For Postgres, use a view with these column names (see preset descriptions).
 */
export const leadFactRows: FactRow[] = [
  { branch_code: "SUNCITY", branch_name: "Suncity", school_name: "DPS Suncity", status: "new", month_created: "2026-01", lead_count: 1 },
  { branch_code: "SUNCITY", branch_name: "Suncity", school_name: "DPS Suncity", status: "in progress", month_created: "2026-01", lead_count: 1 },
  { branch_code: "SUNCITY", branch_name: "Suncity", school_name: "St. Mary's High School", status: "closed", month_created: "2026-02", lead_count: 1 },
  { branch_code: "SUNCITY", branch_name: "Suncity", school_name: "Sunrise Academy", status: "admitted", month_created: "2026-02", lead_count: 1 },
  { branch_code: "SUNCITY", branch_name: "Suncity", school_name: "DPS Suncity", status: "new", month_created: "2026-03", lead_count: 1 },
  { branch_code: "SUNCITY", branch_name: "Suncity", school_name: "St. Mary's High School", status: "in progress", month_created: "2026-03", lead_count: 1 },
  { branch_code: "SHAIKPET", branch_name: "Shaikpet", school_name: "Modern High School", status: "new", month_created: "2026-01", lead_count: 1 },
  { branch_code: "SHAIKPET", branch_name: "Shaikpet", school_name: "Little Flower EM", status: "in progress", month_created: "2026-01", lead_count: 1 },
  { branch_code: "SHAIKPET", branch_name: "Shaikpet", school_name: "Crescent Public School", status: "closed", month_created: "2026-02", lead_count: 1 },
  { branch_code: "SHAIKPET", branch_name: "Shaikpet", school_name: "Modern High School", status: "admitted", month_created: "2026-02", lead_count: 1 },
  { branch_code: "SHAIKPET", branch_name: "Shaikpet", school_name: "Modern High School", status: "new", month_created: "2026-03", lead_count: 1 },
  { branch_code: "SHAIKPET", branch_name: "Shaikpet", school_name: "Crescent Public School", status: "in progress", month_created: "2026-04", lead_count: 1 },
  { branch_code: "MADHAPUR", branch_name: "Madhapur", school_name: "Oakridge International", status: "new", month_created: "2026-01", lead_count: 1 },
  { branch_code: "MADHAPUR", branch_name: "Madhapur", school_name: "Meridian School", status: "in progress", month_created: "2026-01", lead_count: 1 },
  { branch_code: "MADHAPUR", branch_name: "Madhapur", school_name: "Global Edge School", status: "closed", month_created: "2026-02", lead_count: 1 },
  { branch_code: "MADHAPUR", branch_name: "Madhapur", school_name: "Oakridge International", status: "admitted", month_created: "2026-03", lead_count: 1 },
  { branch_code: "MADHAPUR", branch_name: "Madhapur", school_name: "Meridian School", status: "new", month_created: "2026-03", lead_count: 1 },
  { branch_code: "MADHAPUR", branch_name: "Madhapur", school_name: "Global Edge School", status: "in progress", month_created: "2026-04", lead_count: 1 },
  { branch_code: "SUNCITY", branch_name: "Suncity", school_name: "Sunrise Academy", status: "new", month_created: "2026-04", lead_count: 1 },
  { branch_code: "SHAIKPET", branch_name: "Shaikpet", school_name: "Little Flower EM", status: "closed", month_created: "2026-04", lead_count: 1 },
];

/**
 * One row per interaction — aligns with `lead_interactions` joined to branch on lead.
 */
export const leadInteractionFactRows: FactRow[] = [
  { branch_code: "SUNCITY", month_activity: "2026-01", interest_level: "Positive", call_level: "connected", interaction_type: "call", interaction_count: 1 },
  { branch_code: "SUNCITY", month_activity: "2026-01", interest_level: "Warm", call_level: "connected", interaction_type: "call", interaction_count: 1 },
  { branch_code: "SUNCITY", month_activity: "2026-01", interest_level: "", call_level: "not_connected", interaction_type: "call", interaction_count: 1 },
  { branch_code: "SUNCITY", month_activity: "2026-02", interest_level: "Positive", call_level: "connected", interaction_type: "walkin", interaction_count: 1 },
  { branch_code: "SUNCITY", month_activity: "2026-02", interest_level: "Warm", call_level: "connected", interaction_type: "call", interaction_count: 1 },
  { branch_code: "SUNCITY", month_activity: "2026-02", interest_level: "", call_level: "wrong_number", interaction_type: "call", interaction_count: 1 },
  { branch_code: "SUNCITY", month_activity: "2026-03", interest_level: "Positive", call_level: "connected", interaction_type: "call", interaction_count: 1 },
  { branch_code: "SUNCITY", month_activity: "2026-03", interest_level: "", call_level: "not_connected", interaction_type: "call", interaction_count: 1 },
  { branch_code: "SHAIKPET", month_activity: "2026-01", interest_level: "Warm", call_level: "connected", interaction_type: "call", interaction_count: 1 },
  { branch_code: "SHAIKPET", month_activity: "2026-01", interest_level: "", call_level: "not_connected", interaction_type: "call", interaction_count: 1 },
  { branch_code: "SHAIKPET", month_activity: "2026-02", interest_level: "Positive", call_level: "connected", interaction_type: "walkin", interaction_count: 1 },
  { branch_code: "SHAIKPET", month_activity: "2026-02", interest_level: "Warm", call_level: "connected", interaction_type: "call", interaction_count: 1 },
  { branch_code: "SHAIKPET", month_activity: "2026-03", interest_level: "", call_level: "connected", interaction_type: "call", interaction_count: 1 },
  { branch_code: "SHAIKPET", month_activity: "2026-04", interest_level: "Positive", call_level: "connected", interaction_type: "call", interaction_count: 1 },
  { branch_code: "MADHAPUR", month_activity: "2026-01", interest_level: "Positive", call_level: "connected", interaction_type: "call", interaction_count: 1 },
  { branch_code: "MADHAPUR", month_activity: "2026-01", interest_level: "", call_level: "not_connected", interaction_type: "call", interaction_count: 1 },
  { branch_code: "MADHAPUR", month_activity: "2026-02", interest_level: "Warm", call_level: "connected", interaction_type: "walkin", interaction_count: 1 },
  { branch_code: "MADHAPUR", month_activity: "2026-02", interest_level: "", call_level: "wrong_number", interaction_type: "call", interaction_count: 1 },
  { branch_code: "MADHAPUR", month_activity: "2026-03", interest_level: "Positive", call_level: "connected", interaction_type: "call", interaction_count: 1 },
  { branch_code: "MADHAPUR", month_activity: "2026-04", interest_level: "Warm", call_level: "connected", interaction_type: "call", interaction_count: 1 },
];
