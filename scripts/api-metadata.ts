#!/usr/bin/env node
/**
 * API Route Metadata Extractor
 *
 * Crawls the Next.js App Router `app/api/` directory and extracts metadata
 * from each route.ts file by analyzing exported HTTP methods, path parameters,
 * query parameters, request bodies, auth requirements, and response shapes.
 *
 * Outputs a structured JSON file with all route metadata.
 */

import * as fs from "fs";
import * as path from "path";

// ── Types ────────────────────────────────────────────────────────────────────

export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";

export type AuthLevel = "public" | "authenticated" | "admin_only" | "super_admin_only" | "staff_only";

export type ParamLocation = "path" | "query" | "body";

export interface RouteParam {
  name: string;
  location: ParamLocation;
  type: string;
  required: boolean;
  description: string;
  /** If the parameter came from a searchParams.get() call, this is the literal key used */
  queryKey?: string;
}

export interface RouteEndpoint {
  method: HttpMethod;
  summary: string;
  description: string;
  auth: AuthLevel;
  pathParams: RouteParam[];
  queryParams: RouteParam[];
  bodyParams: RouteParam[];
  /** Sample 2xx response shape (first-level keys from NextResponse.json() payload) */
  responseKeys: string[];
  /** Status codes that can be returned */
  statusCodes: number[];
  tags: string[];
}

export interface RouteFile {
  /** Full filesystem path */
  fsPath: string;
  /** API path (e.g., /api/leads/[id]) */
  apiPath: string;
  /** HTTP methods exported by this file */
  endpoints: RouteEndpoint[];
}

