-- Text-only messaging preview. No additional member data is exposed to clients.
ALTER TABLE dating.messages ADD COLUMN client_id uuid;
ALTER TABLE dating.messages ADD COLUMN read_at timestamptz CHECK (read_at >= sent_at);
CREATE UNIQUE INDEX messages_sender_client_idx ON dating.messages(sender_id,client_id) WHERE client_id IS NOT NULL;
CREATE INDEX messages_sender_time_idx ON dating.messages(sender_id,sent_at DESC);
CREATE INDEX messages_unread_idx ON dating.messages(member_low,member_high,sender_id) WHERE read_at IS NULL;
CREATE SCHEMA connect_api AUTHORIZATION virgins_migrator;
REVOKE ALL ON SCHEMA connect_api FROM PUBLIC;
GRANT USAGE ON SCHEMA connect_api TO virgins_connect;

CREATE FUNCTION connect_api.can_chat(a uuid,b uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT match_api.compatible(a,b) AND EXISTS(
 SELECT 1 FROM dating.matches WHERE member_low=least(a,b) AND member_high=greatest(a,b) AND ended_at IS NULL)
$$;
CREATE FUNCTION connect_api.command(op text,p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE aid uuid; peer uuid; lo uuid; hi uuid; cursor_id uuid; cursor_time timestamptz;
 mid uuid; request_id uuid; message_body text; old_message dating.messages%ROWTYPE;
 answer jsonb; unread bigint; affected integer;
BEGIN
 -- Same lock as matching: sends and block/unmatch mutations are serialized.
 PERFORM pg_advisory_xact_lock(741503822);
 SELECT account_id INTO aid FROM identity.sessions WHERE token_hash=p->>'sessionHash' AND expires_at>clock_timestamp();
 IF aid IS NULL THEN RETURN 'null'::jsonb; END IF;
 IF op IN ('send','history','read') THEN peer:=(p->>'targetId')::uuid; END IF;
 PERFORM 1 FROM identity.accounts WHERE id=aid OR id=peer ORDER BY id FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM identity.sessions s JOIN identity.accounts a ON a.id=s.account_id
 WHERE s.token_hash=p->>'sessionHash' AND s.account_id=aid AND s.expires_at>clock_timestamp()
 AND a.state='active' AND a.email_verified_at IS NOT NULL) THEN RETURN 'null'::jsonb; END IF;
 IF NOT match_api.eligible(aid) OR NOT EXISTS(SELECT 1 FROM dating.profiles WHERE account_id=aid AND discoverable) THEN RETURN '{"ok":false}'::jsonb; END IF;
 IF op='inbox' THEN
  SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r."lastActivity" DESC,r.id),'[]'::jsonb) INTO answer FROM (
   SELECT d.account_id AS id,d.display_name AS "displayName",
     COALESCE((SELECT max(sent_at) FROM dating.messages WHERE member_low=m.member_low AND member_high=m.member_high),m.created_at) AS "lastActivity",
     (SELECT count(*) FROM dating.messages WHERE member_low=m.member_low AND member_high=m.member_high AND sender_id<>aid AND read_at IS NULL) AS "unreadCount"
   FROM dating.matches m JOIN dating.profiles d ON d.account_id=CASE WHEN m.member_low=aid THEN m.member_high ELSE m.member_low END
   WHERE (m.member_low=aid OR m.member_high=aid) AND m.ended_at IS NULL AND connect_api.can_chat(aid,d.account_id)
   ORDER BY "lastActivity" DESC,d.account_id LIMIT 100
  ) r;
  RETURN jsonb_build_object('conversations',answer);
 ELSIF op='notifications' THEN
  SELECT count(*) INTO unread FROM dating.messages msg
  WHERE (msg.member_low=aid OR msg.member_high=aid) AND msg.sender_id<>aid AND msg.read_at IS NULL
  AND connect_api.can_chat(aid,CASE WHEN msg.member_low=aid THEN msg.member_high ELSE msg.member_low END);
  RETURN jsonb_build_object('unreadCount',unread);
 END IF;
 IF peer IS NULL OR peer=aid OR NOT connect_api.can_chat(aid,peer) THEN RETURN '{"ok":false}'::jsonb; END IF;
 lo:=least(aid,peer);hi:=greatest(aid,peer);
 IF op='send' THEN
  request_id:=(p->>'clientId')::uuid;message_body:=p->>'body';
  IF request_id IS NULL OR message_body IS NULL OR length(btrim(message_body))=0 OR length(message_body)>4000 OR octet_length(message_body)>6000 THEN RETURN '{"ok":false}'::jsonb; END IF;
  SELECT * INTO old_message FROM dating.messages WHERE sender_id=aid AND client_id=request_id;
  IF FOUND THEN
   IF old_message.member_low<>lo OR old_message.member_high<>hi OR old_message.body<>message_body THEN RETURN '{"ok":false}'::jsonb; END IF;
   RETURN jsonb_build_object('ok',true,'id',old_message.id,'sentAt',old_message.sent_at);
  END IF;
  IF (SELECT count(*) FROM dating.messages WHERE sender_id=aid AND sent_at>clock_timestamp()-interval '1 minute')>=20 THEN RETURN '{"ok":false,"rateLimited":true}'::jsonb; END IF;
  INSERT INTO dating.messages(member_low,member_high,sender_id,body,client_id)
   VALUES(lo,hi,aid,message_body,request_id) RETURNING * INTO old_message;
  RETURN jsonb_build_object('ok',true,'id',old_message.id,'sentAt',old_message.sent_at);
 ELSIF op='history' THEN
  cursor_id:=(p->>'beforeId')::uuid;
  IF cursor_id IS NOT NULL THEN
   SELECT sent_at INTO cursor_time FROM dating.messages WHERE id=cursor_id AND member_low=lo AND member_high=hi;
   IF NOT FOUND THEN RETURN '{"ok":false}'::jsonb; END IF;
  END IF;
  SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r."sentAt" DESC,r.id DESC),'[]'::jsonb) INTO answer FROM (
   SELECT id,body,sender_id=aid AS "isMine",sent_at AS "sentAt",read_at AS "readAt"
   FROM dating.messages WHERE member_low=lo AND member_high=hi
   AND (cursor_id IS NULL OR (sent_at,id)<(cursor_time,cursor_id))
   ORDER BY sent_at DESC,id DESC LIMIT 10
  ) r;
  RETURN jsonb_build_object('messages',answer,'nextBeforeId',CASE WHEN jsonb_array_length(answer)=10 THEN answer->9->>'id' ELSE NULL END);
 ELSIF op='read' THEN
  mid:=(p->>'messageId')::uuid;
  -- Only the recipient may mark this exact message read; retry is idempotent.
  UPDATE dating.messages SET read_at=COALESCE(read_at,clock_timestamp())
   WHERE id=mid AND member_low=lo AND member_high=hi AND sender_id=peer;
  GET DIAGNOSTICS affected=ROW_COUNT;
  RETURN jsonb_build_object('ok',affected=1);
 END IF;
 RAISE EXCEPTION 'Unsupported messaging operation';
END
$$;
REVOKE ALL ON FUNCTION connect_api.can_chat(uuid,uuid),connect_api.command(text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION connect_api.command(text,jsonb) TO virgins_connect;
