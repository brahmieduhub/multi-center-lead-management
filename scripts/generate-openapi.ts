#!/usr/bin/env node
/**
 * OpenAPI Document Generator
 *
 * Reads the API metadata JSON produced by scripts/api-metadata.ts and
 * produces a complete OpenAPI 3.0.3 specification document.
 */

import * as fs from "fs";
import * as path from "path";
import type {
  ApiMetadata,
  RouteFile,
  RouteEndpoint,
  RouteParam,
  HttpMethod,
  AuthLevel,
} from "./api-metadata";

// ── Types ────────────────────────────────────────────────────────────────────

interface OpenApiSpec {
  openapi: string;
  info: {
    title: string;
    description: string;
    version: string;
    contact?: { name: string; email: string };
  };
  servers: { url: string; description: string }[];
  paths: Record<string, Record<string, OpenApiOperation>>;
  components: {
    securitySchemes: Record<string, SecurityScheme>;
    schemas: Record<string, object>;
  };
  tags: { name: string; description: string }[];
}

interface SecurityScheme {
  type: "http" | "apiKey";
  scheme?: string;
  in?: string;
  name?: string;
  description?: string;
}

interface OpenApiOperation {
  summary: string;
  description: string;
  tags: string[];
  operationId: string;
  parameters: OpenApiParameter[];
  requestBody?: OpenApiRequestBody;
  responses: Record<string, OpenApiResponse>;
  security: Record<string, string[]>[];
  deprecated?: boolean;
}

interface OpenApiParameter {
  name: string;
  in: "path" | "query" | "header" | "cookie";
  description: string;
  required: boolean;
  schema: {
    type: string;
    format?: string;
  };
  deprecated?: boolean;
}

interface OpenApiRequestBody {
  description: string;
  required: boolean;
  content: Record<string, { schema: object }>;
}

