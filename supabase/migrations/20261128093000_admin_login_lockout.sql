-- Admin login lockout, backed by the database.
--
-- WHY
--
-- admin-auth previously kept failed-attempt counts in a module-level Map. On
-- Supabase Edge Functions that Map lives inside one isolate: every cold start,
-- every concurrently running instance, and every region got its own copy. So
-- "5 attempts then 15 minutes" was really "5 attempts per isolate", and an
-- attacker simply sent a burst in parallel — each request likely landing on a
-- fresh isolate with an empty counter. The lockout was decorative.
--
-- This table makes the counter shared state, incremented inside a single
-- atomic function so two requests racing each other cannot both read "4".
--
-- RLS is on with no policies: only the service role (which admin-auth uses,
-- and which bypasses RLS) touches this table. No client can read it, which
-- matters because the rows reveal which IPs are currently being probed.

CREATE TABLE IF NOT EXISTS public.admin_login_attempts (
  identifier text PRIMARY KEY,
  attempt_count integer NOT NULL DEFAULT 0,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.admin_login_attempts IS
  'Shared brute-force counter for admin-auth. Attempts are counted per identifier (client IP + username) so a distributed burst still adds up.';

ALTER TABLE public.admin_login_attempts ENABLE ROW LEVEL SECURITY;

-- Housekeeping: rows older than the lockout window carry no information.
CREATE INDEX IF NOT EXISTS idx_admin_login_attempts_updated
  ON public.admin_login_attempts (updated_at);

/**
 * Record one failed admin login and report whether the caller is now locked out.
 *
 * Returns (locked_until, attempt_count, retry_after_seconds). A NULL
 * locked_until means "not locked yet". All of it happens in one statement so
 * concurrent requests serialise on the row rather than each seeing a stale
 * count.
 *
 * `p_window_minutes` is the lockout duration; `p_max_attempts` the threshold.
 * Both are parameters rather than literals so the policy can be tuned without
 * a migration.
 */
CREATE OR REPLACE FUNCTION public.record_admin_login_failure(
  p_identifier text,
  p_max_attempts integer DEFAULT 5,
  p_window_minutes integer DEFAULT 15
)
-- OUT names are prefixed so PL/pgSQL cannot confuse them with the columns
-- of the same table (that ambiguity is a runtime error, not a warning).
RETURNS TABLE (o_locked_until timestamptz, o_attempt_count integer, o_retry_after_seconds integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_window interval := make_interval(mins => p_window_minutes);
  v_count integer;
  v_window_start timestamptz;
  v_locked timestamptz;
  v_lock timestamptz;
BEGIN
  -- Take the row lock first so two concurrent guesses cannot both read "4".
  SELECT a.attempt_count, a.window_started_at, a.locked_until
    INTO v_count, v_window_start, v_locked
    FROM public.admin_login_attempts a
   WHERE a.identifier = p_identifier
     FOR UPDATE;

  IF NOT FOUND THEN
    v_count := 0;
    v_window_start := v_now;
    v_locked := NULL;
  END IF;

  IF v_locked IS NOT NULL AND v_locked > v_now THEN
    -- Already locked out: do not extend the penalty on every further guess,
    -- or an attacker could hold the account closed indefinitely.
    v_lock := v_locked;
  ELSE
    -- A lock that has run out, or a window that has gone stale, starts fresh.
    IF v_locked IS NOT NULL OR v_window_start < v_now - v_window THEN
      v_count := 0;
      v_window_start := v_now;
    END IF;

    v_count := v_count + 1;
    v_lock := CASE WHEN v_count >= p_max_attempts THEN v_now + v_window ELSE NULL END;
  END IF;

  INSERT INTO public.admin_login_attempts AS a
    (identifier, attempt_count, window_started_at, locked_until, updated_at)
  VALUES (p_identifier, v_count, v_window_start, v_lock, v_now)
  ON CONFLICT (identifier) DO UPDATE
     SET attempt_count = EXCLUDED.attempt_count,
         window_started_at = EXCLUDED.window_started_at,
         locked_until = EXCLUDED.locked_until,
         updated_at = EXCLUDED.updated_at;

  RETURN QUERY SELECT
    v_lock,
    v_count,
    CASE
      WHEN v_lock IS NULL THEN NULL
      ELSE GREATEST(0, CEIL(EXTRACT(EPOCH FROM (v_lock - v_now)))::integer)
    END;
END;
$$;

/**
 * Is this identifier currently locked out? Cheap read, no side effects, so the
 * handler can refuse before doing any password comparison.
 */
CREATE OR REPLACE FUNCTION public.admin_login_locked(
  p_identifier text
)
RETURNS TABLE (o_locked_until timestamptz, o_retry_after_seconds integer)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    a.locked_until AS o_locked_until,
    CASE
      WHEN a.locked_until IS NULL THEN NULL
      ELSE GREATEST(0, CEIL(EXTRACT(EPOCH FROM (a.locked_until - now())))::integer)
    END AS o_retry_after_seconds
  FROM public.admin_login_attempts a
  WHERE a.identifier = p_identifier
    AND a.locked_until IS NOT NULL
    AND a.locked_until > now();
$$;

/** Clear the counter after a successful login. */
CREATE OR REPLACE FUNCTION public.clear_admin_login_failures(
  p_identifier text
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.admin_login_attempts WHERE identifier = p_identifier;
$$;

-- Functions are SECURITY DEFINER, so they must not be callable through the
-- public API schema by anon/authenticated roles. Only service_role (edge
-- functions) may execute them.
REVOKE ALL ON FUNCTION public.record_admin_login_failure(text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_login_locked(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.clear_admin_login_failures(text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.record_admin_login_failure(text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_login_locked(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.clear_admin_login_failures(text) TO service_role;
