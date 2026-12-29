-- Avoid a fixed numeric scale, which rounds before checking the half-step.
ALTER TABLE library_entries
  DROP CONSTRAINT library_entries_rating_check,
  ALTER COLUMN rating TYPE numeric,
  ADD CONSTRAINT library_entries_rating_check
    CHECK (rating BETWEEN 0.5 AND 10 AND mod(rating, 0.5) = 0);

ALTER TABLE activities
  DROP CONSTRAINT activities_rating_check,
  ALTER COLUMN rating TYPE numeric,
  ADD CONSTRAINT activities_rating_check
    CHECK (rating BETWEEN 0.5 AND 10 AND mod(rating, 0.5) = 0);

ALTER TABLE review_drafts
  DROP CONSTRAINT review_drafts_rating_check,
  ALTER COLUMN rating TYPE numeric,
  ADD CONSTRAINT review_drafts_rating_check
    CHECK (rating BETWEEN 0.5 AND 10 AND mod(rating, 0.5) = 0);
