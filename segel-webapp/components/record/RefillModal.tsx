"use client";

import { useState } from "react";
import { useLang } from "@/lib/i18n/LangProvider";
import { X, CheckCircle2, Truck, Store, Tag, Clock, ArrowRight } from "lucide-react";

interface RefillModalProps {
  isOpen: boolean;
  onClose: () => void;
  medicationName?: string;
  dose?: string;
}

const PARTNER_PHARMACIES = [
  {
    id: "pharm1",
    nameEn: "Partner Pharmacy 1",
    nameAr: "صيدلية شريكة 1",
    branchesEn: "250+ Branches",
    branchesAr: "250+ فرع",
    discount: 10,
    deliveryTimeEn: "30-45 mins",
    deliveryTimeAr: "30-45 دقيقة",
    deliveryFee: 15,
    logo: "💊",
  },
  {
    id: "pharm2",
    nameEn: "Partner Pharmacy 2",
    nameAr: "صيدلية شريكة 2",
    branchesEn: "180+ Branches",
    branchesAr: "180+ فرع",
    discount: 10,
    deliveryTimeEn: "30-45 mins",
    deliveryTimeAr: "30-45 دقيقة",
    deliveryFee: 15,
    logo: "🏥",
  },
  {
    id: "pharm3",
    nameEn: "Partner Pharmacy 3",
    nameAr: "صيدلية شريكة 3",
    branchesEn: "120+ Branches",
    branchesAr: "120+ فرع",
    discount: 10,
    deliveryTimeEn: "40-60 mins",
    deliveryTimeAr: "40-60 دقيقة",
    deliveryFee: 20,
    logo: "✨",
  },
];

