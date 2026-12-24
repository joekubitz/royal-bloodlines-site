import "../../admin-reporting-v2.css";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/app/supabase/server";
import ImportRewardsForm from "../ImportRewardsForm";

export default async function ImportRewardsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/crownlink/login");
  }

  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role, status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (
    !roleRow ||
    roleRow.status !== "active" ||
    roleRow.role !== "admin"
  ) {
    redirect("/crownlink");
  }

  return (
    <main className="rb-report-workspace">
      <header className="rb-report-header">
        <div>
          <span className="rb-report-eyebrow">REWARDS / DATA MANAGEMENT</span>
          <h1>Reward Import Center</h1>
          <p>Import reward records from Airtable into Bloodline Arena.</p>
        </div>
        <Link href="/bloodline-arena/admin/rewards" className="rb-report-button">
          Reward Management
        </Link>
      </header>

      <div className="rb-import-layout">
        <section className="rb-report-panel rb-import-main">
          <div className="rb-report-panel-heading">
            <span className="rb-report-eyebrow">IMPORT WORKSPACE</span>
            <h2>Reward records</h2>
            <p>Paste your Airtable records using the importer below.</p>
          </div>
          <div className="rb-import-content">
            <ImportRewardsForm />
          </div>
        </section>

        <aside className="rb-import-sidebar">
          <section className="rb-report-panel rb-import-guide">
            <h2>Import workflow</h2>

            {[
              {
                number: "01",
                title: "Prepare records",
                description: "Open Airtable and copy the reward rows you want to import.",
              },
              {
                number: "02",
                title: "Paste reward data",
                description: "Paste the copied rows into the import workspace.",
              },
              {
                number: "03",
                title: "Review records",
                description: "Check the separated records and duplicate detection before importing.",
              },
              {
                number: "04",
                title: "Complete import",
                description: "Confirm the import and review the results in Reward Management.",
              },
            ].map((step) => (
              <div className="rb-import-step" key={step.number}>
                <span>{step.number}</span>
                <div>
                  <strong>{step.title}</strong>
                  <p>{step.description}</p>
                </div>
              </div>
            ))}
          </section>

          <section className="rb-report-panel rb-import-guide">
            <span className="rb-report-eyebrow">IMPORT CHECKLIST</span>
            <h2>Before importing</h2>
            <ul>
              <li>Confirm the records belong to the intended creators.</li>
              <li>Review reward amounts for accuracy.</li>
              <li>Check duplicate warnings before confirming.</li>
            </ul>
          </section>
        </aside>
      </div>
    </main>
  );
}
