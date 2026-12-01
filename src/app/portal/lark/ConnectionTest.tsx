"use client";

import { useState } from "react";

export default function ConnectionTest() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  async function testConnection() {
    setLoading(true);
    setResult(null);

    try {
      const response = await fetch(
        "/api/admin/lark/test-connection",
        { method: "POST", cache: "no-store" }
      );

      const data = await response.json();

      setResult({
        success: response.ok && data.success === true,
        message:
          data.message ||
          data.error ||
          "Connection test failed.",
      });
    } catch {
      setResult({
        success: false,
        message: "Unable to reach the connection endpoint.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ marginTop: 16 }}>
      <button
        type="button"
        disabled={loading}
        onClick={testConnection}
        style={{
          padding: "11px 18px",
          borderRadius: 12,
          border: "1px solid rgba(201,151,50,0.30)",
          background: "rgba(201,151,50,0.08)",
          color: "#d9b15c",
          fontSize: 12,
          fontWeight: 800,
          cursor: loading ? "wait" : "pointer",
          opacity: loading ? 0.6 : 1,
        }}
      >
        {loading ? "Testing Connection..." : "Test Connection"}
      </button>

      {result && (
        <p role="status" style={{
          color: result.success ? "#4ade80" : "#fca5a5",
          fontSize: 12,
          marginTop: 12,
        }}>
          {result.success ? "✓ " : "⚠ "}
          {result.message}
        </p>
      )}
    </div>
  );
}
