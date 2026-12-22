-- Read-only CMS recovery verification.

BEGIN TRANSACTION READ ONLY;

DO $verify$
DECLARE
    v_table text;
    v_role text;
    v_privilege text;
    v_function text;
BEGIN
    FOREACH v_table IN ARRAY ARRAY[
        'website_audit_log',
        'website_drafts',
        'website_published',
        'website_settings',
        'website_versions'
    ]
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_class c
            JOIN pg_namespace n
                ON n.oid = c.relnamespace
            WHERE n.nspname = 'public'
              AND c.relname = v_table
              AND c.relrowsecurity
        ) THEN
            RAISE EXCEPTION
                'Missing table or RLS: %', v_table;
        END IF;

        FOREACH v_role IN ARRAY ARRAY[
            'anon', 'authenticated'
        ]
        LOOP
            FOREACH v_privilege IN ARRAY ARRAY[
                'INSERT', 'UPDATE', 'DELETE',
                'TRUNCATE', 'TRIGGER', 'REFERENCES'
            ]
            LOOP
                IF has_table_privilege(
                    v_role,
                    'public.' || v_table,
                    v_privilege
                ) THEN
                    RAISE EXCEPTION
                        'Unsafe permission: % % %',
                        v_role, v_table, v_privilege;
                END IF;
            END LOOP;

            IF has_any_column_privilege(
                v_role,
                'public.' || v_table,
                'INSERT,UPDATE,REFERENCES'
            ) THEN
                RAISE EXCEPTION
                    'Unsafe column permission: % %',
                    v_role, v_table;
            END IF;
        END LOOP;

        IF has_any_column_privilege(
            'anon',
            'public.' || v_table,
            'SELECT'
        ) THEN
            RAISE EXCEPTION
                'Anonymous CMS read access: %', v_table;
        END IF;
    END LOOP;

    FOREACH v_function IN ARRAY ARRAY[
        'public.website_publish_draft(uuid,text,bigint,bigint,text)',
        'public.website_restore_version(uuid,text,bigint,bigint,text)'
    ]
    LOOP
        FOREACH v_role IN ARRAY ARRAY[
            'anon', 'authenticated'
        ]
        LOOP
            IF has_function_privilege(
                v_role,
                v_function,
                'EXECUTE'
            ) THEN
                RAISE EXCEPTION
                    'Unsafe publishing permission: %',
                    v_function;
            END IF;
        END LOOP;

        IF NOT has_function_privilege(
            'service_role',
            v_function,
            'EXECUTE'
        ) THEN
            RAISE EXCEPTION
                'Missing server execution permission: %',
                v_function;
        END IF;
    END LOOP;

    IF NOT EXISTS (
        SELECT 1
        FROM public.website_settings
        WHERE id = 1
          AND publishing_enabled = false
    ) THEN
        RAISE EXCEPTION
            'Publishing is not safely locked';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM storage.buckets
        WHERE id = 'website-assets'
          AND public = false
          AND file_size_limit = 5242880
    ) THEN
        RAISE EXCEPTION
            'Private asset bucket configuration invalid';
    END IF;
END;
$verify$;

SELECT
    'CMS recovery security checks passed' AS result,
    (
        SELECT publishing_enabled
        FROM public.website_settings
        WHERE id = 1
    ) AS publishing_enabled,
    (
        SELECT count(*)
        FROM public.website_drafts
    ) AS drafts,
    (
        SELECT count(*)
        FROM public.website_published
    ) AS published_sections,
    (
        SELECT count(*)
        FROM public.website_versions
    ) AS historical_versions;

ROLLBACK;
