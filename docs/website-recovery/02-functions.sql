-- CMS function recovery
-- Isolated recovery environments only.

BEGIN;
SET LOCAL search_path = public, pg_catalog;

CREATE OR REPLACE FUNCTION public.website_is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    select exists (
        select 1
        from public.user_roles
        where user_id = auth.uid()
          and role = 'admin'
          and status = 'active'
    );
$function$;
ALTER FUNCTION public.website_is_admin() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.website_is_admin() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.website_is_admin() TO service_role;
GRANT EXECUTE ON FUNCTION public.website_is_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.website_validate_homepage(p_content jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
    v_key text;
    v_text text;
    v_max_length integer;

    v_booleans text[] := array[
        'announcementEnabled',
        'aboutEnabled',
        'technologyEnabled',
        'diamondClubEnabled',
        'founderEnabled',
        'journeyEnabled'
    ];

    v_strings text[] := array[
        'announcementText',
        'heroEyebrow',
        'heroHeadline',
        'heroAccent',
        'heroDescription',
        'heroPrimaryButton',
        'heroSecondaryButton',
        'aboutKicker',
        'aboutHeadline',
        'aboutDescription',
        'technologyKicker',
        'technologyHeadline',
        'technologyAccent',
        'technologyDescription',
        'technologyButton',
        'diamondClubKicker',
        'diamondClubHeadline',
        'diamondClubDescription',
        'diamondClubButton',
        'founderKicker',
        'founderHeadline',
        'founderName',
        'founderDescription',
        'founderButton',
        'journeyKicker',
        'journeyHeadline',
        'journeyStep1Title',
        'journeyStep1Description',
        'journeyStep2Title',
        'journeyStep2Description',
        'journeyStep3Title',
        'journeyStep3Description',
        'finalKicker',
        'finalHeadline',
        'finalDescription',
        'finalPrimaryButton',
        'finalSecondaryButton'
    ];

begin
    if p_content is null
       or jsonb_typeof(p_content) is distinct from 'object'
       or octet_length(p_content::text) > 65536 then

        raise exception 'Invalid homepage content'
            using errcode = '22023';

    end if;

    -- Reject unsupported fields.

    if (
        p_content - (v_booleans || v_strings)
    ) <> '{}'::jsonb then

        raise exception 'Unsupported homepage field'
            using errcode = '22023';

    end if;

    -- Validate required boolean settings.

    foreach v_key in array v_booleans
    loop
        if jsonb_typeof(p_content->v_key)
           is distinct from 'boolean' then

            raise exception 'Invalid homepage setting: %', v_key
                using errcode = '22023';

        end if;
    end loop;

    -- Validate required text fields.

    foreach v_key in array v_strings
    loop
        if jsonb_typeof(p_content->v_key)
           is distinct from 'string' then

            raise exception 'Invalid homepage field: %', v_key
                using errcode = '22023';

        end if;

        v_text := p_content->>v_key;

        -- Determine character limit separately.

        if v_key like '%Description' then
            v_max_length := 1200;
        else
            v_max_length := 240;
        end if;

        if length(v_text) > v_max_length then

            raise exception 'Homepage field too long: %', v_key
                using errcode = '22023';

        end if;

        if v_key <> 'announcementText'
           and v_text !~ '[^[:space:]]' then

            raise exception 'Required homepage field: %', v_key
                using errcode = '22023';

        end if;
    end loop;

    -- Require announcement text when enabled.

    if p_content->'announcementEnabled' = 'true'::jsonb
       and (p_content->>'announcementText') !~ '[^[:space:]]' then

        raise exception 'Announcement text is required'
            using errcode = '22023';

    end if;

end;
$function$;
ALTER FUNCTION public.website_validate_homepage(p_content jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.website_validate_homepage(p_content jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.website_validate_homepage(p_content jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.website_validate_people(p_section_key text, p_content jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
    v_profile jsonb;
    v_key text;
    v_value text;
    v_count integer;
    v_max_length integer;
    v_ids text[] := array[]::text[];
    v_id text;
begin

    if p_section_key is null
       or p_section_key not in (
           'agents',
           'recruiters',
           'leadership'
       ) then
        raise exception 'Unsupported profile section';
    end if;

    if jsonb_typeof(p_content)
       is distinct from 'object' then
        raise exception 'Invalid profile content';
    end if;

    if jsonb_typeof(p_content->'profiles')
       is distinct from 'array' then
        raise exception 'Profiles must be an array';
    end if;

    if (p_content - 'profiles') <> '{}'::jsonb then
        raise exception 'Unsupported content fields';
    end if;

    v_count := jsonb_array_length(
        p_content->'profiles'
    );

    if v_count > 200 then
        raise exception 'Too many profiles';
    end if;

    if p_section_key = 'leadership'
       and v_count <> 1 then
        raise exception
            'Leadership requires one founder profile';
    end if;

    for v_profile in
        select value
        from jsonb_array_elements(
            p_content->'profiles'
        )
    loop

        if jsonb_typeof(v_profile)
           is distinct from 'object' then
            raise exception 'Invalid profile';
        end if;

        -- Reject unsupported fields.

        for v_key in
            select jsonb_object_keys(v_profile)
        loop

            if v_key not in (
                'id',
                'slug',
                'name',
                'title',
                'shortBio',
                'bio',
                'image',
                'imagePath',
                'joinLink',
                'visible',
                'sortOrder'
            ) then
                raise exception
                    'Unsupported profile field: %',
                    v_key;
            end if;

        end loop;

        -- Validate all required text fields.

        foreach v_key in array array[
            'id',
            'slug',
            'name',
            'title',
            'shortBio',
            'bio',
            'image',
            'imagePath',
            'joinLink'
        ]
        loop

            if jsonb_typeof(v_profile->v_key)
               is distinct from 'string' then
                raise exception
                    'Invalid profile field: %',
                    v_key;
            end if;

            v_value := v_profile->>v_key;

            -- Corrected field length validation.

            if v_key = 'bio' then
                v_max_length := 10000;

            elsif v_key = 'shortBio' then
                v_max_length := 1000;

            elsif v_key in (
                'image',
                'imagePath',
                'joinLink'
            ) then
                v_max_length := 2000;

            else
                v_max_length := 240;

            end if;

            if length(v_value) > v_max_length then
                raise exception
                    'Profile field too long: %',
                    v_key;
            end if;

        end loop;

        -- Validate identity.

        v_id := v_profile->>'id';

        if btrim(v_id) = ''
           or btrim(v_profile->>'name') = '' then
            raise exception
                'Profile ID and name are required';
        end if;

        if v_id = any(v_ids) then
            raise exception 'Duplicate profile ID';
        end if;

        v_ids := array_append(v_ids, v_id);

        -- Validate public profile slug.

        if (v_profile->>'slug')
           !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
            raise exception 'Invalid profile slug';
        end if;

        -- Validate public visibility.

        if jsonb_typeof(v_profile->'visible')
           is distinct from 'boolean' then
            raise exception
                'Invalid visibility setting';
        end if;

        -- Validate display order.

        if jsonb_typeof(v_profile->'sortOrder')
           is distinct from 'number' then
            raise exception 'Invalid display order';
        end if;

        if (v_profile->>'sortOrder')
           !~ '^[0-9]{1,6}$' then
            raise exception 'Invalid display order';
        end if;

        -- Validate recruitment link.

        v_value := v_profile->>'joinLink';

        if v_value <> ''
           and v_value !~* '^https://[^[:space:]]+$'
           and v_value !~ '^/[a-zA-Z0-9][a-zA-Z0-9/_-]*$'
        then
            raise exception
                'Recruitment links must use HTTPS or a valid internal path';
        end if;

        -- Validate existing image reference.

        v_value := v_profile->>'image';

        if v_value <> ''
           and v_value !~* '^https://[^[:space:]]+$'
           and v_value !~ '^/[a-zA-Z0-9][a-zA-Z0-9/_.-]*$'
        then
            raise exception 'Invalid image reference';
        end if;

        -- Validate newly uploaded private photographs.

        v_value := v_profile->>'imagePath';

        if v_value <> '' then

            if v_value !~ (
                '^' || p_section_key ||
                '/[a-zA-Z0-9_-]+[.](jpg|jpeg|png|webp)$'
            ) then
                raise exception
                    'Invalid website asset path';
            end if;

            if not exists (
                select 1
                from storage.objects
                where bucket_id = 'website-assets'
                  and name = v_value
            ) then
                raise exception
                    'Website photograph does not exist';
            end if;

        end if;

    end loop;

    -- Prevent duplicate public profile URLs.

    if exists (
        select 1
        from jsonb_array_elements(
            p_content->'profiles'
        ) as p(value)
        group by value->>'slug'
        having count(*) > 1
    ) then
        raise exception 'Duplicate profile slug';
    end if;

end;
$function$;
ALTER FUNCTION public.website_validate_people(p_section_key text, p_content jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.website_validate_people(p_section_key text, p_content jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.website_validate_people(p_section_key text, p_content jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.website_validate_sections(p_section_key text, p_content jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
    v_key text;
    v_value jsonb;
    v_allowed text[];
begin
    case p_section_key
        when 'hall-of-fame' then
            v_allowed := array[
                'eyebrow', 'headline', 'description',
                'enabled', 'achievements'
            ];

        when 'technology' then
            v_allowed := array[
                'eyebrow', 'headline', 'description',
                'enabled', 'products'
            ];

        when 'requirements' then
            v_allowed := array[
                'eyebrow', 'headline', 'description',
                'requirements', 'expectations',
                'faq', 'ctaText'
            ];

        when 'recruitment' then
            v_allowed := array[
                'eyebrow', 'headline', 'description',
                'benefits', 'steps', 'faq', 'ctaText'
            ];

        when 'application' then
            v_allowed := array[
                'eyebrow', 'headline', 'description',
                'instructions', 'expectations',
                'successMessage'
            ];

        when 'branding' then
            v_allowed := array[
                'brandName', 'tagline', 'description',
                'logoPath', 'footerText', 'socialLinks',
                'announcementEnabled', 'announcementText'
            ];

        else
            raise exception 'Unsupported website section'
                using errcode = '22023';
    end case;

    if p_content is null
       or jsonb_typeof(p_content) <> 'object' then
        raise exception 'Content must be an object'
            using errcode = '22023';
    end if;

    if octet_length(p_content::text) > 524288 then
        raise exception 'Content exceeds maximum size'
            using errcode = '22023';
    end if;

    for v_key, v_value in
        select key, value
        from jsonb_each(p_content)
    loop
        if not (v_key = any(v_allowed)) then
            raise exception 'Unsupported field: %', v_key
                using errcode = '22023';
        end if;

        if v_key in (
            'enabled',
            'announcementEnabled'
        ) then
            if jsonb_typeof(v_value) <> 'boolean' then
                raise exception 'Invalid boolean: %', v_key;
            end if;

        elsif v_key in (
            'achievements',
            'products',
            'requirements',
            'expectations',
            'faq',
            'benefits',
            'steps',
            'instructions',
            'socialLinks'
        ) then
            if jsonb_typeof(v_value) <> 'array' then
                raise exception 'Invalid list: %', v_key;
            end if;

            if jsonb_array_length(v_value) > 200 then
                raise exception 'Too many entries: %', v_key;
            end if;

        else
            if jsonb_typeof(v_value) <> 'string' then
                raise exception 'Invalid text: %', v_key;
            end if;

            if char_length(v_value #>> '{}') > 10000 then
                raise exception 'Text exceeds limit: %', v_key;
            end if;
        end if;
    end loop;
end;
$function$;
ALTER FUNCTION public.website_validate_sections(p_section_key text, p_content jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.website_validate_sections(p_section_key text, p_content jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.website_validate_sections(p_section_key text, p_content jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.website_validate_publication(p_section_key text, p_content jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
    v_key text;
    v_value jsonb;
    v_entry jsonb;
    v_field text;
    v_path text;
    v_link text;
    v_ids text[];
    v_allowed text[];
begin
    if p_content is null
       or jsonb_typeof(p_content) is distinct from 'object'
       or octet_length(p_content::text) > 524288 then
        raise exception 'Invalid publication content'
            using errcode = '22023';
    end if;

    if p_section_key in (
        'agents', 'recruiters', 'leadership'
    ) then
        perform public.website_validate_people(
            p_section_key,
            p_content
        );

        for v_entry in
            select value
            from jsonb_array_elements(p_content->'profiles')
        loop
            foreach v_field in array array['image', 'joinLink']
            loop
                v_link := v_entry->>v_field;

                if v_link ~ '[[:space:][:cntrl:]]'
                   or strpos(v_link, chr(92)) > 0
                   or v_link ~* '^https://[^/]*@'
                   or v_link ~ '(^|/)[.][.](/|$)' then
                    raise exception 'Unsafe profile link'
                        using errcode = '22023';
                end if;
            end loop;
        end loop;

        return;
    end if;

    if p_section_key = 'homepage' then
        if octet_length(p_content::text) > 65536
           or p_content = '{}'::jsonb then
            raise exception 'Invalid homepage content'
                using errcode = '22023';
        end if;

        for v_key, v_value in
            select key, value
            from jsonb_each(p_content)
        loop
            if jsonb_typeof(v_value) not in (
                'string', 'boolean'
            ) then
                raise exception 'Invalid homepage field: %', v_key
                    using errcode = '22023';
            end if;

            if jsonb_typeof(v_value) = 'string'
               and char_length(v_value #>> '{}') > 1200 then
                raise exception 'Homepage field exceeds limit: %', v_key
                    using errcode = '22023';
            end if;
        end loop;

        return;
    end if;

    perform public.website_validate_sections(
        p_section_key,
        p_content
    );

    case p_section_key
        when 'hall-of-fame' then
            v_allowed := array[
                'eyebrow', 'headline', 'description',
                'enabled', 'achievements'
            ];
        when 'technology' then
            v_allowed := array[
                'eyebrow', 'headline', 'description',
                'enabled', 'products'
            ];
        when 'requirements' then
            v_allowed := array[
                'eyebrow', 'headline', 'description',
                'requirements', 'expectations', 'faq',
                'ctaText'
            ];
        when 'recruitment' then
            v_allowed := array[
                'eyebrow', 'headline', 'description',
                'benefits', 'steps', 'faq', 'ctaText'
            ];
        when 'application' then
            v_allowed := array[
                'eyebrow', 'headline', 'description',
                'instructions', 'expectations',
                'successMessage'
            ];
        when 'branding' then
            v_allowed := array[
                'brandName', 'tagline', 'description',
                'logoPath', 'footerText', 'socialLinks',
                'announcementEnabled', 'announcementText'
            ];
        else
            raise exception 'Unsupported publication section'
                using errcode = '22023';
    end case;

    foreach v_key in array v_allowed
    loop
        if not (p_content ? v_key) then
            raise exception 'Missing required field: %', v_key
                using errcode = '22023';
        end if;
    end loop;

    for v_key, v_value in
        select key, value
        from jsonb_each(p_content)
    loop
        if jsonb_typeof(v_value) = 'array' then
            v_ids := array[]::text[];

            for v_entry in
                select value
                from jsonb_array_elements(v_value)
            loop
                if jsonb_typeof(v_entry)
                   is distinct from 'object' then
                    raise exception 'Invalid list entry'
                        using errcode = '22023';
                end if;

                if (
                    v_entry - array[
                        'id', 'title', 'description',
                        'imagePath', 'link', 'visible'
                    ]
                ) <> '{}'::jsonb then
                    raise exception 'Unsupported list entry field'
                        using errcode = '22023';
                end if;

                foreach v_field in array array[
                    'id', 'title', 'description',
                    'imagePath', 'link'
                ]
                loop
                    if jsonb_typeof(v_entry->v_field)
                       is distinct from 'string' then
                        raise exception 'Invalid entry field: %', v_field
                            using errcode = '22023';
                    end if;
                end loop;

                if jsonb_typeof(v_entry->'visible')
                   is distinct from 'boolean' then
                    raise exception 'Invalid visibility setting'
                        using errcode = '22023';
                end if;

                if btrim(v_entry->>'id') = ''
                   or btrim(v_entry->>'title') = ''
                   or length(v_entry->>'id') > 240
                   or length(v_entry->>'title') > 240
                   or length(v_entry->>'description') > 10000
                   or length(v_entry->>'link') > 2000
                   or length(v_entry->>'imagePath') > 2000 then
                    raise exception 'Invalid entry content'
                        using errcode = '22023';
                end if;

                if (v_entry->>'id') = any(v_ids) then
                    raise exception 'Duplicate entry ID'
                        using errcode = '22023';
                end if;

                v_ids := array_append(
                    v_ids,
                    v_entry->>'id'
                );

                v_link := v_entry->>'link';

                if v_link <> '' and (
                    (
                        v_link !~* '^https://[^/[:space:]]+'
                        and v_link !~ '^/[a-zA-Z0-9][a-zA-Z0-9/_-]*$'
                    )
                    or v_link ~ '[[:space:][:cntrl:]]'
                    or strpos(v_link, chr(92)) > 0
                    or v_link ~* '^https://[^/]*@'
                ) then
                    raise exception 'Invalid entry link'
                        using errcode = '22023';
                end if;

                v_path := v_entry->>'imagePath';

                if v_path <> '' then
                    if p_section_key not in (
                        'hall-of-fame', 'technology', 'branding'
                    )
                    or v_path !~ (
                        '^' || p_section_key ||
                        '/[a-zA-Z0-9_-]+[.](jpg|jpeg|png|webp)$'
                    ) then
                        raise exception 'Invalid publication image'
                            using errcode = '22023';
                    end if;

                    if not exists (
                        select 1
                        from storage.objects
                        where bucket_id = 'website-assets'
                          and name = v_path
                    ) then
                        raise exception 'Publication image does not exist'
                            using errcode = '22023';
                    end if;
                end if;
            end loop;

        elsif jsonb_typeof(v_value) = 'string' then
            if v_key not in (
                'description',
                'successMessage',
                'footerText',
                'announcementText',
                'logoPath'
            )
            and length(v_value #>> '{}') > 240 then
                raise exception 'Publication field too long: %', v_key
                    using errcode = '22023';
            end if;
        end if;
    end loop;

    if p_section_key = 'branding' then
        v_path := p_content->>'logoPath';

        if v_path <> '' then
            if v_path !~ '^branding/[a-zA-Z0-9_-]+[.](jpg|jpeg|png|webp)$'
               or not exists (
                    select 1
                    from storage.objects
                    where bucket_id = 'website-assets'
                      and name = v_path
               ) then
                raise exception 'Invalid branding logo'
                    using errcode = '22023';
            end if;
        end if;

        if p_content->'announcementEnabled' = 'true'::jsonb
           and btrim(p_content->>'announcementText') = '' then
            raise exception 'Announcement text is required'
                using errcode = '22023';
        end if;
    end if;
end;
$function$;
ALTER FUNCTION public.website_validate_publication(p_section_key text, p_content jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.website_validate_publication(p_section_key text, p_content jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.website_validate_publication(p_section_key text, p_content jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.website_publication_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin

    perform public.website_validate_publication(
        new.section_key,
        new.content
    );

    if new.section_key = 'homepage' then

        perform public.website_validate_homepage(
            new.content
        );

    end if;

    return new;

end;
$function$;
ALTER FUNCTION public.website_publication_guard() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.website_publication_guard() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.website_publication_guard() TO service_role;

CREATE OR REPLACE FUNCTION public.website_save_draft(p_section_key text, p_content jsonb, p_expected_revision bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
    v_user uuid;
    v_current_revision bigint;
    v_new_revision bigint;
    v_updated_at timestamptz;
begin
    v_user := auth.uid();

    if v_user is null
       or not public.website_is_admin() then
        raise exception 'Administrator access required'
            using errcode = '42501';
    end if;

    if p_section_key is null
       or p_section_key not in (
        'homepage',
        'agents',
        'recruiters',
        'leadership',
        'hall-of-fame',
        'technology',
        'requirements',
        'recruitment',
        'application',
        'branding'
    ) then
        raise exception 'Unsupported website section'
            using errcode = '22023';
    end if;

    if p_content is null
       or jsonb_typeof(p_content) <> 'object' then
        raise exception 'Invalid website content'
            using errcode = '22023';
    end if;

    if octet_length(p_content::text) > 524288 then
        raise exception 'Draft exceeds maximum size'
            using errcode = '22023';
    end if;

    if p_section_key = 'homepage' then
        if octet_length(p_content::text) > 65536 then
            raise exception 'Homepage draft too large'
                using errcode = '22023';
        end if;

    elsif p_section_key in (
        'agents',
        'recruiters',
        'leadership'
    ) then
        perform public.website_validate_people(
            p_section_key,
            p_content
        );

    else
        perform public.website_validate_sections(
            p_section_key,
            p_content
        );
    end if;

    if p_expected_revision is null
       or p_expected_revision < 0 then
        raise exception 'Invalid expected revision'
            using errcode = '22023';
    end if;

    perform pg_advisory_xact_lock(
        hashtextextended(
            'website-draft:' || p_section_key,
            0
        )
    );

    select revision
    into v_current_revision
    from public.website_drafts
    where section_key = p_section_key
    for update;

    v_current_revision := coalesce(
        v_current_revision,
        0
    );

    if v_current_revision <> p_expected_revision then
        raise exception 'Draft revision conflict'
            using errcode = '40001';
    end if;

    v_new_revision := v_current_revision + 1;
    v_updated_at := now();

    insert into public.website_drafts (
        section_key,
        content,
        revision,
        updated_by,
        updated_at
    )
    values (
        p_section_key,
        p_content,
        v_new_revision,
        v_user,
        v_updated_at
    )
    on conflict (section_key)
    do update set
        content = excluded.content,
        revision = excluded.revision,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at;

    insert into public.website_audit_log (
        section_key,
        action,
        performed_by,
        details
    )
    values (
        p_section_key,
        'draft_saved',
        v_user,
        jsonb_build_object(
            'previous_revision', v_current_revision,
            'revision', v_new_revision
        )
    );

    return jsonb_build_object(
        'success', true,
        'section_key', p_section_key,
        'revision', v_new_revision,
        'updated_at', v_updated_at
    );
end;
$function$;
ALTER FUNCTION public.website_save_draft(p_section_key text, p_content jsonb, p_expected_revision bigint) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.website_save_draft(p_section_key text, p_content jsonb, p_expected_revision bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.website_save_draft(p_section_key text, p_content jsonb, p_expected_revision bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.website_save_draft(p_section_key text, p_content jsonb, p_expected_revision bigint) TO authenticated;

CREATE OR REPLACE FUNCTION public.website_publish_draft(p_actor uuid, p_section_key text, p_expected_revision bigint, p_expected_version bigint, p_change_summary text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
    v_actor uuid;
    v_draft public.website_drafts%rowtype;
    v_current_version bigint;
    v_new_version bigint;
    v_enabled boolean;
    v_now timestamptz := now();
begin

    v_actor := p_actor;

    if v_actor is null
       or not exists (
                select 1
                from public.user_roles
                where user_id = v_actor
                  and role = 'admin'
                  and status = 'active'
            ) then
        raise exception 'Administrator access required'
            using errcode = '42501';
    end if;

    if p_section_key is null
       or p_section_key not in (
        'homepage',
        'agents',
        'recruiters',
        'leadership',
        'hall-of-fame',
        'technology',
        'requirements',
        'recruitment',
        'application',
        'branding'
    ) then
        raise exception 'Invalid website section'
            using errcode = '22023';
    end if;

    if p_expected_revision is null
       or p_expected_revision < 1
       or p_expected_version is null
       or p_expected_version < 0 then
        raise exception 'Invalid revision or version'
            using errcode = '22023';
    end if;

    if length(coalesce(p_change_summary, '')) > 1000 then
        raise exception 'Change summary is too long'
            using errcode = '22023';
    end if;

    select publishing_enabled
    into v_enabled
    from public.website_settings
    where id = 1
    for share;

    if v_enabled is distinct from true then
        raise exception 'Website publishing is locked'
            using errcode = '42501';
    end if;

    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            'website-draft:' || p_section_key,
            0
        )
    );

    select *
    into v_draft
    from public.website_drafts
    where section_key = p_section_key
    for update;

    if not found then
        raise exception 'No saved draft exists'
            using errcode = '22023';
    end if;

    if v_draft.revision <> p_expected_revision then
        raise exception 'Draft changed. Refresh before publishing.'
            using errcode = '40001';
    end if;

    select version
    into v_current_version
    from public.website_published
    where section_key = p_section_key
    for update;

    v_current_version := coalesce(v_current_version, 0);

    if v_current_version <> p_expected_version then
        raise exception 'Published content changed. Refresh first.'
            using errcode = '40001';
    end if;

    if jsonb_typeof(v_draft.content)
       is distinct from 'object' then
        raise exception 'Invalid draft content'
            using errcode = '22023';
    end if;

    if exists (
        select 1
        from public.website_published
        where section_key = p_section_key
          and content = v_draft.content
    ) then
        raise exception 'No unpublished changes'
            using errcode = '22023';
    end if;

    v_new_version := v_current_version + 1;

    insert into public.website_versions (
        section_key,
        version,
        content,
        change_summary,
        action,
        published_by,
        published_at
    )
    values (
        p_section_key,
        v_new_version,
        v_draft.content,
        nullif(trim(p_change_summary), ''),
        'publish',
        v_actor,
        v_now
    );

    insert into public.website_published (
        section_key,
        content,
        version,
        published_by,
        published_at
    )
    values (
        p_section_key,
        v_draft.content,
        v_new_version,
        v_actor,
        v_now
    )
    on conflict (section_key)
    do update set
        content = excluded.content,
        version = excluded.version,
        published_by = excluded.published_by,
        published_at = excluded.published_at;

    insert into public.website_audit_log (
        section_key,
        action,
        performed_by,
        details
    )
    values (
        p_section_key,
        'published',
        v_actor,
        jsonb_build_object(
            'previous_version', v_current_version,
            'version', v_new_version,
            'draft_revision', v_draft.revision,
            'change_summary', p_change_summary
        )
    );

    return jsonb_build_object(
        'success', true,
        'section_key', p_section_key,
        'version', v_new_version,
        'published_at', v_now
    );

end;
$function$;
ALTER FUNCTION public.website_publish_draft(p_actor uuid, p_section_key text, p_expected_revision bigint, p_expected_version bigint, p_change_summary text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.website_publish_draft(p_actor uuid, p_section_key text, p_expected_revision bigint, p_expected_version bigint, p_change_summary text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.website_publish_draft(p_actor uuid, p_section_key text, p_expected_revision bigint, p_expected_version bigint, p_change_summary text) TO service_role;

CREATE OR REPLACE FUNCTION public.website_restore_version(p_actor uuid, p_section_key text, p_restore_version bigint, p_expected_version bigint, p_change_summary text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
    v_actor uuid;
    v_source public.website_versions%rowtype;
    v_current_version bigint;
    v_new_version bigint;
    v_enabled boolean;
    v_now timestamptz := now();
begin

    v_actor := p_actor;

    if v_actor is null
       or not exists (
                select 1
                from public.user_roles
                where user_id = v_actor
                  and role = 'admin'
                  and status = 'active'
            ) then
        raise exception 'Administrator access required'
            using errcode = '42501';
    end if;

    if p_section_key is null
       or p_section_key not in (
        'homepage',
        'agents',
        'recruiters',
        'leadership',
        'hall-of-fame',
        'technology',
        'requirements',
        'recruitment',
        'application',
        'branding'
    ) then
        raise exception 'Invalid website section'
            using errcode = '22023';
    end if;

    if p_restore_version is null
       or p_restore_version < 1
       or p_expected_version is null
       or p_expected_version < 1 then
        raise exception 'Invalid version'
            using errcode = '22023';
    end if;

    if length(coalesce(p_change_summary, '')) > 1000 then
        raise exception 'Change summary is too long'
            using errcode = '22023';
    end if;

    select publishing_enabled
    into v_enabled
    from public.website_settings
    where id = 1
    for share;

    if v_enabled is distinct from true then
        raise exception 'Website publishing is locked'
            using errcode = '42501';
    end if;

    perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(
            'website-draft:' || p_section_key,
            0
        )
    );

    select version
    into v_current_version
    from public.website_published
    where section_key = p_section_key
    for update;

    if not found then
        raise exception 'No published content exists'
            using errcode = '22023';
    end if;

    if v_current_version <> p_expected_version then
        raise exception 'Published content changed. Refresh first.'
            using errcode = '40001';
    end if;

    select *
    into v_source
    from public.website_versions
    where section_key = p_section_key
      and version = p_restore_version;

    if not found then
        raise exception 'Requested version does not exist'
            using errcode = '22023';
    end if;

    if p_restore_version = v_current_version then
        raise exception 'This version is already published'
            using errcode = '22023';
    end if;

    v_new_version := v_current_version + 1;

    insert into public.website_versions (
        section_key,
        version,
        content,
        change_summary,
        action,
        restored_from_version,
        published_by,
        published_at
    )
    values (
        p_section_key,
        v_new_version,
        v_source.content,
        coalesce(
            nullif(trim(p_change_summary), ''),
            'Restored version ' || p_restore_version
        ),
        'restore',
        p_restore_version,
        v_actor,
        v_now
    );

    update public.website_published
    set
        content = v_source.content,
        version = v_new_version,
        published_by = v_actor,
        published_at = v_now
    where section_key = p_section_key;

    insert into public.website_audit_log (
        section_key,
        action,
        performed_by,
        details
    )
    values (
        p_section_key,
        'version_restored',
        v_actor,
        jsonb_build_object(
            'previous_version', v_current_version,
            'restored_from_version', p_restore_version,
            'version', v_new_version,
            'draft_preserved', true,
            'change_summary', p_change_summary
        )
    );

    return jsonb_build_object(
        'success', true,
        'section_key', p_section_key,
        'version', v_new_version,
        'restored_from_version', p_restore_version,
        'draft_preserved', true,
        'published_at', v_now
    );

end;
$function$;
ALTER FUNCTION public.website_restore_version(p_actor uuid, p_section_key text, p_restore_version bigint, p_expected_version bigint, p_change_summary text) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.website_restore_version(p_actor uuid, p_section_key text, p_restore_version bigint, p_expected_version bigint, p_change_summary text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.website_restore_version(p_actor uuid, p_section_key text, p_restore_version bigint, p_expected_version bigint, p_change_summary text) TO service_role;

COMMIT;