interface OpenApiResponse {
  description: string;
  content?: Record<string, { schema: object }>;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const STATUS_DESCRIPTIONS: Record<string, string> = {
  "200": "Successful response",
  "201": "Created successfully",
  "204": "No content",
  "400": "Bad request - invalid input",
  "401": "Not authenticated",
  "403": "Forbidden - insufficient permissions",
  "404": "Resource not found",
  "409": "Conflict - resource already exists",
  "422": "Unprocessable entity",
  "500": "Internal server error",
  "502": "Bad gateway - upstream API error",
};

const AUTH_SCHEME: Record<AuthLevel, string> = {
  public: "none",
  authenticated: "cookie",
  admin_only: "cookie",
  super_admin_only: "cookie",
  staff_only: "cookie",
};

const AUTH_DESCRIPTION: Record<AuthLevel, string> = {
  public: "No authentication required",
  authenticated: "Any authenticated user",
  admin_only: "Admin users (super_admin or branch_admin)",
  super_admin_only: "Super admin only",
  staff_only: "Staff users only",
};

function apiTypeToOpenApiType(type: string): string {
  const map: Record<string, string> = {
    string: "string",
    number: "integer",
    boolean: "boolean",
    object: "object",
    array: "array",
  };
  return map[type] || "string";
}

function apiTypeToFormat(type: string): string | undefined {
  if (type === "number") return "int64";
  return undefined;
}

function buildOperationId(method: HttpMethod, apiPath: string): string {
  // Convert /api/leads/{id}/interactions → leads_{id}_interactions
  const clean = apiPath
    .replace(/^\/api\//, "")
    .replace(/\{(\w+)\}/g, "by_$1")
    .replace(/\//g, "_")
    .replace(/-/g, "_");

  return `${method.toLowerCase()}_${clean}`;
}

function buildResponseSchema(
  statusCode: number,
  responseKeys: string[],
  _method: HttpMethod
): object {
  if (statusCode >= 400) {
    return {
      type: "object",
      properties: {
        error: {
          type: "string",
          description: "Error message",
        },
      },
      required: ["error"],
    };
  }

  if (responseKeys.length === 0) {
    return {
      type: "object",
      properties: {
        ok: {
          type: "boolean",
          description: "Operation success indicator",
        },
      },
    };
  }

  const properties: Record<string, object> = {};

  for (const key of responseKeys) {
    // Infer schema shape from common response key names
    if (key === "data" || key === "leads" || key === "branches" || key === "users") {
      properties[key] = {
        type: "array",
        items: {
          type: "object",
          description: `${key} item`,
        },
        description: `List of ${key}`,
      };
    } else if (key === "total") {
      properties[key] = { type: "integer", description: "Total count" };
    } else if (key === "page" || key === "pageSize") {
      properties[key] = { type: "integer", description: "Pagination info" };
    } else if (
      key === "error" ||
      key === "message" ||
      key === "stack" ||
      key === "name"
    ) {
      properties[key] = { type: "string" };
    } else if (key === "ok" || key === "success") {
      properties[key] = { type: "boolean" };
    } else if (key === "created" || key === "assigned" || key === "totalLeads") {
      properties[key] = { type: "integer" };
    } else {
      properties[key] = {
        type: "object",
        description: key,
      };
    }
  }

  return {
    type: "object",
    properties,
  };
}

// ── Main generator ────────────────────────────────────────────────────────────

function main() {
  const metadataPath = path.resolve(process.cwd(), "docs", "api-metadata.json");
  const outPath = path.resolve(process.cwd(), "docs", "openapi.json");

  if (!fs.existsSync(metadataPath)) {
    console.error("❌ Metadata file not found. Run `npm run api:metadata` first.");
    process.exit(1);
  }

  const metadata: ApiMetadata = JSON.parse(
    fs.readFileSync(metadataPath, "utf-8")
  );

  // Collect unique tags
  const tagSet = new Map<string, string>();
  for (const route of metadata.routes) {
    for (const ep of route.endpoints) {
      for (const tag of ep.tags) {
        if (!tagSet.has(tag)) {
          tagSet.set(tag, `Operations related to ${tag}`);
        }
      }
    }
  }

  const spec: OpenApiSpec = {
    openapi: "3.0.3",
    info: {
      title: "Lead Processing Agent API",
      description:
        "Complete REST API for the Lead Processing Agent system.\n\n" +
        "This API supports lead management, call list operations, branch administration,\n" +
        "user management, reporting, and AI-powered next-best-action recommendations.\n\n" +
        "## Authentication\n\n" +
        "Most endpoints require a valid session cookie obtained via `POST /api/auth/login`.\n" +
        "Admin-only endpoints require `super_admin` or `branch_admin` role.\n\n" +
        "### Roles\n" +
        "- **super_admin**: Full system access\n" +
        "- **branch_admin**: Branch-level administration\n" +
        "- **staff**: Lead management and call list operations",
      version: metadata.version,
      contact: {
        name: "Lead Processing Agent Team",
        email: "admin@brahmieduhub.in",
      },
    },
    servers: [
      {
        url: "https://lead-processing-agent.vercel.app",
        description: "Production server",
      },
      {
        url: "http://localhost:3000",
        description: "Local development",
      },
    ],
    paths: {},
    components: {
      securitySchemes: {
        sessionCookie: {
          type: "apiKey",
          in: "cookie",
          name: "session",
          description:
            "Session cookie obtained from POST /api/auth/login. " +
            "Use the `session` cookie value for authentication.",
        },
      },
      schemas: {
        Error: {
          type: "object",
          properties: {
            error: { type: "string", description: "Error message" },
          },
          required: ["error"],
        },
        Pagination: {
          type: "object",
          properties: {
            page: { type: "integer", description: "Current page number" },
            pageSize: { type: "integer", description: "Items per page" },
            total: { type: "integer", description: "Total items count" },
          },
        },
      },
    },
    tags: Array.from(tagSet.entries()).map(([name, description]) => ({
      name,
      description,
    })),
  };

  // Build paths
  for (const route of metadata.routes) {
    const pathItem: Record<string, OpenApiOperation> = {};

    for (const ep of route.endpoints) {
      const operationId = buildOperationId(ep.method, route.apiPath);
      const parameters: OpenApiParameter[] = [];

      // Path parameters
      for (const pp of ep.pathParams) {
        parameters.push({
          name: pp.name,
          in: "path",
          description: pp.description,
          required: true,
          schema: {
            type: apiTypeToOpenApiType(pp.type),
            format: apiTypeToFormat(pp.type),
          },
        });
      }

      // Query parameters
      for (const qp of ep.queryParams) {
        parameters.push({
          name: qp.name,
          in: "query",
          description: qp.description,
          required: qp.required,
          schema: {
            type: apiTypeToOpenApiType(qp.type),
          },
        });
      }

      // Build operation
      const operation: OpenApiOperation = {
        summary: ep.summary,
        description:
          `**Auth:** ${AUTH_DESCRIPTION[ep.auth]}\n\n` +
          `${ep.description}\n\n` +
          `### Status Codes\n` +
          ep.statusCodes
            .map((sc) => `- **${sc}**: ${STATUS_DESCRIPTIONS[String(sc)] || "Unknown"}`)
            .join("\n"),
        tags: ep.tags,
        operationId,
        parameters,
        responses: {} as Record<string, OpenApiResponse>,
        security: ep.auth === "public" ? [] : [{ sessionCookie: [] }],
      };

      // Request body for mutating methods
      if (
        ep.bodyParams.length > 0 &&
        (ep.method === "POST" || ep.method === "PUT" || ep.method === "PATCH")
      ) {
        const bodyProperties: Record<string, object> = {};
        const bodyRequired: string[] = [];

        for (const bp of ep.bodyParams) {
          bodyProperties[bp.name] = {
            type: apiTypeToOpenApiType(bp.type),
            description: bp.description,
          };
          if (bp.required) {
            bodyRequired.push(bp.name);
          }
        }

        operation.requestBody = {
          description: "Request payload",
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: bodyProperties,
                ...(bodyRequired.length > 0 ? { required: bodyRequired } : {}),
              },
            },
          },
        };
      }

      // Build responses for all detected status codes
      for (const sc of ep.statusCodes) {
        const responseSchema = buildResponseSchema(sc, ep.responseKeys, ep.method);
        const response: OpenApiResponse = {
          description: STATUS_DESCRIPTIONS[String(sc)] || `Status ${sc}`,
        };

        if (sc < 300) {
          response.content = {
            "application/json": {
              schema: responseSchema,
            },
          };
        } else {
          response.content = {
            "application/json": {
              schema: responseSchema,
            },
          };
        }

        operation.responses[String(sc)] = response;
      }

      // Ensure at minimum a 200 response exists
      if (!operation.responses["200"] && !operation.responses["201"]) {
        operation.responses["200"] = {
          description: "Successful response",
          content: {
            "application/json": {
              schema: { type: "object" },
            },
          },
        };
      }

      pathItem[ep.method.toLowerCase()] = operation;
    }

    // Normalize API path for OpenAPI (already using {param} format)
    spec.paths[route.apiPath] = pathItem;
  }

