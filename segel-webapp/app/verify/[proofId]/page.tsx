"use client";

// Concept demo page opened by the "health pass" QR code. It checks nothing, and must keep saying so:
// anyone can open this route with any id and claim type.

import { use, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { DEMO_HEALTH_CLAIMS } from "@/lib/crypto/demoHealthPass";

function DemoPassContent({ proofId }: { proofId: string }) {
  const claimType = useSearchParams().get("type");
  const claim = DEMO_HEALTH_CLAIMS.find((c) => c.type === claimType);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col" dir="ltr">
      <header className="bg-card border-b border-border px-4 py-3.5">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <Image
              src="/segel-logo.png"
              alt=""
              width={32}
              height={32}
              className="w-8 h-8 rounded-xl object-contain bg-white p-0.5 border border-border"
            />
            <span className="font-black text-sm text-primary">Segel · سجل</span>
          </Link>
          <span className="text-xs font-bold text-amber-900 bg-amber-100 border border-amber-300 px-2.5 py-0.5 rounded-full">
            Demo
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-md mx-auto w-full px-4 py-6 space-y-4">
        <div className="bg-amber-50 border-2 border-amber-300 text-amber-950 rounded-3xl p-6 text-center space-y-3">
          <AlertTriangle className="w-10 h-10 mx-auto text-amber-600" aria-hidden />
          <h1 className="text-xl font-black">This is a demo, not a medical proof</h1>
          <p className="text-sm leading-relaxed">
            Nothing on this page was checked. Do not use it for treatment, work, travel or insurance.
          </p>
          <div dir="rtl" lang="ar" className="border-t border-amber-300 pt-3 space-y-1">
            <p className="font-bold">هذا عرض تجريبي وليس إثباتاً طبياً</p>
            <p className="text-sm leading-relaxed">
              لم يتم التحقق من أي معلومة في هذه الصفحة. لا تعتمد عليها في العلاج أو العمل أو السفر أو التأمين.
            </p>
          </div>
        </div>

        <dl className="bg-card border border-border rounded-2xl p-4 space-y-3 text-sm">
          {claim && (
            <div>
              <dt className="text-xs text-muted-foreground">Example claim (not checked)</dt>
              <dd className="font-semibold">{claim.titleEn}</dd>
              <dd dir="rtl" lang="ar" className="text-muted-foreground">
                {claim.titleAr}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-muted-foreground">Demo pass ID</dt>
            <dd className="font-mono text-xs break-all">{proofId}</dd>
          </div>
        </dl>

        <p className="text-sm text-muted-foreground leading-relaxed">
          The idea: one day a patient could prove a single health fact, such as a blood type, without sharing their
          whole record.
        </p>

        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-primary font-bold hover:underline">
          About Segel
          <ArrowRight className="w-4 h-4" aria-hidden />
        </Link>
      </main>
    </div>
  );
}

export default function VerifyPage({ params }: { params: Promise<{ proofId: string }> }) {
  const { proofId } = use(params);

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin" />
        </div>
      }
    >
      <DemoPassContent proofId={proofId} />
    </Suspense>
  );
}