export interface ApiMetadata {
  version: string;
  generatedAt: string;
  routes: RouteFile[];
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const API_BASE = path.resolve(process.cwd(), "app", "api");
const SCRIPTS_DIR = path.resolve(process.cwd(), "scripts");

/**
 * Convert a filesystem path like /app/api/leads/[id]/route.ts → /api/leads/{id}
 */
function fsPathToApiPath(fsPath: string): string {
  const relative = path.relative(API_BASE, fsPath);
  const dir = path.dirname(relative); // e.g., "leads/[id]"
  const segments = dir.split(path.sep).filter(Boolean);

  const apiSegments = segments.map((s) =>
    s.startsWith("[") && s.endsWith("]") ? `{${s.slice(1, -1)}}` : s
  );

  return `/api/${apiSegments.join("/")}`;
}

/**
 * Derive a tag (group name) from the first path segment.
 * e.g., /api/leads/[id] → "Leads"
 */
function deriveTag(apiPath: string): string {
  const parts = apiPath.split("/").filter(Boolean); // ["api", "leads", "{id}"]
  if (parts.length >= 2) {
    return capitalize(parts[1]);
  }
  return "General";
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Attempt to infer auth level from code patterns.
 */
function inferAuthLevel(code: string): AuthLevel {
  if (code.includes('user.role !== "super_admin"') || code.includes("role !== 'super_admin'")) {
    return "super_admin_only";
  }
  if (code.includes("role !== 'staff'") || code.includes('role !== "staff"')) {
    return "staff_only";
  }
  // Check for admin restrictions
  if (
    code.includes('role === "super_admin"') ||
    code.includes('role === "branch_admin"') ||
    code.includes('!isAdmin')
  ) {
    // If there's also a generic auth check for non-admin users, treat as admin_only
    if (
      code.includes("!user") &&
      (code.includes("isAdmin") || code.includes("super_admin"))
    ) {
      return "admin_only";
    }
  }
  if (code.includes("!user") || code.includes('getCurrentUser')) {
    return "authenticated";
  }
  return "public";
}

/**
 * Extract exported HTTP method names from a route.ts file.
 */
function extractMethods(code: string): HttpMethod[] {
  const methods: HttpMethod[] = [];
  const validMethods: HttpMethod[] = ["GET", "POST", "PUT", "DELETE", "PATCH"];

  for (const m of validMethods) {
    // Match: `export const GET`, `export async function GET`, `export const GET =`, `export function GET`
    const pattern = new RegExp(
      `export\\s+(?:const|async\\s+function|function)\\s+${m}(?:\\s*[=:])?`,
      "m"
    );
    if (pattern.test(code)) {
      methods.push(m);
    }
  }
  return methods;
}

/**
 * Extract query parameters from searchParams.get("...") calls.
 */
function extractQueryParams(code: string): RouteParam[] {
  const params: RouteParam[] = [];
  const regex = /searchParams\.get\(["']([^"']+)["']\)/g;
  const seen = new Set<string>();

  let match;
  while ((match = regex.exec(code)) !== null) {
    const key = match[1];
    if (seen.has(key)) continue;
    seen.add(key);

    const type = inferQueryParamType(code, key);
    params.push({
      name: key,
      location: "query",
      type,
      required: false, // Most query params are optional by design
      description: `Filter by ${key}`,
      queryKey: key,
    });
  }
  return params;
}

/**
 * Try to infer the type of a query parameter from context.
 */
function inferQueryParamType(code: string, key: string): string {
  // Look for patterns like `Number(searchParams.get("key"))` or `searchParams.get("key") ?? undefined`
  const numberPattern = new RegExp(
    `Number\\([^)]*searchParams\\.get\\(["']${key}["']`,
    "i"
  );
  if (numberPattern.test(code)) return "number";

  // Look for "unassigned" string comparison
  const comparisonPattern = new RegExp(
    `searchParams\\.get\\(["']${key}["']\\)\\s*===?\\s*["']unassigned`,
    "i"
  );
  if (comparisonPattern.test(code)) return "string";

  return "string";
}

/**
 * Extract path parameter names from a filesystem path containing [param].
 */
function extractPathParamsFromPath(fsPath: string): RouteParam[] {
  const params: RouteParam[] = [];
  const relative = path.relative(API_BASE, fsPath);
  const segments = path.dirname(relative).split(path.sep);

  for (const seg of segments) {
    const match = seg.match(/^\[(.+)\]$/);
    if (match) {
      params.push({
        name: match[1],
        location: "path",
        type: "number", // All current path params are numeric IDs
        required: true,
        description: `${capitalize(match[1])} ID`,
      });
    }
  }
  return params;
}

/**
 * Extract body parameters from request.json() usage patterns.
 */
function extractBodyParams(code: string): RouteParam[] {
  const params: RouteParam[] = [];
  // Look for destructuring patterns like: `const { name, code } = await request.json()`
  // or `const { name, userId } = payload`
  // or `const payload = await request.json()` then `payload.name`

  // Pattern 1: const { ... } = await request.json()
  const destructureRegex = /(?:const|let)\s*\{([^}]+)\}\s*=\s*(?:await\s+)?request\.json\(\)/g;
  let match;
  while ((match = destructureRegex.exec(code)) !== null) {
    const keys = match[1].split(",").map((k) => k.trim().split(":")[0].trim());
    for (const key of keys) {
      if (key && !params.find((p) => p.name === key)) {
        params.push({
          name: key,
          location: "body",
          type: "string",
          required: isBodyParamRequired(code, key),
          description: `${capitalize(key)}`,
        });
      }
    }
  }

  // Pattern 2: payload.xxx (after request.json() stored in variable)
  const payloadRegex = /(?:const|let|var)\s+(\w+)\s*=\s*(?:await\s+)?request\.json\(\)/g;
  while ((match = payloadRegex.exec(code)) !== null) {
    const varName = match[1];
    const accessorRegex = new RegExp(`${varName}\\.(\\w+)\\b`, "g");
    let am;
    while ((am = accessorRegex.exec(code)) !== null) {
      const key = am[1];
      if (
        key !== "json" &&
        key !== "length" &&
        key !== "filter" &&
        key !== "map" &&
        key !== "forEach" &&
        key !== "trim" &&
        !["string", "number", "boolean", "null", "undefined", "true", "false"].includes(key) &&
        !params.find((p) => p.name === key)
      ) {
        params.push({
          name: key,
          location: "body",
          type: "string",
          required: isBodyParamRequired(code, key),
          description: `${capitalize(key)}`,
        });
      }
    }
  }

  return params;
}

function isBodyParamRequired(code: string, key: string): boolean {
  // Check for validation patterns like: `if (!name)` or `if (!value.name)`
  const requiredPattern = new RegExp(
    `!${key}\\b|!value\\.${key}\\b|!payload\\.${key}\\b`,
    "i"
  );
  // Also catch: `typeof payload?.name !== "string"` combined with empty check
  return requiredPattern.test(code);
}

/**
 * Extract response keys from NextResponse.json() calls.
 */
function extractResponseKeys(code: string): string[] {
  const keys = new Set<string>();
  // Match NextResponse.json({ ... }) content
  const jsonRegex = /NextResponse\.json\(\{([^}]+)\}\)/g;
  let match;

  while ((match = jsonRegex.exec(code)) !== null) {
    const content = match[1];
    // Extract top-level keys
    const keyRegex = /(\w+)\s*:[\s\S]/g;
    let km;
    while ((km = keyRegex.exec(content)) !== null) {
      const key = km[1];
      if (
        !["status", "headers", "error", "data", "then", "catch", "finally"].includes(key)
      ) {
        keys.add(key);
      }
    }
  }

  // Always include common keys
  if (code.includes('"data"')) keys.add("data");
  if (code.includes('"error"')) keys.add("error");

  return Array.from(keys);
}

/**
 * Extract status codes used in the file.
 */
