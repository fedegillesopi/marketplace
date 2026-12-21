-- Own drivers: application, documents, agreement acceptance and review.
-- Users only read their own rows; every write goes through the server
-- (service role). Documents live in a private bucket and are shown through
-- short-lived signed URLs.
-- Idempotent: safe to run more than once.

CREATE TABLE IF NOT EXISTS drivers (
  user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'applied', 'approved', 'rejected', 'paused', 'removed'
  )),
  full_name TEXT NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 120),
  phone TEXT NOT NULL CHECK (char_length(phone) BETWEEN 7 AND 20),
  operator_type TEXT NOT NULL CHECK (operator_type IN ('individual', 'company')),
  company_name TEXT CHECK (char_length(company_name) <= 160),
  trade_licence_number TEXT CHECK (char_length(trade_licence_number) <= 60),
  company_contact TEXT CHECK (char_length(company_contact) <= 120),
  vehicle_type TEXT NOT NULL CHECK (vehicle_type IN ('motorbike', 'car', 'van', 'pickup', 'truck')),
  vehicle_plate TEXT NOT NULL CHECK (char_length(vehicle_plate) BETWEEN 1 AND 20),
  areas TEXT[] NOT NULL CHECK (cardinality(areas) BETWEEN 1 AND 40),
  days TEXT[] NOT NULL CHECK (
    cardinality(days) BETWEEN 1 AND 7
    AND days <@ ARRAY['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
  ),
  available_from TIME NOT NULL,
  available_to TIME NOT NULL,
  accepts_same_day BOOLEAN NOT NULL DEFAULT false,
  uses_helpers BOOLEAN NOT NULL DEFAULT false,
  iban TEXT NOT NULL CHECK (iban ~ '^AE[0-9]{21}$'),
  trn TEXT CHECK (trn ~ '^[0-9]{15}$'),
  review_note TEXT CHECK (char_length(review_note) <= 1000),
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (available_to > available_from),
  CHECK (
    operator_type = 'individual'
    OR (company_name IS NOT NULL AND trade_licence_number IS NOT NULL AND company_contact IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS drivers_status_idx ON drivers (status, submitted_at);

CREATE TABLE IF NOT EXISTS driver_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES drivers(user_id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN (
    'selfie', 'emirates_id_front', 'emirates_id_back', 'driving_licence',
    'vehicle_registration', 'vehicle_insurance', 'vehicle_photo_outside',
    'vehicle_photo_cargo', 'trade_licence', 'goods_insurance', 'transport_permit'
  )),
  path TEXT NOT NULL UNIQUE CHECK (char_length(path) <= 200),
  expires_on DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (driver_id, type)
);

CREATE INDEX IF NOT EXISTS driver_documents_expiry_idx
  ON driver_documents (expires_on) WHERE expires_on IS NOT NULL;

CREATE TABLE IF NOT EXISTS driver_agreements (
  driver_id UUID NOT NULL REFERENCES drivers(user_id) ON DELETE CASCADE,
  version TEXT NOT NULL CHECK (char_length(version) <= 40),
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ip TEXT CHECK (char_length(ip) <= 64),
  user_agent TEXT CHECK (char_length(user_agent) <= 400),
  PRIMARY KEY (driver_id, version)
);

CREATE TABLE IF NOT EXISTS driver_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES drivers(user_id) ON DELETE CASCADE,
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  actor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  note TEXT CHECK (char_length(note) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS driver_events_driver_idx ON driver_events (driver_id, created_at DESC);

ALTER TABLE drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_agreements ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON drivers, driver_documents, driver_agreements, driver_events FROM anon, authenticated;
GRANT SELECT ON drivers, driver_documents, driver_agreements TO authenticated;

DROP POLICY IF EXISTS "Drivers can view their own application" ON drivers;
CREATE POLICY "Drivers can view their own application"
  ON drivers FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Drivers can view their own documents" ON driver_documents;
CREATE POLICY "Drivers can view their own documents"
  ON driver_documents FOR SELECT TO authenticated
  USING (driver_id = (select auth.uid()));

DROP POLICY IF EXISTS "Drivers can view their own agreements" ON driver_agreements;
CREATE POLICY "Drivers can view their own agreements"
  ON driver_agreements FOR SELECT TO authenticated
  USING (driver_id = (select auth.uid()));

CREATE OR REPLACE TRIGGER drivers_updated_at
  BEFORE UPDATE ON drivers
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Reviewed documents cannot be swapped: only open applications take files ---
CREATE OR REPLACE FUNCTION guard_driver_document()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_status TEXT;
BEGIN
  SELECT status INTO v_status FROM drivers WHERE user_id = NEW.driver_id FOR UPDATE;
  IF v_status IS NULL OR v_status NOT IN ('draft', 'rejected') THEN
    RAISE EXCEPTION 'driver_application_locked';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_driver_document ON driver_documents;
CREATE TRIGGER guard_driver_document
  BEFORE INSERT OR UPDATE ON driver_documents
  FOR EACH ROW EXECUTE FUNCTION guard_driver_document();

-- Private bucket -----------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('driver-documents', 'driver-documents', false, 5242880, ARRAY['image/jpeg', 'application/pdf'])
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Drivers can upload documents to their folder" ON storage.objects;
CREATE POLICY "Drivers can upload documents to their folder"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'driver-documents'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
    AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|pdf)$'
    AND EXISTS (
      SELECT 1 FROM public.drivers d
      WHERE d.user_id = (select auth.uid())
        AND d.status IN ('draft', 'rejected')
    )
  );
