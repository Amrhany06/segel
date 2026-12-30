"use client";

import { FlaskConicalOff } from "lucide-react";
import { useLang } from "@/lib/i18n/LangProvider";

interface DemoNoticeProps {
  textEn: string;
  textAr: string;
}

/** Marks a feature that only demonstrates an idea and is not connected to a real service. */
export function DemoNotice({ textEn, textAr }: DemoNoticeProps) {
  const { isRTL } = useLang();
  return (
    <div
      role="note"
      dir={isRTL ? "rtl" : "ltr"}
      className="flex items-start gap-2 bg-amber-50 border border-amber-300 text-amber-900 rounded-xl px-3 py-2.5 text-xs leading-relaxed"
    >
      <FlaskConicalOff className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
      <p>
        <strong>{isRTL ? "عرض تجريبي: " : "Demo: "}</strong>
        {isRTL ? textAr : textEn}
      </p>
    </div>
  );
}
