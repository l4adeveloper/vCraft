ALTER TABLE artisan_workshops
  ADD COLUMN latitude DOUBLE PRECISION,
  ADD COLUMN longitude DOUBLE PRECISION,
  ADD COLUMN address TEXT,
  ADD CONSTRAINT artisan_workshops_location_check CHECK (
    (latitude IS NULL AND longitude IS NULL AND address IS NULL)
    OR (
      latitude IS NOT NULL AND longitude IS NOT NULL
      AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180
      AND (address IS NULL OR char_length(address) BETWEEN 1 AND 320)
    )
  );
