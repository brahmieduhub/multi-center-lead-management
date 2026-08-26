import { NextRequest } from "next/server";
import { POST } from "@/app/api/next-best-action/route";
import * as vertexaiModule from "@/lib/vertex-ai";
import * as dbModule from "@/lib/db";

const mockGenerativeModel = {
  generateContent: jest.fn(),
};

jest.mock("@/lib/vertex-ai", () => ({
  getGenerativeModel: jest.fn(() => mockGenerativeModel),
}));

jest.mock("@/lib/db", () => ({
  getSchoolById: jest.fn(),
  getSchoolByName: jest.fn(),
}));

describe("Next Best Action API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (dbModule.getSchoolByName as jest.Mock).mockResolvedValue(null);
    (dbModule.getSchoolById as jest.Mock).mockResolvedValue(null);
  });

  test("should return a valid next best action from Vertex AI", async () => {
    const mockVertexAIResponse = {
      response: {
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    next_action: "Schedule a follow-up call",
                    reason: "Lead showed high interest",
                    followup_days: 2,
                    priority: "high",
                  }),
                },
              ],
            },
          },
        ],
      },
    };

    mockGenerativeModel.generateContent.mockResolvedValue(mockVertexAIResponse);

    const requestBody = {
      notes: "Lead inquired about fees and admission process.",
      school: "ABC School",
      interest_level: "High",
      call_level: "Connected",
      interactions_summary: "",
    };

    const request = new NextRequest(new Request("http://localhost/api/next-best-action", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    }));

    const response = await POST(request);
    const jsonResponse = await response.json();

    expect(response.status).toBe(200);
    expect(jsonResponse).toEqual({
      next_action: "Schedule a follow-up call",
      reason: "Lead showed high interest",
      followup_days: 2,
      priority: "high",
    });
    expect(mockGenerativeModel.generateContent).toHaveBeenCalledTimes(1);
    expect(mockGenerativeModel.generateContent).toHaveBeenCalledWith({
      contents: [{ role: "user", parts: [{ text: expect.any(String) }] }]
    });
  });

  test("should return fallback response on invalid Vertex AI response", async () => {
    mockGenerativeModel.generateContent.mockResolvedValue({
      response: { candidates: [{ content: { parts: [{ text: "invalid json" }] } }] },
    });

    const requestBody = {
      notes: "Lead inquired about fees and admission process.",
      school: "ABC School",
      interest_level: "High",
      call_level: "Connected",
      interactions_summary: "",
    };

    const request = new NextRequest(new Request("http://localhost/api/next-best-action", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    }));

    const response = await POST(request);
    const jsonResponse = await response.json();

    expect(response.status).toBe(500);
    expect(jsonResponse.error).toContain("Could not parse AI response as JSON.");
  });

  test("should return error if essential fields are missing", async () => {
    const requestBody = {
      notes: "", // Missing essential field
      school: "ABC School",
      interest_level: "High",
      call_level: "Connected",
      interactions_summary: "",
    };

    const request = new NextRequest(new Request("http://localhost/api/next-best-action", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
    }));

    const response = await POST(request);
    const jsonResponse = await response.json();

    expect(response.status).toBe(400);
    expect(jsonResponse.error).toContain("All fields are required.");
  });
});
