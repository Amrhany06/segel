"use client";

import { useState } from "react";
import labData from "@/data/labPartners.json";
import { auth, db } from "@/lib/firebase";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { useLang } from "@/lib/i18n/LangProvider";
import { DemoNotice } from "@/components/record/DemoNotice";
import { X, Clock, MapPin, CheckCircle2, Home, Tag, ArrowRight, SlidersHorizontal } from "lucide-react";

interface LabRouterModalProps {
  isOpen: boolean;
  onClose: () => void;
  testCode?: string;
  testName?: string;
}

interface LabItemInfo {
  id: string;
  nameAr: string;
  nameEn: string;
  logo: string;
  discountPercent: number;
  turnaroundHours: string;
  turnaroundHoursAr?: string;
  branches: string;
  branchesAr?: string;
  homeVisitAvailable: boolean;
  homeVisitFee: number;
  badge?: string;
  voucherPrefix: string;
}

interface TestItemInfo {
  code?: string;
  nameAr: string;
  nameEn?: string;
  basePrice: number;
  fastingAr: string;
  fastingEn?: string;
  clinicalImportance: string;
  clinicalImportanceEn?: string;
}

// Example code only: no lab receives it.
const demoCode = (prefix: string) => `${prefix}-${Date.now().toString().slice(-4)}`;

type SortFilter = "default" | "price" | "speed" | "home";

