import { AiProviderName, generateJsonWithFallback } from "../ai/ai.provider";
import { History } from "../../models/history.model";
import { isDbConnected } from "../../config/db";

export interface ChatHistoryItem {
  type: "user" | "bot" | "assistant";
  content: string;
}

export interface MedicalChatResponse {
  is_medical: boolean;
  message: string;
  category: "general" | "diagnosis" | "medication" | "lifestyle";
  urgency: "low" | "moderate" | "urgent";
  disclaimer?: string;
  provider: AiProviderName;
}

interface RawChatJson {
  is_medical?: boolean;
  message?: string;
  category?: "general" | "diagnosis" | "medication" | "lifestyle";
  urgency?: "low" | "moderate" | "urgent";
}

async function getOptionalPatientContext(userId?: string): Promise<string> {
  if (!userId || !isDbConnected()) return "";

  try {
    const recent = await History.find({ userId })
      .sort({ uploadedAt: -1 })
      .limit(3)
      .lean();

    if (recent.length === 0) return "";

    const meds = new Set<string>();
    const abnormalTests: string[] = [];

    for (const entry of recent) {
      if (entry.type === "prescription" && entry.results?.medicines) {
        for (const m of entry.results.medicines) {
          if (m.name) meds.add(`${m.name}${m.dosage ? ` (${m.dosage})` : ""}`);
        }
      }
      if (entry.type === "medical-test" && entry.results?.tests) {
        for (const t of entry.results.tests) {
          if (t.critical) {
            abnormalTests.push(`${t.name}: ${t.value} ${t.unit || ""}`.trim());
          }
        }
      }
    }

    const parts: string[] = [];
    if (meds.size > 0) {
      parts.push(`Recent saved medications: ${Array.from(meds).slice(0, 8).join(", ")}`);
    }
    if (abnormalTests.length > 0) {
      parts.push(`Recent flagged lab results: ${abnormalTests.slice(0, 6).join("; ")}`);
    }

    return parts.length > 0 ? `\nPatient Context:\n${parts.join("\n")}\n` : "";
  } catch {
    return "";
  }
}

/**
 * Single-call clinical chatbot (replaces 3 sequential Gemini calls in old Flask backend).
 * Automatically detects language & dialect (including Arabic dialects), evaluates medical relevance,
 * checks emergency red flags, and responds warmly in the user's exact language/dialect.
 */
export async function handleMedicalChat(
  message: string,
  chatHistory: ChatHistoryItem[] = [],
  userId?: string
): Promise<MedicalChatResponse> {
  const recentHistory = chatHistory.slice(-6);
  const formattedHistory = recentHistory
    .map((m) => `${m.type.toUpperCase()}: ${m.content}`)
    .join("\n");

  const patientContext = await getOptionalPatientContext(userId);

  const systemInstruction = `You are Medimate, a warm, accurate, and safety-conscious AI medical assistant.
Always respond in the EXACT same language and dialect as the user's latest message (for example, Egyptian Arabic, Gulf Arabic, Modern Standard Arabic, English, French, etc.).
You MUST return ONLY a valid JSON object matching this schema:
{
  "is_medical": boolean,
  "category": "general" | "diagnosis" | "medication" | "lifestyle",
  "urgency": "low" | "moderate" | "urgent",
  "message": "string"
}

Rules:
1. Decide whether the current message OR ongoing conversation context is medical/health-related (symptoms, medications, lab results, nutrition, mental health, wellness, preventive care).
2. If NOT medical: set "is_medical": false, "category": "general", "urgency": "low", and write a brief, polite 1-sentence reply in the user's dialect guiding them toward health or medical questions.
3. If medical: set "is_medical": true, choose the best category, assess urgency:
   - Set "urgency": "urgent" for red-flag symptoms (chest pain, difficulty breathing, stroke signs, severe allergic reaction, suicidal ideation, severe uncontrolled bleeding) and immediately instruct them to seek emergency medical care.
   - Otherwise explain possible causes briefly, suggest practical safe next steps (or OTC/home care if mild), and advise consulting a qualified clinician when appropriate.
4. Keep responses concise, empathetic, clear, and well-structured without diagnosing definitively.`;

  const prompt = `${patientContext}${
    formattedHistory
      ? `Recent Conversation History:\n${formattedHistory}\n\n`
      : ""
  }Current User Message:\n"${message}"`;

  const result = await generateJsonWithFallback<RawChatJson>({
    systemInstruction,
    prompt,
    temperature: 0.3,
  });

  const isMedical = Boolean(result.data.is_medical);
  const validCategories = ["general", "diagnosis", "medication", "lifestyle"] as const;
  const category = validCategories.includes(
    result.data.category as (typeof validCategories)[number]
  )
    ? (result.data.category as MedicalChatResponse["category"])
    : "general";

  const validUrgency = ["low", "moderate", "urgent"] as const;
  const urgency = validUrgency.includes(
    result.data.urgency as (typeof validUrgency)[number]
  )
    ? (result.data.urgency as MedicalChatResponse["urgency"])
    : "low";

  return {
    is_medical: isMedical,
    message:
      result.data.message?.trim() ||
      "I'm here to help with your medical and health questions. Could you please share a bit more detail?",
    category,
    urgency,
    ...(isMedical
      ? {
          disclaimer:
            "Medimate provides general health information and does not replace professional medical advice, diagnosis, or treatment.",
        }
      : {}),
    provider: result.provider,
  };
}
