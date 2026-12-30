"use client";

import { useState } from "react";
import { checkOTCInteraction, OTCResult, ActivePrescriptionInput } from "@/lib/rules/otcChecker";
import { useLang } from "@/lib/i18n/LangProvider";
import { AlertTriangle, ShieldCheck, X, Pill, Tag } from "lucide-react";

interface OTCCheckerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activePrescriptions: ActivePrescriptionInput[];
  chronicConditions?: string[];
}

const QUICK_CHIPS = [
  { labelEn: "Brufen (Ibuprofen)", labelAr: "بروفين (Brufen)", value: "brufen" },
  { labelEn: "Cataflam (Diclofenac)", labelAr: "كتافلام (Cataflam)", value: "cataflam" },
  { labelEn: "Congestal (Cold Relief)", labelAr: "كونجستال (Congestal)", value: "congestal" },
  { labelEn: "Voltaren", labelAr: "فولتارين (Voltaren)", value: "voltaren" },
  { labelEn: "Antinal", labelAr: "أنتينال (Antinal)", value: "antinal" },
  { labelEn: "Panadol Advance", labelAr: "بنادول (Panadol)", value: "panadol" },
];

export function OTCCheckerDrawer({ isOpen, onClose, activePrescriptions, chronicConditions = [] }: OTCCheckerDrawerProps) {
  const { isRTL } = useLang();
  const [searchTerm, setSearchTerm] = useState("");
  const [result, setResult] = useState<OTCResult | null>(null);
  const [showVoucher, setShowVoucher] = useState(false);

  if (!isOpen) return null;

  const handleCheck = (query: string) => {
    if (!query.trim()) return;
    setSearchTerm(query);
    const res = checkOTCInteraction(query, activePrescriptions, chronicConditions);
    setResult(res);
    setShowVoucher(false);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-200">
      <div 
        className="w-full max-w-lg bg-card border-t sm:border border-border rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col animate-in slide-in-from-bottom duration-300"
        dir={isRTL ? "rtl" : "ltr"}
      >
        {/* Header */}
        <div className="p-4 border-b border-border flex items-center justify-between bg-muted/40">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-primary/10 text-primary text-lg">🔔</span>
            <div>
              <h2 className="font-bold text-foreground text-base">
                {isRTL ? "اسأل قبل ما تشتري (فاحص الأدوية اليومية)" : "OTC Medicine Safety Checker ('Ask Before Buying')"}
              </h2>
              <p className="text-xs text-muted-foreground">
                {isRTL ? "افحص تعارض أي مسكن أو علاج برد مع أدويتك وحالتك" : "Screen pain relievers and cold meds against your health record"}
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

        {/* Content */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {/* Search bar */}
          <div className="relative">
            <input
              type="text"
              placeholder={isRTL ? "اكتب اسم الدواء (مثال: بروفين، كتافلام، كونجستال)..." : "Type medicine name (e.g. Brufen, Cataflam, Congestal)..."}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCheck(searchTerm)}
              className="w-full px-4 py-3 rounded-2xl border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <button
              onClick={() => handleCheck(searchTerm)}
              className={`absolute top-2 bottom-2 px-3 bg-primary text-primary-foreground rounded-xl text-xs font-semibold hover:opacity-90 transition-opacity ${
                isRTL ? "left-2" : "right-2"
              }`}
            >
              {isRTL ? "فحص" : "Check"}
            </button>
          </div>

          {/* Quick chips */}
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground font-medium">
              {isRTL ? "الأدوية الأكثر بحثاً:" : "Commonly Searched Medications:"}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip.value}
                  onClick={() => handleCheck(chip.value)}
                  className="px-2.5 py-1 rounded-xl bg-muted/60 hover:bg-muted text-xs font-medium text-foreground transition-colors border border-border/50"
                >
                  {isRTL ? chip.labelAr : chip.labelEn}
                </button>
              ))}
            </div>
          </div>

          {/* Results card */}
          {result && (
            <div className="space-y-3 pt-2 animate-in fade-in-50 duration-200">
              <div 
                className={`p-4 rounded-2xl border-2 space-y-3 ${
                  result.isSafe 
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-950" 
                    : result.severity === "high"
                    ? "bg-destructive/10 border-destructive/30 text-destructive-foreground"
                    : "bg-amber-500/10 border-amber-500/30 text-amber-950"
                }`}
              >
                <div className="flex items-center gap-2">
                  {result.isSafe ? (
                    <ShieldCheck className="w-6 h-6 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className={`w-6 h-6 shrink-0 ${result.severity === "high" ? "text-destructive" : "text-amber-600"}`} />
                  )}
                  <div>
                    <h3 className="font-bold text-sm text-foreground">{result.otcName}</h3>
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      {result.isSafe 
                        ? (isRTL ? "لا يوجد تعارض في قائمتنا" : "No conflict in our list")
                        : result.severity === "unknown"
                        ? (isRTL ? "غير موجود في القائمة" : "Not in our list")
                        : result.severity === "high"
                        ? (isRTL ? "خطر تعارض مرتفع ⛔" : "High Severity Risk ⛔")
                        : (isRTL ? "تنبيه تعارض دوائي ⚠️" : "Moderate Precaution ⚠️")}
                    </span>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-foreground font-medium">
                  {isRTL ? result.explanationAr : (result.explanationEn || result.explanationAr)}
                </p>

                {result.conflictingMeds.length > 0 && (
                  <div className="text-xs pt-1 border-t border-border/40">
                    <span className="text-muted-foreground">
                      {isRTL ? "يتعارض مع:" : "Interacts with:"}{" "}
                    </span>
                    <span className="font-bold text-foreground">{result.conflictingMeds.join(", ")}</span>
                  </div>
                )}
              </div>

              {/* Safe alternative & voucher */}
              {result.safeAlternative && (
                <div className="p-4 rounded-2xl bg-card border border-border shadow-xs space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                    <Pill className="w-4 h-4 text-primary" />
                    <span>{isRTL ? "بديل يمكنك سؤال الصيدلي عنه:" : "Alternative to ask your pharmacist about:"}</span>
                  </div>
                  <p className="font-bold text-sm text-primary">{result.safeAlternative.name}</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {isRTL ? result.safeAlternative.reasonAr : (result.safeAlternative.reasonEn || result.safeAlternative.reasonAr)}
                  </p>

                  <div className="pt-2 border-t border-border flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-muted-foreground block">
                        {isRTL ? "كوبون تجريبي:" : "Demo voucher:"}
                      </span>
                      <span className="font-mono font-bold text-xs text-foreground bg-muted px-2 py-0.5 rounded">
                        {result.safeAlternative.discountCode}
                      </span>
                    </div>
                    <button
                      onClick={() => setShowVoucher(true)}
                      className="px-3 py-1.5 bg-primary text-primary-foreground rounded-xl text-xs font-semibold hover:opacity-90 flex items-center gap-1"
                    >
                      <Tag className="w-3.5 h-3.5" />
                      <span>{isRTL ? "عرض مثال الخصم" : "Show example offer"}</span>
                    </button>
                  </div>

                  {showVoucher && (
                    <div className="mt-2 p-2.5 bg-secondary/50 rounded-xl text-center text-xs text-primary font-medium animate-in fade-in duration-200">
                      {isRTL
                        ? "عرض تجريبي: لا توجد صيدليات شريكة بعد، وهذا الكود لا يعمل."
                        : "Demo: there are no partner pharmacies yet, so this code does not work."}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-border bg-muted/20 flex justify-between items-center text-xs text-muted-foreground">
          <span>{isRTL ? "قائمة محدودة ولا تفحص الحساسية. اسأل الصيدلي." : "Short list; does not check allergies. Ask a pharmacist."}</span>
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
