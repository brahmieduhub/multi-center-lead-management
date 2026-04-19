"use client";

import { useMemo, useState } from "react";

type NextBestActionResult = {
  next_action: string;
  reason: string;
  followup_days: number;
  priority: "high" | "medium" | "low";
};

type ApiErrorResponse = {
  error?: string;
};

const initialForm = {
  notes: "Parent interested in IIT coaching but wants to discuss fees with spouse. Asked to call next week.",
  school: "Pioneer Public School",
  interest_level: "high",
  call_level: "connected"
};

export default function NextBestAction() {
  const [notes, setNotes] = useState(initialForm.notes);
  const [school, setSchool] = useState(initialForm.school);
  const [interestLevel, setInterestLevel] = useState(initialForm.interest_level);
  const [callLevel, setCallLevel] = useState(initialForm.call_level);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<NextBestActionResult | null>(null);

  const followupDate = useMemo(() => {
    if (!result) return null;
    const target = new Date();
    target.setDate(target.getDate() + result.followup_days);
    return target.toISOString().slice(0, 10);
  }, [result]);

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/next-best-action", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          notes,
          school,
          interest_level: interestLevel,
          call_level: callLevel
        })
      });

      if (!response.ok) {
        const payload = (await response.json()) as ApiErrorResponse;
        throw new Error(payload.error ?? "Failed to generate next action.");
      }

      const payload = (await response.json()) as NextBestActionResult;
      setResult(payload);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-gray-900">Next Best Action Assistant</h2>
      <p className="mt-1 text-sm text-gray-600">Generate a practical follow-up action for your telecalling lead.</p>

      <div className="mt-5 space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Notes</label>
          <textarea
            className="w-full rounded-md border border-gray-300 p-2 text-sm focus:border-gray-500 focus:outline-none"
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">School</label>
          <input
            className="w-full rounded-md border border-gray-300 p-2 text-sm focus:border-gray-500 focus:outline-none"
            value={school}
            onChange={(e) => setSchool(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Interest Level</label>
            <input
              className="w-full rounded-md border border-gray-300 p-2 text-sm focus:border-gray-500 focus:outline-none"
              value={interestLevel}
              onChange={(e) => setInterestLevel(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Call Level</label>
            <input
              className="w-full rounded-md border border-gray-300 p-2 text-sm focus:border-gray-500 focus:outline-none"
              value={callLevel}
              onChange={(e) => setCallLevel(e.target.value)}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading}
          className="inline-flex items-center rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Generating..." : "Generate Next Action"}
        </button>
      </div>

      {error && (
        <p className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {result && (
        <div className="mt-5 rounded-md border border-gray-200 bg-gray-50 p-4 text-sm">
          <p><span className="font-semibold">Action:</span> {result.next_action}</p>
          <p className="mt-2"><span className="font-semibold">Reason:</span> {result.reason}</p>
          <p className="mt-2"><span className="font-semibold">Follow-up (days):</span> {result.followup_days}</p>
          <p className="mt-2"><span className="font-semibold">Priority:</span> {result.priority}</p>
          <p className="mt-2"><span className="font-semibold">Follow-up Date (auto):</span> {followupDate}</p>
        </div>
      )}
    </div>
  );
}
