-- Live notifications: every change is announced on the "live" channel. Each API instance LISTENs to it
-- and passes the news to the WebSockets it holds (internal/httpapi/live.go). Triggers cover every way a
-- row changes, cascades from a deleted post included; NOTIFY is sent on commit, and equal payloads
-- within one transaction are sent once.

CREATE FUNCTION announce_notification() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM pg_notify('live', json_build_object('user', NEW.user_id, 'notification', NEW.id)::text);
    ELSE
        PERFORM pg_notify('live', json_build_object('user', OLD.user_id)::text);
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER notifications_live AFTER INSERT OR DELETE ON notifications
    FOR EACH ROW EXECUTE FUNCTION announce_notification();
CREATE TRIGGER notifications_live_read AFTER UPDATE OF read_at ON notifications
    FOR EACH ROW WHEN (OLD.read_at IS DISTINCT FROM NEW.read_at) EXECUTE FUNCTION announce_notification();

-- Signing out, here or from another device, closes the session's sockets.
CREATE FUNCTION announce_session_end() RETURNS trigger AS $$
BEGIN
    PERFORM pg_notify('live', json_build_object('user', NEW.user_id, 'session', NEW.id)::text);
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER sessions_live AFTER UPDATE OF revoked_at ON sessions
    FOR EACH ROW WHEN (OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL) EXECUTE FUNCTION announce_session_end();
