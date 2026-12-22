-- CMS private asset storage recovery
-- Isolated recovery environments only.

BEGIN;

INSERT INTO storage.buckets (
    id, name, public, file_size_limit, allowed_mime_types
)
VALUES (
    'website-assets',
    'website-assets',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
);

CREATE POLICY website_assets_admin_read
ON storage.objects
FOR SELECT TO authenticated
USING (
    bucket_id = 'website-assets'
    AND public.website_is_admin()
);

CREATE POLICY website_assets_admin_upload
ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'website-assets'
    AND public.website_is_admin()
    AND (storage.foldername(name))[1] = ANY (
        ARRAY[
            'agents',
            'recruiters',
            'leadership',
            'hall-of-fame',
            'technology',
            'branding'
        ]::text[]
    )
);

COMMIT;