export function RefillModal({ isOpen, onClose, medicationName = "Active Regimen", dose = "" }: RefillModalProps) {
  const { isRTL } = useLang();
  const [selectedPharmacyId, setSelectedPharmacyId] = useState("pharm1");
  const [orderType, setOrderType] = useState<"delivery" | "pickup">("delivery");
  const [address, setAddress] = useState(isRTL ? "القاهرة، مدينة نصر" : "Cairo, Nasr City");
  const [completedOrder, setCompletedOrder] = useState<{ code: string; pharmacy: string; totalEst: number } | null>(null);

  if (!isOpen) return null;

  const selectedPharm = PARTNER_PHARMACIES.find(p => p.id === selectedPharmacyId) || PARTNER_PHARMACIES[0];

  const handleConfirm = () => {
    const timeCode = Date.now().toString().slice(-4);
    setCompletedOrder({
      code: `REFILL-${selectedPharm.id.toUpperCase()}-${timeCode}`,
      pharmacy: isRTL ? selectedPharm.nameAr : selectedPharm.nameEn,
      totalEst: 180,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-200">
      <div 
        className="w-full max-w-lg bg-card border-t sm:border border-border rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col animate-in slide-in-from-bottom duration-300"
        dir={isRTL ? "rtl" : "ltr"}
      >
        {/* Header */}
        <div className="p-4 border-b border-border flex items-center justify-between bg-primary/5">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-primary text-primary-foreground text-lg">💊</span>
            <div>
              <h2 className="font-bold text-foreground text-base">
                {isRTL ? "إعادة صرف الروشتة فوري" : "Instant Prescription Refill"}
              </h2>
              <p className="text-xs text-muted-foreground">{medicationName} {dose}</p>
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
          {completedOrder ? (
            /* Confirmation Screen */
            <div className="text-center py-6 space-y-4 animate-in zoom-in-95 duration-200">
              <div className="w-16 h-16 bg-emerald-500/10 text-emerald-600 rounded-full flex items-center justify-center mx-auto border-2 border-emerald-500/20">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-foreground">
                  {isRTL ? "تم إرسال طلب إعادة الصرف!" : "Refill Order Sent Successfully!"}
                </h3>
                <p className="text-xs text-muted-foreground mt-1">{completedOrder.pharmacy}</p>
              </div>

              {/* Order Card */}
              <div className="p-5 bg-muted/40 border-2 border-dashed border-primary/40 rounded-2xl max-w-xs mx-auto space-y-2">
                <span className="text-[10px] text-muted-foreground block">
                  {isRTL ? "كود الطلب والخصم" : "Order & Discount Voucher Code"}
                </span>
                <p className="font-mono text-xl font-bold text-primary tracking-widest">{completedOrder.code}</p>
                <div className="text-xs text-muted-foreground pt-1 border-t border-border flex justify-between">
                  <span>{isRTL ? "نوع الاستلام:" : "Fulfillment:"}</span>
                  <span className="font-semibold text-foreground">
                    {orderType === "delivery"
                      ? (isRTL ? "توصيل للمنزل" : "Home Delivery")
                      : (isRTL ? "استلام من الفرع" : "In-Branch Pickup")}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground flex justify-between">
                  <span>{isRTL ? "الخصم المطبق:" : "Applied Discount:"}</span>
                  <span className="font-bold text-emerald-600">10% {isRTL ? "خصم سجل" : "Segel Benefit"}</span>
                </div>
              </div>

              <div className="p-3 bg-secondary/30 rounded-xl text-xs text-muted-foreground space-y-1">
                <p className="font-semibold text-foreground">{isRTL ? "الخطوات التالية:" : "Next Steps:"}</p>
                <p>
                  {isRTL
                    ? "• تم إرسال الروشتة الموثقة رقمياً للصيدلية الشريكة لتجهيز الجرعة الدقيقة."
                    : "• Digitally verified prescription sent to partner pharmacy for accurate dispensation."}
                </p>
                <p>
                  {orderType === "delivery"
                    ? (isRTL ? "• سيتواصل معك مندوب التوصيل خلال 30 دقيقة." : "• Courier will contact you within 30 minutes.")
                    : (isRTL ? "• يمكنك إظهار الكود في أقرب فرع واستلام دوائك فوراً." : "• Show this voucher code at the counter for instant pickup.")}
                </p>
                <span className="text-[10px] text-primary block mt-1">
                  {isRTL ? "عمولة سجل المسجلة: 7% من قيمة العملية" : "Segel Platform Commission: 7% affiliate cut"}
                </span>
              </div>

              <button
                onClick={() => setCompletedOrder(null)}
                className="text-xs text-primary font-semibold hover:underline flex items-center justify-center gap-1 mx-auto"
              >
                <span>{isRTL ? "طلب آخر أو تعديل" : "Order another or edit"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            /* Order Form */
            <>
              {/* Delivery vs Pickup tabs */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-muted/40 rounded-2xl border border-border">
                <button
                  onClick={() => setOrderType("delivery")}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                    orderType === "delivery" 
                      ? "bg-card text-primary shadow-xs border border-border" 
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Truck className="w-4 h-4" />
                  <span>{isRTL ? "توصيل للمنزل" : "Home Delivery"}</span>
                </button>
                <button
                  onClick={() => setOrderType("pickup")}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                    orderType === "pickup" 
                      ? "bg-card text-primary shadow-xs border border-border" 
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Store className="w-4 h-4" />
                  <span>{isRTL ? "استلام من الصيدلية" : "Pharmacy Pickup"}</span>
                </button>
              </div>

              {/* Address input if delivery */}
              {orderType === "delivery" && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">
                    {isRTL ? "عنوان التوصيل:" : "Delivery Address:"}
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-xs focus:ring-1 focus:ring-primary focus:outline-none"
                    placeholder={isRTL ? "العنوان بالتفصيل..." : "Enter your full delivery address..."}
                  />
                </div>
              )}

              {/* Pharmacy options */}
              <div className="space-y-2.5">
                <label className="text-xs font-semibold text-muted-foreground">
                  {isRTL ? "اختر الصيدلية الشريكة:" : "Select Partner Pharmacy:"}
                </label>
                {PARTNER_PHARMACIES.map((pharm) => {
                  const isSelected = selectedPharmacyId === pharm.id;
                  return (
                    <div
                      key={pharm.id}
                      onClick={() => setSelectedPharmacyId(pharm.id)}
                      className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between ${
                        isSelected 
                          ? "border-primary bg-primary/5 shadow-xs" 
                          : "border-border bg-card hover:border-border/80"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xl">{pharm.logo}</span>
                        <div>
                          <p className="font-bold text-sm text-foreground">{isRTL ? pharm.nameAr : pharm.nameEn}</p>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                            <span>{isRTL ? pharm.branchesAr : pharm.branchesEn}</span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {isRTL ? pharm.deliveryTimeAr : pharm.deliveryTimeEn}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full block text-center">
                          {pharm.discount}% {isRTL ? "خصم" : "OFF"}
                        </span>
                        {orderType === "delivery" && (
                          <span className="text-[10px] text-muted-foreground mt-1 block">
                            {isRTL ? `توصيل: ${pharm.deliveryFee} ج.م` : `Delivery: ${pharm.deliveryFee} EGP`}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pricing & CTA */}
              <div className="p-3 bg-secondary/30 rounded-2xl space-y-2">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-muted-foreground">
                    {isRTL ? "خصم سجل المطبق:" : "Applied Discount:"}
                  </span>
                  <span className="text-emerald-600 font-bold">{selectedPharm.discount}% {isRTL ? "خصم فوري" : "Instant"}</span>
                </div>
                <div className="flex justify-between text-xs font-bold text-foreground border-t border-secondary pt-2">
                  <span>{isRTL ? "الصيدلية المختارة:" : "Selected Pharmacy:"}</span>
                  <span className="text-primary">{isRTL ? selectedPharm.nameAr : selectedPharm.nameEn}</span>
                </div>
              </div>

              <button
                onClick={handleConfirm}
                className="w-full py-3 bg-primary text-primary-foreground font-bold rounded-2xl text-sm hover:opacity-95 transition-opacity flex items-center justify-center gap-2 shadow-sm"
              >
                <Tag className="w-4 h-4" />
                <span>
                  {isRTL
                    ? `تأكيد طلب الصرف بخصم ${selectedPharm.discount}%`
                    : `Confirm Refill Order (${selectedPharm.discount}% Discount)`}
                </span>
              </button>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-border bg-card flex justify-between items-center text-xs text-muted-foreground">
          <span>{isRTL ? "روشتة موثقة برقم الترخيص" : "Licensed E-Prescription"}</span>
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
