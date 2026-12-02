import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/app/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function respond(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

export async function POST(request: Request) {
  if (
    process.env.ACADEMY_PUBLIC_VERIFICATION_ENABLED !== "true"
  ) {
    return respond({
      error: "Certificate verification is not available yet.",
    }, 503);
  }

  try {
    const secret =
      process.env.ACADEMY_VERIFICATION_RATE_SECRET;

    const clientIp =
      request.headers.get("x-vercel-forwarded-for")?.trim();

    if (
      !secret ||
      secret.length < 32 ||
      !clientIp ||
      !isIP(clientIp)
    ) {
      return respond({
        error: "Verification is temporarily unavailable.",
      }, 503);
    }

    const clientKey = createHmac("sha256", secret)
      .update(clientIp)
      .digest("hex");

    const admin = createAdminClient();

    const { data: allowed, error: limitError } =
      await admin.rpc(
        "academy_verification_rate_limit",
        { p_client_key: clientKey }
      );

    if (limitError) throw limitError;

    if (allowed !== true) {
      return NextResponse.json(
        {
          error: "Too many verification attempts. Please try again later.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": "600",
            "Cache-Control": "private, no-store",
            "X-Robots-Tag": "noindex, nofollow",
          },
        }
      );
    }

    const body = await request.json().catch(() => null);

    const code =
      typeof body?.code === "string"
        ? body.code.trim().toUpperCase()
        : "";

    if (!/^RA-[A-F0-9]{32}$/.test(code)) {
      return respond({
        error: "Enter a valid Royals Academy verification code.",
      }, 400);
    }

    const { data: certificate, error } = await admin
      .from("academy_certificates")
      .select(
        "certificate_title,class_title,issued_at,status,agency_name"
      )
      .eq("verification_code", code)
      .maybeSingle();

    if (error) throw error;

    if (!certificate || certificate.status !== "active") {
      return respond({
        success: true,
        verified: false,
        message: "No valid certificate was found.",
      });
    }

    return respond({
      success: true,
      verified: true,
      certificate: {
        certificateTitle: certificate.certificate_title,
        classTitle: certificate.class_title,
        issuedAt: certificate.issued_at,
        agencyName: certificate.agency_name,
        issuer: "Royals Academy",
      },
    });

  } catch (error) {
    console.error("ACADEMY CERTIFICATE VERIFICATION FAILED");

    return respond({
      error: "Unable to verify certificate.",
    }, 500);
  }
}