export function LabRouterModal({ isOpen, onClose, testCode = "hba1c", testName }: LabRouterModalProps) {
  const { isRTL } = useLang();
  const [includeHomeVisit, setIncludeHomeVisit] = useState(false);
  const [sortFilter, setSortFilter] = useState<SortFilter>("default");
  const [bookedVoucher, setBookedVoucher] = useState<{ code: string; labName: string; total: number } | null>(null);

  if (!isOpen) return null;

  // Resolve test info from catalog or fallback
  const testInfo: TestItemInfo = (labData.tests as Record<string, TestItemInfo>)[testCode] || {
    nameAr: testName || "تحاليل طبية دورية",
    nameEn: testName || "Routine Medical Labs",
    basePrice: 250,
    fastingAr: "يرجى مراجعة المعمل لمعرفة تعليمات الصيام المحددة لهذا الفحص.",
    fastingEn: "Please consult the lab for test-specific fasting requirements.",
    clinicalImportance: "فحص دوري لمتابعة حالتك الصحية وتحديث سجلك الطبي.",
    clinicalImportanceEn: "Routine test to monitor health metrics and update your record."
  };

  const handleBook = async (lab: LabItemInfo) => {
    const discountedPrice = Math.round(testInfo.basePrice * (1 - lab.discountPercent / 100));
    const total = discountedPrice + (includeHomeVisit && lab.homeVisitAvailable ? lab.homeVisitFee : 0);
    const voucherCode = demoCode(lab.voucherPrefix);

    setBookedVoucher({
      code: voucherCode,
      labName: isRTL ? lab.nameAr : lab.nameEn,
      total,
    });

    const uid = auth.currentUser?.uid;
    if (uid) {
      try {
        await addDoc(collection(db, "patients", uid, "labBookings"), {
          testCode,
          testName: isRTL ? testInfo.nameAr : (testInfo.nameEn || testInfo.nameAr),
          labId: lab.id,
          labName: isRTL ? lab.nameAr : lab.nameEn,
          voucherCode,
          totalPrice: total,
          homeVisitIncluded: includeHomeVisit && lab.homeVisitAvailable,
          createdAt: serverTimestamp(),
          status: "demo",
        });
      } catch (err) {
        console.warn("Lab booking persistence error:", err);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-200">
      <div 
        className="w-full max-w-lg bg-card border-t sm:border border-border rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col animate-in slide-in-from-bottom duration-300"
        dir={isRTL ? "rtl" : "ltr"}
      >
        {/* Header */}
        <div className="p-4 border-b border-border flex items-center justify-between bg-primary/5">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-primary text-primary-foreground text-lg">🧪</span>
            <div>
              <h2 className="font-bold text-foreground text-base">
                {isRTL ? "توجيه وحجز المعامل الذكي" : "Smart Lab Router & Booking"}
              </h2>
              <p className="text-xs text-muted-foreground">
                {isRTL ? "أسعار توضيحية لـ:" : "Example prices for:"} {isRTL ? testInfo.nameAr : (testInfo.nameEn || testInfo.nameAr)}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-muted text-muted-foreground transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          <DemoNotice
            textEn="the labs, prices and codes are examples. No booking is sent to a lab."
            textAr="المعامل والأسعار والأكواد أمثلة فقط، ولا يتم إرسال أي حجز إلى معمل."
          />
          {bookedVoucher ? (
            /* Voucher Generated Screen */
            <div className="text-center py-6 space-y-4 animate-in zoom-in-95 duration-200">
              <div className="w-16 h-16 bg-emerald-500/10 text-emerald-600 rounded-full flex items-center justify-center mx-auto border-2 border-emerald-500/20">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-foreground">
                  {isRTL ? "مثال لكوبون الحجز" : "Example booking voucher"}
                </h3>
                <p className="text-xs text-muted-foreground mt-1">{bookedVoucher.labName}</p>
              </div>

              {/* Digital Pass / QR card */}
              <div className="p-5 bg-muted/40 border-2 border-dashed border-primary/40 rounded-2xl max-w-xs mx-auto space-y-3">
                <div className="bg-white p-3 rounded-xl inline-block shadow-sm">
                  <div className="w-28 h-28 bg-neutral-900 flex flex-col justify-between p-2 rounded-lg text-white">
                    <div className="flex justify-between">
                      <div className="w-5 h-5 border-2 border-white" />
                      <div className="w-5 h-5 border-2 border-white" />
                    </div>
                    <div className="text-center text-[8px] font-mono tracking-widest text-emerald-400 font-bold">SEGEL DEMO</div>
                    <div className="flex justify-between">
                      <div className="w-5 h-5 border-2 border-white" />
                      <div className="w-2 h-2 bg-white" />
                    </div>
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground block">
                    {isRTL ? "كود تجريبي (لا يعمل)" : "Demo code (not valid)"}
                  </span>
                  <p className="font-mono text-xl font-black text-primary tracking-widest">{bookedVoucher.code}</p>
                </div>
                <div className="text-xs text-muted-foreground pt-2 border-t border-border flex justify-between">
                  <span>{isRTL ? "السعر الإجمالي بعد الخصم:" : "Total After Discount:"}</span>
                  <span className="font-bold text-foreground">{bookedVoucher.total} {isRTL ? "ج.م" : "EGP"}</span>
                </div>
              </div>

              <div className="p-3 bg-secondary/30 rounded-xl text-xs text-muted-foreground space-y-1 text-right">
                <p className="font-semibold text-foreground">{isRTL ? "كيف ستعمل الخدمة لاحقاً:" : "How this would work:"}</p>
                <p>
                  {isRTL
                    ? "• ستُظهر الكود في أي فرع للمعمل أو لممرض السحب المنزلي."
                    : "• You would show the code at any lab branch or to the home visit nurse."}
                </p>
                <p>
                  {isRTL
                    ? "• ستصل النتيجة إلى سجلك بعد صدورها."
                    : "• Results would arrive in your Segel timeline."}
                </p>
              </div>

              <button
                onClick={() => setBookedVoucher(null)}
                className="text-xs text-primary font-semibold hover:underline flex items-center justify-center gap-1 mx-auto"
              >
                <span>{isRTL ? "اختر معمل آخر" : "Choose another lab"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            /* Comparison & Selection Screen */
            <>
              {/* Fasting & Clinical Preparation Card */}
              <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-2xl space-y-1 text-xs">
                <p className="font-bold text-amber-900 flex items-center gap-1.5">
                  <span>⚠️ {isRTL ? "تعليمات التحضير والصيام:" : "Fasting & Preparation Instructions:"}</span>
                </p>
                <p className="text-amber-950 leading-relaxed font-medium">
                  {isRTL ? testInfo.fastingAr : (testInfo.fastingEn || testInfo.fastingAr)}
                </p>
                <p className="text-[11px] text-muted-foreground pt-1 border-t border-amber-500/20">
                  {isRTL ? testInfo.clinicalImportance : (testInfo.clinicalImportanceEn || testInfo.clinicalImportance)}
                </p>
              </div>

              {/* Home visit toggle */}
              <div className="p-3 bg-muted/30 border border-border rounded-2xl flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <Home className="w-4 h-4 text-primary" />
                  <div>
                    <p className="font-semibold text-foreground">
                      {isRTL ? "سحب العينة من المنزل (Home Visit)" : "Home Sample Collection"}
                    </p>
                    <p className="text-muted-foreground text-[11px]">
                      {isRTL ? "ممرض يزورك في المنزل لسحب العينة" : "A nurse visits your location"}
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={includeHomeVisit}
                  onChange={(e) => setIncludeHomeVisit(e.target.checked)}
                  className="w-4 h-4 text-primary rounded border-border focus:ring-primary"
                />
              </div>

              {/* Labs comparison list */}
              <div className="space-y-3">
                {/* Filter and sort chips */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                  <span className="text-[11px] text-muted-foreground flex items-center gap-1 shrink-0 font-medium">
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    {isRTL ? "ترتيب حسب:" : "Sort:"}
                  </span>
                  <button
                    onClick={() => setSortFilter("default")}
                    className={`px-2.5 py-1 rounded-xl font-medium shrink-0 transition-colors ${
                      sortFilter === "default" ? "bg-primary text-primary-foreground font-bold" : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {isRTL ? "المقترح الذكي" : "Smart Pick"}
                  </button>
                  <button
                    onClick={() => setSortFilter("price")}
                    className={`px-2.5 py-1 rounded-xl font-medium shrink-0 transition-colors ${
                      sortFilter === "price" ? "bg-primary text-primary-foreground font-bold" : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    💰 {isRTL ? "الأقل سعراً" : "Lowest Price"}
                  </button>
                  <button
                    onClick={() => setSortFilter("speed")}
                    className={`px-2.5 py-1 rounded-xl font-medium shrink-0 transition-colors ${
                      sortFilter === "speed" ? "bg-primary text-primary-foreground font-bold" : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    ⚡ {isRTL ? "الأسرع نتيجة" : "Fastest"}
                  </button>
                  <button
                    onClick={() => {
                      setSortFilter(sortFilter === "home" ? "default" : "home");
                      if (sortFilter !== "home") setIncludeHomeVisit(true);
                    }}
                    className={`px-2.5 py-1 rounded-xl font-medium shrink-0 transition-colors ${
                      sortFilter === "home" ? "bg-primary text-primary-foreground font-bold" : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    🏠 {isRTL ? "سحب منزلي فقط" : "Home Visit"}
                  </button>
                </div>

                <p className="text-xs font-semibold text-muted-foreground">
                  {isRTL ? "اختر المعمل المناسب لك:" : "Choose Partner Lab:"}
                </p>
                {(labData.labs as LabItemInfo[])
                  .filter((lab) => {
                    if (sortFilter === "home" && !lab.homeVisitAvailable) return false;
                    return true;
                  })
                  .sort((a, b) => {
                    if (sortFilter === "price") {
                      const pA = Math.round(testInfo.basePrice * (1 - a.discountPercent / 100));
                      const pB = Math.round(testInfo.basePrice * (1 - b.discountPercent / 100));
                      return pA - pB;
                    }
                    if (sortFilter === "speed") {
                      const hA = parseInt(a.turnaroundHours) || 24;
                      const hB = parseInt(b.turnaroundHours) || 24;
                      return hA - hB;
                    }
                    return 0;
                  })
                  .map((lab) => {
                  const discountPrice = Math.round(testInfo.basePrice * (1 - lab.discountPercent / 100));
                  const finalPrice = discountPrice + (includeHomeVisit && lab.homeVisitAvailable ? lab.homeVisitFee : 0);

                  return (
                    <div 
                      key={lab.id}
                      className="p-4 rounded-2xl border border-border bg-card hover:border-primary/50 transition-all space-y-3 relative overflow-hidden"
                    >
                      {lab.badge && (
                        <span className="absolute top-0 right-0 bg-primary/10 text-primary text-[10px] font-bold px-3 py-1 rounded-bl-xl">
                          {lab.badge}
                        </span>
                      )}

                      <div className="flex items-start justify-between pt-1">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-lg">{lab.logo}</span>
                            <h4 className="font-bold text-sm text-foreground">{isRTL ? lab.nameAr : lab.nameEn}</h4>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1.5">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-primary" />
                              {isRTL ? (lab.turnaroundHoursAr || lab.turnaroundHours) : lab.turnaroundHours}
                            </span>
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
                              {isRTL ? (lab.branchesAr || lab.branches) : lab.branches}
                            </span>
                          </div>
                        </div>

                        {/* Price badge */}
                        <div className="text-right">
                          <span className="text-xs text-muted-foreground line-through block">
                            {testInfo.basePrice} {isRTL ? "ج.م" : "EGP"}
                          </span>
                          <span className="text-base font-bold text-primary block">
                            {finalPrice} {isRTL ? "ج.م" : "EGP"}
                          </span>
                          <span className="text-[10px] text-emerald-600 font-bold">
                            {lab.discountPercent}% {isRTL ? "خصم" : "OFF"}
                          </span>
                        </div>
                      </div>

                      {includeHomeVisit && !lab.homeVisitAvailable && (
                        <p className="text-[11px] text-amber-600 bg-amber-50 p-1.5 rounded-lg text-center">
                          {isRTL ? "خدمة السحب المنزلي غير متوفرة لهذا المعمل" : "Home sample collection not available for this lab"}
                        </p>
                      )}

                      <button
                        onClick={() => handleBook(lab)}
                        className="w-full py-2.5 bg-primary text-primary-foreground font-semibold rounded-xl text-xs hover:opacity-95 transition-opacity flex items-center justify-center gap-1.5 shadow-sm"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>
                          {isRTL
                            ? `احجز بكود خصم سجل (${lab.discountPercent}%)`
                            : `Book with Segel (${lab.discountPercent}% Discount)`}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-border bg-card flex justify-between items-center text-xs text-muted-foreground">
          <span>{isRTL ? "أسعار توضيحية" : "Example prices"}</span>
          <button 
            onClick={onClose}
            className="px-4 py-1.5 bg-muted hover:bg-muted/80 text-foreground font-semibold rounded-xl"
          >
            {isRTL ? "إغلاق" : "Close"}
          </button>
        </div>
      </div>
    </div>
  );
}
