"use client";

import { use, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, ShieldCheck, Lock, ArrowRight } from "lucide-react";
import { PRESET_HEALTH_CLAIMS } from "@/lib/crypto/zkpMock";

function VerifyContent({ proofId }: { proofId: string }) {
  const searchParams = useSearchParams();
  const hash = searchParams.get("hash") || "SGL-SIG-849204A921";
  const claimType = searchParams.get("type") || "viral_clearance";

  const claim = PRESET_HEALTH_CLAIMS.find((c) => c.type === claimType) || PRESET_HEALTH_CLAIMS[0];
  const currentDate = new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 flex flex-col justify-between" dir="ltr">
      {/* Top Header */}
      <header className="bg-white border-b border-neutral-200 px-4 py-3.5 sticky top-0 z-10 shadow-2xs">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <Image
              src="/segel-logo.png"
              alt="Segel"
              width={32}
              height={32}
              className="w-8 h-8 rounded-xl object-contain bg-white p-0.5 border border-neutral-200 shadow-xs"
            />
            <div>
              <span className="font-black text-sm text-primary leading-tight block">Segel · سجل</span>
              <span className="text-[10px] text-neutral-500 block -mt-0.5 font-medium">Cryptographic Health Ledger</span>
            </div>
          </Link>
          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" />
            ZKP Protected
          </span>
        </div>
      </header>

      {/* Main Verification Card */}
      <main className="flex-1 max-w-md mx-auto w-full px-4 py-6 space-y-4">
        {/* Verification Success Banner */}
        <div className="bg-white border border-emerald-200 rounded-3xl p-6 shadow-sm text-center space-y-3 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600" />
          
          <div className="w-16 h-16 bg-emerald-50 rounded-2xl flex items-center justify-center mx-auto text-emerald-600 shadow-xs border border-emerald-100">
            <CheckCircle2 className="w-10 h-10 animate-in zoom-in-75 duration-300" />
          </div>

          <div>
            <span className="text-[10px] font-bold tracking-widest text-emerald-700 uppercase bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
              Cryptographically Verified
            </span>
            <h1 className="text-xl font-black text-neutral-900 mt-2">
              {claim.titleEn}
            </h1>
            <p className="text-sm font-bold text-neutral-700 mt-0.5" dir="rtl">
              {claim.titleAr}
            </p>
          </div>

          <div className="bg-emerald-50/60 border border-emerald-100 rounded-2xl p-3.5 text-left">
            <p className="text-xs text-neutral-700 leading-relaxed font-medium">
              {claim.statementAr}
            </p>
            <p className="text-[11px] text-neutral-500 mt-1.5 italic">
              Attestation validated against accredited laboratory investigations on the Segel Health Ledger.
            </p>
          </div>
        </div>

        {/* Cryptographic Ledger Details */}
        <div className="bg-white border border-neutral-200 rounded-2xl p-4 shadow-2xs space-y-3 text-xs">
          <h3 className="font-bold text-neutral-800 text-xs uppercase tracking-wider flex items-center gap-1.5 pb-2 border-b border-neutral-100">
            <Lock className="w-3.5 h-3.5 text-primary" />
            Verification Ledger Proof
          </h3>

          <div className="space-y-2 font-mono text-[11px]">
            <div className="flex justify-between items-center py-1">
              <span className="text-neutral-500 font-sans">Document / Proof ID:</span>
              <span className="font-bold text-neutral-900 bg-neutral-100 px-2 py-0.5 rounded">{proofId}</span>
            </div>

            <div className="flex justify-between items-center py-1">
              <span className="text-neutral-500 font-sans">Verification Hash:</span>
              <span className="font-bold text-primary truncate max-w-[170px]" title={hash}>
                {hash.slice(0, 18)}...
              </span>
            </div>

            <div className="flex justify-between items-center py-1">
              <span className="text-neutral-500 font-sans">Verification Date:</span>
              <span className="text-neutral-800 font-sans font-medium">{currentDate}</span>
            </div>

            <div className="flex justify-between items-center py-1">
              <span className="text-neutral-500 font-sans">Status:</span>
              <span className="text-emerald-700 font-sans font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                ACTIVE &amp; VALID
              </span>
            </div>
          </div>
        </div>

        {/* Zero-Knowledge Privacy Guarantee Card */}
        <div className="bg-gradient-to-br from-primary/5 to-teal-50 border border-primary/20 rounded-2xl p-4 text-xs space-y-2">
          <div className="flex items-center gap-1.5 font-bold text-primary">
            <ShieldCheck className="w-4 h-4" />
            <span>Zero-Knowledge Privacy Guarantee</span>
          </div>
          <p className="text-[11px] text-neutral-600 leading-relaxed">
            This verification proves the medical criteria are 100% satisfied without disclosing the patient's prescriptions, detailed diagnostic numbers, or full health history.
          </p>
          <p className="text-[11px] text-neutral-600 leading-relaxed" dir="rtl">
            تضمن هذه الوثيقة صحة المعيار الطبي دون كشف أدوية المريض أو أرقام تحاليله الخاصة أو تاريخه المرضي، حمايةً للخصوصية الطبية وفقاً للقانون.
          </p>
        </div>

        {/* Return Button */}
        <div className="pt-2 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-primary font-bold hover:underline"
          >
            <span>Learn more about Segel Health Platform</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </main>

      {/* Footer */}
      <footer className="py-4 text-center text-[10px] text-neutral-400 border-t border-neutral-200 bg-white">
        <p>Segel Health · Unified Electronic Health Ledger · Egypt</p>
        <p className="mt-0.5">PDPL Law No. 151/2020 Compliant Cryptographic Attestation</p>
      </footer>
    </div>
  );
}

export default function VerifyPage({ params }: { params: Promise<{ proofId: string }> }) {
  const { proofId } = use(params);

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-neutral-50 flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin" />
        </div>
      }
    >
      <VerifyContent proofId={proofId} />
    </Suspense>
  );
}
