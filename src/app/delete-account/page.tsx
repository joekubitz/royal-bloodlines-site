import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Account Deletion | Royals Bloodline",
  description: "Request deletion of your Royals Bloodline account and associated personal data.",
};

export default function DeleteAccountPage() {
  return (
    <main
      style={{
        maxWidth: 800,
        margin: "0 auto",
        padding: "60px 24px",
        lineHeight: 1.8,
      }}
    >
      <h1>Royals Bloodline Account Deletion</h1>

      <p>
        Users of the Royals Bloodline mobile application and website
        may request permanent deletion of their account and associated
        personal data.
      </p>

      <h2>How to Request Account Deletion</h2>

      <ol>
        <li>
          Email{" "}
          <a href="mailto:joe@royalsbloodline.com?subject=Account%20Deletion%20Request">
            joe@royalsbloodline.com
          </a>.
        </li>
        <li>Use the subject Account Deletion Request.</li>
        <li>Include the email address associated with your account.</li>
        <li>Complete any required identity verification.</li>
      </ol>

      <p>
        Never include your password in your request.
      </p>

      <h2>Data That Will Be Deleted</h2>

      <ul>
        <li>Account credentials and authentication records.</li>
        <li>Personal account and creator profile information.</li>
        <li>Account-linked notification preferences and device tokens.</li>
        <li>Personal registrations and learning records.</li>
        <li>Other associated personal data not required to be retained.</li>
      </ul>

      <h2>Data Retention</h2>

      <p>
        Certain financial, reward, security, and transaction records
        may be retained where necessary for legal obligations,
        fraud prevention, dispute resolution, or legitimate
        recordkeeping requirements.
      </p>

      <p>
        Shared operational records may be anonymized to protect
        the privacy of the requesting user while preserving
        other users&apos; records.
      </p>

      <p>
        Retained personal information will be kept only for as long
        as necessary for the applicable retention purpose.
        Any applicable retention period will be communicated
        when your request is processed.
      </p>

      <h2>Processing Time</h2>

      <p>
        Verified account deletion requests will be processed
        within 30 days of identity verification.
      </p>

      <h2>Contact Us</h2>

      <p>
        For questions regarding account deletion or personal data,
        contact{" "}
        <a href="mailto:joe@royalsbloodline.com">
          joe@royalsbloodline.com
        </a>.
      </p>

      <p>
        <a href="/privacy-policy">View our Privacy Policy</a>
      </p>
    </main>
  );
}
