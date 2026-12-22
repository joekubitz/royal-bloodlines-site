-- CMS security recovery
-- Isolated recovery environments only.

BEGIN;

GRANT ALL ON TABLE public.website_audit_log TO service_role;
GRANT SELECT ON TABLE public.website_audit_log TO authenticated;

CREATE POLICY website_audit_admin_read
ON public.website_audit_log
FOR SELECT TO authenticated
USING (public.website_is_admin());

GRANT ALL ON TABLE public.website_drafts TO service_role;
GRANT SELECT ON TABLE public.website_drafts TO authenticated;

CREATE POLICY website_drafts_admin_read
ON public.website_drafts
FOR SELECT TO authenticated
USING (public.website_is_admin());

GRANT ALL ON TABLE public.website_published TO service_role;
GRANT SELECT (content, published_at, section_key, version) ON TABLE public.website_published TO authenticated;

CREATE POLICY website_published_admin_read
ON public.website_published
FOR SELECT TO authenticated
USING (public.website_is_admin());

GRANT ALL ON TABLE public.website_settings TO service_role;
GRANT SELECT ON TABLE public.website_settings TO authenticated;

CREATE POLICY website_settings_admin_read
ON public.website_settings
FOR SELECT TO authenticated
USING (public.website_is_admin());

GRANT ALL ON TABLE public.website_versions TO service_role;
GRANT SELECT ON TABLE public.website_versions TO authenticated;

CREATE POLICY website_versions_admin_read
ON public.website_versions
FOR SELECT TO authenticated
USING (public.website_is_admin());

CREATE TRIGGER website_publication_validation
BEFORE INSERT OR UPDATE ON public.website_published
FOR EACH ROW
EXECUTE FUNCTION public.website_publication_guard();

CREATE TRIGGER website_version_validation
BEFORE INSERT OR UPDATE ON public.website_versions
FOR EACH ROW
EXECUTE FUNCTION public.website_publication_guard();

COMMIT;
