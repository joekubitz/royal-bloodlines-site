"use client";

import { useState, type FormEvent } from "react";

type VerificationResult = {
  success?: boolean;
  verified?: boolean;
  message?: string;
  error?: string;
  certificate?: {
    certificateTitle: string;
    classTitle: string;
    issuedAt: string;
    agencyName: string | null;
    issuer: string;
  };
};

export default function CertificateVerificationPage() {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] =
    useState<VerificationResult | null>(null);

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (loading) return;

    setLoading(true);
    setResult(null);

    try {
      const response = await fetch(
        "/api/academy/certificates/verify",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ code }),
          cache: "no-store",
        }
      );

      const data = await response.json();
      setResult(data);

    } catch {
      setResult({
        error: "Verification is temporarily unavailable.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#0B0B0F] text-white px-5 py-20">
      <div className="mx-auto max-w-xl">

        <div className="mb-10 text-center">
          <p className="text-sm tracking-[0.35em] text-[#C9A45C]">
            ROYALS BLOODLINE
          </p>

          <div className="my-6 text-5xl" aria-hidden="true">
            ♛
          </div>

          <h1 className="text-4xl font-bold">
            Royals Academy
          </h1>

          <p className="mt-3 text-lg text-[#C9A45C]">
            Certificate Verification
          </p>

          <p className="mt-4 text-sm text-gray-400">
            Confirm the authenticity of an official
            Royals Academy training certificate.
          </p>
        </div>

        <form
          onSubmit={verify}
          className="rounded-2xl border border-[#303039] bg-[#15151C] p-6"
        >
          <label
            htmlFor="verification-code"
            className="block font-semibold"
          >
            Certificate Verification Code
          </label>

          <input
            id="verification-code"
            value={code}
            onChange={(event) => {
              setCode(event.target.value.toUpperCase());
              setResult(null);
            }}
            placeholder="RA-..."
            maxLength={35}
            autoComplete="off"
            spellCheck={false}
            required
            disabled={loading}
            className="mt-3 w-full rounded-xl border border-[#303039] bg-[#0B0B0F] p-4 font-mono text-sm outline-none focus:border-[#C9A45C]"
          />

          <button
            type="submit"
            disabled={loading || !code.trim()}
            className="mt-5 w-full rounded-xl bg-[#8B1525] p-4 font-semibold disabled:opacity-50"
          >
            {loading
              ? "Verifying Certificate..."
              : "Verify Certificate"}
          </button>
        </form>

        <div aria-live="polite">
          {result?.error && (
            <div className="mt-6 rounded-xl border border-amber-800 bg-amber-950/30 p-5 text-amber-300">
              {result.error}
            </div>
          )}

          {result?.verified === false && (
            <div className="mt-6 rounded-xl border border-red-900 bg-red-950/30 p-5">
              <h2 className="font-bold text-red-400">
                Certificate Not Verified
              </h2>
              <p className="mt-2 text-sm text-gray-300">
                No valid certificate was found.
                Check the verification code and try again.
              </p>
            </div>
          )}

          {result?.verified && result.certificate && (
            <section className="mt-6 rounded-2xl border border-[#C9A45C] bg-[#15151C] p-6">
              <p className="font-semibold text-green-400">
                ✓ Authentic Certificate
              </p>

              <h2 className="mt-4 text-2xl font-bold text-[#C9A45C]">
                {result.certificate.certificateTitle}
              </h2>

              <dl className="mt-6 space-y-4 text-sm">
                <div>
                  <dt className="text-gray-400">Training Class</dt>
                  <dd>{result.certificate.classTitle}</dd>
                </div>

                <div>
                  <dt className="text-gray-400">Issued By</dt>
                  <dd>{result.certificate.issuer}</dd>
                </div>

                {result.certificate.agencyName && (
                  <div>
                    <dt className="text-gray-400">Hosting Agency</dt>
                    <dd>{result.certificate.agencyName}</dd>
                  </div>
                )}

                <div>
                  <dt className="text-gray-400">Date Issued</dt>
                  <dd>
                    {new Date(
                      result.certificate.issuedAt
                    ).toLocaleDateString()}
                  </dd>
                </div>

                <div>
                  <dt className="text-gray-400">Status</dt>
                  <dd className="text-green-400">Active</dd>
                </div>
              </dl>

              <p className="mt-6 text-xs text-gray-400">
                This verifies the certificate record,
                not the identity of its holder.
              </p>
            </section>
          )}
        </div>

        <p className="mt-10 text-center text-xs text-gray-500">
          Official Royals Bloodline Network Training
        </p>
      </div>
    </main>
  );
}
