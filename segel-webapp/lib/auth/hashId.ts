// lib/auth/hashId.ts
// Client-side National ID hashing — raw ID is NEVER sent to the server.
// Uses Web Crypto API (available in all modern browsers and Next.js edge).

const SALT = "segel-2026-impact-hackathon"; // hardcoded salt — fine for MVP

export async function hashNationalId(nationalId: string): Promise<string> {
  const message = SALT + nationalId.trim();
  const encoder = new TextEncoder();
  const data = encoder.encode(message);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function last4(nationalId: string): string {
  return nationalId.trim().slice(-4);
}
