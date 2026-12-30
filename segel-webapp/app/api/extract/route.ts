import { NextRequest, NextResponse } from "next/server";
import { normalizeExtraction } from "@/lib/ai/normalize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
// Gemini vision calls can be slow under load; give the function room but stay
// under the 60s ceiling so the client always gets a clean answer.
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" };

// Ordered list of models to try. Override with GEMINI_MODELS="model-a,model-b".
// Benchmarked Dec 2026: the lite model answers in ~2s; full "flash" models took
// 45-220s under load (and gemini-flash-latest often returns 503), so they are
// only hedged backups.
const DEFAULT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.8-flash"];
const MODELS = (process.env.GEMINI_MODELS || DEFAULT_MODELS.join(","))
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

// If the current model hasn't answered after this long, start the next one in
// parallel and keep whichever answers first.
const HEDGE_AFTER_MS = Number(process.env.GEMINI_HEDGE_MS) || 10_000;
// Hard ceiling for the whole extraction.
const TOTAL_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 55_000;
const MAX_BASE64_CHARS = 10 * 1024 * 1024; // ~7.5 MB image
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);

const SYSTEM_PROMPT = `You are an expert clinical pharmacist and medical document parser specialized in deciphering handwritten medical prescriptions, doctor orders, and lab reports (particularly Egyptian and Middle Eastern clinic prescriptions in English and Arabic).

HANDWRITING RULES:
1. Doctors often write drug names in fast, cursive, or abbreviated English script. Use pharmacological context (dose, form, frequency, specialty) to identify the intended drug.
2. Common regional brands: Augmentin, Curam, Hibiotic, Megamox, Panadol, Cetal, Congestal, Brufen, Ketofan, Cataflam, Voltaren, Antinal, Flagyl, Concor, Capoten, Crestor, Ator, Lipitor, Glucophage, Amaryl, Janumet, Forxiga, Jardiance, Nexium, Controloc, Gastrazole, Zithromax, Klacid, Ciprofar, Suprax.
3. Frequencies like "1x3" mean one unit three times daily; "1x2" twice daily; "1x1" once daily. Keep the doctor's notation in "frequency" and you may add the plain meaning in parentheses.
4. If a word is hard to read, give your best guess with a lower confidence (0.4-0.7) so the patient can confirm it. Only list a line in illegible_regions if you truly cannot guess it.
5. Never invent medications, values, doctors or dates that are not on the page. Use null / empty strings when absent.
6. Confidence values are decimals from 0.0 to 1.0. Dates are YYYY-MM-DD.
7. If the image is not a medical document, return document_type "other" with empty lists and a short note in illegible_regions.`;

// Gemini structured-output schema (OpenAPI subset). Forces valid, complete JSON.
const str = { type: "STRING" };
const strN = { type: "STRING", nullable: true };
const num = { type: "NUMBER" };
const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    document_type: { type: "STRING", enum: ["prescription", "lab_report", "scan", "discharge_summary", "other"] },
    document_date: strN,
    date_confidence: num,
    issuer: {
      type: "OBJECT",
      properties: { doctor_name: strN, facility: strN, specialty: strN },
    },
    language: { type: "STRING", enum: ["ar", "en", "mixed"] },
    overall_confidence: num,
    medications: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          drug_name: str,
          generic_name_guess: str,
          dose: str,
          frequency: str,
          route: str,
          course_length_days: { type: "INTEGER", nullable: true },
          confidence: num,
        },
        required: ["drug_name", "dose", "frequency", "confidence"],
      },
    },
    lab_results: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          test_name: str,
          value: str,
          unit: str,
          reference_range: str,
          flag: { type: "STRING", enum: ["normal", "abnormal", "unknown"] },
          confidence: num,
        },
        required: ["test_name", "value", "confidence"],
      },
    },
    diagnosis_mentions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          condition: str,
          status_guess: { type: "STRING", enum: ["active", "resolved", "chronic", "unknown"] },
          confidence: num,
        },
        required: ["condition", "confidence"],
      },
    },
    scan_findings: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { region: str, finding: str, confidence: num },
      },
    },
    illegible_regions: { type: "ARRAY", items: str },
  },
  required: ["document_type", "overall_confidence", "medications", "lab_results", "diagnosis_mentions"],
};

class ModelError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

function thinkingConfigFor(model: string): Record<string, unknown> | undefined {
  // Low reasoning keeps latency down while still helping with messy handwriting.
  if (/^gemini-2\.5-flash/.test(model)) return { thinkingBudget: 512 };
  if (/^gemini-[3-9]/.test(model)) return { thinkingLevel: "low" };
  return undefined;
}

