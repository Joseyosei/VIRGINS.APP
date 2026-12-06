-- All migration files run inside the runner's transaction and advisory lock.
CREATE SCHEMA identity AUTHORIZATION virgins_migrator;
CREATE SCHEMA private AUTHORIZATION virgins_migrator;
CREATE SCHEMA dating AUTHORIZATION virgins_migrator;
CREATE SCHEMA ops AUTHORIZATION virgins_migrator;
REVOKE ALL ON SCHEMA identity, private, dating, ops FROM PUBLIC;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

CREATE TABLE identity.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (length(email) BETWEEN 3 AND 254 AND email = lower(btrim(email))),
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','active','suspended','closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Store only a provider assertion; do not store identity documents or date of birth here.
CREATE TABLE private.age_assurance (
  account_id uuid PRIMARY KEY REFERENCES identity.accounts(id) ON DELETE CASCADE,
  adult_confirmed boolean NOT NULL CHECK (adult_confirmed),
  provider_reference text NOT NULL UNIQUE CHECK (length(provider_reference) BETWEEN 1 AND 200),
  confirmed_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL CHECK (expires_at > confirmed_at)
);
-- Attestation is voluntary self-declaration, not a verified sexual-history claim.
CREATE TABLE private.eligibility (
  account_id uuid PRIMARY KEY REFERENCES identity.accounts(id) ON DELETE CASCADE,
  attested_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz CHECK (withdrawn_at >= attested_at)
);
CREATE TABLE private.consent_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES identity.accounts(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('eligibility_processing','profile_discovery')),
  policy_version text NOT NULL CHECK (length(policy_version) BETWEEN 1 AND 100),
  action text NOT NULL CHECK (action IN ('granted','withdrawn')),
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX consent_history_idx ON private.consent_events(account_id,purpose,occurred_at DESC,id);
CREATE TABLE dating.profiles (
  account_id uuid PRIMARY KEY REFERENCES identity.accounts(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 80),
  bio text NOT NULL DEFAULT '' CHECK (length(bio) <= 1000),
  city text CHECK (length(city) <= 100),
  gender text NOT NULL CHECK (length(btrim(gender)) BETWEEN 1 AND 80),
  discoverable boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE private.partner_preferences (
  account_id uuid NOT NULL REFERENCES identity.accounts(id) ON DELETE CASCADE,
  preferred_gender text NOT NULL CHECK (length(btrim(preferred_gender)) BETWEEN 1 AND 80),
  PRIMARY KEY(account_id,preferred_gender)
);
CREATE TABLE dating.blocks (
  blocker_id uuid NOT NULL REFERENCES identity.accounts(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES identity.accounts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(blocker_id,blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX blocks_reverse_idx ON dating.blocks(blocked_id,blocker_id);
CREATE TABLE dating.likes (
  sender_id uuid NOT NULL REFERENCES identity.accounts(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES identity.accounts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(sender_id,recipient_id),
  CHECK (sender_id <> recipient_id)
);
CREATE INDEX likes_recipient_idx ON dating.likes(recipient_id,sender_id);
-- Canonical pair and reciprocal like FKs prevent unilateral or duplicate matches.
CREATE TABLE dating.matches (
  member_low uuid NOT NULL,
  member_high uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz CHECK (ended_at >= created_at),
  PRIMARY KEY(member_low,member_high),
  CHECK (member_low < member_high),
  FOREIGN KEY(member_low,member_high) REFERENCES dating.likes(sender_id,recipient_id) ON DELETE CASCADE,
  FOREIGN KEY(member_high,member_low) REFERENCES dating.likes(sender_id,recipient_id) ON DELETE CASCADE
);
CREATE INDEX matches_reverse_idx ON dating.matches(member_high,member_low);
CREATE TABLE dating.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_low uuid NOT NULL,
  member_high uuid NOT NULL,
  sender_id uuid NOT NULL,
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 4000 AND length(body) <= 4000),
  sent_at timestamptz NOT NULL DEFAULT now(),
  CHECK (sender_id IN (member_low,member_high)),
  FOREIGN KEY(member_low,member_high) REFERENCES dating.matches(member_low,member_high) ON DELETE CASCADE
);
CREATE INDEX messages_pair_time_idx ON dating.messages(member_low,member_high,sent_at,id);
CREATE TABLE ops.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid REFERENCES identity.accounts(id) ON DELETE SET NULL,
  subject_id uuid REFERENCES identity.accounts(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('scam','harassment','underage','impersonation','other')),
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open','reviewing','resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE ops.audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL CHECK (length(event_type) BETWEEN 1 AND 100),
  actor_id uuid REFERENCES identity.accounts(id) ON DELETE SET NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
-- The preview probe can only read this constant; it cannot read identity or dating data.
CREATE VIEW ops.health AS SELECT 'ok'::text AS status;
GRANT USAGE ON SCHEMA ops TO virgins_probe;
GRANT SELECT ON ops.health TO virgins_probe;
-- Defense in depth. No runtime data policies yet: deny all to non-owners.
ALTER TABLE identity.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.age_assurance ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.eligibility ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.consent_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.partner_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE dating.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE dating.blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE dating.likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE dating.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE dating.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.audit_events ENABLE ROW LEVEL SECURITY;
