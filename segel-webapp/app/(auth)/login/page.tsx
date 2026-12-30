"use client";

import { useCallback, useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  ConfirmationResult,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { useLang } from "@/lib/i18n/LangProvider";
import { Phone, Mail, Lock, ChevronLeft, AlertCircle } from "lucide-react";

declare global {
  interface Window {
    recaptchaVerifier?: RecaptchaVerifier;
  }
}

type AuthMode = "email" | "phone";
type EmailStep = "signin" | "signup";
type PhoneStep = "phone" | "otp";

export default function LoginPage() {
  const { t } = useLang();
  const router = useRouter();

  const [mode, setMode] = useState<AuthMode>("email");
  const [emailStep, setEmailStep] = useState<EmailStep>("signin");
  const [phoneStep, setPhoneStep] = useState<PhoneStep>("phone");

  // Input states
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const confirmationRef = useRef<ConfirmationResult | null>(null);

  const checkRedirect = useCallback(async (uid: string) => {
    try {
      const patientDoc = await getDoc(doc(db, "patients", uid));
      if (patientDoc.exists()) {
        router.push("/timeline");
      } else {
        router.push("/onboarding");
      }
    } catch (err) {
      console.error("Profile check redirect error:", err);
      router.push("/timeline");
    }
  }, [router]);

  const handleAuthError = useCallback((err: unknown) => {
    const errorObj = err as { code?: string; message?: string };
    const code = errorObj?.code || "";
    const msg = errorObj?.message || (err instanceof Error ? err.message : "Authentication failed");

    if (code === "auth/unauthorized-domain" || msg.includes("unauthorized-domain")) {
      setError(
        "⚠️ Domain not authorized: In Firebase Console → Authentication → Settings → Authorized domains, add 'segel-webapp.vercel.app' (or your custom domain)."
      );
    } else if (code === "auth/operation-not-allowed") {
      setError("⚠️ Provider not enabled in Firebase Console → Authentication → Sign-in method.");
    } else if (code === "auth/popup-closed-by-user" || msg.includes("popup-closed-by-user")) {
      setError("Google sign-in was closed before completing.");
    } else if (code === "auth/account-exists-with-different-credential") {
      setError("An account already exists with this email using a different sign-in method.");
    } else if (code === "auth/user-not-found" || code === "auth/invalid-credential" || msg.includes("invalid-credential")) {
      setError("Invalid email or password.");
    } else if (code === "auth/email-already-in-use" || msg.includes("email-already-in-use")) {
      setError("This email is already registered. Try signing in instead.");
    } else if (code === "auth/weak-password" || msg.includes("weak-password")) {
      setError("Password should be at least 6 characters.");
    } else {
      setError(msg);
    }
  }, []);

  // Check for redirect result from Google sign-in (especially mobile / fallback)
  useEffect(() => {
    getRedirectResult(auth)
      .then(async (cred) => {
        if (cred?.user) {
          await checkRedirect(cred.user.uid);
        }
      })
      .catch((err: unknown) => {
        console.error("Google redirect auth error:", err);
        handleAuthError(err);
      });
  }, [checkRedirect, handleAuthError]);

  // --- Google Sign-In Flow ---
  const handleGoogleSignIn = async () => {
    setError("");
    setLoading(true);

    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });

      // Try popup first
      try {
        const cred = await signInWithPopup(auth, provider);
        if (cred?.user) {
          await checkRedirect(cred.user.uid);
          return;
        }
      } catch (popupErr: unknown) {
        const pErr = popupErr as { code?: string };
        // If popup was blocked or mobile device, fallback seamlessly to redirect
        if (
          pErr?.code === "auth/popup-blocked" ||
          pErr?.code === "auth/cancelled-popup-request" ||
          (typeof navigator !== "undefined" && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent))
        ) {
          await signInWithRedirect(auth, provider);
          return;
        }
        throw popupErr;
      }
    } catch (err: unknown) {
      console.error("Google Auth Error:", err);
      handleAuthError(err);
    } finally {
      setLoading(false);
    }
  };

  // --- Email Flow ---
  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      let cred;
      if (emailStep === "signin") {
        cred = await signInWithEmailAndPassword(auth, email, password);
      } else {
        cred = await createUserWithEmailAndPassword(auth, email, password);
      }
      await checkRedirect(cred.user.uid);
    } catch (err: unknown) {
      console.error("Email Auth Error:", err);
      handleAuthError(err);
    } finally {
      setLoading(false);
    }
  };

  // --- Phone Flow ---
  const getVerifier = () => {
    if (typeof window === "undefined") return null;
    if (window.recaptchaVerifier) {
      try {
        window.recaptchaVerifier.clear();
      } catch {
        /* ignore */
      }
      window.recaptchaVerifier = undefined;
    }

    const container = document.getElementById("recaptcha-container");
    if (!container) return null;

    window.recaptchaVerifier = new RecaptchaVerifier(auth, container, {
      size: "invisible",
      callback: () => {},
      "expired-callback": () => {
        setError("reCAPTCHA expired. Please try again.");
      },
    });

    return window.recaptchaVerifier;
  };

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = phone.replace(/\D/g, "");
    if (cleaned.length < 10) {
      setError("Enter a valid phone number");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const fullPhone = `+20${cleaned.replace(/^0/, "")}`;
      const verifier = getVerifier();
      if (!verifier) throw new Error("reCAPTCHA initialization failed");
      const result = await signInWithPhoneNumber(auth, fullPhone, verifier);
      confirmationRef.current = result;
      setPhoneStep("otp");
    } catch (err: unknown) {
      console.error("Phone Auth Error:", err);
      handleAuthError(err);
      if (window.recaptchaVerifier) {
        try {
          window.recaptchaVerifier.clear();
        } catch {
          /* ignore */
        }
        window.recaptchaVerifier = undefined;
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOTPSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length !== 6) {
      setError("Code must be 6 digits");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const credential = await confirmationRef.current!.confirm(otp);
      await checkRedirect(credential.user.uid);
    } catch (err: unknown) {
      handleAuthError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-card max-w-md mx-auto px-6 py-12 shadow-sm">
      {/* Logo Header */}
      <div className="mb-8 flex items-center gap-3.5">
        <Image
          src="/segel-logo.jpg"
          alt="Segel"
          width={52}
          height={52}
          priority
          className="w-13 h-13 rounded-2xl object-contain bg-white p-1 border border-border shadow-xs"
        />
        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-primary">Segel</span>
            <span className="text-lg font-bold text-muted-foreground">سجل</span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">Your medical record, always with you</p>
        </div>
      </div>

      {/* Global Error Banner */}
      {error && (
        <div className="bg-destructive/10 border border-destructive/30 text-destructive text-xs leading-relaxed p-3.5 rounded-xl mb-5 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* 1. Google Sign-In Button */}
      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={loading}
        className="w-full flex items-center justify-center gap-3 bg-white border-2 border-border py-3.5 rounded-xl font-semibold text-sm text-foreground hover:bg-gray-50 active:scale-[0.99] transition-all disabled:opacity-50 shadow-xs mb-5"
      >
        <svg width="20" height="20" viewBox="0 0 24 24">
          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
        </svg>
        <span>{loading ? "Connecting..." : "Sign in with Google"}</span>
      </button>

      {/* Divider */}
      <div className="flex items-center gap-3 mb-5">
        <div className="flex-1 h-px bg-border" />
        <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">or with email</span>
        <div className="flex-1 h-px bg-border" />
      </div>

      {mode === "email" ? (
        /* Normal Email & Password Form */
        <div>
          <div className="mb-4">
            <h1 className="text-xl font-bold text-foreground">
              {emailStep === "signin" ? "Sign in with Email" : "Create your account"}
            </h1>
            <p className="text-muted-foreground text-xs mt-0.5">
              {emailStep === "signin" ? "Enter your email and password to access your record" : "Enter your email and a password to get started"}
            </p>
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-foreground/80 mb-1">Email address</label>
              <div className="flex items-center border border-border rounded-xl px-3 bg-card focus-within:ring-2 focus-within:ring-ring">
                <Mail className="w-4 h-4 text-muted-foreground mr-2 shrink-0" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="flex-1 py-3 outline-none bg-transparent text-foreground text-sm"
                  autoComplete="email"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground/80 mb-1">Password</label>
              <div className="flex items-center border border-border rounded-xl px-3 bg-card focus-within:ring-2 focus-within:ring-ring">
                <Lock className="w-4 h-4 text-muted-foreground mr-2 shrink-0" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="flex-1 py-3 outline-none bg-transparent text-foreground text-sm"
                  autoComplete={emailStep === "signin" ? "current-password" : "new-password"}
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-primary text-primary-foreground py-3.5 rounded-xl font-semibold text-sm disabled:opacity-50 hover:bg-primary/90 transition-colors shadow-xs"
            >
              {loading ? "Processing..." : emailStep === "signin" ? "Sign In" : "Create Account"}
            </button>
          </form>

          <div className="text-center mt-4">
            <button
              type="button"
              onClick={() => {
                setEmailStep(emailStep === "signin" ? "signup" : "signin");
                setError("");
              }}
              className="text-xs text-primary hover:underline font-semibold"
            >
              {emailStep === "signin" ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
            </button>
          </div>

          {/* Switch to Phone */}
          <div className="mt-8 pt-4 border-t border-border text-center">
            <button
              type="button"
              onClick={() => {
                setMode("phone");
                setError("");
              }}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground font-medium"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Or sign in with Egyptian phone number (OTP)</span>
            </button>
          </div>
        </div>
      ) : (
        /* Phone OTP Flow */
        <div>
          <div className="mb-4">
            <button
              type="button"
              onClick={() => {
                setMode("email");
                setError("");
              }}
              className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium mb-3"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Back to Email login
            </button>

            <h1 className="text-xl font-bold text-foreground">
              {phoneStep === "phone" ? t("login_title") : t("otp_title")}
            </h1>
            <p className="text-muted-foreground text-xs mt-0.5">
              {phoneStep === "phone" ? t("login_subtitle") : t("otp_subtitle")}
            </p>
          </div>

          {phoneStep === "phone" ? (
            <form onSubmit={handlePhoneSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-foreground/80 mb-1">
                  {t("login_phone_label")}
                </label>
                <div className="flex border border-border rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-ring focus-within:border-transparent">
                  <span className="flex items-center justify-center px-4 bg-background text-muted-foreground border-r border-border text-sm font-medium gap-1.5">
                    <Phone className="w-4 h-4" /> +20
                  </span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                    placeholder="100 123 4567"
                    className="flex-1 px-4 py-3 outline-none bg-card text-foreground text-sm"
                    maxLength={11}
                    autoComplete="tel"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-primary text-primary-foreground py-3.5 rounded-xl font-semibold text-sm disabled:opacity-50 hover:bg-primary/90 transition-colors"
              >
                {loading ? t("login_sending") : t("login_cta")}
              </button>
            </form>
          ) : (
            <div>
              <p className="text-primary font-medium text-sm mb-4">+20 {phone}</p>
              <form onSubmit={handleOTPSubmit} className="space-y-3.5">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="------"
                  className="w-full border border-border rounded-xl px-4 py-3 text-center text-2xl tracking-[0.5em] outline-none focus:ring-2 focus:ring-ring bg-card text-foreground font-mono"
                  maxLength={6}
                  required
                />

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-primary text-primary-foreground py-3.5 rounded-xl font-semibold text-sm disabled:opacity-50 hover:bg-primary/90 transition-colors"
                >
                  {loading ? "Verifying..." : t("otp_cta")}
                </button>

                <button
                  type="button"
                  onClick={() => setPhoneStep("phone")}
                  className="w-full text-center text-xs text-muted-foreground hover:text-foreground pt-2"
                >
                  Change phone number
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Invisible reCAPTCHA container for phone auth */}
      <div id="recaptcha-container" />
    </div>
  );
}
