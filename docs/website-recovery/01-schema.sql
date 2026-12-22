-- CMS schema recovery
-- Isolated recovery environments only.

BEGIN;
SET LOCAL search_path = public, pg_catalog;

CREATE TABLE public.website_audit_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    section_key text,
    action text NOT NULL,
    performed_by uuid,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.website_drafts (
    section_key text NOT NULL,
    content jsonb DEFAULT '{}'::jsonb NOT NULL,
    revision bigint DEFAULT 1 NOT NULL,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.website_published (
    section_key text NOT NULL,
    content jsonb NOT NULL,
    version bigint NOT NULL,
    published_by uuid,
    published_at timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE public.website_settings (
    id integer NOT NULL,
    publishing_enabled boolean DEFAULT false NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by uuid
);
CREATE TABLE public.website_versions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    section_key text NOT NULL,
    version bigint NOT NULL,
    content jsonb NOT NULL,
    change_summary text,
    action text DEFAULT 'publish'::text NOT NULL,
    restored_from_version bigint,
    published_by uuid,
    published_at timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE public.website_audit_log ADD CONSTRAINT website_audit_log_performed_by_fkey FOREIGN KEY (performed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.website_audit_log ADD CONSTRAINT website_audit_log_pkey PRIMARY KEY (id);
ALTER TABLE public.website_drafts ADD CONSTRAINT website_drafts_content_object CHECK ((jsonb_typeof(content) = 'object'::text));
ALTER TABLE public.website_drafts ADD CONSTRAINT website_drafts_pkey PRIMARY KEY (section_key);
ALTER TABLE public.website_drafts ADD CONSTRAINT website_drafts_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.website_drafts ADD CONSTRAINT website_drafts_valid_revision CHECK ((revision > 0));
ALTER TABLE public.website_published ADD CONSTRAINT website_published_content_object CHECK ((jsonb_typeof(content) = 'object'::text));
ALTER TABLE public.website_published ADD CONSTRAINT website_published_pkey PRIMARY KEY (section_key);
ALTER TABLE public.website_published ADD CONSTRAINT website_published_published_by_fkey FOREIGN KEY (published_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.website_published ADD CONSTRAINT website_published_valid_version CHECK ((version > 0));
ALTER TABLE public.website_settings ADD CONSTRAINT website_settings_id_check CHECK ((id = 1));
ALTER TABLE public.website_settings ADD CONSTRAINT website_settings_pkey PRIMARY KEY (id);
ALTER TABLE public.website_settings ADD CONSTRAINT website_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.website_versions ADD CONSTRAINT website_versions_content_object CHECK ((jsonb_typeof(content) = 'object'::text));
ALTER TABLE public.website_versions ADD CONSTRAINT website_versions_pkey PRIMARY KEY (id);
ALTER TABLE public.website_versions ADD CONSTRAINT website_versions_published_by_fkey FOREIGN KEY (published_by) REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.website_versions ADD CONSTRAINT website_versions_unique UNIQUE (section_key, version);
ALTER TABLE public.website_versions ADD CONSTRAINT website_versions_valid_action CHECK ((action = ANY (ARRAY['publish'::text, 'restore'::text])));
ALTER TABLE public.website_versions ADD CONSTRAINT website_versions_valid_version CHECK ((version > 0));
CREATE INDEX website_audit_created_idx ON public.website_audit_log USING btree (created_at DESC);
CREATE INDEX website_audit_section_idx ON public.website_audit_log USING btree (section_key, created_at DESC);
CREATE INDEX website_versions_section_idx ON public.website_versions USING btree (section_key, published_at DESC);

ALTER TABLE public.website_audit_log OWNER TO postgres;
ALTER TABLE public.website_audit_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.website_audit_log FROM PUBLIC, anon, authenticated, service_role;

ALTER TABLE public.website_drafts OWNER TO postgres;
ALTER TABLE public.website_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.website_drafts FROM PUBLIC, anon, authenticated, service_role;

ALTER TABLE public.website_published OWNER TO postgres;
ALTER TABLE public.website_published ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.website_published FROM PUBLIC, anon, authenticated, service_role;

ALTER TABLE public.website_settings OWNER TO postgres;
ALTER TABLE public.website_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.website_settings FROM PUBLIC, anon, authenticated, service_role;

ALTER TABLE public.website_versions OWNER TO postgres;
ALTER TABLE public.website_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.website_versions FROM PUBLIC, anon, authenticated, service_role;

INSERT INTO public.website_settings (id, publishing_enabled) VALUES (1, false);

COMMIT;
