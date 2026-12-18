import { AiProviderName, generateJsonWithFallback } from "../ai/ai.provider";
import { History } from "../../models/history.model";
import { connectDB } from "../../config/db";

export interface RecommendationsInput {
  age?: number;
  goals: string[];
  conditions: string[];
  medications: string[];
  includeHistory: boolean;
}

export interface HealthRecommendationsResponse {
  riskSummary: string;
  lifestyleRecommendations: Array<{
    category: "diet" | "exercise" | "sleep" | "preventive" | "medication";
    title: string;
    advice: string;
    priority: "high" | "medium" | "low";
  }>;
  followUpSuggestions: string[];
  disclaimer: string;
  provider: AiProviderName;
}

export async function generateHealthRecommendations(
  input: RecommendationsInput,
  userId?: string
): Promise<HealthRecommendationsResponse> {
  const medications = new Set(input.medications);
  const flaggedTests: string[] = [];

  if (userId && input.includeHistory) {
    await connectDB();
    const recentHistory = await History.find({ userId })
      .sort({ uploadedAt: -1 })
      .limit(5)
      .lean();

    for (const item of recentHistory) {
      if (item.type === "prescription" && item.results?.medicines) {
        for (const med of item.results.medicines) {
          if (med.name) medications.add(med.name);
        }
      }
      if (item.type === "medical-test" && item.results?.tests) {
        for (const t of item.results.tests) {
          flaggedTests.push(
            `${t.name}: ${t.value} ${t.unit || ""}${t.critical ? " (out of range)" : " (normal)"}`
          );
        }
      }
    }
  }

  const systemInstruction = `You are Medimate, a preventive healthcare and wellness assistant.
Generate personalized, safe, evidence-based health recommendations in valid JSON matching:
{
  "riskSummary": "2-sentence overview of current health focus areas",
  "lifestyleRecommendations": [
    {
      "category": "diet" | "exercise" | "sleep" | "preventive" | "medication",
      "title": "Short actionable title",
      "advice": "1-2 practical sentences",
      "priority": "high" | "medium" | "low"
    }
  ],
  "followUpSuggestions": ["Specific follow-up checkups or questions to ask a doctor"]
}
Provide 4 to 6 high-value recommendations. Never instruct the user to stop prescribed medications without consulting their doctor.`;

  const prompt = JSON.stringify({
    age: input.age ?? null,
    goals: input.goals,
    conditions: input.conditions,
    medications: Array.from(medications),
    recentLabTests: flaggedTests.slice(0, 12),
  });

  const result = await generateJsonWithFallback<
    Omit<HealthRecommendationsResponse, "disclaimer" | "provider">
  >({
    systemInstruction,
    prompt,
    temperature: 0.3,
  });

  return {
    riskSummary:
      result.data.riskSummary ||
      "Maintain balanced nutrition, regular physical activity, and routine preventive checkups.",
    lifestyleRecommendations: Array.isArray(result.data.lifestyleRecommendations)
      ? result.data.lifestyleRecommendations
      : [],
    followUpSuggestions: Array.isArray(result.data.followUpSuggestions)
      ? result.data.followUpSuggestions
      : [],
    disclaimer:
      "These AI-generated recommendations are for informational purposes only and do not replace professional medical advice.",
    provider: result.provider,
  };
}
