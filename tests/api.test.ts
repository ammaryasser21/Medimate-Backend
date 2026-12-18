import { beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_secret_key_that_is_at_least_32_characters_long";
process.env.GROQ_API_KEY = "test-groq-key";
process.env.OPENROUTER_API_KEY = "test-openrouter-key";
process.env.GEMINI_API_KEY = "";
delete process.env.ALLOW_PUBLIC_AI;

const mockCallGroq = vi.fn();
const mockCallOpenRouter = vi.fn();
const mockCallGemini = vi.fn();

vi.mock("../src/services/ai/groq.client", () => ({
  isGroqConfigured: () => Boolean(process.env.GROQ_API_KEY),
  callGroq: (...args: unknown[]) => mockCallGroq(...args),
}));

vi.mock("../src/services/ai/openrouter.client", () => ({
  isOpenRouterConfigured: () => Boolean(process.env.OPENROUTER_API_KEY),
  callOpenRouter: (...args: unknown[]) => mockCallOpenRouter(...args),
}));

vi.mock("../src/services/ai/gemini.client", () => ({
  isGeminiConfigured: () => Boolean(process.env.GEMINI_API_KEY),
  callGemini: (...args: unknown[]) => mockCallGemini(...args),
}));

import { createApp } from "../src/app";
import { parseAiJson } from "../src/services/ai/ai.provider";

const app = createApp();

function makeToken(payload: {
  userId: string;
  email: string;
  Role: "User" | "Admin";
}) {
  return jwt.sign(payload, process.env.JWT_SECRET!, { expiresIn: "1h" });
}

const patientToken = makeToken({
  userId: "507f1f77bcf86cd799439011",
  email: "patient@example.com",
  Role: "User",
});

describe("Medimate Unified API", () => {
  beforeAll(() => {
    vi.clearAllMocks();
  });

  describe("Health & Routing", () => {
    it("GET /health returns service status and AI provider readiness", async () => {
      const res = await request(app).get("/health");
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("ok");
      expect(res.body.service).toBe("medimate-api");
      expect(res.body.aiProviders).toEqual({
        groq: true,
        openrouter: true,
        gemini: false,
      });
    });

    it("GET /api/test matches legacy health contract", async () => {
      const res = await request(app).get("/api/test");
      expect(res.status).toBe(200);
      expect(res.body.message).toBe("Server is running correctly!");
    });

    it("returns structured 404 for unknown routes", async () => {
      const res = await request(app).get("/api/does-not-exist");
      expect(res.status).toBe(404);
      expect(res.body.Status).toBe("Failed");
    });

    it("GET /api/keepalive rejects unauthorized requests when CRON_SECRET is set", async () => {
      process.env.CRON_SECRET = "super_secret_cron_token_1234";
      try {
        const res = await request(app).get("/api/keepalive");
        expect(res.status).toBe(401);
      } finally {
        delete process.env.CRON_SECRET;
      }
    });
  });

  describe("Auth & RBAC Security Guards", () => {
    it("rejects weak passwords and invalid gender on /api/register", async () => {
      const res = await request(app).post("/api/register").send({
        username: "ab",
        email: "bad-email",
        gender: "Other",
        password: "short",
      });
      expect(res.status).toBe(400);
      expect(res.body.Status).toBe("Failed");
    });

    it("blocks unauthenticated access to GET /api/users", async () => {
      const res = await request(app).get("/api/users");
      expect(res.status).toBe(401);
    });

    it("blocks non-Admin users from listing all users on GET /api/users", async () => {
      const res = await request(app)
        .get("/api/users")
        .set("Authorization", `Bearer ${patientToken}`);
      expect(res.status).toBe(403);
    });

    it("blocks unauthenticated access to /api/history", async () => {
      const res = await request(app).get("/api/history");
      expect(res.status).toBe(401);
    });

    it("rejects malformed ObjectId on DELETE /api/history/:id", async () => {
      const res = await request(app)
        .delete("/api/history/not-a-valid-objectid")
        .set("Authorization", `Bearer ${patientToken}`);
      expect(res.status).toBe(400);
    });

    it("blocks unauthenticated access to all 4 AI endpoints (/chat, /extract-prescriptions, /extract-medical-tests, /drug-interactions)", async () => {
      const [chatRes, rxRes, labRes, ddiRes] = await Promise.all([
        request(app).post("/chat").send({ message: "hello" }),
        request(app).post("/extract-prescriptions"),
        request(app).post("/extract-medical-tests"),
        request(app)
          .post("/drug-interactions")
          .send({ primary_drug: "Simvastatin", related_drugs: ["Warfarin"] }),
      ]);

      expect(chatRes.status).toBe(401);
      expect(rxRes.status).toBe(401);
      expect(labRes.status).toBe(401);
      expect(ddiRes.status).toBe(401);
    });
  });

  describe("AI Provider Utilities & Automatic Fallback", () => {
    it("parseAiJson parses markdown-fenced JSON cleanly", () => {
      const parsed = parseAiJson<{ ok: boolean }>(
        "```json\n{\"ok\": true}\n```"
      );
      expect(parsed).toEqual({ ok: true });
    });

    it("POST /chat uses Groq primary when healthy", async () => {
      mockCallGroq.mockResolvedValueOnce(
        JSON.stringify({
          is_medical: true,
          category: "diagnosis",
          urgency: "low",
          message: "Mild headaches are often caused by dehydration or tension.",
        })
      );

      const res = await request(app)
        .post("/chat")
        .set("Authorization", `Bearer ${patientToken}`)
        .send({
          message: "I have a mild headache since this morning",
          chat_history: [],
        });

      expect(res.status).toBe(200);
      expect(res.body.is_medical).toBe(true);
      expect(res.body.provider).toBe("groq");
      expect(res.body.disclaimer).toBeDefined();
      expect(mockCallGroq).toHaveBeenCalledTimes(1);
      expect(mockCallOpenRouter).not.toHaveBeenCalled();
    });

    it("POST /chat automatically falls back to OpenRouter when Groq returns 429", async () => {
      mockCallGroq.mockRejectedValueOnce(new Error("429 Quota exceeded"));
      mockCallOpenRouter.mockResolvedValueOnce(
        JSON.stringify({
          is_medical: true,
          category: "medication",
          urgency: "low",
          message: "Take ibuprofen with food to minimize stomach irritation.",
        })
      );

      const res = await request(app)
        .post("/chat")
        .set("Authorization", `Bearer ${patientToken}`)
        .send({
          message: "Should I take ibuprofen with food?",
        });

      expect(res.status).toBe(200);
      expect(res.body.provider).toBe("openrouter");
      expect(res.body.category).toBe("medication");
      expect(mockCallGroq).toHaveBeenCalledTimes(1);
      expect(mockCallOpenRouter).toHaveBeenCalledTimes(1);
    });

    it("POST /chat rejects empty message", async () => {
      const res = await request(app)
        .post("/chat")
        .set("Authorization", `Bearer ${patientToken}`)
        .send({ message: "   " });
      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });
  });

  describe("Multimodal OCR Endpoints", () => {
    it("POST /extract-prescriptions rejects request with no file", async () => {
      const res = await request(app)
        .post("/extract-prescriptions")
        .set("Authorization", `Bearer ${patientToken}`);
      expect(res.status).toBe(400);
      expect(res.body.error).toContain("No file uploaded");
    });

    it("POST /extract-prescriptions extracts structured medications from uploaded image", async () => {
      mockCallGroq.mockResolvedValueOnce(
        JSON.stringify({
          prescriptions: [
            {
              id: 1,
              name: "Amoxicillin",
              confidence: 0.96,
              possibleMatches: ["Amoxicillin 500mg"],
              dosage: "500mg",
              frequency: "3 times daily",
              duration: "7 days",
              instructions: ["Take with food"],
              warnings: ["Complete full course"],
              category: "Antibiotic",
              timeOfDay: "multiple",
              withFood: true,
              withWater: true,
            },
          ],
        })
      );

      const fakePng = Buffer.from("89504e470d0a1a0a", "hex");
      const res = await request(app)
        .post("/extract-prescriptions")
        .set("Authorization", `Bearer ${patientToken}`)
        .attach("file", fakePng, {
          filename: "rx.png",
          contentType: "image/png",
        });

      expect(res.status).toBe(200);
      expect(res.body.prescriptions).toHaveLength(1);
      expect(res.body.prescriptions[0].name).toBe("Amoxicillin");
      expect(res.body.provider).toBe("groq");
    });

    it("POST /extract-medical-tests computes critical flag, category, and percentile", async () => {
      mockCallGroq.mockResolvedValueOnce(
        JSON.stringify({
          medical_tests: [
            {
              name: "Hemoglobin",
              value: 14.0,
              unit: "g/dL",
              normalRange: { min: 12.0, max: 16.0 },
              interpretation: "Your hemoglobin is comfortably within normal range.",
            },
            {
              name: "Fasting Glucose",
              value: 145,
              unit: "mg/dL",
              normalRange: { min: 70, max: 99 },
              interpretation: "Your fasting glucose is elevated above normal.",
            },
          ],
        })
      );

      const fakePdf = Buffer.from("%PDF-1.4 sample");
      const res = await request(app)
        .post("/extract-medical-tests")
        .set("Authorization", `Bearer ${patientToken}`)
        .attach("file", fakePdf, {
          filename: "cbc.pdf",
          contentType: "application/pdf",
        });

      expect(res.status).toBe(200);
      expect(res.body.medical_tests).toHaveLength(2);
      expect(res.body.medical_tests[0]).toMatchObject({
        name: "Hemoglobin",
        critical: false,
        category: "Hematology",
        percentile: 50,
      });
      expect(res.body.medical_tests[1]).toMatchObject({
        name: "Fasting Glucose",
        critical: true,
        category: "Diabetes",
      });
    });
  });

  describe("Clinical Drug Interactions & Autocomplete Validation", () => {
    it("POST /drug-interactions validates required fields", async () => {
      const res = await request(app)
        .post("/drug-interactions")
        .set("Authorization", `Bearer ${patientToken}`)
        .send({
          primary_drug: "Simvastatin",
          related_drugs: [],
        });
      expect(res.status).toBe(400);
    });

    it("GET /medicines/autocomplete requires query parameter q", async () => {
      const res = await request(app).get("/medicines/autocomplete");
      expect(res.status).toBe(400);
    });
  });
});
