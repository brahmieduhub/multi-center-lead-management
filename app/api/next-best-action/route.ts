import { NextResponse } from "next/server";
import { getSchoolById, getSchoolByName } from "@/lib/db";

type NextBestActionRequest = {
  notes: string;
  school: string;
  school_id?: number;
  interest_level: string;
  call_level: string;
  interactions_summary?: string;
};

type NextBestActionResponse = {
  next_action: string;
  reason: string;
  followup_days: number;
  priority: "high" | "medium" | "low";
};

const FALLBACK_RESPONSE: NextBestActionResponse = {
  next_action: "Call parent for a quick update",
  reason: "Follow up to maintain momentum",
  followup_days: 3,
  priority: "medium"
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function normalizeResponse(input: unknown): NextBestActionResponse {
  const raw = (input ?? {}) as Partial<NextBestActionResponse>;

  const nextAction = isNonEmptyString(raw.next_action) ? raw.next_action.trim() : FALLBACK_RESPONSE.next_action;
  const reason = isNonEmptyString(raw.reason) ? raw.reason.trim() : FALLBACK_RESPONSE.reason;

  const followupDaysRaw =
    typeof raw.followup_days === "number"
      ? raw.followup_days
      : typeof raw.followup_days === "string"
        ? Number(raw.followup_days)
        : Number.NaN;
  const followup_days = Number.isFinite(followupDaysRaw)
    ? Math.max(1, Math.round(followupDaysRaw))
    : FALLBACK_RESPONSE.followup_days;

  const priority = raw.priority === "high" || raw.priority === "medium" || raw.priority === "low"
    ? raw.priority
    : FALLBACK_RESPONSE.priority;

  return {
    next_action: nextAction,
    reason,
    followup_days,
    priority
  };
}

function parseAssistantJson(content: string): unknown {
  const trimmed = content.trim();
  if (!trimmed) throw new Error("Empty assistant response");

  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start === -1 || end === -1 || end <= start) {
      throw new Error("Assistant response did not contain JSON");
    }
    const candidate = trimmed.slice(start, end + 1);
    return JSON.parse(candidate);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<NextBestActionRequest>;
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";
    const school = typeof body.school === "string" ? body.school.trim() : "";
    const schoolIdRaw = body.school_id;
    const school_id =
      typeof schoolIdRaw === "number"
        ? schoolIdRaw
        : typeof schoolIdRaw === "string"
          ? Number(schoolIdRaw)
          : Number.NaN;
    const interest_level = typeof body.interest_level === "string" ? body.interest_level.trim() : "";
    const call_level = typeof body.call_level === "string" ? body.call_level.trim() : "";
    const interactions_summary =
      typeof body.interactions_summary === "string"
        ? body.interactions_summary.trim()
        : "";

    if (!notes || !school || !interest_level || !call_level) {
      return NextResponse.json({ error: "All fields are required." }, { status: 400 });
    }

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "Missing GROQ_API_KEY environment variable." }, { status: 500 });
    }

    const schoolRecord = Number.isFinite(school_id)
      ? await getSchoolById(school_id)
      : await getSchoolByName(school);
    const schoolContext = schoolRecord
      ? {
          name: schoolRecord.name,
          category: schoolRecord.category ?? null,
          avg_fees: schoolRecord.avgFees ?? null,
          board: schoolRecord.board ?? null,
          area: schoolRecord.area ?? null,
          affordability_segment: schoolRecord.affordabilitySegment ?? null,
          confidence: schoolRecord.confidence ?? null,
          prompt_context: schoolRecord.promptContext ?? null,
          prompt_version: schoolRecord.promptVersion ?? 1
        }
      : { name: school };

    const prompt = `Return ONLY JSON:

{
"next_action": "...",
"reason": "...",
"followup_days": number,
"priority": "high | medium | low"
}

Guidelines:

* Keep answers short and practical
* Actions: call, WhatsApp, send fee details, schedule visit
* High interest → shorter follow-up
* Low interest → low priority

Lead info:
School: ${JSON.stringify(schoolContext, null, 2)}
Last interaction: ${notes}
Interest level: ${interest_level}
Call level: ${call_level}
Previous interactions (date-wise):
${interactions_summary || "No previous interactions."}`;

    console.log("[next-best-action] request_context", {
      school_input: school,
      school_id: Number.isFinite(school_id) ? school_id : null,
      interest_level,
      call_level,
      notes_preview: notes.slice(0, 500),
      interactions_summary_preview: interactions_summary.slice(0, 1200),
      school_context: schoolContext
    });
    console.log("[next-best-action] prompt_preview", prompt.slice(0, 2000));

    const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-20b",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.2
      })
    });

    if (!groqResponse.ok) {
      const errorText = await groqResponse.text();
      return NextResponse.json(
        { error: `Groq API error: ${groqResponse.status} ${errorText}` },
        { status: 502 }
      );
    }

    const data = await groqResponse.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!isNonEmptyString(content)) {
      return NextResponse.json({ error: "Invalid response from Groq." }, { status: 502 });
    }

    let parsed: unknown;
    try {
      parsed = parseAssistantJson(content);
    } catch {
      return NextResponse.json({ error: "Could not parse AI response as JSON." }, { status: 500 });
    }

    const normalized = normalizeResponse(parsed);

    return NextResponse.json(normalized);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
