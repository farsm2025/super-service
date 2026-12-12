-- Suivi des devis issus du site, notifications e-mail et lien unique vers un rendez-vous.
-- À exécuter sur Neon uniquement après revue et validation du déploiement.
ALTER TABLE quote_notes
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS internal_email_status text NOT NULL DEFAULT 'not_applicable',
  ADD COLUMN IF NOT EXISTS customer_email_status text NOT NULL DEFAULT 'not_applicable';

CREATE UNIQUE INDEX IF NOT EXISTS quote_notes_appointment_unique_idx
  ON quote_notes(appointment_id)
  WHERE appointment_id IS NOT NULL;
