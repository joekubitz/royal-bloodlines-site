import "server-only";

import { createHash } from "node:crypto";

export type PublicationRecipient = {
  agency_id: string;
  chat_id: string;
};

export function normalizePublicationRecipients(
  groups: PublicationRecipient[]
) {
  return groups
    .map(group => ({
      agency_id: group.agency_id,
      chat_id: group.chat_id,
    }))
    .sort((a, b) =>
      a.agency_id.localeCompare(b.agency_id) ||
      a.chat_id.localeCompare(b.chat_id)
    );
}

export function publicationRecipientRevision(
  groups: PublicationRecipient[]
) {
  return createHash("sha256")
    .update(JSON.stringify(
      normalizePublicationRecipients(groups)
    ))
    .digest("hex");
}
