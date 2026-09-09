"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImageIcon, X, ChevronRight, Loader2 } from "lucide-react";
import { extractFromImage } from "@/lib/ai/extract";

type PhotoState = "idle" | "uploading" | "reading" | "done" | "failed";

export interface CapturedPhoto {
  id: string;
  file: File;
  preview: string;
  state: PhotoState;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  extractionResult?: any;
}

export default function CapturePage() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [processingAll, setProcessingAll] = useState(false);
  const [reviewBatchId, setReviewBatchId] = useState<string | null>(null);

  // Clean up all stale batch keys from previous uploads on mount
  useEffect(() => {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith("segel_batch_")) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => sessionStorage.removeItem(key));
  }, []);

  const addFiles = async (files: FileList) => {
    const newPhotos: CapturedPhoto[] = Array.from(files).map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      file,
      preview: URL.createObjectURL(file),
      state: "idle",
    }));
    setPhotos((prev) => [...prev, ...newPhotos]);
    setReviewBatchId(null);
  };

  const removePhoto = (id: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const processAll = async () => {
    if (photos.length === 0) return;
    setProcessingAll(true);

    const updatedPhotos = [...photos];

    for (let i = 0; i < updatedPhotos.length; i++) {
      const photo = updatedPhotos[i];
      if (photo.state === "done") continue;

      try {
        setPhotos((prev) => prev.map((p) => (p.id === photo.id ? { ...p, state: "reading" } : p)));
        const result = await extractFromImage(photo.file);

        // Mark Done
        updatedPhotos[i].extractionResult = result;
        updatedPhotos[i].state = "done";
        setPhotos((prev) => prev.map((p) => (p.id === photo.id ? { ...p, state: "done", extractionResult: result } : p)));
      } catch (err) {
        console.error("Failed to process image:", err);
        setPhotos((prev) => prev.map((p) => (p.id === photo.id ? { ...p, state: "failed" } : p)));
      }
    }

    setProcessingAll(false);

    // If all succeeded, persist extraction JSON only (File objects cannot be serialized)
    // and route to a unique review URL — never reuse a shared batch id.
    if (updatedPhotos.every((p) => p.state === "done")) {
      const batchId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      const payload = updatedPhotos.map((p) => ({
        id: p.id,
        state: p.state,
        extractionResult: p.extractionResult,
      }));
      sessionStorage.setItem(`segel_batch_${batchId}`, JSON.stringify(payload));
      setReviewBatchId(batchId);
      router.push(`/review/${batchId}`);
    }
  };

  const goToReview = () => {
    if (reviewBatchId) {
      router.push(`/review/${reviewBatchId}`);
      return;
    }
    const ready = photos.filter((p) => p.state === "done" && p.extractionResult);
    if (ready.length === 0) return;
    const batchId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(
      `segel_batch_${batchId}`,
      JSON.stringify(ready.map((p) => ({ id: p.id, state: p.state, extractionResult: p.extractionResult })))
    );
    setReviewBatchId(batchId);
    router.push(`/review/${batchId}`);
  };

  const retrySinglePhoto = async (id: string) => {
    const photo = photos.find((p) => p.id === id);
    if (!photo) return;
    setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, state: "reading" } : p)));
    try {
      const result = await extractFromImage(photo.file);
      setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, state: "done", extractionResult: result } : p)));
    } catch (err) {
      console.error("Retry failed:", err);
      setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, state: "failed" } : p)));
    }
  };

  const hasFailed = photos.some((p) => p.state === "failed");
  const completedCount = photos.filter((p) => p.state === "done").length;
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
                    {photo.state === "uploading" && (
                      <>
                        <Loader2 className="w-8 h-8 text-white animate-spin" />
                        <p className="text-white text-xs font-medium">Optimizing...</p>
                      </>
                    )}
                    {photo.state === "reading" && (
                      <>
                        <Loader2 className="w-8 h-8 text-teal-300 animate-spin" />
                        <p className="text-white text-xs font-medium">Gemini Reading...</p>
                      </>
                    )}
                    {photo.state === "done" && (
                      <>
                        <div className="w-10 h-10 rounded-full bg-emerald-500 flex items-center justify-center">
                          <span className="text-white text-xl font-bold">✓</span>
                        </div>
                        <p className="text-white text-xs font-medium">Extracted</p>
                      </>
                    )}
                    {photo.state === "failed" && (
                      <>
                        <div className="w-10 h-10 rounded-full bg-destructive flex items-center justify-center">
                          <span className="text-white text-xl font-bold">✗</span>
                        </div>
                        <p className="text-white text-xs font-bold">Failed</p>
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
        ) : hasFailed ? (
          <div className="flex gap-2">
            <button
              onClick={processAll}
              disabled={processingAll}
              className="flex-1 bg-primary text-primary-foreground py-4 rounded-xl font-semibold text-base disabled:opacity-60 hover:bg-primary/90 transition-colors"
            >
              {processingAll ? "Retrying..." : "Retry Failed"}
            </button>
            {completedCount > 0 && (
              <button
                onClick={goToReview}
                className="flex-1 bg-emerald-600 text-white py-4 rounded-xl font-semibold text-base hover:bg-emerald-700 transition-colors"
              >
                Review Done ({completedCount})
              </button>
            )}
          </div>
        ) : (
          <button
            onClick={processAll}
            disabled={processingAll || photos.some((p) => p.state !== "idle")}
            className="w-full bg-primary text-primary-foreground py-4 rounded-xl font-semibold text-lg disabled:opacity-60 hover:bg-primary/90 transition-colors"
          >
            {processingAll ? "Gemini Processing..." : `Process ${photos.length} ${photos.length === 1 ? "Document" : "Documents"}`}
          </button>
        )}
      </div>
    </div>
  );
}
