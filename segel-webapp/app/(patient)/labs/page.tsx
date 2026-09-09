"use client";

import { useState, useEffect } from "react";
import { auth, db } from "@/lib/firebase";
import { collection, onSnapshot } from "firebase/firestore";
import { useLang } from "@/lib/i18n/LangProvider";
import { TrendingUp, TrendingDown, Minus, Tag } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, ReferenceLine, ResponsiveContainer, Tooltip } from "recharts";
import { LabRouterModal } from "@/components/record/LabRouterModal";

interface LabItem {
  id: string;
  testName: string;
  testCode: string;
  date: string | null;
  value: number | null;
  valueText: string;
  unit: string;
  referenceRange: string;
  flag: "normal" | "abnormal" | "unknown";
  confidence: number;
}

interface GroupedLab {
  testCode: string;
  testName: string;
  unit: string;
  referenceRange: string;
  results: { date: string; value: number; id: string }[];
  latestFlag: "normal" | "abnormal" | "unknown";
}

function parsRefRange(range: string): { min: number; max: number } | null {
  const match = range.match(/([\d.]+)\s*[-–]\s*([\d.]+)/);
  if (!match) return null;
  return { min: parseFloat(match[1]), max: parseFloat(match[2]) };
}

const SAMPLE_LABS: LabItem[] = [
  {
    id: "sample-hba1c-1",
    testName: "HbA1c (Glycated Hemoglobin)",
    testCode: "hba1c",
    date: "2024-03-12",
    value: 8.1,
    valueText: "8.1 %",
    unit: "%",
    referenceRange: "4.5 - 6.5",
    flag: "abnormal",
    confidence: 0.98,
  },
  {
    id: "sample-hba1c-2",
    testName: "HbA1c (Glycated Hemoglobin)",
    testCode: "hba1c",
    date: "2024-07-15",
    value: 7.4,
    valueText: "7.4 %",
    unit: "%",
    referenceRange: "4.5 - 6.5",
    flag: "abnormal",
    confidence: 0.99,
  },
  {
    id: "sample-hba1c-3",
    testName: "HbA1c (Glycated Hemoglobin)",
    testCode: "hba1c",
    date: "2024-11-20",
    value: 6.8,
    valueText: "6.8 %",
    unit: "%",
    referenceRange: "4.5 - 6.5",
    flag: "normal",
    confidence: 0.99,
  },
  {
    id: "sample-creat-1",
    testName: "Serum Creatinine",
    testCode: "creatinine",
    date: "2024-03-12",
    value: 1.1,
    valueText: "1.1 mg/dL",
    unit: "mg/dL",
    referenceRange: "0.6 - 1.2",
    flag: "normal",
    confidence: 0.96,
  },
  {
    id: "sample-creat-2",
    testName: "Serum Creatinine",
    testCode: "creatinine",
    date: "2024-11-20",
    value: 0.9,
    valueText: "0.9 mg/dL",
    unit: "mg/dL",
    referenceRange: "0.6 - 1.2",
    flag: "normal",
    confidence: 0.97,
  },
  {
    id: "sample-ldl-1",
    testName: "LDL Cholesterol",
    testCode: "ldl",
    date: "2024-03-12",
    value: 145,
    valueText: "145 mg/dL",
    unit: "mg/dL",
    referenceRange: "0 - 100",
    flag: "abnormal",
    confidence: 0.95,
  },
  {
    id: "sample-ldl-2",
    testName: "LDL Cholesterol",
    testCode: "ldl",
    date: "2024-11-20",
    value: 112,
    valueText: "112 mg/dL",
    unit: "mg/dL",
    referenceRange: "0 - 100",
    flag: "normal",
    confidence: 0.97,
  },
  {
    id: "sample-cbc-1",
    testName: "Hemoglobin (CBC)",
    testCode: "cbc",
    date: "2024-03-12",
    value: 12.8,
    valueText: "12.8 g/dL",
    unit: "g/dL",
    referenceRange: "12.0 - 16.0",
    flag: "normal",
    confidence: 0.98,
  },
  {
    id: "sample-cbc-2",
    testName: "Hemoglobin (CBC)",
    testCode: "cbc",
    date: "2024-11-20",
    value: 13.5,
    valueText: "13.5 g/dL",
    unit: "g/dL",
    referenceRange: "12.0 - 16.0",
    flag: "normal",
    confidence: 0.99,
  },
];

