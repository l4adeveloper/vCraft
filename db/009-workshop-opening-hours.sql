ALTER TABLE artisan_workshops
  ADD COLUMN visit_days SMALLINT[],
  ADD COLUMN opens_at TIME(0),
  ADD COLUMN closes_at TIME(0),
  ADD COLUMN appointment_only BOOLEAN NOT NULL DEFAULT FALSE,
  ADD CONSTRAINT artisan_workshops_visit_hours_check CHECK (
    (visit_days IS NULL AND opens_at IS NULL AND closes_at IS NULL)
    OR (
      visit_days IS NOT NULL AND cardinality(visit_days) BETWEEN 1 AND 7
      AND visit_days <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::SMALLINT[]
      AND opens_at IS NOT NULL AND closes_at IS NOT NULL
      AND opens_at <> closes_at
      AND opens_at < TIME '24:00' AND closes_at < TIME '24:00'
      AND EXTRACT(SECOND FROM opens_at) = 0 AND EXTRACT(SECOND FROM closes_at) = 0
    )
  );
