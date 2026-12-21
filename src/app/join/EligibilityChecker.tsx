"use client";

import { useState } from "react";
import Link from "next/link";

const questions = [
  {
    title: "Are you at least 18 years old?",
    description: "Creators must be 18 or older to join Royals Bloodline.",
    options: ["Yes", "No"],
  },
  {
    title: "Where are you located?",
    description: "Royals Bloodline supports creators in the United States and Canada.",
    options: ["United States", "Canada", "Other"],
  },
  {
    title: "Are you ready to commit to going LIVE?",
    description: "Our monthly active standard is 12 LIVE days and 25 LIVE hours.",
    options: ["Yes, I'm ready", "I need more information"],
  },
];

export default function EligibilityChecker() {
  const [answers, setAnswers] = useState<string[]>([]);
  const step = answers.length;
  const complete = step === questions.length;
  const eligible =
    answers[0] === "Yes" &&
    ["United States", "Canada"].includes(answers[1]);

  return (
    <section className="rbr-checker" id="eligibility">
      <div className="rbr-eyebrow">YOUR FIRST STEP</div>
      <h2>Find out if Royals is right for you.</h2>
      <p>Three quick questions. No personal information required.</p>

      <div className="rbr-progress"
        role="progressbar"
        aria-label="Eligibility check progress"
        aria-valuemin={0}
        aria-valuemax={3}
        aria-valuenow={step}>
        <span style={{ width: `${step / 3 * 100}%` }} />
      </div>

      {!complete ? (
        <div key={step} className="rbr-question">
          <small>QUESTION {step + 1} OF 3</small>
          <h3>{questions[step].title}</h3>
          <p>{questions[step].description}</p>

          <div className="rbr-options">
            {questions[step].options.map(option => (
              <button
                type="button"
                key={option}
                onClick={() => setAnswers(previous => [...previous, option])}
              >
                {option}<span>→</span>
              </button>
            ))}
          </div>

          {step > 0 && (
            <button className="rbr-text-button"
              onClick={() => setAnswers(previous => previous.slice(0, -1))}>
              ← Previous question
            </button>
          )}
        </div>
      ) : (
        <div className="rbr-question" aria-live="polite">
          <div className="rbr-result-icon">{eligible ? "♛" : "!"}</div>

          <h3>{eligible ? "Your journey starts here." : "You may not qualify just yet."}</h3>

          <p>
            {eligible
              ? "Based on your answers, you meet our basic age and location requirements. Final eligibility is subject to TikTok and agency review."
              : "Royals Bloodline currently requires creators to be at least 18 and located in the United States or Canada."}
          </p>

          {eligible && answers[2] !== "Yes, I'm ready" && (
            <p>Talk with an agent about the monthly activity expectations before joining.</p>
          )}

          <div className="rbr-actions">
            {eligible && <Link href="/agents" className="rbr-button">Find Your Agent ↗</Link>}
            <Link href="/requirements" className="rbr-secondary">View Requirements</Link>
          </div>

          <button className="rbr-text-button" onClick={() => setAnswers([])}>
            Start over
          </button>
        </div>
      )}
    </section>
  );
}
