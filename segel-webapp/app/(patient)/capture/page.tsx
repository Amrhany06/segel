"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImageIcon, X, ChevronRight, Loader2 } from "lucide-react";
import { extractFromImage } from "@/lib/ai/extract";
import type { ExtractionResult } from "@/lib/types";

type PhotoState = "idle" | "reading" | "done" | "failed";

export interface CapturedPhoto {
  id: string;
  file: File;
  preview: string;
  state: PhotoState;
  error?: string;
  extractionResult?: ExtractionResult;
}

// How many photos are sent to the AI at the same time.
const CONCURRENCY = 3;

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export default function CapturePage() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [processingAll, setProcessingAll] = useState(false);
  const photosRef = useRef<CapturedPhoto[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  // On mount: clear stale batches. On unmount: cancel in-flight requests, free previews.
  useEffect(() => {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith("segel_batch_")) keysToRemove.push(key);
    }
    keysToRemove.forEach((key) => sessionStorage.removeItem(key));
    return () => {
      abortRef.current?.abort();
      photosRef.current.forEach((p) => URL.revokeObjectURL(p.preview));
    };
  }, []);

  const patch = (id: string, update: Partial<CapturedPhoto>) =>
    setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, ...update } : p)));

  const addFiles = (files: FileList) => {
    const newPhotos: CapturedPhoto[] = Array.from(files)
      .filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name))
      .map((file) => ({ id: newId(), file, preview: URL.createObjectURL(file), state: "idle" }));
    setPhotos((prev) => [...prev, ...newPhotos]);
  };

  const removePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.preview);
      return prev.filter((p) => p.id !== id);
    });
  };

  const extractOne = useCallback(async (photo: CapturedPhoto, signal: AbortSignal) => {
    patch(photo.id, { state: "reading", error: undefined });
    try {
      const result = await extractFromImage(photo.file, signal);
      patch(photo.id, { state: "done", extractionResult: result });
      return { ...photo, state: "done" as const, extractionResult: result };
    } catch (err) {
      if (signal.aborted) return photo;
      const error = err instanceof Error ? err.message : "Failed";
      console.error("Failed to process image:", err);
      patch(photo.id, { state: "failed", error });
      return { ...photo, state: "failed" as const, error };
    }
  }, []);

  const openReview = (ready: CapturedPhoto[]) => {
    const withData = ready.filter((p) => p.state === "done" && p.extractionResult);
    if (withData.length === 0) return;
    const batchId = newId();
    sessionStorage.setItem(
      `segel_batch_${batchId}`,
      JSON.stringify(withData.map((p) => ({ id: p.id, state: p.state, extractionResult: p.extractionResult })))
    );
    router.push(`/review/${batchId}`);
  };

  const processAll = async () => {
    const queue = photosRef.current.filter((p) => p.state === "idle" || p.state === "failed");
    if (queue.length === 0 || processingAll) return;
    setProcessingAll(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    // Small worker pool: up to CONCURRENCY photos are read in parallel.
    let cursor = 0;
    const worker = async () => {
      while (cursor < queue.length && !ctrl.signal.aborted) {
        const photo = queue[cursor++];
        await extractOne(photo, ctrl.signal);
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));

    setProcessingAll(false);
    if (ctrl.signal.aborted) return;

    // Wait one tick so photosRef reflects the final states, then auto-open review if all succeeded.
    await new Promise((r) => setTimeout(r, 0));
    const latest = photosRef.current;
    if (latest.length > 0 && latest.every((p) => p.state === "done")) openReview(latest);
  };

  const retrySinglePhoto = async (id: string) => {
    const photo = photosRef.current.find((p) => p.id === id);
    if (!photo || processingAll) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    await extractOne(photo, ctrl.signal);
  };

  const goToReview = () => openReview(photosRef.current);

  const hasFailed = photos.some((p) => p.state === "failed");
  const isReading = photos.some((p) => p.state === "reading");
  const pendingCount = photos.filter((p) => p.state === "idle").length;
  const completedCount = photos.filter((p) => p.state === "done").length;
  const toProcess = pendingCount + photos.filter((p) => p.state === "failed").length;
  const allDone = photos.length > 0 && photos.every((p) => p.state === "done");

  return (
    <div className="flex flex-col min-h-screen bg-background max-w-md mx-auto">
      {/* Header */}
      <header className="flex items-center gap-3 px-4 pt-12 pb-4 border-b border-border/50">
        <button onClick={() => router.back()} className="text-muted-foreground hover:text-foreground/70">
          <ChevronRight className="w-6 h-6" />
        </button>
        <h1 className="text-lg font-bold">Add Medical Document</h1>
      </header>

      <div className="flex-1 px-4 py-6 space-y-4">
        {/* Upload zone */}
        {photos.length === 0 ? (
          <div
            onClick={() => inputRef.current?.click()}
            className="border-2 border-dashed border-primary/50 rounded-2xl p-10 flex flex-col items-center justify-center gap-4 cursor-pointer hover:bg-muted transition-colors min-h-[300px]"
          >
            <div className="w-16 h-16 bg-secondary rounded-2xl flex items-center justify-center">
              <Camera className="w-8 h-8 text-primary" />
            </div>
            <p className="font-semibold text-foreground/80">Tap to take photo or upload prescription</p>
            <p className="text-muted-foreground text-sm">or choose from photos</p>
            <button className="flex items-center gap-2 text-primary text-sm font-medium border border-primary/50 px-4 py-2 rounded-full">
              <ImageIcon className="w-4 h-4" />
              Choose from Gallery
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {photos.map((photo) => (
              <div
                key={photo.id}
                onClick={() => {
                  if (photo.state === "failed") retrySinglePhoto(photo.id);
                }}
                className={`relative aspect-[3/4] rounded-xl overflow-hidden bg-card border border-border shadow-sm ${
                  photo.state === "failed" ? "cursor-pointer ring-2 ring-destructive" : ""
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.preview} alt="document" className="w-full h-full object-cover" />

                {/* State overlay */}
                <div className={`absolute inset-0 flex items-center justify-center transition-opacity ${photo.state === "idle" ? "opacity-0" : "opacity-100"}`}>
                  <div className="bg-black/60 rounded-xl w-full h-full flex flex-col items-center justify-center gap-2 p-2 text-center">
                    {photo.state === "reading" && (
                      <>
                        <Loader2 className="w-8 h-8 text-teal-300 animate-spin" />
                        <p className="text-white text-xs font-medium">Reading document...</p>
                      </>
                    )}
                    {photo.state === "done" && (
                      <>
                        <div className="w-10 h-10 rounded-full bg-emerald-500 flex items-center justify-center">
                          <span className="text-white text-xl font-bold">✓</span>
                        </div>
                        <p className="text-white text-xs font-medium">
                          Extracted · {photo.extractionResult?.medications.length ?? 0} meds
                        </p>
                      </>
                    )}
                    {photo.state === "failed" && (
                      <>
                        <div className="w-10 h-10 rounded-full bg-destructive flex items-center justify-center">
                          <span className="text-white text-xl font-bold">✗</span>
                        </div>
                        <p className="text-white text-xs font-bold">Failed</p>
                        {photo.error && <p className="text-white/80 text-[10px] leading-tight line-clamp-3">{photo.error}</p>}
                        <span className="text-[11px] bg-white/20 hover:bg-white/30 text-white px-2.5 py-1 rounded-full font-medium">
                          Tap to retry ↺
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Remove button — allow removing when idle or failed */}
                {(photo.state === "idle" || photo.state === "failed") && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      removePhoto(photo.id);
                    }}
                    className="absolute top-2 right-2 w-7 h-7 bg-black/70 rounded-full flex items-center justify-center hover:bg-black/90 z-10"
                  >
                    <X className="w-4 h-4 text-white" />
                  </button>
                )}
              </div>
            ))}

            {/* Add more */}
            <button
              onClick={() => inputRef.current?.click()}
              className="aspect-[3/4] rounded-xl border-2 border-dashed border-border flex flex-col items-center justify-center gap-2 text-muted-foreground hover:border-primary/50 hover:text-primary transition-colors"
            >
              <Camera className="w-8 h-8" />
              <span className="text-xs font-medium">Add More</span>
            </button>
          </div>
        )}
      </div>

      {/* Hidden file input */}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Action button */}
      <div className="px-4 pb-8 pt-2 border-t border-border/50 space-y-2">
        {photos.length === 0 ? (
          <button
            onClick={() => inputRef.current?.click()}
            className="w-full bg-primary text-primary-foreground py-4 rounded-xl font-semibold text-lg hover:bg-primary/90 transition-colors"
          >
            Select Document
          </button>
        ) : allDone ? (
          <button
            onClick={goToReview}
            className="w-full bg-emerald-600 text-white py-4 rounded-xl font-semibold text-lg hover:bg-emerald-700 transition-colors"
          >
            Review & Save →
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              onClick={processAll}
              disabled={processingAll || isReading || (pendingCount === 0 && !hasFailed)}
              className="flex-1 bg-primary text-primary-foreground py-4 rounded-xl font-semibold text-base disabled:opacity-60 hover:bg-primary/90 transition-colors flex items-center justify-center gap-2"
            >
              {(processingAll || isReading) && <Loader2 className="w-5 h-5 animate-spin" />}
              {processingAll || isReading
                ? `Reading ${completedCount}/${photos.length}...`
                : hasFailed && pendingCount === 0
                  ? "Retry Failed"
                  : `Process ${toProcess} ${toProcess === 1 ? "Document" : "Documents"}`}
            </button>
            {completedCount > 0 && !processingAll && !isReading && (
              <button
                onClick={goToReview}
                className="flex-1 bg-emerald-600 text-white py-4 rounded-xl font-semibold text-base hover:bg-emerald-700 transition-colors"
              >
                Review Done ({completedCount})
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
