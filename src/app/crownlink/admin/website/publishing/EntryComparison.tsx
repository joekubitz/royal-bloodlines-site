"use client";

import {
  compareEntries,
  isRecord,
} from "@/app/lib/website/comparison";

function label(key: string) {
  return key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]/g, " ")
    .replace(/^./, letter => letter.toUpperCase());
}

function Value({ value }: { value: unknown }) {
  if (value === undefined || value === null || value === "") {
    return <span className="wpc-muted">Not set</span>;
  }

  if (typeof value === "boolean") {
    return <span>{value ? "Yes" : "No"}</span>;
  }

  if (Array.isArray(value) || isRecord(value)) {
    return <pre>{JSON.stringify(value, null, 2)}</pre>;
  }

  return <span>{String(value)}</span>;
}

export default function EntryComparison({
  before,
  after,
  changesOnly,
}: {
  before: unknown[];
  after: unknown[];
  changesOnly: boolean;
}) {
  const entries = compareEntries(before, after);

  const displayed = entries.filter(
    item => !changesOnly || item.status !== "Unchanged"
  );

  return (
    <div className="wpc-entry-comparison">
      <div className="wpc-entry-summary">
        {["Added", "Modified", "Removed", "Unchanged"].map(
          status => (
            <div key={status}>
              <strong>
                {entries.filter(
                  item => item.status === status
                ).length}
              </strong>
              <small>{status}</small>
            </div>
          )
        )}
      </div>

      {displayed.length === 0 && (
        <div className="wpc-empty">
          No entry changes found.
        </div>
      )}

      {displayed.map(item => (
        <details
          key={item.id}
          className="wpc-entry"
        >
          <summary>
            <div>
              <strong>{item.title}</strong>
              <small>
                {item.fields.length} field changes
                {item.moved ? " · Position changed" : ""}
              </small>
            </div>

            <span
              className={
                "wpc-entry-status " +
                item.status.toLowerCase()
              }
            >
              {item.status}
            </span>
          </summary>

          {item.moved && (
            <div className="wpc-entry-position">
              Position {item.oldIndex + 1}
              {" → "}
              {item.newIndex + 1}
            </div>
          )}

          {(changesOnly
            ? item.fields
            : Array.from(new Set([
                ...Object.keys(item.previous ?? {}),
                ...Object.keys(item.current ?? {}),
              ]))
          ).map(key => (
            <div
              key={key}
              className="wpc-entry-field"
            >
              <h4>{label(key)}</h4>

              <div className="wpc-compare-grid">
                <div>
                  <small>Previous content</small>
                  <Value value={item.previous?.[key]} />
                </div>

                <div>
                  <small>Saved draft</small>
                  <Value value={item.current?.[key]} />
                </div>
              </div>
            </div>
          ))}
        </details>
      ))}
    </div>
  );
}
