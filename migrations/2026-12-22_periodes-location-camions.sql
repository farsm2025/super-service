-- Appliquer avant de publier le code. Les rendez-vous et devis existants conservent une période vide.
ALTER TABLE appointments
  ADD COLUMN IF NOT EXISTS rental_starts_at timestamptz,
  ADD COLUMN IF NOT EXISTS rental_ends_at timestamptz;

ALTER TABLE quote_notes
  ADD COLUMN IF NOT EXISTS rental_starts_at timestamptz,
  ADD COLUMN IF NOT EXISTS rental_ends_at timestamptz;

CREATE INDEX IF NOT EXISTS appointments_active_rentals_idx
  ON appointments (rental_ends_at, rental_starts_at)
  WHERE status IN ('confirmed', 'modified') AND rental_starts_at IS NOT NULL;
