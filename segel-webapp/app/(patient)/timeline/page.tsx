"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { auth, db } from "@/lib/firebase";
import { collection, query, orderBy, getDocs, onSnapshot } from "firebase/firestore";
import { useLang } from "@/lib/i18n/LangProvider";
import { Bell, Plus, FileText } from "lucide-react";
import Link from "next/link";
import { HealthReportModal } from "@/components/record/HealthReportModal";

const FILTER_TYPES = ["All", "Prescriptions", "Labs", "Scans"] as const;
type FilterType = typeof FILTER_TYPES[number];

interface DocItem {
  id: string;
  type: string;
  documentDate: string | null;
  issuer: { doctorName?: string; facility?: string };
  extractionConfidence: number;
  uploadedAt: { seconds: number } | null;
}

const TYPE_MAP: Record<FilterType, string | null> = {
  "All": null,
  "Prescriptions": "prescription",
  "Labs": "lab_report",
  "Scans": "scan",
};

const TYPE_ICON: Record<string, string> = {
  prescription: "💊",
  lab_report: "🧪",
  scan: "📷",
  discharge_summary: "📋",
  other: "📄",
};

export default function TimelinePage() {
  const { t, isRTL } = useLang();
  const router = useRouter();
  const [docs, setDocs] = useState<DocItem[]>([]);
  const [filter, setFilter] = useState<FilterType>("All");
  const [alertCount, setAlertCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showHealthReport, setShowHealthReport] = useState(false);

  useEffect(() => {
    let unsubDocs: (() => void) | null = null;

    const unsubAuth = auth.onAuthStateChanged((user) => {
      // Clean up previous listener if user changed
      if (unsubDocs) {
        unsubDocs();
        unsubDocs = null;
      }

      if (!user) {
        setDocs([]);
        setAlertCount(0);
        setLoading(false);
        return;
      }

      const uid = user.uid;

      // Listen to documents in real time
      const q = query(collection(db, "patients", uid, "documents"), orderBy("uploadedAt", "desc"));
      unsubDocs = onSnapshot(q, (snap) => {
        setDocs(snap.docs.map(d => ({ id: d.id, ...d.data() } as DocItem)));
        setLoading(false);
      });

      // Get open alert count
      getDocs(collection(db, "patients", uid, "alerts")).then(snap => {
        setAlertCount(snap.docs.filter(d => d.data().status === "open").length);
      });
    });

    return () => {
      unsubAuth();
      if (unsubDocs) unsubDocs();
    };
  }, []);

  const filtered = filter === "All" ? docs : docs.filter(d => d.type === TYPE_MAP[filter]);

  const displayDate = (doc: DocItem) => {
    if (doc.documentDate) return doc.documentDate;
    if (doc.uploadedAt) return new Date(doc.uploadedAt.seconds * 1000).toLocaleDateString("en-GB");
    return "—";
  };

  const displayIssuer = (doc: DocItem) => {
    const parts = [doc.issuer?.doctorName, doc.issuer?.facility].filter(Boolean);
    return parts.join(" — ") || "Unknown";
  };

  return (
    <div className="flex flex-col h-screen bg-background">
      {/* Sub-Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-card border-b border-border">
        <div>
          <p className="text-xs text-muted-foreground">{isRTL ? "مرحباً بعودتك" : "Welcome back"}</p>
          <h1 className="text-xl font-bold text-foreground">{t("timeline_title")}</h1>
        </div>
        <button
          onClick={() => setShowHealthReport(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 hover:bg-primary/15 text-primary border border-primary/20 rounded-xl text-xs font-bold transition-all shadow-xs"
          title={isRTL ? "تقرير طبي معتمد" : "Export Certified Medical Report"}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>{isRTL ? "تقرير طبي معتمد" : "Certified Report"}</span>
        </button>
      </div>

      {/* Alert Banner */}
      {alertCount > 0 && (
        <Link href="/alerts" className="mx-4 mt-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center gap-3">
          <Bell className="w-5 h-5 text-amber-500 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-amber-800">{isRTL ? "تنبيهات طبية هامة" : "Important Alerts"}</p>
            <p className="text-xs text-amber-600">
              {isRTL ? `${alertCount} تنبيه بحاجة لمراجعتك` : `${alertCount} alert${alertCount > 1 ? "s" : ""} need your attention`}
            </p>
          </div>
          <span className="text-amber-400 text-xs">{isRTL ? "←" : "→"}</span>
        </Link>
      )}

      {/* Filter chips */}
      <div className="flex gap-2 overflow-x-auto px-4 py-3 bg-card border-b border-border/50">
        {FILTER_TYPES.map(f => (
          <button key={f} onClick={() => setFilter(f)}
            className={`px-4 py-1.5 rounded-full text-sm whitespace-nowrap font-medium transition-colors ${filter === f ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:bg-muted/70"}`}>
            {f}
          </button>
        ))}
      </div>

      {/* Document list */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 text-muted-foreground">
            <p className="text-4xl mb-3">📋</p>
            <p className="font-medium text-foreground">{t("timeline_empty_title")}</p>
            <p className="text-sm mt-1">{t("timeline_empty_body")}</p>
          </div>
        ) : (
          filtered.map(doc => (
            <Link key={doc.id} href={`/documents/${doc.id}`}
              className="block bg-card border border-border rounded-2xl p-4 shadow-sm active:scale-[0.98] transition-transform hover:border-primary/30">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 bg-secondary rounded-xl flex items-center justify-center text-xl shrink-0">
                  {TYPE_ICON[doc.type] ?? "📄"}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-muted-foreground">{displayDate(doc)}</p>
                  <p className="text-sm font-semibold text-foreground truncate">{displayIssuer(doc)}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 capitalize">{doc.type.replace("_", " ")}</p>
                </div>
                <span className={`text-[10px] font-semibold px-2 py-1 rounded-lg shrink-0 ${doc.extractionConfidence >= 0.6 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                  {Math.round(doc.extractionConfidence * 100)}%
                </span>
              </div>
            </Link>
          ))
        )}
        <div className="h-4" />
      </div>

      {/* FAB */}
      <button onClick={() => router.push("/capture")}
        className="fixed bottom-20 right-4 w-14 h-14 bg-primary text-primary-foreground rounded-full shadow-lg flex items-center justify-center hover:bg-primary/90 active:scale-95 transition-transform z-40">
        <Plus className="w-7 h-7" />
      </button>

      <HealthReportModal
        isOpen={showHealthReport}
        onClose={() => setShowHealthReport(false)}
      />
    </div>
  );
}