  // Write output
  fs.writeFileSync(outPath, JSON.stringify(spec, null, 2), "utf-8");
  console.log(`\n✅ OpenAPI spec written to ${outPath}`);

  // Summary
  const pathCount = Object.keys(spec.paths).length;
  const operationCount = Object.values(spec.paths).reduce(
    (sum, path) => sum + Object.keys(path).length,
    0
  );
  console.log(`📊 ${pathCount} paths, ${operationCount} operations`);

  // Write a handy HTML viewer
  const htmlViewer = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>API Documentation - Lead Processing Agent</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css">
  <style>
    body { margin: 0; background: #fafafa; }
    .topbar { display: none; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    SwaggerUIBundle({
      url: './openapi.json',
      dom_id: '#swagger-ui',
      presets: [
        SwaggerUIBundle.presets.apis,
        SwaggerUIBundle.SwaggerUIStandalonePreset
      ],
      layout: "BaseLayout",
      deepLinking: true,
      showExtensions: true,
      showCommonExtensions: true
    });
  </script>
</body>
</html>`;

  const htmlPath = path.resolve(process.cwd(), "docs", "index.html");
  fs.writeFileSync(htmlPath, htmlViewer, "utf-8");
  console.log(`📄 HTML viewer written to ${htmlPath}`);
}

main();