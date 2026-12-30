// lib/ai/extract.ts
// Client helper: shrinks the photo in the browser (fast upload, fewer model tokens)
// and calls the /api/extract route with a hard timeout.

import type { ExtractionResult } from "@/lib/types";

// 1600px keeps small handwriting legible while staying well under 1 MB as JPEG.
const MAX_DIM = 1600;
const JPEG_QUALITY = 0.82;
const REQUEST_TIMEOUT_MS = 65_000;
const GEMINI_NATIVE = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);

export class ExtractionError extends Error {
  constructor(message: string, public retryable = true) {
    super(message);
    this.name = "ExtractionError";
  }
}

export async function extractFromImage(file: File, signal?: AbortSignal): Promise<ExtractionResult> {
  const { base64, mimeType } = await prepareImage(file);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new DOMException("timeout", "TimeoutError")), REQUEST_TIMEOUT_MS);
  const onAbort = () => ctrl.abort(signal?.reason);
  signal?.addEventListener("abort", onAbort);

  try {
    const res = await fetch("/api/extract", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64: base64, mimeType }),
      signal: ctrl.signal,
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = (data && typeof data.error === "string" && data.error) || `AI extraction failed (${res.status})`;
      throw new ExtractionError(msg, res.status !== 400 && res.status !== 413 && res.status !== 415);
    }
    if (!data || typeof data !== "object") throw new ExtractionError("Empty response from AI");
    return data as ExtractionResult;
  } catch (err) {
    if (err instanceof ExtractionError) throw err;
    if (ctrl.signal.aborted) {
      if (signal?.aborted) throw new ExtractionError("Cancelled", false);
      throw new ExtractionError("The AI took too long to respond. Please retry.");
    }
    throw new ExtractionError("Network error. Check your connection and retry.");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

async function prepareImage(file: File): Promise<{ base64: string; mimeType: string }> {
  try {
    const blob = await resizeToJpeg(file);
    return { base64: await blobToBase64(blob), mimeType: "image/jpeg" };
  } catch (err) {
    // Browser couldn't decode it (e.g. HEIC on desktop Chrome): send the original if Gemini accepts it.
    const type = (file.type || "").toLowerCase();
    if (GEMINI_NATIVE.has(type) && file.size < 7 * 1024 * 1024) {
      return { base64: await blobToBase64(file), mimeType: type };
    }
    console.warn("Image preparation failed:", err);
    throw new ExtractionError("This image format can't be read. Please use a JPG or PNG photo.", false);
  }
}

async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    // Applies EXIF rotation, so sideways phone photos are read upright.
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function resizeToJpeg(file: File): Promise<Blob> {
  const img = await decode(file);
  try {
    const scale = Math.min(1, MAX_DIM / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No 2D context");
    ctx.fillStyle = "#fff"; // transparent PNGs → white, not black
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img.source, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/jpeg", JPEG_QUALITY)
    );
  } finally {
    img.close();
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      resolve(dataUrl.slice(dataUrl.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
