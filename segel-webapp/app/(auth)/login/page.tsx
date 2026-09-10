"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  ConfirmationResult,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { useLang } from "@/lib/i18n/LangProvider";
import { Phone, Mail, Lock, ChevronLeft } from "lucide-react";

declare global {
  interface Window {
    recaptchaVerifier?: RecaptchaVerifier;
  }
}

type AuthMode = "phone" | "email";
type PhoneStep = "phone" | "otp";
type EmailStep = "signin" | "signup";

export default function LoginPage() {
  const { t } = useLang();
  const router = useRouter();

  const [mode, setMode] = useState<AuthMode>("email");

  // Phone states
  const [phoneStep, setPhoneStep] = useState<PhoneStep>("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");

  // Email states
  const [emailStep, setEmailStep] = useState<EmailStep>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const confirmationRef = useRef<ConfirmationResult | null>(null);

  const checkRedirect = async (uid: string) => {
    const patientDoc = await getDoc(doc(db, "patients", uid));
    if (patientDoc.exists()) {
      router.push("/timeline");
    } else {
      router.push("/onboarding");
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
      const msg = err instanceof Error ? err.message : "Failed to send code";
      setError(msg);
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
      const msg = err instanceof Error ? err.message : "Invalid code";
      setError(msg.includes("invalid-verification-code") ? "Invalid code — please try again" : msg);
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
      const msg = err instanceof Error ? err.message : "Authentication failed";
      if (msg.includes("user-not-found") || msg.includes("invalid-credential")) {
        setError("Invalid email or password");
      } else if (msg.includes("email-already-in-use")) {
        setError("Email is already registered. Try signing in instead.");
      } else if (msg.includes("weak-password")) {
        setError("Password should be at least 6 characters.");
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  // --- Google Flow ---
  const handleGoogleSignIn = async () => {
    setError("");
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const cred = await signInWithPopup(auth, provider);
      await checkRedirect(cred.user.uid);
    } catch (err: unknown) {
      console.error("Google Auth Error:", err);
      const msg = err instanceof Error ? err.message : "Google sign-in failed";
      if (msg.includes("popup-closed-by-user")) {
        setError("Sign-in cancelled. Please try again.");
      } else if (msg.includes("account-exists-with-different-credential")) {
        setError("An account already exists with this email using a different sign-in method.");
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-card max-w-md mx-auto px-6 py-12 shadow-sm">
      {/* Logo */}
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

      {/* Google Sign-In */}
      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={loading}
        className="w-full flex items-center justify-center gap-3 bg-white border-2 border-border py-3.5 rounded-xl font-semibold text-sm text-foreground hover:bg-gray-50 transition-colors disabled:opacity-50 shadow-xs mb-4"
      >
        <svg width="20" height="20" viewBox="0 0 24 24">
          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
        </svg>
        Continue with Google
      </button>

      {/* Divider */}
      <div className="flex items-center gap-3 mb-4">
        <div className="flex-1 h-px bg-border" />
        <span className="text-xs text-muted-foreground font-medium">or</span>
        <div className="flex-1 h-px bg-border" />
      </div>

      {/* Mode Switcher Tabs */}
      <div className="flex bg-muted p-1 rounded-xl mb-6">
        <button
          type="button"
          onClick={() => { setMode("email"); setError(""); }}
          className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium transition-all ${
            mode === "email" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Mail className="w-4 h-4" /> Email
        </button>
        <button
          type="button"
          onClick={() => { setMode("phone"); setError(""); }}
          className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium transition-all ${
            mode === "phone" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Phone className="w-4 h-4" /> Phone (OTP)
        </button>
      </div>

      {mode === "phone" ? (
        phoneStep === "phone" ? (
          <>
            <h1 className="text-2xl font-bold mb-2 text-foreground">{t("login_title")}</h1>
            <p className="text-muted-foreground mb-6 text-sm">{t("login_subtitle")}</p>

            <form onSubmit={handlePhoneSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-foreground/80 mb-1">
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
                    className="flex-1 px-4 py-3.5 outline-none bg-card text-foreground"
                    maxLength={11}
                    autoComplete="tel"
                    data-gramm="false"
                    required
                  />
                </div>
                {error && <p className="text-destructive text-xs mt-1.5">{error}</p>}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-primary text-primary-foreground py-3.5 rounded-xl font-semibold text-base disabled:opacity-50 hover:bg-primary/90 transition-colors"
              >
                {loading ? t("login_sending") : t("login_cta")}
              </button>
            </form>
          </>
        ) : (
          <>
            <button
              onClick={() => setPhoneStep("phone")}
              className="flex items-center gap-1 text-sm text-muted-foreground mb-6 hover:text-foreground"
            >
              <ChevronLeft className="w-4 h-4" /> Change number
            </button>

            <h1 className="text-2xl font-bold mb-2 text-foreground">{t("otp_title")}</h1>
            <p className="text-muted-foreground mb-1 text-sm">{t("otp_subtitle")}</p>
            <p className="text-primary font-medium mb-6">+20 {phone}</p>

            <form onSubmit={handleOTPSubmit} className="space-y-4">
              <input
                type="number"
                value={otp}
                onChange={(e) => setOtp(e.target.value.slice(0, 6))}
                placeholder="------"
                className="w-full border border-border rounded-xl px-4 py-3.5 text-center text-3xl tracking-[0.5em] outline-none focus:ring-2 focus:ring-ring bg-card text-foreground font-mono"
                maxLength={6}
                required
              />
              {error && <p className="text-destructive text-xs text-center">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-primary text-primary-foreground py-3.5 rounded-xl font-semibold text-base disabled:opacity-50 hover:bg-primary/90 transition-colors"
              >
                {loading ? "Verifying..." : t("otp_cta")}
              </button>
            </form>
          </>
        )
      ) : (
        /* Email Mode */
        <>
          <h1 className="text-2xl font-bold mb-1 text-foreground">
            {emailStep === "signin" ? "Welcome back" : "Create your account"}
          </h1>
          <p className="text-muted-foreground mb-6 text-sm">
            {emailStep === "signin" ? "Sign in with your email & password" : "Sign up with your email to start"}
          </p>

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-foreground/80 mb-1">Email address</label>
              <div className="flex items-center border border-border rounded-xl px-3 bg-card focus-within:ring-2 focus-within:ring-ring">
                <Mail className="w-4 h-4 text-muted-foreground mr-2 shrink-0" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="flex-1 py-3.5 outline-none bg-transparent text-foreground text-sm"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground/80 mb-1">Password</label>
              <div className="flex items-center border border-border rounded-xl px-3 bg-card focus-within:ring-2 focus-within:ring-ring">
                <Lock className="w-4 h-4 text-muted-foreground mr-2 shrink-0" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="flex-1 py-3.5 outline-none bg-transparent text-foreground text-sm"
                  required
                />
              </div>
              {error && <p className="text-destructive text-xs mt-1.5">{error}</p>}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-primary text-primary-foreground py-3.5 rounded-xl font-semibold text-base disabled:opacity-50 hover:bg-primary/90 transition-colors"
            >
              {loading ? "Processing..." : emailStep === "signin" ? "Sign In" : "Create Account"}
            </button>
          </form>

          <div className="text-center mt-6">
            <button
              type="button"
              onClick={() => {
                setEmailStep(emailStep === "signin" ? "signup" : "signin");
                setError("");
              }}
              className="text-sm text-primary hover:underline font-medium"
            >
              {emailStep === "signin" ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
            </button>
          </div>
        </>
      )}

      {/* Invisible reCAPTCHA container */}
      <div id="recaptcha-container" />
    </div>
  );
}
