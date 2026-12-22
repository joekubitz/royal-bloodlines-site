# Royals Bloodline 2.0 — Database Recovery

## Purpose

Preserve the website CMS database infrastructure independently
of the public website application code.

## Safety requirements

- Never execute these recovery scripts against production.
- Use a separate Supabase recovery or testing project.
- Publishing must remain disabled during recovery.
- Never commit database credentials, private content backups,
  service-role keys or private image files.
- Restore actual storage files through the Storage API.
- Do not restore storage.objects metadata manually.

## Dependencies

The recovery environment must contain:

- Supabase Auth and auth.users
- Supabase Storage
- public.user_roles
- anon, authenticated and service_role database roles
- PostgreSQL UUID and JSONB support

The legacy agents table and agent-images bucket are existing
platform dependencies and are not recreated by the CMS scripts.

## Recovery order

1. Restore required platform dependencies.
2. Execute 01-schema.sql.
3. Execute 02-functions.sql.
4. Execute 03-security.sql.
5. Execute 04-storage.sql.
6. Restore private storage assets through the Storage API.
7. Restore CMS records using a reviewed private backup.
8. Confirm publishing remains disabled.
9. Execute 05-verification.sql.
10. Perform authenticated role and publication tests in isolation.

## Original recovery inventory

- CMS tables: 5
- CMS functions: 9
- Constraints: 19
- Indexes: 9
- Publication validation triggers: 2
- Saved drafts: 2
- Published sections: 0
- Historical versions: 0
- Audit records: 3
- Private website assets: 1
- Legacy agent profiles: 16
- Legacy agent images: 4

## Recovery limitations

Schema recovery is not a complete data backup.

Actual CMS records, user identities and storage files require
separate protected backups.

Historical user references require matching auth.users records.

Legacy public agent data remains accessible for compatibility
with the existing production website.

Recovery scripts must be tested in an isolated environment
before being considered production-ready.