async function callModel(
  model: string,
  apiKey: string,
  imageBase64: string,
  mimeType: string,
  signal: AbortSignal
): Promise<unknown> {
  const generationConfig: Record<string, unknown> = {
    responseMimeType: "application/json",
    responseSchema: RESPONSE_SCHEMA,
    temperature: 0.1,
    maxOutputTokens: 4096,
  };
  const thinking = thinkingConfigFor(model);

  const send = (cfg: Record<string, unknown>) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      cache: "no-store",
      signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [
          {
            role: "user",
            parts: [
              { inline_data: { mime_type: mimeType, data: imageBase64 } },
              { text: "Extract the structured medical data from this document." },
            ],
          },
        ],
        generationConfig: cfg,
        safetySettings: [
          "HARM_CATEGORY_HARASSMENT",
          "HARM_CATEGORY_HATE_SPEECH",
          "HARM_CATEGORY_SEXUALLY_EXPLICIT",
          "HARM_CATEGORY_DANGEROUS_CONTENT",
        ].map((category) => ({ category, threshold: "BLOCK_NONE" })),
      }),
    });

  let res = await send(thinking ? { ...generationConfig, thinkingConfig: thinking } : generationConfig);
  // Some models reject a thinking setting; retry once without it.
  if (res.status === 400 && thinking) {
    const body = await res.text();
    if (/think/i.test(body)) res = await send(generationConfig);
    else throw new ModelError(`${model}: ${body.slice(0, 300)}`, 400);
  }
  if (!res.ok) {
    const body = await res.text();
    throw new ModelError(`${model} ${res.status}: ${body.slice(0, 300)}`, res.status);
  }

  const data = await res.json();
  const parts: Array<{ text?: string; thought?: boolean }> = data?.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("")
    .trim();
  if (!text) {
    const reason = data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason || "empty";
    throw new ModelError(`${model}: no content (${reason})`, 502);
  }
  return parseJsonLoose(text);
}

function parseJsonLoose(text: string): unknown {
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first !== -1 && last > first) return JSON.parse(cleaned.slice(first, last + 1));
    throw new ModelError("Model returned invalid JSON", 502);
  }
}

/**
 * Hedged extraction: start the first model; if it fails, or is still running after
 * HEDGE_AFTER_MS, start the next model too. First valid answer wins, the rest are aborted.
 */
function extractHedged(apiKey: string, imageBase64: string, mimeType: string, clientSignal: AbortSignal) {
  return new Promise<{ model: string; result: unknown }>((resolve, reject) => {
    const controllers: AbortController[] = [];
    const errors: string[] = [];
    let next = 0;
    let running = 0;
    let settled = false;
    let hedgeTimer: ReturnType<typeof setTimeout> | undefined;

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(hedgeTimer);
      clearTimeout(totalTimer);
      clientSignal.removeEventListener("abort", onClientAbort);
      controllers.forEach((c) => c.abort());
      fn();
    };

    const totalTimer = setTimeout(
      () => finish(() => reject(new ModelError(`Timed out after ${TOTAL_TIMEOUT_MS / 1000}s. ${errors.join(" | ")}`, 504))),
      TOTAL_TIMEOUT_MS
    );
    const onClientAbort = () => finish(() => reject(new ModelError("Client aborted", 499)));
    clientSignal.addEventListener("abort", onClientAbort);

    const launch = () => {
      if (settled || next >= MODELS.length) return;
      const model = MODELS[next++];
      const ctrl = new AbortController();
      controllers.push(ctrl);
      running++;
      clearTimeout(hedgeTimer);
      hedgeTimer = setTimeout(launch, HEDGE_AFTER_MS);

      callModel(model, apiKey, imageBase64, mimeType, ctrl.signal)
        .then((result) => finish(() => resolve({ model, result })))
        .catch((err: unknown) => {
          running--;
          if (settled) return;
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(msg);
          console.warn("[extract]", msg);
          if (next < MODELS.length) launch();
          else if (running === 0) {
            const status = err instanceof ModelError ? err.status : 502;
            finish(() => reject(new ModelError(errors.join(" | "), status === 429 ? 429 : 502)));
          }
        });
    };

    launch();
  });
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Server is missing GEMINI_API_KEY", code: "config" },
      { status: 500, headers: NO_STORE }
    );
  }

  let imageBase64: string;
  let mimeType: string;
  try {
    const body = await req.json();
    imageBase64 = typeof body?.imageBase64 === "string" ? body.imageBase64 : "";
    mimeType = typeof body?.mimeType === "string" ? body.mimeType.toLowerCase() : "image/jpeg";
  } catch {
    return NextResponse.json({ error: "Invalid JSON body", code: "bad_request" }, { status: 400, headers: NO_STORE });
  }

  if (!imageBase64) {
    return NextResponse.json({ error: "Missing image", code: "bad_request" }, { status: 400, headers: NO_STORE });
  }
  if (imageBase64.length > MAX_BASE64_CHARS) {
    return NextResponse.json({ error: "Image is too large", code: "too_large" }, { status: 413, headers: NO_STORE });
  }
  if (!ALLOWED_MIME.has(mimeType)) {
    return NextResponse.json(
      { error: `Unsupported image type ${mimeType}`, code: "unsupported" },
      { status: 415, headers: NO_STORE }
    );
  }

  const started = Date.now();
  try {
    const { model, result } = await extractHedged(apiKey, imageBase64, mimeType, req.signal);
    const normalized = normalizeExtraction(result);
    console.info(`[extract] ${model} ok in ${Date.now() - started}ms, ${normalized.medications.length} meds`);
    return NextResponse.json(normalized, {
      headers: { ...NO_STORE, "X-Extract-Model": model, "X-Extract-Ms": String(Date.now() - started) },
    });
  } catch (err: unknown) {
    const status = err instanceof ModelError ? err.status : 500;
    const message = err instanceof Error ? err.message : "Extraction failed";
    console.error(`[extract] failed after ${Date.now() - started}ms:`, message);
    const userMessage =
      status === 504
        ? "The AI took too long to read this document. Please try again."
        : status === 429
          ? "The AI service is busy right now. Please wait a moment and retry."
          : "The AI could not read this document. Please retry or retake the photo.";
    return NextResponse.json(
      { error: userMessage, code: status === 504 ? "timeout" : "ai_error" },
      { status: status === 499 ? 499 : status >= 400 && status < 600 ? status : 502, headers: NO_STORE }
    );
  }
}
