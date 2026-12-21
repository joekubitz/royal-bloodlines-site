export type WebsiteRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is WebsiteRecord {
  return value !== null &&
    typeof value === "object" &&
    !Array.isArray(value);
}

export function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return "[" + value.map(canonical).join(",") + "]";
  }

  if (isRecord(value)) {
    return "{" + Object.keys(value).sort().map(
      key => JSON.stringify(key) + ":" + canonical(value[key])
    ).join(",") + "}";
  }

  return JSON.stringify(value) ?? "undefined";
}

export function changedFields(
  before: WebsiteRecord,
  after: WebsiteRecord
) {
  return Array.from(new Set([
    ...Object.keys(before),
    ...Object.keys(after),
  ])).filter(
    key => canonical(before[key]) !== canonical(after[key])
  );
}

export function compareEntries(
  before: unknown[],
  after: unknown[]
) {
  const oldEntries = before.filter(isRecord);
  const newEntries = after.filter(isRecord);

  function identity(item: WebsiteRecord, index: number) {
    return String(item.id ?? item.slug ?? index);
  }

  const oldMap = new Map(
    oldEntries.map((item, index) => [
      identity(item, index), item
    ])
  );

  const newMap = new Map(
    newEntries.map((item, index) => [
      identity(item, index), item
    ])
  );

  const ids = Array.from(new Set([
    ...oldMap.keys(),
    ...newMap.keys(),
  ]));

  return ids.map(id => {
    const previous = oldMap.get(id);
    const current = newMap.get(id);

    const fields = changedFields(
      previous ?? {},
      current ?? {}
    );

    const oldIndex = previous
      ? oldEntries.indexOf(previous)
      : -1;

    const newIndex = current
      ? newEntries.indexOf(current)
      : -1;

    const moved =
      oldIndex >= 0 &&
      newIndex >= 0 &&
      oldIndex !== newIndex;

    const status = !previous
      ? "Added"
      : !current
        ? "Removed"
        : fields.length || moved
          ? "Modified"
          : "Unchanged";

    return {
      id,
      title: String(
        current?.name ??
        current?.title ??
        previous?.name ??
        previous?.title ??
        id
      ),
      previous,
      current,
      fields,
      moved,
      oldIndex,
      newIndex,
      status,
    };
  });
}
