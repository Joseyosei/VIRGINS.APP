-- Synthetic billing only. No live provider, card data or automatic charging.
CREATE SCHEMA billing AUTHORIZATION virgins_migrator;
CREATE SCHEMA plus_api AUTHORIZATION virgins_migrator;
REVOKE ALL ON SCHEMA billing,plus_api FROM PUBLIC;
GRANT USAGE ON SCHEMA plus_api TO virgins_plus;
CREATE TABLE billing.plans (
 code text PRIMARY KEY, amount_minor integer NOT NULL CHECK(amount_minor>0),
 currency text NOT NULL CHECK(currency='GBP'), interval_name text NOT NULL CHECK(interval_name='month'),
 terms_version text NOT NULL
);
INSERT INTO billing.plans VALUES('plus_monthly',999,'GBP','month','preview-v1');
CREATE TABLE billing.checkouts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 account_id uuid NOT NULL REFERENCES identity.accounts(id) ON DELETE CASCADE,
 client_id uuid NOT NULL, plan_code text NOT NULL REFERENCES billing.plans(code),
 amount_minor integer NOT NULL CHECK(amount_minor>0), currency text NOT NULL CHECK(currency='GBP'),
 terms_version text NOT NULL, state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','paid','failed','cancelled')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), expires_at timestamptz NOT NULL,
 UNIQUE(account_id,client_id), CHECK(expires_at>created_at)
);
CREATE UNIQUE INDEX billing_one_pending ON billing.checkouts(account_id) WHERE state='pending';
CREATE TABLE billing.subscriptions (
 account_id uuid PRIMARY KEY REFERENCES identity.accounts(id) ON DELETE CASCADE,
 plan_code text NOT NULL REFERENCES billing.plans(code),
 started_at timestamptz NOT NULL, period_end timestamptz NOT NULL CHECK(period_end>started_at),
 cancelled_at timestamptz, theme text NOT NULL DEFAULT 'classic' CHECK(theme IN ('classic','lavender','forest','midnight'))
);
CREATE TABLE billing.events (
 event_id uuid PRIMARY KEY, checkout_id uuid NOT NULL UNIQUE REFERENCES billing.checkouts(id) ON DELETE CASCADE,
 digest text NOT NULL CHECK(digest~'^[0-9a-f]{64}$'),
 outcome text NOT NULL CHECK(outcome IN ('paid','failed')),
 received_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE billing.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.checkouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.events ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION plus_api.command(op text,p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE aid uuid; cid uuid; event_id_in uuid; plan_row billing.plans%ROWTYPE;
 c billing.checkouts%ROWTYPE; s billing.subscriptions%ROWTYPE; ev billing.events%ROWTYPE;
 t timestamptz; result jsonb; premium boolean; outcome_in text;
BEGIN
 -- Serialize with account/matching mutations; this preview is not a scalable payment processor.
 PERFORM pg_advisory_xact_lock(741503822);
 t:=clock_timestamp();
 IF op='provider_event' THEN
  -- Only the trusted adapter invokes this operation after signature validation.
  -- The database independently validates amount, currency, checkout and replay.
  event_id_in:=(p->>'eventId')::uuid; cid:=(p->>'checkoutId')::uuid; outcome_in:=p->>'outcome';
  IF event_id_in IS NULL OR cid IS NULL OR outcome_in IS NULL OR outcome_in NOT IN ('paid','failed') OR p->>'digest' IS NULL THEN RETURN '{"ok":false}'::jsonb; END IF;
  SELECT * INTO ev FROM billing.events WHERE event_id=event_id_in;
  IF FOUND THEN RETURN jsonb_build_object('ok',ev.digest=p->>'digest','duplicate',true); END IF;
  SELECT account_id INTO aid FROM billing.checkouts WHERE id=cid;
  IF aid IS NULL THEN RETURN '{"ok":false}'::jsonb; END IF;
  PERFORM 1 FROM identity.accounts WHERE id=aid FOR UPDATE;
  SELECT * INTO c FROM billing.checkouts WHERE id=cid FOR UPDATE;
  IF NOT FOUND OR c.state<>'pending' OR c.expires_at<=t OR (p->>'amountMinor')::integer IS DISTINCT FROM c.amount_minor OR p->>'currency' IS DISTINCT FROM c.currency THEN RETURN '{"ok":false}'::jsonb; END IF;
  IF outcome_in='paid' THEN
   IF NOT EXISTS(SELECT 1 FROM identity.accounts a JOIN private.age_assurance aa ON aa.account_id=a.id WHERE a.id=aid AND a.state='active' AND a.email_verified_at IS NOT NULL AND aa.adult_confirmed AND aa.expires_at>t) OR EXISTS(SELECT 1 FROM billing.subscriptions WHERE account_id=aid AND period_end>t) THEN RETURN '{"ok":false}'::jsonb; END IF;
   INSERT INTO billing.subscriptions(account_id,plan_code,started_at,period_end)
   VALUES(aid,c.plan_code,t,t+interval '1 month')
   ON CONFLICT(account_id) DO UPDATE SET plan_code=EXCLUDED.plan_code,started_at=EXCLUDED.started_at,period_end=EXCLUDED.period_end,cancelled_at=NULL,theme='classic';
  END IF;
  UPDATE billing.checkouts SET state=outcome_in WHERE id=cid;
  INSERT INTO billing.events(event_id,checkout_id,digest,outcome) VALUES(event_id_in,cid,p->>'digest',outcome_in);
  RETURN '{"ok":true,"duplicate":false}'::jsonb;
 END IF;
 SELECT account_id INTO aid FROM identity.sessions WHERE token_hash=p->>'sessionHash' AND expires_at>t;
 IF aid IS NULL THEN RETURN 'null'::jsonb; END IF;
 PERFORM 1 FROM identity.accounts WHERE id=aid FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM identity.sessions ss JOIN identity.accounts a ON a.id=ss.account_id WHERE ss.token_hash=p->>'sessionHash' AND ss.account_id=aid AND ss.expires_at>clock_timestamp() AND a.email_verified_at IS NOT NULL AND a.state IN ('pending','active')) THEN RETURN 'null'::jsonb; END IF;
 SELECT * INTO s FROM billing.subscriptions WHERE account_id=aid;
 premium:=COALESCE(s.period_end>t,false) AND EXISTS(SELECT 1 FROM identity.accounts a JOIN private.age_assurance aa ON aa.account_id=a.id WHERE a.id=aid AND a.state='active' AND aa.adult_confirmed AND aa.expires_at>t);
 IF op='catalog' THEN
  SELECT * INTO plan_row FROM billing.plans WHERE code='plus_monthly';
  RETURN jsonb_build_object('free',jsonb_build_array('discovery','matching','messaging','reporting','blocking','privacy_shield'),
   'plus',jsonb_build_object('code',plan_row.code,'amountMinor',plan_row.amount_minor,'currency',plan_row.currency,'interval',plan_row.interval_name,'termsVersion',plan_row.terms_version,'automaticRenewal',false,'features',jsonb_build_array('profile_theme')),'testOnly',true);
 ELSIF op='status' THEN
  RETURN jsonb_build_object('plan',CASE WHEN premium THEN 'plus_monthly' ELSE 'free' END,'premium',premium,'periodEnd',s.period_end,'cancelledAt',s.cancelled_at,'automaticRenewal',false,'theme',CASE WHEN premium THEN s.theme ELSE 'classic' END,'testOnly',true);
 ELSIF op='history' THEN
  SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r."createdAt" DESC,r.id),'[]'::jsonb) INTO result FROM
  (SELECT id,plan_code AS "plan",amount_minor AS "amountMinor",currency,state,created_at AS "createdAt" FROM billing.checkouts WHERE account_id=aid ORDER BY created_at DESC,id LIMIT 100) r;
  RETURN jsonb_build_object('history',result,'testOnly',true);
 ELSIF op='cancel' THEN
  UPDATE billing.checkouts SET state='cancelled' WHERE account_id=aid AND state='pending';
  UPDATE billing.subscriptions SET cancelled_at=COALESCE(cancelled_at,t) WHERE account_id=aid AND period_end>t;
  RETURN jsonb_build_object('ok',true,'automaticRenewal',false,'accessUntil',CASE WHEN premium THEN s.period_end ELSE NULL END,'testOnly',true);
 ELSIF op='theme' THEN
  IF NOT premium OR p->>'theme' IS NULL OR p->>'theme' NOT IN ('classic','lavender','forest','midnight') THEN RETURN '{"ok":false}'::jsonb; END IF;
  UPDATE billing.subscriptions SET theme=p->>'theme' WHERE account_id=aid;
  RETURN jsonb_build_object('ok',true,'theme',p->>'theme');
 ELSIF op='checkout' THEN
  SELECT * INTO plan_row FROM billing.plans WHERE code=p->>'plan';
  IF NOT FOUND OR p->>'termsVersion' IS DISTINCT FROM plan_row.terms_version OR (p->>'accepted')::boolean IS DISTINCT FROM true THEN RETURN '{"ok":false}'::jsonb; END IF;
  cid:=(p->>'clientId')::uuid;
  IF cid IS NULL THEN RETURN '{"ok":false}'::jsonb; END IF;
  UPDATE billing.checkouts SET state='cancelled' WHERE account_id=aid AND state='pending' AND expires_at<=t;
  SELECT * INTO c FROM billing.checkouts WHERE account_id=aid AND client_id=cid;
  IF FOUND THEN
   RETURN jsonb_build_object('ok',true,'checkoutId',c.id,'state',c.state,'amountMinor',c.amount_minor,'currency',c.currency,'expiresAt',c.expires_at,'testOnly',true);
  END IF;
  IF premium OR NOT EXISTS(SELECT 1 FROM identity.accounts a JOIN private.age_assurance aa ON aa.account_id=a.id WHERE a.id=aid AND a.state='active' AND aa.adult_confirmed AND aa.expires_at>t) OR EXISTS(SELECT 1 FROM billing.subscriptions WHERE account_id=aid AND period_end>t) THEN RETURN '{"ok":false}'::jsonb; END IF;
  IF EXISTS(SELECT 1 FROM billing.checkouts WHERE account_id=aid AND state='pending') THEN RETURN '{"ok":false}'::jsonb; END IF;
  IF (SELECT count(*) FROM billing.checkouts WHERE account_id=aid AND created_at>t-interval '1 day')>=10 THEN RETURN '{"ok":false,"rateLimited":true}'::jsonb; END IF;
  INSERT INTO billing.checkouts(account_id,client_id,plan_code,amount_minor,currency,terms_version,expires_at)
   VALUES(aid,cid,plan_row.code,plan_row.amount_minor,plan_row.currency,plan_row.terms_version,t+interval '30 minutes') RETURNING * INTO c;
  RETURN jsonb_build_object('ok',true,'checkoutId',c.id,'state',c.state,'amountMinor',c.amount_minor,'currency',c.currency,'expiresAt',c.expires_at,'testOnly',true);
 END IF;
 RAISE EXCEPTION 'Unsupported billing operation';
END
$$;
REVOKE ALL ON FUNCTION plus_api.command(text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION plus_api.command(text,jsonb) TO virgins_plus;