function extractStatusCodes(code: string): number[] {
  const codes = new Set<number>();
  const regex = /status:\s*(\d{3})/g;
  let match;

  while ((match = regex.exec(code)) !== null) {
    codes.add(parseInt(match[1], 10));
  }

  // Defaults based on context
  if (code.includes("getCurrentUser") || code.includes("!user")) {
    codes.add(401); // Unauthorized
  }
  if (
    code.includes("Forbidden") ||
    code.includes('role === "super_admin"') ||
    code.includes("isAdmin")
  ) {
    codes.add(403); // Forbidden
  }
  if (code.includes("not found") || code.includes("Not found")) {
    codes.add(404);
  }
  if (code.includes("400") || code.includes("Invalid") || code.includes("required")) {
    codes.add(400);
  }
  if (code.includes("500") || code.includes("catch")) {
    codes.add(500);
  }
  // 200 is always implied
  codes.add(200);

  return Array.from(codes).sort((a, b) => a - b);
}

/**
 * Generate a summary for an endpoint based on its method and path.
 */
function generateSummary(
  method: HttpMethod,
  apiPath: string,
  code: string
): { summary: string; description: string } {
  const parts = apiPath.split("/").filter(Boolean);
  const resource = parts[2] ? capitalize(parts[2]) : "Resource";
  const hasId = apiPath.includes("{") && apiPath.includes("}");

  // Try to find a descriptive comment
  const commentMatch = code.match(/\/\/\s*(.+)$/m);
  const comment = commentMatch ? commentMatch[1].trim() : "";

  const summaries: Record<HttpMethod, string> = {
    GET: hasId ? `Get ${resource} by ID` : `List ${resource}`,
    POST: `Create ${resource}`,
    PUT: hasId ? `Update ${resource} by ID` : `Update ${resource}`,
    DELETE: hasId ? `Delete ${resource} by ID` : `Delete ${resource}`,
    PATCH: hasId ? `Patch ${resource} by ID` : `Patch ${resource}`,
  };

  return {
    summary: comment || summaries[method],
    description: comment || summaries[method],
  };
}

/**
 * Read and parse a single route.ts file.
 */
function parseRouteFile(fsPath: string): RouteFile | null {
  try {
    const code = fs.readFileSync(fsPath, "utf-8");
    const methods = extractMethods(code);

    if (methods.length === 0) return null;

    const apiPath = fsPathToApiPath(fsPath);
    const pathParams = extractPathParamsFromPath(fsPath);
    const queryParams = extractQueryParams(code);
    const tag = deriveTag(apiPath);

    const endpoints: RouteEndpoint[] = methods.map((method) => {
      const bodyParams = method === "POST" || method === "PUT" || method === "PATCH"
        ? extractBodyParams(code)
        : [];
      const responseKeys = extractResponseKeys(code);
      const statusCodes = extractStatusCodes(code);
      const auth = inferAuthLevel(code);
      const { summary, description } = generateSummary(method, apiPath, code);

      return {
        method,
        summary,
        description,
        auth,
        pathParams: pathParams.map((pp) => ({
          ...pp,
          description: `${capitalize(pp.name)} of the ${tag.slice(0, -1) || "resource"}`,
        })),
        queryParams: extractQueryParamsForMethod(method, code, queryParams),
        bodyParams,
        responseKeys,
        statusCodes,
        tags: [tag],
      };
    });

    return { fsPath, apiPath, endpoints };
  } catch (err) {
    console.error(`Error parsing ${fsPath}:`, err);
    return null;
  }
}

/**
 * For now, all query params belong to GET methods. Filter accordingly.
 * (In a more advanced version, we'd scope by method.)
 */
function extractQueryParamsForMethod(
  _method: HttpMethod,
  _code: string,
  allQueryParams: RouteParam[]
): RouteParam[] {
  return allQueryParams;
}

/**
 * Recursively walk the app/api directory and collect all route.ts files.
 */
function collectRouteFiles(dir: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectRouteFiles(fullPath));
    } else if (entry.name === "route.ts" || entry.name === "route.js") {
      results.push(fullPath);
    }
  }

  return results;
}

// ── Main ──────────────────────────────────────────────────────────────────────

function main() {
  const outDir = path.resolve(process.cwd(), "docs");
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  console.log("🔍 Scanning API routes in:", API_BASE);
  const routeFiles = collectRouteFiles(API_BASE);
  console.log(`📁 Found ${routeFiles.length} route files`);

  const routes: RouteFile[] = [];

  for (const rf of routeFiles) {
    const parsed = parseRouteFile(rf);
    if (parsed) {
      routes.push(parsed);
      const methods = parsed.endpoints.map((e) => e.method).join(", ");
      console.log(`  ${parsed.apiPath} [${methods}]`);
    }
  }

  const metadata: ApiMetadata = {
    version: "1.0.0",
    generatedAt: new Date().toISOString(),
    routes,
  };

  const metadataPath = path.join(outDir, "api-metadata.json");
  fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2), "utf-8");

  console.log(`\n✅ Metadata written to ${metadataPath}`);
  console.log(`📊 ${routes.length} route files with ${routes.reduce((s, r) => s + r.endpoints.length, 0)} endpoints`);
}

main();