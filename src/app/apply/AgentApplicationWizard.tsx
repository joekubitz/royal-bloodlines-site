"use client";

import { useEffect, useState } from "react";

const stages = [
  "Basic information",
  "TikTok experience",
  "Recruiting ability",
  "Commitment",
  "Character & fit",
  "Agreement",
];

export default function AgentApplicationWizard({
  status,
}: {
  status: string;
}) {
  const [step, setStep] = useState(0);
  const [review, setReview] = useState<
    { label: string; value: string }[]
  >([]);

  useEffect(() => {
    const form = document.getElementById(
      "royals-agent-application"
    );

    if (!form) return;

    const sections = Array.from(
      form.querySelectorAll<HTMLElement>(
        "[data-application-step]"
      )
    );

    sections.forEach((section, index) => {
      section.hidden = index !== step || status === "success";
      section.style.order = "2";
    });

    const submit = form.querySelector<HTMLButtonElement>(
      'button[type="submit"]'
    ) || form.querySelector<HTMLButtonElement>("button");

    if (submit) {
      submit.hidden = step !== 6 || status === "success";
    }
  }, [step, status]);

  useEffect(() => {
    const form = document.getElementById(
      "royals-agent-application"
    ) as HTMLFormElement | null;

    if (!form) return;

    function preventEarlySubmit(event: Event) {
      if (step !== 6) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }

    form.addEventListener(
      "submit",
      preventEarlySubmit,
      true
    );

    return () => {
      form.removeEventListener(
        "submit",
        preventEarlySubmit,
        true
      );
    };
  }, [step]);

  function next() {
    const form = document.getElementById(
      "royals-agent-application"
    ) as HTMLFormElement | null;

    if (!form) return;

    const section = form.querySelector(
      `[data-application-step="${step}"]`
    );

    const fields = section?.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >("input, select, textarea");

    for (const field of Array.from(fields || [])) {
      if (
        field.required &&
        field.type !== "checkbox" &&
        field.type !== "radio" &&
        !field.value.trim()
      ) {
        field.setCustomValidity("Please complete this field.");
        field.reportValidity();
        field.setCustomValidity("");
        return;
      }
      if (!field.reportValidity()) return;
    }

    if (step === 5) {
      const entries = Array.from(new FormData(form).entries());

      const grouped = new Map<string, string[]>();

      for (const [key, value] of entries) {
        const values = grouped.get(key) || [];
        values.push(String(value) === "on" ? "Confirmed" : String(value));
        grouped.set(key, values);
      }

      setReview(
        Array.from(grouped.entries()).map(([key, values]) => {
          const field = Array.from(
            form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
              "input, select, textarea"
            )
          ).find((item) => item.name === key);

          const label = key === "creatorTypes"
            ? "Creator types"
            : field?.closest("label")?.querySelector("div, span")?.textContent
              || key.replace(/([A-Z])/g, " $1")
                .replace(/^./, (letter) => letter.toUpperCase());

          return {
            label,
            value: values.filter(Boolean).join(", ") || "Not provided",
          };
        })
      );
    }

    setStep((current) => Math.min(current + 1, 6));
    form.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  if (status === "success") {
    return (
      <div className="rbaw-success">
        <span>♛</span>
        <h2>Welcome to your next chapter.</h2>
        <p>
          Your application has been submitted.
          Thank you for your interest in becoming
          a Royals Bloodline agent.
        </p>
        <a href="/">Return to homepage ↗</a>
      </div>
    );
  }

  return (
    <div className="rbaw-wizard">
      <div className="rbaw-progress-heading">
        <span>
          {step === 6
            ? "FINAL REVIEW"
            : `STEP ${step + 1} OF 6`}
        </span>
        <span>{Math.round((step / 6) * 100)}%</span>
      </div>

      <div
        className="rbaw-progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={6}
        aria-valuenow={step}
        aria-label="Application progress"
      >
        <div style={{ width: `${step / 6 * 100}%` }} />
      </div>

      <div className="rbaw-stages">
        {stages.map((stage, index) => (
          <button
            type="button"
            key={stage}
            disabled={index > step || status === "submitting"}
            onClick={() => setStep(index)}
            aria-current={index === step ? "step" : undefined}
            className={
              index === step
                ? "active"
                : index < step
                  ? "complete"
                  : ""
            }
          >
            <span>{index < step ? "✓" : index + 1}</span>
            {stage}
          </button>
        ))}
      </div>

      {step === 6 && (
        <div className="rbaw-review">
          <h2>Review your application.</h2>
          <p>
            Make sure your answers are correct before submitting.
          </p>

          {review.map((item, index) => (
            <div className="rbaw-review-row" key={index}>
              <small>{item.label}</small>
              <p>{item.value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="rbaw-actions">
        {step > 0 && (
          <button
            type="button"
            disabled={status === "submitting"}
            onClick={() => setStep(step - 1)}
            className="rbaw-secondary"
          >
            ← Previous
          </button>
        )}

        {step < 6 && (
          <button
            type="button"
            onClick={next}
            className="rbaw-primary"
          >
            {step === 5 ? "Review application" : "Continue"} →
          </button>
        )}
      </div>

      <p className="rbaw-note">
        Your answers are retained while you navigate
        between application stages.
      </p>
    </div>
  );
}
