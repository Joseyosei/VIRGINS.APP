-- Preserve the immutable prior migration checksums; update the identity facade.
CREATE OR REPLACE FUNCTION identity_api.command(op text, p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
 aid uuid; saved_hash text; current_state text; verified timestamptz;
 adult boolean; eligible boolean; consent_ok boolean; profile_ok boolean;
 purpose_value text; action_value text; now_at timestamptz := clock_timestamp();
BEGIN
 -- The server role is trusted to verify passwords, generate tokens, and validate input.
 -- Public users cannot execute this function or supply account identifiers directly.
 IF op = 'register' THEN
   IF p->>'email' IS NULL OR p->>'email' !~ '^[a-z0-9][a-z0-9._+-]{0,100}@example[.]invalid VALUES (p->>'email') ON CONFLICT(email) DO NOTHING RETURNING id INTO aid;
   IF aid IS NULL THEN RETURN '{"created":false}'::jsonb; END IF;
   INSERT INTO identity.credentials(account_id,password_hash) VALUES (aid,p->>'passwordHash');
   INSERT INTO identity.challenges(token_hash,account_id,purpose,expires_at)
      VALUES(p->>'tokenHash',aid,'verify_email',now_at+interval '30 minutes');
   RETURN '{"created":true}'::jsonb;
 ELSIF op = 'credentials' THEN
   SELECT a.id,c.password_hash,a.email_verified_at,a.state INTO aid,saved_hash,verified,current_state
   FROM identity.accounts a JOIN identity.credentials c ON c.account_id=a.id
   WHERE a.email=p->>'email';
   IF aid IS NULL OR current_state NOT IN ('pending','active') THEN RETURN 'null'::jsonb; END IF;
   RETURN jsonb_build_object('id',aid,'passwordHash',saved_hash,'verified',verified IS NOT NULL);
 ELSIF op = 'issue_session' THEN
   SELECT a.id INTO aid FROM identity.accounts a JOIN identity.credentials c ON c.account_id=a.id
   WHERE a.id=(p->>'id')::uuid AND a.email_verified_at IS NOT NULL AND a.state IN ('pending','active')
      AND c.password_hash=p->>'passwordHash' FOR UPDATE OF a;
   IF aid IS NULL THEN RETURN '{"ok":false}'::jsonb; END IF;
   -- Recheck password after the account lock, including concurrent password resets.
   IF NOT EXISTS(SELECT 1 FROM identity.credentials WHERE account_id=aid AND password_hash=p->>'passwordHash') THEN RETURN '{"ok":false}'::jsonb; END IF;
   DELETE FROM identity.sessions WHERE account_id=aid AND expires_at<=now_at;
   IF (SELECT count(*) FROM identity.sessions WHERE account_id=aid)>=5 THEN
      DELETE FROM identity.sessions WHERE token_hash IN
        (SELECT token_hash FROM identity.sessions WHERE account_id=aid ORDER BY created_at,token_hash LIMIT 1);
   END IF;
   INSERT INTO identity.sessions(token_hash,account_id,expires_at) VALUES(p->>'tokenHash',aid,now_at+interval '8 hours');
   RETURN '{"ok":true}'::jsonb;
 ELSIF op IN ('request_reset','request_verify') THEN
   SELECT id,email_verified_at INTO aid,verified FROM identity.accounts
    WHERE email=p->>'email' AND state IN ('pending','active') FOR UPDATE;
   IF aid IS NULL OR (op='request_reset' AND verified IS NULL) OR (op='request_verify' AND verified IS NOT NULL) THEN
      RETURN '{"send":false}'::jsonb;
   END IF;
   purpose_value := CASE WHEN op='request_reset' THEN 'reset_password' ELSE 'verify_email' END;
   INSERT INTO identity.challenges(token_hash,account_id,purpose,expires_at)
      VALUES(p->>'tokenHash',aid,purpose_value,now_at+interval '30 minutes')
      ON CONFLICT(account_id,purpose) DO UPDATE SET token_hash=EXCLUDED.token_hash,expires_at=EXCLUDED.expires_at;
   RETURN '{"send":true}'::jsonb;
 ELSIF op IN ('verify_email','reset_password') THEN
   purpose_value := op;
   SELECT account_id INTO aid FROM identity.challenges WHERE token_hash=p->>'tokenHash' AND purpose=purpose_value AND expires_at>now_at;
   IF aid IS NULL THEN RETURN '{"ok":false}'::jsonb; END IF;
   PERFORM 1 FROM identity.accounts WHERE id=aid AND state IN ('pending','active') FOR UPDATE;
   IF NOT FOUND THEN RETURN '{"ok":false}'::jsonb; END IF;
   DELETE FROM identity.challenges WHERE token_hash=p->>'tokenHash' AND account_id=aid AND purpose=purpose_value AND expires_at>now_at;
   IF NOT FOUND THEN RETURN '{"ok":false}'::jsonb; END IF;
   IF op='verify_email' THEN
      UPDATE identity.accounts SET email_verified_at=COALESCE(email_verified_at,now_at) WHERE id=aid;
   ELSE
      UPDATE identity.credentials SET password_hash=p->>'passwordHash',updated_at=now_at WHERE account_id=aid;
      DELETE FROM identity.sessions WHERE account_id=aid;
   END IF;
   RETURN '{"ok":true}'::jsonb;
 END IF;

 -- Every remaining command is scoped to an unexpired session and locks its account.
 SELECT a.id,a.state,a.email_verified_at INTO aid,current_state,verified
 FROM identity.sessions s JOIN identity.accounts a ON a.id=s.account_id
 WHERE s.token_hash=p->>'sessionHash' AND s.expires_at>now_at
   AND a.state IN ('pending','active') AND a.email_verified_at IS NOT NULL FOR UPDATE OF a;
 IF aid IS NULL THEN RETURN 'null'::jsonb; END IF;
 -- Recheck after obtaining the account lock to avoid revocation races.
 IF NOT EXISTS(SELECT 1 FROM identity.sessions WHERE token_hash=p->>'sessionHash' AND account_id=aid AND expires_at>clock_timestamp()) THEN
   RETURN 'null'::jsonb;
 END IF;
 IF op='logout' THEN
   DELETE FROM identity.sessions WHERE token_hash=p->>'sessionHash';
   RETURN '{"ok":true}'::jsonb;
 ELSIF op='delete_account' THEN
   IF NOT EXISTS(SELECT 1 FROM identity.credentials WHERE account_id=aid AND password_hash=p->>'passwordHash') THEN RETURN '{"ok":false}'::jsonb; END IF;
   DELETE FROM identity.accounts WHERE id=aid;
   RETURN '{"ok":true}'::jsonb;
 ELSIF op='own_credentials' THEN
   SELECT password_hash INTO saved_hash FROM identity.credentials WHERE account_id=aid;
   RETURN jsonb_build_object('passwordHash',saved_hash);
 END IF;
 adult := EXISTS(SELECT 1 FROM private.age_assurance WHERE account_id=aid AND adult_confirmed AND expires_at>now_at);
 IF op='attest' THEN
   IF NOT adult THEN RETURN '{"ok":false,"reason":"age_assurance_required"}'::jsonb; END IF;
   INSERT INTO private.eligibility(account_id,attested_at,withdrawn_at) VALUES(aid,now_at,NULL)
     ON CONFLICT(account_id) DO UPDATE SET attested_at=EXCLUDED.attested_at,withdrawn_at=NULL;
   INSERT INTO private.consent_events(account_id,purpose,policy_version,action) VALUES(aid,'eligibility_processing','preview-v1','granted');
   RETURN '{"ok":true}'::jsonb;
 ELSIF op='withdraw' THEN
   DELETE FROM private.eligibility WHERE account_id=aid;
   INSERT INTO private.consent_events(account_id,purpose,policy_version,action) VALUES
      (aid,'eligibility_processing','preview-v1','withdrawn'),(aid,'profile_discovery','preview-v1','withdrawn');
   DELETE FROM private.partner_preferences WHERE account_id=aid;
   UPDATE dating.profiles SET discoverable=false WHERE account_id=aid;
   RETURN '{"ok":true}'::jsonb;
 END IF;
 eligible := EXISTS(SELECT 1 FROM private.eligibility WHERE account_id=aid AND withdrawn_at IS NULL);
 consent_ok := COALESCE((SELECT action='granted' FROM private.consent_events WHERE account_id=aid AND purpose='eligibility_processing' ORDER BY occurred_at DESC,id DESC LIMIT 1),false);
 IF op='onboard' THEN
   IF NOT (adult AND eligible AND consent_ok) THEN RETURN '{"ok":false,"reason":"eligibility_required"}'::jsonb; END IF;
   INSERT INTO dating.profiles(account_id,display_name,gender,bio,city,discoverable)
     VALUES(aid,p->>'displayName',p->>'gender',p->>'bio',NULLIF(p->>'city',''),false)
     ON CONFLICT(account_id) DO UPDATE SET display_name=EXCLUDED.display_name,gender=EXCLUDED.gender,bio=EXCLUDED.bio,city=EXCLUDED.city,discoverable=false,updated_at=now_at;
   DELETE FROM private.partner_preferences WHERE account_id=aid;
   INSERT INTO private.partner_preferences(account_id,preferred_gender)
     SELECT aid,value FROM jsonb_array_elements_text(p->'preferredPartners') AS value ON CONFLICT DO NOTHING;
   RETURN '{"ok":true}'::jsonb;
 ELSIF op='discovery_consent' THEN
   IF (p->>'granted')::boolean AND NOT(adult AND eligible AND consent_ok AND EXISTS(SELECT 1 FROM dating.profiles WHERE account_id=aid)) THEN
      RETURN '{"ok":false,"reason":"eligibility_required"}'::jsonb;
   END IF;
   INSERT INTO private.consent_events(account_id,purpose,policy_version,action) VALUES
      (aid,'profile_discovery','preview-v1',CASE WHEN (p->>'granted')::boolean THEN 'granted' ELSE 'withdrawn' END);
   UPDATE dating.profiles SET discoverable=false WHERE account_id=aid;
   RETURN '{"ok":true}'::jsonb;
 ELSIF op='status' THEN
   profile_ok := EXISTS(SELECT 1 FROM dating.profiles WHERE account_id=aid);
   RETURN jsonb_build_object('id',aid,'state',current_state,'emailVerified',true,'ageAssured',adult,
     'eligibilityAttested',eligible,'eligibilityConsent',consent_ok,'profileComplete',profile_ok,
     'discoveryConsent',COALESCE((SELECT action='granted' FROM private.consent_events WHERE account_id=aid AND purpose='profile_discovery' ORDER BY occurred_at DESC,id DESC LIMIT 1),false),
     'discoverable',match_api.eligible(aid) AND EXISTS(SELECT 1 FROM dating.profiles WHERE account_id=aid AND discoverable),'memberServicesEnabled',false);
 END IF;
 RAISE EXCEPTION 'Unsupported identity operation';
END
$$;
REVOKE ALL ON FUNCTION identity_api.command(text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION identity_api.command(text,jsonb) TO virgins_identity;
 THEN RETURN '{"created":false}'::jsonb; END IF;
   INSERT INTO identity.accounts(email) VALUES (p->>'email') ON CONFLICT(email) DO NOTHING RETURNING id INTO aid;
   IF aid IS NULL THEN RETURN '{"created":false}'::jsonb; END IF;
   INSERT INTO identity.credentials(account_id,password_hash) VALUES (aid,p->>'passwordHash');
   INSERT INTO identity.challenges(token_hash,account_id,purpose,expires_at)
      VALUES(p->>'tokenHash',aid,'verify_email',now_at+interval '30 minutes');
   RETURN '{"created":true}'::jsonb;
 ELSIF op = 'credentials' THEN
   SELECT a.id,c.password_hash,a.email_verified_at,a.state INTO aid,saved_hash,verified,current_state
   FROM identity.accounts a JOIN identity.credentials c ON c.account_id=a.id
   WHERE a.email=p->>'email';
   IF aid IS NULL OR current_state NOT IN ('pending','active') THEN RETURN 'null'::jsonb; END IF;
   RETURN jsonb_build_object('id',aid,'passwordHash',saved_hash,'verified',verified IS NOT NULL);
 ELSIF op = 'issue_session' THEN
   SELECT a.id INTO aid FROM identity.accounts a JOIN identity.credentials c ON c.account_id=a.id
   WHERE a.id=(p->>'id')::uuid AND a.email_verified_at IS NOT NULL AND a.state IN ('pending','active')
      AND c.password_hash=p->>'passwordHash' FOR UPDATE OF a;
   IF aid IS NULL THEN RETURN '{"ok":false}'::jsonb; END IF;
   DELETE FROM identity.sessions WHERE account_id=aid AND expires_at<=now_at;
   IF (SELECT count(*) FROM identity.sessions WHERE account_id=aid)>=5 THEN
      DELETE FROM identity.sessions WHERE token_hash IN
        (SELECT token_hash FROM identity.sessions WHERE account_id=aid ORDER BY created_at,token_hash LIMIT 1);
   END IF;
   INSERT INTO identity.sessions(token_hash,account_id,expires_at) VALUES(p->>'tokenHash',aid,now_at+interval '8 hours');
   RETURN '{"ok":true}'::jsonb;
 ELSIF op IN ('request_reset','request_verify') THEN
   SELECT id,email_verified_at INTO aid,verified FROM identity.accounts
    WHERE email=p->>'email' AND state IN ('pending','active') FOR UPDATE;
   IF aid IS NULL OR (op='request_reset' AND verified IS NULL) OR (op='request_verify' AND verified IS NOT NULL) THEN
      RETURN '{"send":false}'::jsonb;
   END IF;
   purpose_value := CASE WHEN op='request_reset' THEN 'reset_password' ELSE 'verify_email' END;
   INSERT INTO identity.challenges(token_hash,account_id,purpose,expires_at)
      VALUES(p->>'tokenHash',aid,purpose_value,now_at+interval '30 minutes')
      ON CONFLICT(account_id,purpose) DO UPDATE SET token_hash=EXCLUDED.token_hash,expires_at=EXCLUDED.expires_at;
   RETURN '{"send":true}'::jsonb;
 ELSIF op IN ('verify_email','reset_password') THEN
   purpose_value := op;
   SELECT account_id INTO aid FROM identity.challenges WHERE token_hash=p->>'tokenHash' AND purpose=purpose_value AND expires_at>now_at;
   IF aid IS NULL THEN RETURN '{"ok":false}'::jsonb; END IF;
   PERFORM 1 FROM identity.accounts WHERE id=aid AND state IN ('pending','active') FOR UPDATE;
   IF NOT FOUND THEN RETURN '{"ok":false}'::jsonb; END IF;
   DELETE FROM identity.challenges WHERE token_hash=p->>'tokenHash' AND account_id=aid AND purpose=purpose_value AND expires_at>now_at;
   IF NOT FOUND THEN RETURN '{"ok":false}'::jsonb; END IF;
   IF op='verify_email' THEN
      UPDATE identity.accounts SET email_verified_at=COALESCE(email_verified_at,now_at) WHERE id=aid;
   ELSE
      UPDATE identity.credentials SET password_hash=p->>'passwordHash',updated_at=now_at WHERE account_id=aid;
      DELETE FROM identity.sessions WHERE account_id=aid;
   END IF;
   RETURN '{"ok":true}'::jsonb;
 END IF;

 -- Every remaining command is scoped to an unexpired session and locks its account.
 SELECT a.id,a.state,a.email_verified_at INTO aid,current_state,verified
 FROM identity.sessions s JOIN identity.accounts a ON a.id=s.account_id
 WHERE s.token_hash=p->>'sessionHash' AND s.expires_at>now_at
   AND a.state IN ('pending','active') AND a.email_verified_at IS NOT NULL FOR UPDATE OF a;
 IF aid IS NULL THEN RETURN 'null'::jsonb; END IF;
 -- Recheck after obtaining the account lock to avoid revocation races.
 IF NOT EXISTS(SELECT 1 FROM identity.sessions WHERE token_hash=p->>'sessionHash' AND account_id=aid AND expires_at>clock_timestamp()) THEN
   RETURN 'null'::jsonb;
 END IF;
 IF op='logout' THEN
   DELETE FROM identity.sessions WHERE token_hash=p->>'sessionHash';
   RETURN '{"ok":true}'::jsonb;
 ELSIF op='delete_account' THEN
   IF NOT EXISTS(SELECT 1 FROM identity.credentials WHERE account_id=aid AND password_hash=p->>'passwordHash') THEN RETURN '{"ok":false}'::jsonb; END IF;
   DELETE FROM identity.accounts WHERE id=aid;
   RETURN '{"ok":true}'::jsonb;
 ELSIF op='own_credentials' THEN
   SELECT password_hash INTO saved_hash FROM identity.credentials WHERE account_id=aid;
   RETURN jsonb_build_object('passwordHash',saved_hash);
 END IF;
 adult := EXISTS(SELECT 1 FROM private.age_assurance WHERE account_id=aid AND adult_confirmed AND expires_at>now_at);
 IF op='attest' THEN
   IF NOT adult THEN RETURN '{"ok":false,"reason":"age_assurance_required"}'::jsonb; END IF;
   INSERT INTO private.eligibility(account_id,attested_at,withdrawn_at) VALUES(aid,now_at,NULL)
     ON CONFLICT(account_id) DO UPDATE SET attested_at=EXCLUDED.attested_at,withdrawn_at=NULL;
   INSERT INTO private.consent_events(account_id,purpose,policy_version,action) VALUES(aid,'eligibility_processing','preview-v1','granted');
   RETURN '{"ok":true}'::jsonb;
 ELSIF op='withdraw' THEN
   DELETE FROM private.eligibility WHERE account_id=aid;
   INSERT INTO private.consent_events(account_id,purpose,policy_version,action) VALUES
      (aid,'eligibility_processing','preview-v1','withdrawn'),(aid,'profile_discovery','preview-v1','withdrawn');
   DELETE FROM private.partner_preferences WHERE account_id=aid;
   UPDATE dating.profiles SET discoverable=false WHERE account_id=aid;
   RETURN '{"ok":true}'::jsonb;
 END IF;
 eligible := EXISTS(SELECT 1 FROM private.eligibility WHERE account_id=aid AND withdrawn_at IS NULL);
 consent_ok := COALESCE((SELECT action='granted' FROM private.consent_events WHERE account_id=aid AND purpose='eligibility_processing' ORDER BY occurred_at DESC,id DESC LIMIT 1),false);
 IF op='onboard' THEN
   IF NOT (adult AND eligible AND consent_ok) THEN RETURN '{"ok":false,"reason":"eligibility_required"}'::jsonb; END IF;
   INSERT INTO dating.profiles(account_id,display_name,gender,bio,city,discoverable)
     VALUES(aid,p->>'displayName',p->>'gender',p->>'bio',NULLIF(p->>'city',''),false)
     ON CONFLICT(account_id) DO UPDATE SET display_name=EXCLUDED.display_name,gender=EXCLUDED.gender,bio=EXCLUDED.bio,city=EXCLUDED.city,discoverable=false,updated_at=now_at;
   DELETE FROM private.partner_preferences WHERE account_id=aid;
   INSERT INTO private.partner_preferences(account_id,preferred_gender)
     SELECT aid,value FROM jsonb_array_elements_text(p->'preferredPartners') AS value ON CONFLICT DO NOTHING;
   RETURN '{"ok":true}'::jsonb;
 ELSIF op='discovery_consent' THEN
   IF (p->>'granted')::boolean AND NOT(adult AND eligible AND consent_ok AND EXISTS(SELECT 1 FROM dating.profiles WHERE account_id=aid)) THEN
      RETURN '{"ok":false,"reason":"eligibility_required"}'::jsonb;
   END IF;
   INSERT INTO private.consent_events(account_id,purpose,policy_version,action) VALUES
      (aid,'profile_discovery','preview-v1',CASE WHEN (p->>'granted')::boolean THEN 'granted' ELSE 'withdrawn' END);
   UPDATE dating.profiles SET discoverable=false WHERE account_id=aid;
   RETURN '{"ok":true}'::jsonb;
 ELSIF op='status' THEN
   profile_ok := EXISTS(SELECT 1 FROM dating.profiles WHERE account_id=aid);
   RETURN jsonb_build_object('id',aid,'state',current_state,'emailVerified',true,'ageAssured',adult,
     'eligibilityAttested',eligible,'eligibilityConsent',consent_ok,'profileComplete',profile_ok,
     'discoveryConsent',COALESCE((SELECT action='granted' FROM private.consent_events WHERE account_id=aid AND purpose='profile_discovery' ORDER BY occurred_at DESC,id DESC LIMIT 1),false),
     'discoverable',false,'memberServicesEnabled',false);
 END IF;
 RAISE EXCEPTION 'Unsupported identity operation';
END
$$;
REVOKE ALL ON FUNCTION identity_api.command(text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION identity_api.command(text,jsonb) TO virgins_identity;
