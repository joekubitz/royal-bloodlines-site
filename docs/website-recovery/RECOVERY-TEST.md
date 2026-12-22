# Website CMS Recovery Test

Test date: December 22, 2026

## Environment

- Isolated local Supabase environment
- Docker-based PostgreSQL
- No linked production project
- No production credentials copied

## Verified recovery

- CMS database schema
- Database functions
- Row-level security
- Database permissions
- Publication validation triggers
- Storage infrastructure
- Two saved drafts
- Sixteen legacy agent records
- Three existing audit records
- Five recovered image files

## Functional testing

- Administrator authorization: PASS
- Agent restrictions: PASS
- Creator restrictions: PASS
- Anonymous write protection: PASS
- Direct publication restrictions: PASS
- Direct restoration restrictions: PASS
- Publishing lock enforcement: PASS
- First homepage publication: PASS
- Draft revision update: PASS
- Second homepage publication: PASS
- Restore original homepage version: PASS
- Draft preservation during restoration: PASS
- Publication audit history: PASS
- Transaction rollback: PASS

## Final state

- Publishing disabled
- Two saved drafts
- Zero published sections
- Zero historical versions
- Three original audit records
- Sixteen legacy agents
- Five recovered images

## Limitations

This verifies database-level CMS recovery, not full
platform disaster recovery or browser-level acceptance.

Authentication accounts and unrelated platform data
are outside the scope of this recovery package.

The private backup should be protected and copied to
secure off-device storage.

Production deployment was not performed.
