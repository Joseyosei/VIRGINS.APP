\set ON_ERROR_STOP on
BEGIN;
DO $test$
DECLARE
 a uuid := '00000000-0000-4000-8000-000000000001';
 b uuid := '00000000-0000-4000-8000-000000000002';
 c uuid := '00000000-0000-4000-8000-000000000003';
BEGIN
 IF (SELECT count(*) FROM migrations.applied) <> 7 OR (SELECT count(*) FROM migrations.applied WHERE version='001_initial.sql') <> 1 THEN RAISE EXCEPTION 'Migration ledger missing'; END IF;
 INSERT INTO identity.accounts(id,email) VALUES (a,'a@example.invalid'),(b,'b@example.invalid'),(c,'c@example.invalid');
 IF (SELECT state FROM identity.accounts WHERE id=a) <> 'pending' THEN RAISE EXCEPTION 'Account not pending'; END IF;
 BEGIN
  INSERT INTO identity.accounts(email) VALUES ('a@example.invalid');
  RAISE EXCEPTION 'Duplicate email accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN
  INSERT INTO private.age_assurance(account_id,adult_confirmed,provider_reference,expires_at) VALUES (a,false,'synthetic',now()+interval '1 day');
  RAISE EXCEPTION 'Non-adult assurance accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO private.age_assurance(account_id,adult_confirmed,provider_reference,expires_at) VALUES (a,true,'synthetic',now()+interval '1 day');
 INSERT INTO dating.profiles(account_id,display_name,gender) VALUES (a,'Synthetic A','man');
 IF (SELECT discoverable FROM dating.profiles WHERE account_id=a) THEN RAISE EXCEPTION 'Profile visible by default'; END IF;
 BEGIN
  INSERT INTO dating.likes(sender_id,recipient_id) VALUES (a,a);
  RAISE EXCEPTION 'Self-like accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
  INSERT INTO dating.blocks(blocker_id,blocked_id) VALUES (a,a);
  RAISE EXCEPTION 'Self-block accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO dating.likes(sender_id,recipient_id) VALUES (a,b);
 BEGIN
  INSERT INTO dating.matches(member_low,member_high) VALUES (a,b);
  RAISE EXCEPTION 'Unilateral match accepted';
 EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 INSERT INTO dating.likes(sender_id,recipient_id) VALUES (b,a);
 INSERT INTO dating.matches(member_low,member_high) VALUES (a,b);
 BEGIN
  INSERT INTO dating.matches(member_low,member_high) VALUES (b,a);
  RAISE EXCEPTION 'Noncanonical match accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
  INSERT INTO dating.matches(member_low,member_high) VALUES (a,b);
  RAISE EXCEPTION 'Duplicate match accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN
  INSERT INTO dating.messages(member_low,member_high,sender_id,body) VALUES (a,b,c,'synthetic');
  RAISE EXCEPTION 'Nonparticipant message accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
  INSERT INTO dating.messages(member_low,member_high,sender_id,body) VALUES (a,b,a,' ');
  RAISE EXCEPTION 'Blank message accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO dating.messages(member_low,member_high,sender_id,body) VALUES (a,b,a,'synthetic');
 DELETE FROM identity.accounts WHERE id=a;
 IF EXISTS(SELECT 1 FROM dating.messages WHERE sender_id=a) OR EXISTS(SELECT 1 FROM private.age_assurance WHERE account_id=a) THEN
  RAISE EXCEPTION 'Cascade cleanup failed';
 END IF;
 IF has_table_privilege('virgins_probe','identity.accounts','SELECT') OR has_table_privilege('virgins_probe','private.eligibility','SELECT')
 OR has_table_privilege('virgins_probe','dating.messages','SELECT') OR has_table_privilege('virgins_probe','ops.reports','SELECT') THEN
  RAISE EXCEPTION 'Probe can read member data';
 END IF;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid WHERE n.nspname IN ('identity','private','dating','ops','billing') AND c.relkind='r' AND c.relrowsecurity) <> 20 THEN
  RAISE EXCEPTION 'RLS missing';
 END IF;
 IF EXISTS (
 SELECT 1 FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid
 CROSS JOIN unnest(ARRAY['virgins_probe','virgins_identity','virgins_match','virgins_connect','virgins_secure','virgins_plus']) AS r(role_name)
 WHERE n.nspname IN ('identity','private','dating','ops','billing') AND c.relkind='r'
 AND (NOT c.relrowsecurity OR has_table_privilege(r.role_name,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
 ) THEN RAISE EXCEPTION 'Runtime role has direct table access or RLS missing'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('virgins_probe','virgins_identity','virgins_match','virgins_connect','virgins_secure','virgins_plus') AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)) THEN RAISE EXCEPTION 'Runtime role elevated privileges'; END IF;
 RAISE NOTICE 'Database constraint, privacy and cleanup assertions passed';
END
$test$;
ROLLBACK;