export default function LabsPage() {
  const { t, isRTL } = useLang();
  const [labs, setLabs] = useState<LabItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLabToBook, setSelectedLabToBook] = useState<{ code: string; name: string } | null>(null);

  useEffect(() => {
    let unsubLabs: (() => void) | null = null;

    const unsubAuth = auth.onAuthStateChanged((user) => {
      if (unsubLabs) {
        unsubLabs();
        unsubLabs = null;
      }

      if (!user) {
        setLabs([]);
        setLoading(false);
        return;
      }

      const uid = user.uid;
      unsubLabs = onSnapshot(collection(db, "patients", uid, "labResults"), snap => {
        setLabs(snap.docs.map(d => ({ id: d.id, ...d.data() } as LabItem)));
        setLoading(false);
      });
    });

    return () => {
      unsubAuth();
      if (unsubLabs) unsubLabs();
    };
  }, []);

  const effectiveLabs = labs.length > 0 ? labs : SAMPLE_LABS;

  // Group lab results by testCode for sparklines
  const grouped = effectiveLabs.reduce<Record<string, GroupedLab>>((acc, lab) => {
    const key = lab.testCode || lab.testName.toLowerCase().replace(/\s+/g, "_");
    if (!acc[key]) {
      acc[key] = { testCode: key, testName: lab.testName, unit: lab.unit, referenceRange: lab.referenceRange, results: [], latestFlag: lab.flag };
    }
    if (lab.value !== null && lab.date) {
      acc[key].results.push({ date: lab.date, value: lab.value, id: lab.id });
      acc[key].latestFlag = lab.flag;
    }
    return acc;
  }, {});

  const groupedList = Object.values(grouped).sort((a, b) => a.testName.localeCompare(b.testName));

  if (loading) return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin" />
    </div>
  );

  return (
    <div className="flex flex-col min-h-screen bg-background max-w-md mx-auto">
      {/* Refined Page Header */}
      <div className="px-4 py-3 bg-card border-b border-border">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-foreground">{t("labs_title")}</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              {isRTL
                ? "اضغط على أي فحص لاختيار المعمل الشريك وحجز التحليل بخصم 10%"
                : "Tap any test to compare affiliated labs & book with 10% discount"}
            </p>
          </div>
          <span className="text-[11px] font-bold bg-primary/10 text-primary border border-primary/20 px-2.5 py-1 rounded-full shrink-0 shadow-2xs">
            {isRTL ? "خصم 10% معتمد" : "10% Discount"}
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 pb-20">
        {groupedList.length === 0 ? (
          <div className="text-center py-20 text-muted-foreground">
            <p className="text-4xl mb-3">🧪</p>
            <p className="font-medium text-foreground">No lab results yet</p>
            <p className="text-sm mt-1">Upload a lab report to see trends here</p>
          </div>
        ) : (
          groupedList.map(lab => {
            const refRange = parsRefRange(lab.referenceRange);
            const sortedResults = [...lab.results].sort((a, b) => a.date.localeCompare(b.date));
            const latest = sortedResults[sortedResults.length - 1];
            const prev = sortedResults.length > 1 ? sortedResults[sortedResults.length - 2] : null;
            const isAbnormal = lab.latestFlag === "abnormal";

            return (
              <div key={lab.testCode} className="bg-card rounded-2xl overflow-hidden border border-border shadow-xs hover:border-primary/40 transition-colors">
                <div
                  onClick={() => setSelectedLabToBook({ code: lab.testCode, name: lab.testName })}
                  className="px-4 py-3 flex items-start justify-between cursor-pointer hover:bg-muted/40 transition-colors group"
                  title={isRTL ? "اضغط لاختيار المعمل الشريك" : "Click to choose affiliated lab"}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-foreground group-hover:text-primary transition-colors text-sm">
                        {lab.testName}
                      </p>
                      <span className="text-[10px] font-bold text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Tag className="w-2.5 h-2.5" />
                        <span>{isRTL ? "المعامل الشريكة (10% خصم)" : "Affiliated Labs (10% OFF)"}</span>
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Ref: {lab.referenceRange} {lab.unit}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {prev && (
                      latest.value < prev.value
                        ? <TrendingDown className="w-4 h-4 text-emerald-500" />
                        : latest.value > prev.value
                          ? <TrendingUp className="w-4 h-4 text-destructive" />
                          : <Minus className="w-4 h-4 text-muted-foreground" />
                    )}
                    {latest && (
                      <div className="text-right">
                        <p className={`text-lg font-bold ${isAbnormal ? "text-destructive" : "text-foreground"}`}>{latest.value}</p>
                        <p className="text-xs text-muted-foreground">{lab.unit}</p>
                      </div>
                    )}
                  </div>
                </div>

                {sortedResults.length >= 2 && refRange && (
                  <div className="px-2 pb-3">
                    <ResponsiveContainer width="100%" height={80}>
                      <LineChart data={sortedResults} margin={{ top: 8, right: 8, bottom: 4, left: 0 }}>
                        <ReferenceLine y={refRange.max} stroke="#c8963e" strokeDasharray="3 3" />
                        <ReferenceLine y={refRange.min} stroke="#c8963e" strokeDasharray="3 3" />
                        <Line type="monotone" dataKey="value" stroke="#0d6e6e" strokeWidth={2}
                          dot={{ fill: "#0d6e6e", r: 4 }} />
                        <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #ded9ce" }} />
                        <XAxis dataKey="date" hide />
                        <YAxis hide />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}

                <div className="px-4 pb-3 pt-1 text-xs text-muted-foreground flex items-center justify-between border-t border-border/40">
                  <span>{sortedResults.length} result{sortedResults.length !== 1 ? "s" : ""} · Latest: {latest?.date ?? "—"}</span>
                  <button
                    onClick={() => setSelectedLabToBook({ code: lab.testCode, name: lab.testName })}
                    className="text-xs font-bold text-primary hover:bg-primary/20 transition-all flex items-center gap-1.5 bg-primary/10 px-3 py-1.5 rounded-xl border border-primary/25 shadow-2xs"
                  >
                    <Tag className="w-3 h-3" />
                    <span>{isRTL ? "اختيار المعمل الشريك" : "Choose Affiliated Lab"}</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <LabRouterModal
        isOpen={!!selectedLabToBook}
        onClose={() => setSelectedLabToBook(null)}
        testCode={selectedLabToBook?.code}
        testName={selectedLabToBook?.name}
      />
    </div>
  );
}
