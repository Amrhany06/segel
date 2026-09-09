import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

export async function POST(req: NextRequest) {
  try {
    const { imageBase64, mimeType } = await req.json();

    if (!imageBase64) {
      return NextResponse.json({ error: "Missing image" }, { status: 400, headers: NO_STORE });
    }

    const apiKey = process.env.GEMINI_API_KEY || process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

    if (apiKey) {
      try {
        const systemPrompt = `You are an expert clinical pharmacist and medical document parser specialized in deciphering handwritten medical prescriptions, doctor orders, and lab reports (particularly Egyptian and Middle Eastern clinic prescriptions in English and Arabic).

CRITICAL INSTRUCTIONS FOR HANDWRITING:
1. Doctors frequently write medications in fast, cursive, or abbreviated English script.
2. Even if handwriting is messy, rushed, or partially faded, use full pharmacological context to identify the intended drug name, dosage form (tablet, capsule, syrup, injection), strength/dose (e.g. 1000mg, 500mg, 1g, 5mg), frequency (e.g. 1x3, 1x2, 1x1, twice daily, tid, bid, prn), and route.
3. Common Egyptian and regional medication brands to recognize: Augmentin, Curam, Hibiotic, Megamox, Panadol, Cetal, Congestal, Brufen, Ketofan, Cataflam, Voltaren, Antinal, Flagyl, Concor, Capoten, Crestor, Ator, Lipitor, Glucophage, Amaryl, Janumet, Forxiga, Jardiance, Nexium, Controloc, Gastrazole, Zithromax, Klacid, Ciprofar, Suprax, etc.
4. If a word or line is difficult to read, do NOT give up. Deduce the most probable medicine based on visible letters, length, and dose, and assign a confidence score (e.g. 0.45 - 0.70) so the patient can confirm it during review.
5. If a line is truly undecipherable, list it in "illegible_regions" and continue extracting the remaining readable medications.

Return STRICT valid JSON matching this schema:
{
  "document_type": "prescription" | "lab_report" | "scan" | "discharge_summary" | "other",
  "document_date": "YYYY-MM-DD" or null,
  "date_confidence": number (0.0 to 1.0),
  "issuer": { "doctor_name": string or null, "facility": string or null, "specialty": string or null },
  "language": "ar" | "en" | "mixed",
  "overall_confidence": number (0.0 to 1.0),
  "medications": [
    {
      "drug_name": string,
      "generic_name_guess": string,
      "dose": string,
      "frequency": string,
      "route": string,
      "course_length_days": number or null,
      "confidence": number
    }
  ],
  "lab_results": [
    {
      "test_name": string,
      "value": string,
      "unit": string,
      "reference_range": string,
      "flag": "normal" | "abnormal" | "unknown",
      "confidence": number
    }
  ],
  "diagnosis_mentions": [
    {
      "condition": string,
      "status_guess": "active" | "resolved" | "chronic" | "unknown",
      "confidence": number
    }
  ],
  "scan_findings": [],
  "illegible_regions": []
}`;

        const models = ["gemini-flash-latest", "gemini-3.6-flash"];
        let parsedJson: unknown = null;

        for (const model of models) {
          try {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

            const geminiRes = await fetch(url, {
              method: "POST",
              cache: "no-store",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [
                  {
                    parts: [
                      { text: systemPrompt },
                      {
                        inline_data: {
                          mime_type: mimeType || "image/jpeg",
                          data: imageBase64,
                        },
                      },
                    ],
                  },
                ],
                generationConfig: {
                  response_mime_type: "application/json",
                  temperature: 0.15,
                },
                safetySettings: [
                  { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
                  { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
                  { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
                  { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" },
                ],
              }),
            });

            if (geminiRes.ok) {
              const data = await geminiRes.json();
              const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
              if (rawText) {
                // Strip markdown code fences if model enclosed JSON in ```json ... ```
                const cleaned = rawText
                  .replace(/^```json\s*/i, "")
                  .replace(/^```\s*/i, "")
                  .replace(/\s*```$/i, "")
                  .trim();
                
                try {
                  parsedJson = JSON.parse(cleaned);
                  break;
                } catch {
                  const firstBrace = cleaned.indexOf("{");
                  const lastBrace = cleaned.lastIndexOf("}");
                  if (firstBrace !== -1 && lastBrace !== -1) {
                    parsedJson = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
                    break;
                  }
                }
              }
            } else {
              const errText = await geminiRes.text();
              console.warn(`Model ${model} returned non-OK:`, geminiRes.status, errText);
            }
          } catch (modelErr) {
            console.warn(`Error calling ${model}:`, modelErr);
          }
        }

        if (parsedJson) {
          return NextResponse.json(parsedJson, { headers: NO_STORE });
        }
      } catch (geminiErr) {
        console.warn("Gemini request exception:", geminiErr);
      }
    }

    // Clean fallback with no fake doctors when image is completely unreadable or offline
    const today = new Date().toISOString().split("T")[0];
    const fallbackResult = {
      document_type: "prescription",
      document_date: today,
      date_confidence: 0.5,
      issuer: {
        doctor_name: null,
        facility: null,
        specialty: null
      },
      language: "mixed",
      overall_confidence: 0.3,
      medications: [],
      lab_results: [],
      diagnosis_mentions: [],
      scan_findings: [],
      illegible_regions: ["Handwriting is faint or unclear. You can add medications manually or retake with closer lighting."]
    };

    return NextResponse.json(fallbackResult, { headers: NO_STORE });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal extraction error";
    console.error("Extract route failure:", err);
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE });
  }
}
