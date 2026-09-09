// lib/ai/extract.ts
// Direct extraction with client-side canvas optimization to prevent large payload drops.

import type { ExtractionResult } from "@/lib/types";

/**
 * Extract structured medical data from an image file.
 * @param file - The image File object
 * @returns ExtractionResult with all extracted data
 */
export async function extractFromImage(file: File): Promise<ExtractionResult> {
  let base64 = "";
  let mimeType = file.type || "image/jpeg";

  try {
    // Try fast canvas resize with 4s timeout
    base64 = await Promise.race([
      resizeImageToJpegBase64(file),
      new Promise<string>((_, reject) => setTimeout(() => reject(new Error("Resize timeout")), 4000)),
    ]);
    mimeType = "image/jpeg";
  } catch (resizeErr) {
    console.warn("Canvas resize skipped, using raw file:", resizeErr);
    base64 = await fileToRawBase64(file);
  }

  const res = await fetch("/api/extract", {
    method: "POST",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
    body: JSON.stringify({
      imageBase64: base64,
      mimeType,
      requestId: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    }),
  });

  if (!res.ok) {
    const errorDetails = await res.text();
    console.error("Extraction API error:", res.status, errorDetails);
    throw new Error(`AI Extraction failed (${res.status}): Please try again.`);
  }

  const data = await res.json();
  return data as ExtractionResult;
}

function fileToRawBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const parts = dataUrl.split(",");
      resolve(parts.length > 1 ? parts[1] : parts[0]);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Fast HTML5 Canvas compression.
 */
function resizeImageToJpegBase64(file: File, maxDim = 1200, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        fileToRawBase64(file).then(resolve).catch(reject);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL("image/jpeg", quality);
      resolve(dataUrl.split(",")[1]);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      fileToRawBase64(file).then(resolve).catch(reject);
    };
    img.src = objectUrl;
  });
}
