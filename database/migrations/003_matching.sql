-- Restricted matching facade, preview only. No membership activation endpoint.
ALTER TABLE dating.profiles ADD COLUMN intention text CHECK (intention IN ('long_term','marriage','getting_to_know'));
ALTER TABLE dating.profiles ADD COLUMN interests text[] NOT NULL DEFAULT '{}' CHECK (cardinality(interests)<=8 AND array_position(interests,NULL) IS NULL AND interests <@ ARRAY['reading','music','fitness','travel','cooking','nature','art','volunteering','learning','family']::text[]);
CREATE SCHEMA match_api AUTHORIZATION virgins_migrator;
REVOKE ALL ON SCHEMA match_api FROM PUBLIC;
GRANT USAGE ON SCHEMA match_api TO virgins_match;
CREATE FUNCTION match_api.eligible(aid uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT EXISTS(
  SELECT 1 FROM identity.accounts a JOIN dating.profiles d ON d.account_id=a.id
  JOIN private.age_assurance aa ON aa.account_id=a.id
  JOIN private.eligibility e ON e.account_id=a.id
  WHERE a.id=aid AND a.state='active' AND a.email_verified_at IS NOT NULL
   AND aa.adult_confirmed AND aa.expires_at>statement_timestamp()
   AND e.withdrawn_at IS NULL AND d.intention IS NOT NULL
   AND EXISTS(SELECT 1 FROM private.partner_preferences pp WHERE pp.account_id=a.id)
   AND COALESCE((SELECT action='granted' FROM private.consent_events WHERE account_id=a.id AND purpose='eligibility_processing' ORDER BY occurred_at DESC,id DESC LIMIT 1),false)
   AND COALESCE((SELECT action='granted' FROM private.consent_events WHERE account_id=a.id AND purpose='profile_discovery' ORDER BY occurred_at DESC,id DESC LIMIT 1),false)
 )
$$;
CREATE FUNCTION match_api.compatible(a uuid,b uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT a<>b AND match_api.eligible(a) AND match_api.eligible(b)
 AND EXISTS(SELECT 1 FROM dating.profiles x JOIN dating.profiles y ON y.account_id=b
 WHERE x.account_id=a AND x.discoverable AND y.discoverable
 AND EXISTS(SELECT 1 FROM private.partner_preferences p WHERE p.account_id=a AND p.preferred_gender=y.gender)
 AND EXISTS(SELECT 1 FROM private.partner_preferences p WHERE p.account_id=b AND p.preferred_gender=x.gender))
 AND NOT EXISTS(SELECT 1 FROM dating.blocks WHERE (blocker_id=a AND blocked_id=b) OR (blocker_id=b AND blocked_id=a))
$$;
CREATE FUNCTION match_api.command(op text,p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE aid uuid; target uuid; lo uuid; hi uuid; answer jsonb; matched boolean; mutual boolean; enabled boolean;
BEGIN
 PERFORM pg_advisory_xact_lock(741503822);
 SELECT account_id INTO aid FROM identity.sessions WHERE token_hash=p->>'sessionHash' AND expires_at>clock_timestamp();
 IF aid IS NULL THEN RETURN 'null'::jsonb; END IF;
 IF op IN ('like','block','unblock','unmatch') THEN target:=(p->>'targetId')::uuid; END IF;
 PERFORM 1 FROM identity.accounts WHERE id=aid OR id=target ORDER BY id FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM identity.sessions s JOIN identity.accounts a ON a.id=s.account_id WHERE s.token_hash=p->>'sessionHash' AND s.account_id=aid AND s.expires_at>clock_timestamp() AND a.email_verified_at IS NOT NULL AND a.state IN ('pending','active')) THEN RETURN 'null'::jsonb; END IF;
 IF op='preferences' THEN
  UPDATE dating.profiles SET intention=p->>'intention',interests=ARRAY(SELECT DISTINCT value FROM jsonb_array_elements_text(p->'interests') ORDER BY value),updated_at=clock_timestamp() WHERE account_id=aid;
  RETURN jsonb_build_object('ok',FOUND);
 ELSIF op='visibility' THEN
  enabled:=(p->>'enabled')::boolean;
  IF enabled AND NOT match_api.eligible(aid) THEN RETURN '{"ok":false}'::jsonb; END IF;
  UPDATE dating.profiles SET discoverable=enabled WHERE account_id=aid;
  RETURN jsonb_build_object('ok',FOUND,'discoverable',enabled);
 ELSIF op='blocks' THEN
  SELECT COALESCE(jsonb_agg(blocked_id ORDER BY blocked_id),'[]'::jsonb) INTO answer FROM dating.blocks WHERE blocker_id=aid;
  RETURN jsonb_build_object('blockedIds',answer);
 ELSIF op IN ('block','unblock','unmatch') THEN
  IF target IS NULL OR target=aid THEN RETURN '{"ok":false}'::jsonb; END IF;
  lo:=least(aid,target);hi:=greatest(aid,target);
  IF op='block' THEN
   IF EXISTS(SELECT 1 FROM identity.accounts WHERE id=target) THEN
    INSERT INTO dating.blocks(blocker_id,blocked_id) VALUES(aid,target) ON CONFLICT DO NOTHING;
   END IF;
  ELSIF op='unblock' THEN
   DELETE FROM dating.blocks WHERE blocker_id=aid AND blocked_id=target;
   RETURN '{"ok":true}'::jsonb;
  END IF;
  UPDATE dating.matches SET ended_at=COALESCE(ended_at,clock_timestamp()) WHERE member_low=lo AND member_high=hi;
  IF NOT EXISTS(SELECT 1 FROM dating.matches WHERE member_low=lo AND member_high=hi) THEN
   DELETE FROM dating.likes WHERE (sender_id=aid AND recipient_id=target) OR (sender_id=target AND recipient_id=aid);
  END IF;
  RETURN '{"ok":true}'::jsonb;
 END IF;
 IF NOT match_api.eligible(aid) OR NOT EXISTS(SELECT 1 FROM dating.profiles WHERE account_id=aid AND discoverable) THEN RETURN '{"ok":false}'::jsonb; END IF;
 IF op='discover' THEN
  SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.score DESC,r.id),'[]'::jsonb) INTO answer FROM (
   SELECT y.account_id AS id,y.display_name AS "displayName",y.bio,y.city,y.gender,y.intention,y.interests,
    (40 + CASE WHEN x.intention=y.intention THEN 30 ELSE 0 END
     + CASE WHEN x.city IS NOT NULL AND y.city IS NOT NULL AND lower(x.city)=lower(y.city) THEN 10 ELSE 0 END
     + CASE WHEN cardinality(x.interests)=0 THEN 0 ELSE 20*(SELECT count(*)::int FROM unnest(x.interests) i WHERE i=ANY(y.interests))/cardinality(x.interests) END)::int AS score
   FROM dating.profiles x CROSS JOIN dating.profiles y WHERE x.account_id=aid AND match_api.compatible(aid,y.account_id)
    AND NOT EXISTS(SELECT 1 FROM dating.likes WHERE sender_id=aid AND recipient_id=y.account_id)
    AND NOT EXISTS(SELECT 1 FROM dating.matches WHERE member_low=least(aid,y.account_id) AND member_high=greatest(aid,y.account_id))
   ORDER BY score DESC,y.account_id LIMIT 10
  ) r;
  RETURN jsonb_build_object('profiles',answer);
 ELSIF op='matches' THEN
  SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r."matchedAt" DESC,r.id),'[]'::jsonb) INTO answer FROM (
    SELECT d.account_id AS id,d.display_name AS "displayName",d.intention,m.created_at AS "matchedAt"
    FROM dating.matches m JOIN dating.profiles d ON d.account_id=CASE WHEN m.member_low=aid THEN m.member_high ELSE m.member_low END
    WHERE (m.member_low=aid OR m.member_high=aid) AND m.ended_at IS NULL AND match_api.compatible(aid,d.account_id)
    ORDER BY m.created_at DESC,d.account_id LIMIT 100
  ) r;
  RETURN jsonb_build_object('matches',answer);
 ELSIF op='like' THEN
  IF target IS NULL OR NOT match_api.compatible(aid,target) THEN RETURN '{"ok":false}'::jsonb; END IF;
  lo:=least(aid,target);hi:=greatest(aid,target);
  IF EXISTS(SELECT 1 FROM dating.matches WHERE member_low=lo AND member_high=hi AND ended_at IS NOT NULL) THEN RETURN '{"ok":false}'::jsonb; END IF;
  INSERT INTO dating.likes(sender_id,recipient_id) VALUES(aid,target) ON CONFLICT DO NOTHING;
  mutual:=EXISTS(SELECT 1 FROM dating.likes WHERE sender_id=target AND recipient_id=aid);
  IF mutual THEN INSERT INTO dating.matches(member_low,member_high) VALUES(lo,hi) ON CONFLICT DO NOTHING; END IF;
  matched:=EXISTS(SELECT 1 FROM dating.matches WHERE member_low=lo AND member_high=hi AND ended_at IS NULL);
  RETURN jsonb_build_object('ok',true,'matched',matched);
 END IF;
 RAISE EXCEPTION 'Unsupported matching operation';
END
$$;
REVOKE ALL ON FUNCTION match_api.eligible(uuid),match_api.compatible(uuid,uuid),match_api.command(text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION match_api.command(text,jsonb) TO virgins_match;
