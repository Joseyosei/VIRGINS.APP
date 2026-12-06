-- Isolated moderation preview. Staff grants provisioned only by migration owner.
CREATE TABLE ops.staff (
 account_id uuid PRIMARY KEY REFERENCES identity.accounts(id) ON DELETE CASCADE,
 role text NOT NULL CHECK(role IN ('reviewer','supervisor')),
 revoked_at timestamptz
);
ALTER TABLE ops.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE ops.reports ADD COLUMN resolved_at timestamptz;
ALTER TABLE ops.reports ADD COLUMN resolution text CHECK(resolution IN ('dismissed','warning','suspended'));
ALTER TABLE ops.reports ADD COLUMN reviewed_by uuid REFERENCES identity.accounts(id) ON DELETE SET NULL;
ALTER TABLE ops.audit_events ADD COLUMN report_id uuid REFERENCES ops.reports(id) ON DELETE SET NULL;
ALTER TABLE ops.audit_events ADD COLUMN subject_id uuid REFERENCES identity.accounts(id) ON DELETE SET NULL;
CREATE INDEX report_queue_idx ON ops.reports(state,created_at,id);
CREATE INDEX report_reporter_time_idx ON ops.reports(reporter_id,created_at);
CREATE UNIQUE INDEX report_active_pair_idx ON ops.reports(reporter_id,subject_id,category) WHERE state IN ('open','reviewing');
CREATE SCHEMA secure_api AUTHORIZATION virgins_migrator;
REVOKE ALL ON SCHEMA secure_api FROM PUBLIC;
GRANT USAGE ON SCHEMA secure_api TO virgins_secure;
CREATE FUNCTION secure_api.command(op text,p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE aid uuid; target uuid; rid uuid; staff_role text; reason text; result jsonb; report_row ops.reports%ROWTYPE;
BEGIN
 PERFORM pg_advisory_xact_lock(741503822);
 SELECT account_id INTO aid FROM identity.sessions WHERE token_hash=p->>'sessionHash' AND expires_at>clock_timestamp();
 IF aid IS NULL THEN RETURN 'null'::jsonb; END IF;
 IF op='report' THEN target:=(p->>'targetId')::uuid;
 ELSIF op='resolve' THEN
  rid:=(p->>'reportId')::uuid;
  SELECT subject_id INTO target FROM ops.reports WHERE id=rid;
 END IF;
 PERFORM 1 FROM identity.accounts WHERE id=aid OR id=target ORDER BY id FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM identity.sessions s JOIN identity.accounts a ON a.id=s.account_id
 WHERE s.token_hash=p->>'sessionHash' AND s.account_id=aid AND s.expires_at>clock_timestamp()
 AND a.email_verified_at IS NOT NULL AND a.state IN ('pending','active')) THEN RETURN 'null'::jsonb; END IF;
 IF op='report' THEN
  reason:=p->>'category';
  IF target IS NULL OR target=aid OR reason IS NULL OR reason NOT IN ('scam','harassment','underage','impersonation','other') THEN RETURN '{"ok":false}'::jsonb; END IF;
  -- Former matches and blocked peers remain reportable, even after consent withdrawal.
  IF NOT (match_api.compatible(aid,target) OR EXISTS(SELECT 1 FROM dating.matches WHERE member_low=least(aid,target) AND member_high=greatest(aid,target))
      OR EXISTS(SELECT 1 FROM dating.blocks WHERE blocker_id=aid AND blocked_id=target)) THEN RETURN '{"ok":false}'::jsonb; END IF;
  SELECT id INTO rid FROM ops.reports WHERE reporter_id=aid AND subject_id=target AND category=reason AND state IN ('open','reviewing');
  IF rid IS NOT NULL THEN RETURN jsonb_build_object('ok',true,'id',rid); END IF;
  IF (SELECT count(*) FROM ops.reports WHERE reporter_id=aid AND created_at>clock_timestamp()-interval '1 day')>=20 THEN RETURN '{"ok":false,"rateLimited":true}'::jsonb; END IF;
  INSERT INTO ops.reports(reporter_id,subject_id,category) VALUES(aid,target,reason) RETURNING id INTO rid;
  INSERT INTO ops.audit_events(event_type,actor_id,report_id,subject_id) VALUES('report_created',aid,rid,target);
  RETURN jsonb_build_object('ok',true,'id',rid);
 ELSIF op='own_reports' THEN
  SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.created_at DESC,r.id),'[]'::jsonb) INTO result FROM
  (SELECT id,category,state,created_at FROM ops.reports WHERE reporter_id=aid ORDER BY created_at DESC,id LIMIT 50) r;
  RETURN jsonb_build_object('reports',result);
 END IF;
 SELECT role INTO staff_role FROM ops.staff WHERE account_id=aid AND revoked_at IS NULL;
 IF staff_role IS NULL OR NOT EXISTS(SELECT 1 FROM identity.accounts WHERE id=aid AND state='active') THEN RETURN '{"ok":false}'::jsonb; END IF;
 IF op='queue' THEN
  SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.priority DESC,r.created_at,r.id),'[]'::jsonb) INTO result FROM
  (SELECT id,category,state,created_at,subject_id,CASE WHEN category='underage' THEN 3 WHEN category IN ('scam','harassment') THEN 2 ELSE 1 END AS priority
   FROM ops.reports WHERE state IN ('open','reviewing') AND reporter_id IS DISTINCT FROM aid AND subject_id IS DISTINCT FROM aid
   ORDER BY priority DESC,created_at,id LIMIT 100) r;
  INSERT INTO ops.audit_events(event_type,actor_id) VALUES('queue_accessed',aid);
  RETURN jsonb_build_object('reports',result);
 ELSIF op='resolve' THEN
  reason:=p->>'resolution';
  IF reason IS NULL OR reason NOT IN ('dismissed','warning','suspended') OR (reason='suspended' AND staff_role<>'supervisor') THEN RETURN '{"ok":false}'::jsonb; END IF;
  SELECT * INTO report_row FROM ops.reports WHERE id=rid AND state IN ('open','reviewing') FOR UPDATE;
  IF NOT FOUND OR report_row.reporter_id=aid OR report_row.subject_id=aid THEN RETURN '{"ok":false}'::jsonb; END IF;
  IF reason='suspended' THEN
   IF target IS NULL OR EXISTS(SELECT 1 FROM ops.staff WHERE account_id=target AND revoked_at IS NULL) THEN RETURN '{"ok":false}'::jsonb; END IF;
   UPDATE identity.accounts SET state='suspended' WHERE id=target AND state IN ('active','pending');
   DELETE FROM identity.sessions WHERE account_id=target;
   DELETE FROM identity.challenges WHERE account_id=target;
   UPDATE dating.profiles SET discoverable=false WHERE account_id=target;
   UPDATE dating.matches SET ended_at=COALESCE(ended_at,clock_timestamp()) WHERE member_low=target OR member_high=target;
  END IF;
  UPDATE ops.reports SET state='resolved',resolution=reason,resolved_at=clock_timestamp(),reviewed_by=aid WHERE id=rid;
  INSERT INTO ops.audit_events(event_type,actor_id,report_id,subject_id) VALUES('report_'||reason,aid,rid,target);
  RETURN '{"ok":true}'::jsonb;
 END IF;
 RAISE EXCEPTION 'Unsupported moderation operation';
END
$$;
REVOKE ALL ON FUNCTION secure_api.command(text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION secure_api.command(text,jsonb) TO virgins_secure;
