-- 2.3.1: custom aliases accept any ASCII letter or digit; automatic slugs stay restricted.
-- This changes only public alias validation. Consent content and collection behavior are unchanged,
-- so outstanding consent openings do not need invalidation and the settings revision is preserved.
ALTER TABLE smartlinks
  DROP CONSTRAINT IF EXISTS smartlinks_public_slug_check;

ALTER TABLE smartlinks
  ADD CONSTRAINT smartlinks_public_slug_check
  CHECK (
    source <> 'public_shortener'
    OR (
      (
        is_custom_alias
        AND slug ~ '^[A-Za-z0-9]{4,7}$'
      )
      OR (
        NOT is_custom_alias
        AND length(slug) = 4
        AND slug ~ '^[34679CdfHjKmnPrUvWxY]{4}$'
        AND slug ~ '[A-Z]'
        AND slug ~ '[a-z]'
        AND slug ~ '[0-9]'
      )
    )
  );
