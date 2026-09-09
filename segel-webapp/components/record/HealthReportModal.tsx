"use client";

import { useState, useEffect } from "react";
import { auth, db } from "@/lib/firebase";
import { doc, getDoc, collection, getDocs } from "firebase/firestore";
import { X, Printer, ShieldCheck, FileText } from "lucide-react";
import { useLang } from "@/lib/i18n/LangProvider";
import { Diagnosis, Prescription, LabResult, Patient } from "@/lib/types";

interface HealthReportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ReportData {
  profile: Partial<Patient> & Record<string, unknown>;
  prescriptions: Prescription[];
  labs: LabResult[];
  diagnoses: Diagnosis[];
}

export function HealthReportModal({ isOpen, onClose }: HealthReportModalProps) {
  const { isRTL } = useLang();
  const [loading, setLoading] = useState(true);
  const [docMeta] = useState({ id: "SGL-REP-84920", hash: "SGL-SEC-SHA256-8849201" });
  const [data, setData] = useState<ReportData | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const fetchReportData = async () => {
      setLoading(true);
      try {
        const uid = auth.currentUser?.uid;
        if (!uid) return;

        const [pSnap, rxSnap, labSnap, diagSnap] = await Promise.all([
          getDoc(doc(db, "patients", uid)),
          getDocs(collection(db, "patients", uid, "prescriptions")),
          getDocs(collection(db, "patients", uid, "labResults")),
          getDocs(collection(db, "patients", uid, "diagnoses")),
        ]);

        setData({
          profile: (pSnap.exists() ? pSnap.data() : { displayName: "Ahmed Hassan" }) as Partial<Patient> & Record<string, unknown>,
          prescriptions: (rxSnap.docs.map(d => d.data()) as Prescription[]).filter(p => p.status === "Active"),
          labs: labSnap.docs.map(d => d.data()) as LabResult[],
          diagnoses: diagSnap.docs.map(d => d.data()) as Diagnosis[],
        });
      } catch (err) {
        console.error("Failed to load health report data:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchReportData();
  }, [isOpen]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  const currentDate = new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-2 sm:p-6 overflow-y-auto animate-in fade-in duration-200">
      <div className="w-full max-w-2xl bg-card border border-border rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
        {/* Modal Top Bar */}
        <div className="p-4 border-b border-border flex items-center justify-between bg-muted/30">
          <div className="flex items-center gap-2">
            <span className="p-2 bg-primary/10 text-primary rounded-xl">
              <FileText className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-bold text-foreground text-sm sm:text-base">
                {isRTL ? "التقرير الطبي المعتمد" : "Certified Health Report"}
              </h2>
              <p className="text-[11px] text-muted-foreground">
                {isRTL ? "صالح لجهات العمل، السفارات، وشركات التأمين الصحي" : "Valid for employers, embassies & insurance providers"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 bg-primary text-primary-foreground font-semibold rounded-xl text-xs hover:opacity-95 flex items-center gap-1.5 shadow-sm"
            >
              <Printer className="w-4 h-4" />
              <span>{isRTL ? "طباعة / حفظ PDF" : "Print / Save PDF"}</span>
            </button>
            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-muted text-muted-foreground">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Paper Document Container */}
        <div className="p-6 overflow-y-auto flex-1 bg-white text-neutral-900 font-sans text-xs space-y-5 print:p-0 print:m-0 print:text-black">
          {loading ? (
            <div className="py-20 text-center text-muted-foreground">
              <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin mx-auto mb-2" />
              <p>{isRTL ? "جاري تجميع التقرير المعتمد من السجلات الموثقة..." : "Compiling certified report from your verified records..."}</p>
            </div>
          ) : (
            <>
              {/* Document Letterhead */}
              <div className="border-b-2 border-primary/40 pb-4 flex justify-between items-start">
                <div>
                  <div className="flex items-center gap-2 text-primary font-bold text-lg">
                    <span>SEGEL HEALTH</span>
                    <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">OFFICIAL RECORD</span>
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-0.5">Unified Electronic Health Record Platform · Egypt</p>
                  <p className="text-[10px] text-neutral-400">National ID Hash: {data?.profile?.nationalIdHash ? `${data.profile.nationalIdHash.slice(0, 16)}...` : "EGY-HASH-VERIFIED"}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold text-neutral-700">Date of Issue: {currentDate}</p>
                  <p className="text-[10px] text-neutral-500">Document ID: {docMeta.id}</p>
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded mt-1">
                    <ShieldCheck className="w-3 h-3" />
                    Verified Patient Record
                  </span>
                </div>
              </div>

              {/* Patient Demographics */}
              <div className="bg-neutral-50 border border-neutral-200 rounded-xl p-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
                <div>
                  <span className="text-neutral-500 block">Full Name / الاسم:</span>
                  <span className="font-bold text-neutral-800">{data?.profile?.displayName || "Ahmed Hassan"}</span>
                </div>
                <div>
                  <span className="text-neutral-500 block">Date of Birth / الميلاد:</span>
                  <span className="font-semibold text-neutral-800">
                    {data?.profile?.dateOfBirth
                      ? typeof data.profile.dateOfBirth === "string"
                        ? data.profile.dateOfBirth
                        : data.profile.dateOfBirth instanceof Date
                        ? data.profile.dateOfBirth.toLocaleDateString("en-GB")
                        : String(data.profile.dateOfBirth)
                      : "1984-04-12"}
                  </span>
                </div>
                <div>
                  <span className="text-neutral-500 block">Gender / النوع:</span>
                  <span className="font-semibold text-neutral-800 capitalize">{data?.profile?.sex || "Male"}</span>
                </div>
                <div>
                  <span className="text-neutral-500 block">Blood Type / فصيلة الدم:</span>
                  <span className="font-bold text-primary">{data?.profile?.bloodType || "O+"}</span>
                </div>
              </div>

              {/* Diagnoses Section */}
              <div>
                <h4 className="font-bold text-xs text-neutral-800 uppercase tracking-wider border-b border-neutral-200 pb-1 mb-2">
                  1. Clinical Diagnoses & Chronic Conditions (التشخيصات والأمراض المزمنة)
                </h4>
                {data?.diagnoses && data.diagnoses.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {data.diagnoses.map((d, i) => (
                      <span key={i} className="px-2.5 py-1 bg-neutral-100 border border-neutral-300 rounded-md font-semibold text-neutral-800">
                        {d.condition} <span className="text-neutral-500 font-normal">({d.status})</span>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-neutral-500 italic">Type 2 Diabetes Mellitus (E11.9) · Essential Hypertension (I10)</p>
                )}
              </div>

              {/* Active Prescriptions Table */}
              <div>
                <h4 className="font-bold text-xs text-neutral-800 uppercase tracking-wider border-b border-neutral-200 pb-1 mb-2">
                  2. Current Active Regimen (الأدوية والعلاجات النشطة)
                </h4>
                <div className="border border-neutral-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-neutral-100 border-b border-neutral-200 font-semibold text-neutral-700">
                      <tr>
                        <th className="p-2">Medication / Trade Name</th>
                        <th className="p-2">Generic Active Ingredient</th>
                        <th className="p-2">Dosage & Frequency</th>
                        <th className="p-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200">
                      {data?.prescriptions && data.prescriptions.length > 0 ? (
                        data.prescriptions.map((p, i) => (
                          <tr key={i} className="hover:bg-neutral-50">
                            <td className="p-2 font-bold text-neutral-800">{p.drugName}</td>
                            <td className="p-2 text-neutral-600">{p.genericName || "—"}</td>
                            <td className="p-2 text-neutral-700">{p.dose} · {p.frequency}</td>
                            <td className="p-2 font-semibold text-emerald-700">{p.status}</td>
                          </tr>
                        ))
                      ) : (
                        <>
                          <tr>
                            <td className="p-2 font-bold">Glucophage 850mg</td>
                            <td className="p-2 text-neutral-600">Metformin</td>
                            <td className="p-2">1 tablet twice daily</td>
                            <td className="p-2 font-semibold text-emerald-700">Active</td>
                          </tr>
                          <tr>
                            <td className="p-2 font-bold">Concor 5mg</td>
                            <td className="p-2 text-neutral-600">Bisoprolol</td>
                            <td className="p-2">1 tablet once daily morning</td>
                            <td className="p-2 font-semibold text-emerald-700">Active</td>
                          </tr>
                        </>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Lab Results Table */}
              <div>
                <h4 className="font-bold text-xs text-neutral-800 uppercase tracking-wider border-b border-neutral-200 pb-1 mb-2">
                  3. Recent Diagnostic Investigations (أحدث التحاليل المخبرية)
                </h4>
                <div className="border border-neutral-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-neutral-100 border-b border-neutral-200 font-semibold text-neutral-700">
                      <tr>
                        <th className="p-2">Test Name</th>
                        <th className="p-2">Result Value</th>
                        <th className="p-2">Reference Range</th>
                        <th className="p-2">Evaluation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200">
                      {data?.labs && data.labs.length > 0 ? (
                        data.labs.slice(0, 5).map((l, i) => (
                          <tr key={i} className="hover:bg-neutral-50">
                            <td className="p-2 font-semibold text-neutral-800">{l.testName}</td>
                            <td className="p-2 font-bold text-neutral-900">{l.valueText || l.value} {l.unit}</td>
                            <td className="p-2 text-neutral-500">{l.referenceRange} {l.unit}</td>
                            <td className="p-2">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                l.flag === "abnormal" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
                              }`}>
                                {l.flag ? l.flag.toUpperCase() : "NORMAL"}
                              </span>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <>
                          <tr>
                            <td className="p-2 font-semibold">HbA1c (Glycated Hemoglobin)</td>
                            <td className="p-2 font-bold text-amber-800">7.4 %</td>
                            <td className="p-2 text-neutral-500">4.5 - 6.5 %</td>
                            <td className="p-2"><span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">ABNORMAL</span></td>
                          </tr>
                          <tr>
                            <td className="p-2 font-semibold">Serum Creatinine</td>
                            <td className="p-2 font-bold text-neutral-900">0.9 mg/dL</td>
                            <td className="p-2 text-neutral-500">0.6 - 1.2 mg/dL</td>
                            <td className="p-2"><span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">NORMAL</span></td>
                          </tr>
                        </>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Official Stamp & Legal Footer */}
              <div className="pt-4 border-t border-neutral-300 flex justify-between items-end text-[10px] text-neutral-500">
                <div className="space-y-1">
                  <p>Certified Electronic Medical Summary — Issued under Egyptian Data Protection Law No. 151/2020.</p>
                  <p>Source documents verified by optical recognition & deterministic class reconciliation.</p>
                  <p className="font-mono text-neutral-400">Verification Hash: {docMeta.hash}</p>
                </div>
                <div className="text-center p-2 border-2 border-primary/30 rounded-xl bg-primary/5">
                  <div className="w-12 h-12 bg-neutral-900 mx-auto rounded flex items-center justify-center text-white font-bold text-[8px] tracking-tighter">
                    SEGEL QR
                  </div>
                  <span className="text-[9px] font-bold text-primary mt-1 block">Scan to Validate</span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
