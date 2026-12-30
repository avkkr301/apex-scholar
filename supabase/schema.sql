-- ============================================================================
-- APEX SCHOLAR ARENA — COMPLETE SUPABASE (POSTGRESQL) SCHEMA
-- ============================================================================
-- Includes:
--   1. Extensions & ENUM types
--   2. All tables (settings, profiles, exams, questions, registrations,
--      exam_attempts, attempt_violations, exam_results)
--   3. Sequences & Triggers (auto EXM-YYYY-0001 Reg No, updated_at, auth sync)
--   4. Secure RPC Functions:
--      - is_admin()
--      - get_exam_questions_safe(exam_id)     -> ZERO answer leakage
--      - lookup_registration_status(reg, cnt) -> missed/rejected re-upload
--      - generate_exam_results(exam_id)       -> auto-grade + Rank + breakdown
--      - publish_exam_results(exam_id, bool)  -> permanent student publishing
--   5. Row Level Security (RLS) policies on EVERY table
--   6. Private Supabase Storage bucket (payment-screenshots) + policies
--   7. Initial Seed Data (settings, 3 exams, 19 MCQs with answer keys)
--
-- HOW TO RUN:
--   Supabase Dashboard -> SQL Editor -> New Query -> Paste & Run.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. ENUM TYPES
-- ============================================================================
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('admin', 'student');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.registration_status AS ENUM (
    'AWAITING_SCREENSHOT',
    'PENDING_APPROVAL',
    'APPROVED',
    'REJECTED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.exam_status AS ENUM (
    'UPCOMING',
    'LIVE',
    'COMPLETED',
    'ARCHIVED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.option_key AS ENUM ('A', 'B', 'C', 'D');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.attempt_status AS ENUM (
    'IN_PROGRESS',
    'SUBMITTED',
    'AUTO_SUBMITTED_TIME',
    'AUTO_SUBMITTED_CHEAT'
  );
  
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.violation_type AS ENUM (
    'TAB_SWITCH',
    'WINDOW_BLUR',
    'FULLSCREEN_EXIT',
    'SHORTCUT_BLOCKED',
    'CONTEXT_MENU',
    'COPY_PASTE',
    'SPLIT_SCREEN',
    'DEVTOOLS_DETECTED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- 2. TABLES
-- ============================================================================

-- 2.1 Site & Admin UPI QR Settings (Singleton Row: id = 1)
CREATE TABLE IF NOT EXISTS public.site_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  site_name TEXT NOT NULL DEFAULT 'Apex Scholar Arena',
  tagline TEXT NOT NULL DEFAULT 'India''s Proctored Competitive Scholarship Exams',
  announcement TEXT NOT NULL DEFAULT 'Registrations OPEN — Topper of every exam wins ₹10,000 Cash Prize + Official Rank Certificate!',
  hero_title TEXT NOT NULL DEFAULT 'Compete Fairly. Prove Your Rank. Win ₹10,000.',
  hero_subtitle TEXT NOT NULL DEFAULT 'A strictly proctored competitive exam platform for college students. Pay via any UPI app (Google Pay, PhonePe, Paytm), get verified fast, take the timed fullscreen exam, and unlock permanent rank analytics & answer keys.',
  topper_prize_amount NUMERIC(12, 2) NOT NULL DEFAULT 10000 CHECK (topper_prize_amount >= 0),
  prize_description TEXT NOT NULL DEFAULT 'Rank #1 topper in every scheduled competitive exam wins a direct ₹10,000 scholarship cash prize plus a verified National Merit Certificate.',
  upi_id TEXT NOT NULL DEFAULT 'examarena@okaxis',
  upi_payee_name TEXT NOT NULL DEFAULT 'Apex Scholar Exams',
  upi_note_prefix TEXT NOT NULL DEFAULT 'APEXEXAM',
  upi_amount_mode TEXT NOT NULL DEFAULT 'EXAM_AUTO' CHECK (upi_amount_mode IN ('EXAM_AUTO', 'CUSTOM')),
  upi_custom_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (upi_custom_amount >= 0),
  contact_email TEXT NOT NULL DEFAULT 'support@apexscholar.in',
  contact_phone TEXT NOT NULL DEFAULT '+91 98765 43210',
  default_max_tab_switches INTEGER NOT NULL DEFAULT 3 CHECK (default_max_tab_switches BETWEEN 1 AND 10),
  rules TEXT[] NOT NULL DEFAULT ARRAY[
    'No AI tools (ChatGPT, Gemini, Copilot, etc.), search engines, or external notes allowed.',
    'Exam runs strictly in Fullscreen Mode — exiting fullscreen or switching tabs logs a violation strike.',
    'Copy, paste, right-click, print, screen-split, and DevTools shortcuts are actively blocked.',
    'Exceeding the maximum allowed strikes automatically terminates and submits your exam.',
    'Every question is auto-saved; server-enforced timers submit automatically at 00:00.'
  ],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.2 User Profiles (linked 1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.user_role NOT NULL DEFAULT 'student',
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  mobile TEXT NOT NULL,
  dob DATE,
  gender TEXT,
  college TEXT,
  course TEXT,
  branch TEXT,
  year_semester TEXT,
  roll_no TEXT,
  city TEXT,
  state TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.3 Competitive Exams
CREATE TABLE IF NOT EXISTS public.exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  exam_date TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0 AND duration_minutes <= 300),
  fee NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (fee >= 0),
  prize_amount NUMERIC(12, 2) NOT NULL DEFAULT 10000 CHECK (prize_amount >= 0),
  prize_details TEXT NOT NULL DEFAULT '₹10,000 Cash Prize + Merit Certificate for Rank #1 Topper',
  prize_tiers JSONB,
  negative_marks NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (negative_marks >= 0),
  passing_percentage NUMERIC(5, 2) NOT NULL DEFAULT 40 CHECK (passing_percentage BETWEEN 0 AND 100),
  max_tab_switches INTEGER NOT NULL DEFAULT 3 CHECK (max_tab_switches BETWEEN 1 AND 10),
  planned_questions INTEGER CHECK (planned_questions IS NULL OR planned_questions >= 0),
  planned_marks NUMERIC(8, 2) CHECK (planned_marks IS NULL OR planned_marks >= 0),
  broadcast_message TEXT,
  shuffle_questions BOOLEAN NOT NULL DEFAULT FALSE,
  instructions TEXT[] NOT NULL DEFAULT '{}',
  status public.exam_status NOT NULL DEFAULT 'UPCOMING',
  featured BOOLEAN NOT NULL DEFAULT TRUE,
  visible_on_landing BOOLEAN NOT NULL DEFAULT TRUE,
  results_published BOOLEAN NOT NULL DEFAULT FALSE,
  results_generated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.4 Question Bank (STRICTLY ADMIN-ONLY via RLS; never readable directly by students)
CREATE TABLE IF NOT EXISTS public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  question_order INTEGER NOT NULL DEFAULT 1,
  text TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  option_d TEXT NOT NULL,
  correct_option public.option_key NOT NULL,
  marks NUMERIC(6, 2) NOT NULL DEFAULT 4 CHECK (marks > 0),
  explanation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, question_order)
);

-- 2.5 Exam Registrations & UPI Payment Proof
CREATE SEQUENCE IF NOT EXISTS public.registration_no_seq START 1 INCREMENT 1;

CREATE TABLE IF NOT EXISTS public.registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reg_no TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  fee_amount NUMERIC(10, 2) NOT NULL CHECK (fee_amount >= 0),
  status public.registration_status NOT NULL DEFAULT 'AWAITING_SCREENSHOT',
  payment_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  utr_number TEXT,
  screenshot_path TEXT,           -- path inside 'payment-screenshots' bucket
  screenshot_original_name TEXT,
  screenshot_uploaded_at TIMESTAMPTZ,
  rejection_reason TEXT,
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, exam_id)
);

-- 2.6 Exam Attempts (server-synced timer & auto-saved answers)
CREATE TABLE IF NOT EXISTS public.exam_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  registration_id UUID NOT NULL REFERENCES public.registrations(id) ON DELETE CASCADE,
  reg_no TEXT NOT NULL,
  question_order JSONB NOT NULL DEFAULT '[]'::jsonb,       -- array of question UUIDs
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,              -- { "<question_id>": "A"|"B"|"C"|"D"|null }
  marked_for_review JSONB NOT NULL DEFAULT '[]'::jsonb,    -- array of question UUIDs
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  submitted_at TIMESTAMPTZ,
  status public.attempt_status NOT NULL DEFAULT 'IN_PROGRESS',
  tab_switch_count INTEGER NOT NULL DEFAULT 0 CHECK (tab_switch_count >= 0),
  UNIQUE (exam_id, user_id)
);

-- 2.7 Anti-Cheat Violation Audit Log
CREATE TABLE IF NOT EXISTS public.attempt_violations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES public.exam_attempts(id) ON DELETE CASCADE,
  type public.violation_type NOT NULL,
  detail TEXT NOT NULL,
  counts_as_strike BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.8 Permanent Exam Results (stays forever with every participating student)
CREATE TABLE IF NOT EXISTS public.exam_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  attempt_id UUID NOT NULL UNIQUE REFERENCES public.exam_attempts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  registration_id UUID NOT NULL REFERENCES public.registrations(id) ON DELETE CASCADE,
  reg_no TEXT NOT NULL,
  student_name TEXT NOT NULL,
  college TEXT NOT NULL DEFAULT '—',
  course TEXT NOT NULL DEFAULT '—',
  email TEXT NOT NULL,
  mobile TEXT NOT NULL,
  total_questions INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  wrong_count INTEGER NOT NULL,
  unanswered_count INTEGER NOT NULL,
  score NUMERIC(8, 2) NOT NULL,
  total_marks NUMERIC(8, 2) NOT NULL,
  percentage NUMERIC(6, 2) NOT NULL,
  accuracy NUMERIC(6, 2) NOT NULL,
  passed BOOLEAN NOT NULL,
  rank INTEGER NOT NULL,
  total_participants INTEGER NOT NULL,
  time_taken_seconds INTEGER NOT NULL,
  attempt_status public.attempt_status NOT NULL,
  tab_switch_count INTEGER NOT NULL DEFAULT 0,
  violation_count INTEGER NOT NULL DEFAULT 0,
  breakdown JSONB NOT NULL DEFAULT '[]'::jsonb, -- full question-by-question Student Ans vs Right Ans
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, user_id)
);

-- Indexes for fast dashboards & filtering
CREATE INDEX IF NOT EXISTS idx_questions_exam_id ON public.questions(exam_id);
CREATE INDEX IF NOT EXISTS idx_registrations_user_id ON public.registrations(user_id);
CREATE INDEX IF NOT EXISTS idx_registrations_exam_id ON public.registrations(exam_id);
CREATE INDEX IF NOT EXISTS idx_registrations_status ON public.registrations(status);
CREATE INDEX IF NOT EXISTS idx_registrations_reg_no ON public.registrations(reg_no);
CREATE INDEX IF NOT EXISTS idx_attempts_exam_user ON public.exam_attempts(exam_id, user_id);
CREATE INDEX IF NOT EXISTS idx_violations_attempt_id ON public.attempt_violations(attempt_id);
CREATE INDEX IF NOT EXISTS idx_results_exam_rank ON public.exam_results(exam_id, rank);
CREATE INDEX IF NOT EXISTS idx_results_user_id ON public.exam_results(user_id);

-- ============================================================================
-- 3. HELPER FUNCTIONS & TRIGGERS
-- ============================================================================

-- Check if current authenticated user is an admin (SECURITY DEFINER avoids RLS recursion)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_site_settings_updated_at ON public.site_settings;
CREATE TRIGGER trg_site_settings_updated_at
  BEFORE UPDATE ON public.site_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_exams_updated_at ON public.exams;
CREATE TRIGGER trg_exams_updated_at
  BEFORE UPDATE ON public.exams
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_registrations_updated_at ON public.registrations;
CREATE TRIGGER trg_registrations_updated_at
  BEFORE UPDATE ON public.registrations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-generate sequential Registration No.: EXM-2026-0001
CREATE OR REPLACE FUNCTION public.assign_registration_no()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_seq BIGINT;
BEGIN
  IF NEW.reg_no IS NULL OR btrim(NEW.reg_no) = '' THEN
    v_seq := nextval('public.registration_no_seq');
    NEW.reg_no := 'EXM-' || TO_CHAR(NOW(), 'YYYY') || '-' || LPAD(v_seq::TEXT, 4, '0');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assign_reg_no ON public.registrations;
CREATE TRIGGER trg_assign_reg_no
  BEFORE INSERT ON public.registrations
  FOR EACH ROW EXECUTE FUNCTION public.assign_registration_no();

-- Automatically create public.profiles row when a user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (
    id, role, name, email, mobile, dob, gender,
    college, course, branch, year_semester, roll_no, city, state
  )
  VALUES (
    NEW.id,
    'student',
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    LOWER(NEW.email),
    COALESCE(NEW.raw_user_meta_data->>'mobile', ''),
    NULLIF(NEW.raw_user_meta_data->>'dob', '')::DATE,
    NEW.raw_user_meta_data->>'gender',
    NEW.raw_user_meta_data->>'college',
    NEW.raw_user_meta_data->>'course',
    NEW.raw_user_meta_data->>'branch',
    NEW.raw_user_meta_data->>'year_semester',
    NEW.raw_user_meta_data->>'roll_no',
    NEW.raw_user_meta_data->>'city',
    NEW.raw_user_meta_data->>'state'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ============================================================================
-- 4. SECURE RPC FUNCTIONS (API / EDGE LOGIC)
-- ============================================================================

-- 4.1 Safe Exam Start/Resume — NEVER exposes correct_option or explanation!
CREATE OR REPLACE FUNCTION public.get_exam_questions_safe(p_exam_id UUID)
RETURNS TABLE (
  id UUID,
  exam_id UUID,
  question_order INTEGER,
  text TEXT,
  option_a TEXT,
  option_b TEXT,
  option_c TEXT,
  option_d TEXT,
  marks NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_reg_status public.registration_status;
  v_exam_status public.exam_status;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT status INTO v_exam_status FROM public.exams WHERE exams.id = p_exam_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam not found';
  END IF;

  SELECT r.status INTO v_reg_status
  FROM public.registrations r
  WHERE r.user_id = v_uid AND r.exam_id = p_exam_id;

  IF v_reg_status IS DISTINCT FROM 'APPROVED' AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only admin-approved students can access this exam';
  END IF;

  IF v_exam_status IS DISTINCT FROM 'LIVE' AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'This exam is not currently LIVE';
  END IF;

  RETURN QUERY
    SELECT q.id, q.exam_id, q.question_order, q.text,
           q.option_a, q.option_b, q.option_c, q.option_d, q.marks
    FROM public.questions q
    WHERE q.exam_id = p_exam_id
    ORDER BY q.question_order ASC;
END;
$$;

-- 4.2 Public Registration Lookup (for students who missed upload or got rejected)
CREATE OR REPLACE FUNCTION public.lookup_registration_status(
  p_reg_no TEXT,
  p_contact TEXT
)
RETURNS TABLE (
  registration_id UUID,
  reg_no TEXT,
  status public.registration_status,
  fee_amount NUMERIC,
  utr_number TEXT,
  rejection_reason TEXT,
  screenshot_path TEXT,
  exam_id UUID,
  exam_title TEXT,
  exam_code TEXT,
  exam_date TIMESTAMPTZ,
  duration_minutes INTEGER,
  prize_amount NUMERIC,
  student_name TEXT,
  college TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    r.id, r.reg_no, r.status, r.fee_amount, r.utr_number,
    r.rejection_reason, r.screenshot_path,
    e.id, e.title, e.code, e.exam_date, e.duration_minutes, e.prize_amount,
    p.name, p.college
  FROM public.registrations r
  JOIN public.profiles p ON p.id = r.user_id
  JOIN public.exams e ON e.id = r.exam_id
  WHERE UPPER(r.reg_no) = UPPER(btrim(p_reg_no))
    AND (LOWER(p.email) = LOWER(btrim(p_contact)) OR p.mobile = btrim(p_contact))
  LIMIT 1;
$$;

-- 4.3 Log Anti-Cheat Violation & Auto-Submit when strike limit is reached
CREATE OR REPLACE FUNCTION public.log_exam_violation(
  p_attempt_id UUID,
  p_type public.violation_type,
  p_detail TEXT,
  p_counts_as_strike BOOLEAN DEFAULT TRUE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempt public.exam_attempts%ROWTYPE;
  v_max_strikes INTEGER;
  v_auto_submitted BOOLEAN := FALSE;
BEGIN
  SELECT * INTO v_attempt
  FROM public.exam_attempts
  WHERE id = p_attempt_id AND user_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found';
  END IF;

  IF v_attempt.status <> 'IN_PROGRESS' THEN
    RETURN jsonb_build_object(
      'auto_submitted', TRUE,
      'status', v_attempt.status,
      'tab_switch_count', v_attempt.tab_switch_count
    );
  END IF;

  SELECT max_tab_switches INTO v_max_strikes
  FROM public.exams WHERE id = v_attempt.exam_id;

  INSERT INTO public.attempt_violations (attempt_id, type, detail, counts_as_strike)
  VALUES (p_attempt_id, p_type, LEFT(p_detail, 200), p_counts_as_strike);

  IF p_counts_as_strike THEN
    v_attempt.tab_switch_count := v_attempt.tab_switch_count + 1;
    IF v_attempt.tab_switch_count >= v_max_strikes THEN
      v_attempt.status := 'AUTO_SUBMITTED_CHEAT';
      v_attempt.submitted_at := NOW();
      v_auto_submitted := TRUE;
    END IF;
    UPDATE public.exam_attempts
    SET tab_switch_count = v_attempt.tab_switch_count,
        status = v_attempt.status,
        submitted_at = v_attempt.submitted_at
    WHERE id = p_attempt_id;
  END IF;

  RETURN jsonb_build_object(
    'auto_submitted', v_auto_submitted,
    'status', v_attempt.status,
    'tab_switch_count', v_attempt.tab_switch_count,
    'max_tab_switches', v_max_strikes
  );
END;
$$;

-- 4.4 Admin-Only: Auto-Grade All Attempts & Generate Ranked Results + Answer Keys
CREATE OR REPLACE FUNCTION public.generate_exam_results(p_exam_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_exam public.exams%ROWTYPE;
  v_total_marks NUMERIC(8, 2);
  v_total_questions INTEGER;
  v_participant_count INTEGER;
  v_attempt RECORD;
  v_q RECORD;
  v_selected TEXT;
  v_correct INTEGER;
  v_wrong INTEGER;
  v_unanswered INTEGER;
  v_score NUMERIC(8, 2);
  v_marks_awarded NUMERIC(8, 2);
  v_pct NUMERIC(6, 2);
  v_acc NUMERIC(6, 2);
  v_time_secs INTEGER;
  v_vio_count INTEGER;
  v_breakdown JSONB;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin access required';
  END IF;

  SELECT * INTO v_exam FROM public.exams WHERE id = p_exam_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Exam not found';
  END IF;

  -- Auto-finalize expired IN_PROGRESS attempts
  UPDATE public.exam_attempts
  SET status = 'AUTO_SUBMITTED_TIME',
      submitted_at = expires_at
  WHERE exam_id = p_exam_id
    AND status = 'IN_PROGRESS'
    AND expires_at <= v_now;

  SELECT COALESCE(SUM(marks), 0), COUNT(*)
  INTO v_total_marks, v_total_questions
  FROM public.questions
  WHERE exam_id = p_exam_id;

  SELECT COUNT(*) INTO v_participant_count
  FROM public.exam_attempts
  WHERE exam_id = p_exam_id AND status <> 'IN_PROGRESS';

  -- Rebuild results cleanly for this exam (preserving all other exams' results)
  DELETE FROM public.exam_results WHERE exam_id = p_exam_id;

  FOR v_attempt IN
    SELECT a.*, p.name AS student_name, p.college, p.course, p.branch, p.email, p.mobile
    FROM public.exam_attempts a
    JOIN public.profiles p ON p.id = a.user_id
    WHERE a.exam_id = p_exam_id AND a.status <> 'IN_PROGRESS'
  LOOP
    v_correct := 0;
    v_wrong := 0;
    v_unanswered := 0;
    v_score := 0;
    v_breakdown := '[]'::jsonb;

    FOR v_q IN
      SELECT * FROM public.questions
      WHERE exam_id = p_exam_id
      ORDER BY question_order ASC
    LOOP
      v_selected := v_attempt.answers ->> (v_q.id::TEXT);

      IF v_selected IS NULL OR btrim(v_selected) = '' THEN
        v_unanswered := v_unanswered + 1;
        v_marks_awarded := 0;
      ELSIF v_selected = v_q.correct_option::TEXT THEN
        v_correct := v_correct + 1;
        v_marks_awarded := v_q.marks;
        v_score := v_score + v_q.marks;
      ELSE
        v_wrong := v_wrong + 1;
        v_marks_awarded := -v_exam.negative_marks;
        v_score := v_score - v_exam.negative_marks;
      END IF;

      v_breakdown := v_breakdown || jsonb_build_object(
        'questionId', v_q.id,
        'order', v_q.question_order,
        'text', v_q.text,
        'options', jsonb_build_object(
          'A', v_q.option_a,
          'B', v_q.option_b,
          'C', v_q.option_c,
          'D', v_q.option_d
        ),
        'selectedOption', NULLIF(v_selected, ''),
        'correctOption', v_q.correct_option,
        'isCorrect', (v_selected = v_q.correct_option::TEXT),
        'isUnanswered', (v_selected IS NULL OR btrim(v_selected) = ''),
        'marksAwarded', v_marks_awarded,
        'maxMarks', v_q.marks,
        'explanation', v_q.explanation
      );
    END LOOP;

    v_pct := CASE
      WHEN v_total_marks > 0 THEN ROUND((GREATEST(0, v_score) / v_total_marks) * 100, 2)
      ELSE 0
    END;

    v_acc := CASE
      WHEN (v_correct + v_wrong) > 0 THEN ROUND((v_correct::NUMERIC / (v_correct + v_wrong)) * 100, 2)
      ELSE 0
    END;

    v_time_secs := GREATEST(
      1,
      FLOOR(EXTRACT(EPOCH FROM (COALESCE(v_attempt.submitted_at, v_now) - v_attempt.started_at)))::INTEGER
    );

    SELECT COUNT(*) INTO v_vio_count
    FROM public.attempt_violations WHERE attempt_id = v_attempt.id;

    INSERT INTO public.exam_results (
      exam_id, attempt_id, user_id, registration_id, reg_no,
      student_name, college, course, email, mobile,
      total_questions, correct_count, wrong_count, unanswered_count,
      score, total_marks, percentage, accuracy, passed,
      rank, total_participants, time_taken_seconds,
      attempt_status, tab_switch_count, violation_count,
      breakdown, generated_at
    ) VALUES (
      p_exam_id, v_attempt.id, v_attempt.user_id, v_attempt.registration_id, v_attempt.reg_no,
      v_attempt.student_name, COALESCE(v_attempt.college, '—'),
      COALESCE(CONCAT_WS(' • ', v_attempt.course, v_attempt.branch), '—'),
      v_attempt.email, v_attempt.mobile,
      v_total_questions, v_correct, v_wrong, v_unanswered,
      ROUND(v_score, 2), v_total_marks, v_pct, v_acc, (v_pct >= v_exam.passing_percentage),
      0, v_participant_count, v_time_secs,
      v_attempt.status, v_attempt.tab_switch_count, v_vio_count,
      v_breakdown, v_now
    );
  END LOOP;

  -- Compute deterministic ranks: score DESC, faster completion time ASC, fewer violations ASC
  WITH ranked AS (
    SELECT id,
           ROW_NUMBER() OVER (
             ORDER BY score DESC, time_taken_seconds ASC, violation_count ASC
           ) AS new_rank
    FROM public.exam_results
    WHERE exam_id = p_exam_id
  )
  UPDATE public.exam_results er
  SET rank = ranked.new_rank
  FROM ranked
  WHERE er.id = ranked.id;

  UPDATE public.exams
  SET results_generated_at = v_now,
      updated_at = v_now
  WHERE id = p_exam_id;

  RETURN v_participant_count;
END;
$$;

-- 4.5 Admin-Only: Publish / Unpublish Results
CREATE OR REPLACE FUNCTION public.publish_exam_results(
  p_exam_id UUID,
  p_published BOOLEAN
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin access required';
  END IF;

  IF p_published THEN
    IF NOT EXISTS (SELECT 1 FROM public.exam_results WHERE exam_id = p_exam_id) THEN
      PERFORM public.generate_exam_results(p_exam_id);
    END IF;
    UPDATE public.exams
    SET results_published = TRUE,
        status = CASE WHEN status = 'LIVE' THEN 'COMPLETED' ELSE status END,
        updated_at = NOW()
    WHERE id = p_exam_id;
  ELSE
    UPDATE public.exams
    SET results_published = FALSE,
        updated_at = NOW()
    WHERE id = p_exam_id;
  END IF;

  RETURN p_published;
END;
$$;

-- Explicit RPC permissions
REVOKE ALL ON FUNCTION public.generate_exam_results(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.publish_exam_results(UUID, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.generate_exam_results(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.publish_exam_results(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_exam_questions_safe(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.log_exam_violation(UUID, public.violation_type, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.lookup_registration_status(TEXT, TEXT) TO anon, authenticated;

-- Schema / table / sequence privileges (RLS enforces row-level access for anon/authenticated)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT SELECT ON public.site_settings, public.exams TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profiles, public.registrations, public.exam_attempts, public.attempt_violations TO authenticated;
GRANT SELECT ON public.exam_results TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.registration_no_seq TO authenticated, service_role;

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempt_violations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_results ENABLE ROW LEVEL SECURITY;

-- site_settings
DROP POLICY IF EXISTS "Public read site settings" ON public.site_settings;
CREATE POLICY "Public read site settings"
  ON public.site_settings FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Admin manage site settings" ON public.site_settings;
CREATE POLICY "Admin manage site settings"
  ON public.site_settings FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- profiles
DROP POLICY IF EXISTS "Users read own profile or admin reads all" ON public.profiles;
CREATE POLICY "Users read own profile or admin reads all"
  ON public.profiles FOR SELECT USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Users update own profile (no role escalation)" ON public.profiles;
CREATE POLICY "Users update own profile (no role escalation)"
  ON public.profiles FOR UPDATE
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (
    public.is_admin()
    OR (id = auth.uid() AND role = 'student')
  );

DROP POLICY IF EXISTS "Admin insert/delete profiles" ON public.profiles;
CREATE POLICY "Admin insert/delete profiles"
  ON public.profiles FOR INSERT WITH CHECK (id = auth.uid() OR public.is_admin());

-- exams
DROP POLICY IF EXISTS "Public read visible exams or admin reads all" ON public.exams;
CREATE POLICY "Public read visible exams or admin reads all"
  ON public.exams FOR SELECT
  USING ((visible_on_landing = TRUE AND status <> 'ARCHIVED') OR public.is_admin());

DROP POLICY IF EXISTS "Admin manage exams" ON public.exams;
CREATE POLICY "Admin manage exams"
  ON public.exams FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- questions (ADMIN ONLY — prevents answer key leakage!)
DROP POLICY IF EXISTS "Admin only access to questions" ON public.questions;
CREATE POLICY "Admin only access to questions"
  ON public.questions FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- registrations
DROP POLICY IF EXISTS "Student read own registrations or admin reads all" ON public.registrations;
CREATE POLICY "Student read own registrations or admin reads all"
  ON public.registrations FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Student creates own registration" ON public.registrations;
CREATE POLICY "Student creates own registration"
  ON public.registrations FOR INSERT
  WITH CHECK (
    (user_id = auth.uid() AND status = 'AWAITING_SCREENSHOT')
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Student uploads/reuploads payment proof or admin moderates" ON public.registrations;
CREATE POLICY "Student uploads/reuploads payment proof or admin moderates"
  ON public.registrations FOR UPDATE
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (
    public.is_admin()
    OR (
      user_id = auth.uid()
      AND status IN ('AWAITING_SCREENSHOT', 'PENDING_APPROVAL')
    )
  );

DROP POLICY IF EXISTS "Admin delete registrations" ON public.registrations;
CREATE POLICY "Admin delete registrations"
  ON public.registrations FOR DELETE USING (public.is_admin());

-- exam_attempts
DROP POLICY IF EXISTS "Student read own attempts or admin reads all" ON public.exam_attempts;
CREATE POLICY "Student read own attempts or admin reads all"
  ON public.exam_attempts FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Approved student creates own attempt" ON public.exam_attempts;
CREATE POLICY "Approved student creates own attempt"
  ON public.exam_attempts FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR (
      user_id = auth.uid()
      AND EXISTS (
        SELECT 1 FROM public.registrations r
        WHERE r.id = registration_id
          AND r.user_id = auth.uid()
          AND r.status = 'APPROVED'
      )
      AND EXISTS (
        SELECT 1 FROM public.exams e
        WHERE e.id = exam_id AND e.status = 'LIVE'
      )
    )
  );

DROP POLICY IF EXISTS "Student updates own in-progress attempt or admin" ON public.exam_attempts;
CREATE POLICY "Student updates own in-progress attempt or admin"
  ON public.exam_attempts FOR UPDATE
  USING ((user_id = auth.uid() AND status = 'IN_PROGRESS') OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

-- attempt_violations
DROP POLICY IF EXISTS "Admin reads violations or student reads own" ON public.attempt_violations;
CREATE POLICY "Admin reads violations or student reads own"
  ON public.attempt_violations FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.exam_attempts a
      WHERE a.id = attempt_id AND a.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Student logs violations on own attempt" ON public.attempt_violations;
CREATE POLICY "Student logs violations on own attempt"
  ON public.attempt_violations FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.exam_attempts a
      WHERE a.id = attempt_id AND a.user_id = auth.uid() AND a.status = 'IN_PROGRESS'
    )
  );

-- exam_results (Students ALWAYS see their own results once admin publishes)
DROP POLICY IF EXISTS "Student reads own published results or admin reads all" ON public.exam_results;
CREATE POLICY "Student reads own published results or admin reads all"
  ON public.exam_results FOR SELECT
  USING (
    public.is_admin()
    OR (
      user_id = auth.uid()
      AND EXISTS (
        SELECT 1 FROM public.exams e
        WHERE e.id = exam_id AND e.results_published = TRUE
      )
    )
  );

DROP POLICY IF EXISTS "Admin manages results" ON public.exam_results;
CREATE POLICY "Admin manages results"
  ON public.exam_results FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- 6. SUPABASE STORAGE BUCKET (PRIVATE PAYMENT SCREENSHOTS)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'payment-screenshots',
  'payment-screenshots',
  FALSE,
  5242880, -- 5 MB
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Upload path format: "<user_id>/<reg_no>-<timestamp>.png"
DROP POLICY IF EXISTS "Students upload own payment screenshots" ON storage.objects;
CREATE POLICY "Students upload own payment screenshots"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'payment-screenshots'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
  );

DROP POLICY IF EXISTS "Students read own or admin reads all screenshots" ON storage.objects;
CREATE POLICY "Students read own or admin reads all screenshots"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'payment-screenshots'
    AND (
      (storage.foldername(name))[1] = auth.uid()::TEXT
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "Admin manages payment screenshots" ON storage.objects;
CREATE POLICY "Admin manages payment screenshots"
  ON storage.objects FOR ALL
  TO authenticated
  USING (bucket_id = 'payment-screenshots' AND public.is_admin())
  WITH CHECK (bucket_id = 'payment-screenshots' AND public.is_admin());

-- ============================================================================
-- 7. SEED DATA (SETTINGS, 3 EXAMS & 19 MCQS WITH ANSWER KEYS)
-- ============================================================================
INSERT INTO public.site_settings (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.exams (
  code, title, category, description, exam_date, duration_minutes,
  fee, prize_amount, prize_details, negative_marks, passing_percentage,
  max_tab_switches, shuffle_questions, instructions, status
) VALUES
(
  'APT-2027',
  'All-India Engineering Aptitude Challenge',
  'Engineering & Quantitative',
  'National-level online competitive aptitude exam testing quantitative reasoning, data interpretation, logical puzzles, and analytical speed for college students.',
  NOW() + INTERVAL '1 day',
  20, 199, 10000,
  '₹10,000 Cash Prize + Merit Certificate for Rank #1 Topper',
  0.25, 40, 3, FALSE,
  ARRAY[
    'Exam runs strictly in Fullscreen Mode. Exiting fullscreen is recorded as a violation.',
    'Switching tabs, minimizing the browser, or opening Google/AI tools triggers an immediate strike.',
    'Copy, paste, right-click, printing, and DevTools shortcuts are disabled throughout the exam.',
    'After reaching the maximum allowed strikes, your exam is automatically submitted.'
  ],
  'LIVE'
),
(
  'COD-2027',
  'National Coding & Logic Olympiad',
  'Computer Science & Logic',
  'Compete against top BCA, B.Sc CS, and B.Tech minds across data structures, algorithms, time complexity, SQL, and core programming logic.',
  NOW() + INTERVAL '7 days',
  30, 249, 10000,
  '₹10,000 Cash Prize + Gold Trophy & Verified Rank Card for Rank #1',
  0.50, 45, 3, TRUE,
  ARRAY[
    'Ensure a stable internet connection before launching the exam.',
    'Fullscreen mode is compulsory — no other tabs or windows may remain active.',
    'All answers auto-save on click. Negative marking of 0.5 applies for wrong answers.'
  ],
  'UPCOMING'
),
(
  'GKR-2027',
  'General Knowledge & Reasoning Grand Prix',
  'GK & Verbal Reasoning',
  'A fast-paced scholarship contest covering current affairs, Indian polity, science fundamentals, and verbal/logical reasoning open to all college streams.',
  NOW() + INTERVAL '14 days',
  25, 149, 10000,
  '₹10,000 Cash Prize for Overall Topper + Top 10 Merit Badges',
  0, 40, 3, FALSE,
  ARRAY[
    'No negative marking in this exam — attempt all questions confidently.',
    'Zero-tolerance anti-cheat monitoring is active throughout the session.',
    'Results with full question-by-question answer keys are published after admin verification.'
  ],
  'UPCOMING'
)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.questions (exam_id, question_order, text, option_a, option_b, option_c, option_d, correct_option, marks, explanation)
SELECT e.id, q.ord, q.text, q.a, q.b, q.c, q.d, q.ans::public.option_key, q.marks, q.expl
FROM public.exams e
JOIN (VALUES
  -- APT-2027
  ('APT-2027', 1, 'A train 150 meters long passes a telegraph pole in 6 seconds. What is the speed of the train in km/h?', '72 km/h', '80 km/h', '90 km/h', '108 km/h', 'C', 4, 'Speed = 150 / 6 = 25 m/s = 25 × 18 / 5 = 90 km/h.'),
  ('APT-2027', 2, 'If 20% of a number equals 64, what is 35% of that same number?', '96', '112', '120', '128', 'B', 4, 'Number = 64 / 0.20 = 320. 35% of 320 = 112.'),
  ('APT-2027', 3, 'Find the next term in the series: 3, 9, 21, 45, 93, ?', '179', '185', '189', '196', 'C', 4, 'Each term = (previous × 2) + 3. 93 × 2 + 3 = 189.'),
  ('APT-2027', 4, 'Pipe A fills a tank in 12 hours and Pipe B fills it in 18 hours. Working together, how long will they take?', '6.5 hours', '7.2 hours', '7.5 hours', '8.0 hours', 'B', 4, 'Combined rate = 1/12 + 1/18 = 5/36. Time = 36/5 = 7.2 hours.'),
  ('APT-2027', 5, 'The average of five consecutive odd numbers is 27. What is the largest of these numbers?', '29', '31', '33', '35', 'B', 4, 'Numbers are 23, 25, 27, 29, 31. Largest = 31.'),
  ('APT-2027', 6, 'A shopkeeper marks an item 40% above cost price and offers a 20% discount. What is his net profit %?', '10%', '12%', '16%', '20%', 'B', 4, 'CP=100, MP=140, SP=112. Net profit = 12%.'),
  ('APT-2027', 7, 'Two fair six-sided dice are rolled simultaneously. What is the probability that the sum is exactly 9?', '1/6', '1/8', '1/9', '5/36', 'C', 4, 'Favorable: (3,6),(4,5),(5,4),(6,3) → 4/36 = 1/9.'),
  ('APT-2027', 8, 'If log₁₀(x) = 3 and log₁₀(y) = 2, what is the value of log₁₀(x / y)?', '1', '1.5', '5', '10', 'A', 4, 'log(x/y) = log(x) − log(y) = 3 − 2 = 1.'),
  -- COD-2027
  ('COD-2027', 1, 'What is the worst-case time complexity of searching in a balanced Binary Search Tree (BST) with n nodes?', 'O(1)', 'O(log n)', 'O(n)', 'O(n log n)', 'B', 4, 'A balanced BST maintains O(log n) height.'),
  ('COD-2027', 2, 'Which data structure operates strictly on the LIFO (Last In, First Out) principle?', 'Queue', 'Stack', 'Heap', 'Linked List', 'B', 4, 'Stacks push and pop elements from the top (LIFO).'),
  ('COD-2027', 3, 'Which SQL clause filters grouped aggregate results created by GROUP BY?', 'WHERE', 'ORDER BY', 'HAVING', 'DISTINCT', 'C', 4, 'HAVING filters aggregated groups; WHERE filters rows before grouping.'),
  ('COD-2027', 4, 'What is the decimal value of the binary number 101101₂?', '43', '45', '47', '49', 'B', 4, '32 + 0 + 8 + 4 + 0 + 1 = 45.'),
  ('COD-2027', 5, 'Which sorting algorithm guarantees O(n log n) in best, average, and worst cases?', 'Quick Sort', 'Insertion Sort', 'Merge Sort', 'Bubble Sort', 'C', 4, 'Merge Sort always runs in O(n log n) time.'),
  ('COD-2027', 6, 'In HTTP, which status code indicates that authentication is required?', '400', '401', '403', '404', 'B', 4, '401 Unauthorized indicates missing or invalid authentication.'),
  -- GKR-2027
  ('GKR-2027', 1, 'Which article of the Indian Constitution is called the ''Heart and Soul'' of the Constitution?', 'Article 14', 'Article 19', 'Article 21', 'Article 32', 'D', 2, 'Dr. B.R. Ambedkar called Article 32 the heart and soul.'),
  ('GKR-2027', 2, 'Which planet rotates in the opposite direction (east to west) compared to most others?', 'Mars', 'Venus', 'Jupiter', 'Saturn', 'B', 2, 'Venus exhibits retrograde rotation.'),
  ('GKR-2027', 3, 'Pointing to a photo, Ravi says: ''He is the only son of my father''s mother.'' Who is in the photo?', 'Ravi''s brother', 'Ravi''s uncle', 'Ravi''s father', 'Ravi himself', 'C', 2, 'Father''s mother = grandmother; her only son = Ravi''s father.'),
  ('GKR-2027', 4, 'What is the SI unit of electrical resistance?', 'Volt', 'Ampere', 'Ohm', 'Watt', 'C', 2, 'Resistance is measured in Ohms (Ω).'),
  ('GKR-2027', 5, 'Which organization developed India''s UPI (Unified Payments Interface)?', 'SEBI', 'NPCI', 'SIDBI', 'NITI Aayog', 'B', 2, 'UPI was developed by NPCI.')
) AS q(code, ord, text, a, b, c, d, ans, marks, expl)
  ON e.code = q.code
ON CONFLICT (exam_id, question_order) DO NOTHING;

-- ============================================================================
-- 8. PROMOTE YOUR FIRST ADMIN USER (RUN AFTER SIGNING UP IN SUPABASE AUTH)
-- ============================================================================
-- 1. Sign up your admin account via Supabase Auth (or Dashboard -> Authentication -> Add User).
-- 2. Then run:
--
-- UPDATE public.profiles
-- SET role = 'admin'
-- WHERE email = 'avkkr301@gmail.com';
--
-- ============================================================================
-- 9. CONTACT US MESSAGES (ADMIN INBOX)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id TEXT UNIQUE NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  reply_contact TEXT NOT NULL,
  reg_no TEXT,
  category TEXT NOT NULL DEFAULT 'General Inquiry',
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'IN_REVIEW', 'RESOLVED')),
  admin_reply TEXT,
  replied_at TIMESTAMPTZ,
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Upgrade columns if contact_messages already exists
ALTER TABLE public.contact_messages
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS admin_reply TEXT,
  ADD COLUMN IF NOT EXISTS replied_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_contact_messages_user_id
  ON public.contact_messages (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_contact_messages_status_created
  ON public.contact_messages (status, created_at DESC);

ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

-- Only admins can view/manage submitted messages; public form submits via service_role API
DROP POLICY IF EXISTS "contact_messages_admin_all" ON public.contact_messages;
CREATE POLICY "contact_messages_admin_all"
  ON public.contact_messages FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT ALL ON TABLE public.contact_messages TO service_role;

-- Optional: clear default email from site_settings since contact form replaces email support
UPDATE public.site_settings SET contact_email = '' WHERE id = 1;

-- Upgrade: customizable multi-rank prize tiers per exam
ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS prize_tiers JSONB;

-- ============================================================================
-- 10. ADMIN-CONTROLLED SAMPLE LEADERBOARDS (AUTO-HIDDEN WHEN REAL RESULTS PUBLISH)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.sample_leaderboards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID REFERENCES public.exams(id) ON DELETE SET NULL,
  exam_code TEXT NOT NULL,
  exam_title TEXT NOT NULL,
  exam_category TEXT NOT NULL DEFAULT 'Mock Assessment',
  exam_date TIMESTAMPTZ,
  duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes > 0),
  total_marks NUMERIC(8, 2) NOT NULL DEFAULT 100 CHECK (total_marks > 0),
  visible BOOLEAN NOT NULL DEFAULT TRUE,
  entries JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sample_leaderboards_exam_id
  ON public.sample_leaderboards (exam_id);

ALTER TABLE public.sample_leaderboards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sample_leaderboards_admin_all" ON public.sample_leaderboards;
CREATE POLICY "sample_leaderboards_admin_all"
  ON public.sample_leaderboards FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT ALL ON TABLE public.sample_leaderboards TO service_role;

-- ============================================================================
-- 11. PROMO CODES (PERCENTAGE DISCOUNTS, 100% DIRECT ENROLL, AUTO-EXPIRY)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.promo_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  exam_id UUID REFERENCES public.exams(id) ON DELETE CASCADE,
  discount_percent NUMERIC(5, 2) NOT NULL CHECK (discount_percent > 0 AND discount_percent <= 100),
  max_uses INTEGER CHECK (max_uses IS NULL OR max_uses >= 1),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_promo_codes_code ON public.promo_codes (code);
CREATE INDEX IF NOT EXISTS idx_promo_codes_exam_id ON public.promo_codes (exam_id);

ALTER TABLE public.promo_codes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "promo_codes_admin_all" ON public.promo_codes;
CREATE POLICY "promo_codes_admin_all"
  ON public.promo_codes FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT ALL ON TABLE public.promo_codes TO service_role;

-- Track applied promo codes on registrations
ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS promo_code_id UUID REFERENCES public.promo_codes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS promo_code TEXT,
  ADD COLUMN IF NOT EXISTS original_fee NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0;

-- ============================================================================
-- 12. QUESTION IMAGES / DIAGRAMS + DAILY QUIZ LEADERBOARD
-- ============================================================================
ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS image_url TEXT;

-- Optional Hindi bilingual fields (EN | हिंदी toggle during exams & review)
ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS text_hi TEXT,
  ADD COLUMN IF NOT EXISTS option_a_hi TEXT,
  ADD COLUMN IF NOT EXISTS option_b_hi TEXT,
  ADD COLUMN IF NOT EXISTS option_c_hi TEXT,
  ADD COLUMN IF NOT EXISTS option_d_hi TEXT,
  ADD COLUMN IF NOT EXISTS explanation_hi TEXT;

CREATE TABLE IF NOT EXISTS public.daily_quiz_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_date DATE NOT NULL,
  player_name TEXT NOT NULL,
  college TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 5),
  time_seconds INTEGER NOT NULL CHECK (time_seconds > 0 AND time_seconds <= 300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_daily_quiz_scores_date
  ON public.daily_quiz_scores (quiz_date, score DESC, time_seconds ASC);

ALTER TABLE public.daily_quiz_scores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "daily_quiz_scores_admin_all" ON public.daily_quiz_scores;
CREATE POLICY "daily_quiz_scores_admin_all"
  ON public.daily_quiz_scores FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT ALL ON TABLE public.daily_quiz_scores TO service_role;

-- Create a public storage bucket for question diagrams (optional if uploading files)
INSERT INTO storage.buckets (id, name, public)
VALUES ('question-images', 'question-images', TRUE)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 13. WINNINGS WALLET & WITHDRAWAL / REDEMPTION FLOW
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.withdrawal_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_no TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  upi_id TEXT NOT NULL,
  account_holder_name TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  payout_utr TEXT,
  admin_note TEXT,
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_user_status
  ON public.withdrawal_requests (user_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('CREDIT', 'DEBIT')),
  source TEXT NOT NULL CHECK (source IN ('EXAM_WIN', 'WITHDRAWAL', 'ADMIN_ADJUST')),
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  description TEXT NOT NULL,
  exam_id UUID REFERENCES public.exams(id) ON DELETE SET NULL,
  withdrawal_request_id UUID REFERENCES public.withdrawal_requests(id) ON DELETE SET NULL,
  reference_key TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_transactions_user_created
  ON public.wallet_transactions (user_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_wallet_transactions_ref_unique
  ON public.wallet_transactions (reference_key)
  WHERE reference_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_wallet_transactions_withdrawal_unique
  ON public.wallet_transactions (withdrawal_request_id)
  WHERE withdrawal_request_id IS NOT NULL;

ALTER TABLE public.withdrawal_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "withdrawal_requests_admin_all" ON public.withdrawal_requests;
CREATE POLICY "withdrawal_requests_admin_all"
  ON public.withdrawal_requests FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "wallet_transactions_admin_all" ON public.wallet_transactions;
CREATE POLICY "wallet_transactions_admin_all"
  ON public.wallet_transactions FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT ALL ON TABLE public.withdrawal_requests TO service_role;
GRANT ALL ON TABLE public.wallet_transactions TO service_role;

-- Allow TOPUP (Add Balance) and EXAM_FEE (Pay Exam via Wallet) ledger sources
ALTER TABLE public.wallet_transactions
  DROP CONSTRAINT IF EXISTS wallet_transactions_source_check;

ALTER TABLE public.wallet_transactions
  ADD CONSTRAINT wallet_transactions_source_check
  CHECK (source IN ('EXAM_WIN', 'WITHDRAWAL', 'ADMIN_ADJUST', 'TOPUP', 'EXAM_FEE'));

-- Wallet Add-Balance (Top-Up via Admin UPI QR + Screenshot) Requests
CREATE TABLE IF NOT EXISTS public.wallet_topup_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_no TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'AWAITING_SCREENSHOT'
    CHECK (status IN ('AWAITING_SCREENSHOT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED')),
  utr_number TEXT,
  screenshot_path TEXT,
  screenshot_original_name TEXT,
  screenshot_uploaded_at TIMESTAMPTZ,
  rejection_reason TEXT,
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_topup_requests_user_status
  ON public.wallet_topup_requests (user_id, status, created_at DESC);

ALTER TABLE public.wallet_topup_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "wallet_topup_requests_admin_all" ON public.wallet_topup_requests;
CREATE POLICY "wallet_topup_requests_admin_all"
  ON public.wallet_topup_requests FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT ALL ON TABLE public.wallet_topup_requests TO service_role;

-- Track partial wallet split payments on registrations
ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS wallet_amount_used NUMERIC(10, 2) NOT NULL DEFAULT 0;

-- Saved payout UPI ID on student profiles (with change cooldown)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS payout_upi_id TEXT,
  ADD COLUMN IF NOT EXISTS payout_upi_holder TEXT,
  ADD COLUMN IF NOT EXISTS payout_upi_updated_at TIMESTAMPTZ;

-- Admin-configurable wallet redemption limits & security
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS min_redemption_amount NUMERIC(10, 2) NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS max_redemption_amount NUMERIC(10, 2) NOT NULL DEFAULT 50000,
  ADD COLUMN IF NOT EXISTS max_daily_redemptions INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS upi_change_cooldown_hours INTEGER NOT NULL DEFAULT 24;

-- Upgrade daily_quiz_scores limits for 50-question SSC CGL daily challenge
ALTER TABLE public.daily_quiz_scores
  DROP CONSTRAINT IF EXISTS daily_quiz_scores_score_check;
ALTER TABLE public.daily_quiz_scores
  ADD CONSTRAINT daily_quiz_scores_score_check
  CHECK (score BETWEEN 0 AND 50);

ALTER TABLE public.daily_quiz_scores
  DROP CONSTRAINT IF EXISTS daily_quiz_scores_time_seconds_check;
ALTER TABLE public.daily_quiz_scores
  ADD CONSTRAINT daily_quiz_scores_time_seconds_check
  CHECK (time_seconds > 0 AND time_seconds <= 7200);

-- Day-by-day Daily Quiz History per logged-in student (for Dashboard & Profile reporting)
CREATE TABLE IF NOT EXISTS public.daily_quiz_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  quiz_date DATE NOT NULL,
  score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 50),
  total_questions INTEGER NOT NULL DEFAULT 50 CHECK (total_questions > 0 AND total_questions <= 100),
  correct_count INTEGER NOT NULL CHECK (correct_count >= 0),
  wrong_count INTEGER NOT NULL CHECK (wrong_count >= 0),
  skipped_count INTEGER NOT NULL CHECK (skipped_count >= 0),
  accuracy NUMERIC(5, 2) NOT NULL DEFAULT 0,
  time_seconds INTEGER NOT NULL CHECK (time_seconds > 0 AND time_seconds <= 7200),
  section_stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_daily_quiz_attempts_user_date
  ON public.daily_quiz_attempts (user_id, quiz_date DESC, created_at DESC);

ALTER TABLE public.daily_quiz_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "daily_quiz_attempts_admin_all" ON public.daily_quiz_attempts;
CREATE POLICY "daily_quiz_attempts_admin_all"
  ON public.daily_quiz_attempts FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT ALL ON TABLE public.daily_quiz_attempts TO service_role;

-- Optional Supabase custom question pool for Daily Quiz (blend 20,000+ PYQs / fresh CA JSON anytime)
CREATE TABLE IF NOT EXISTS public.daily_quiz_bank (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic TEXT NOT NULL CHECK (topic IN ('Reasoning', 'GK', 'GS', 'Current Affairs')),
  text TEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  option_d TEXT NOT NULL,
  correct_option TEXT NOT NULL CHECK (correct_option IN ('A', 'B', 'C', 'D')),
  explanation TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_daily_quiz_bank_topic_active
  ON public.daily_quiz_bank (topic, active);

ALTER TABLE public.daily_quiz_bank ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "daily_quiz_bank_admin_all" ON public.daily_quiz_bank;
CREATE POLICY "daily_quiz_bank_admin_all"
  ON public.daily_quiz_bank FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT ALL ON TABLE public.daily_quiz_bank TO service_role;

-- ============================================================================
-- LIVE ONLINE CLASSES & TEACHER ROLE (ADMIN-CREATED TEACHERS ONLY)
-- ============================================================================
-- Extend user_role enum safely (Postgres requires running ADD VALUE outside multi-row tx if needed)
DO $$ BEGIN
  ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'teacher';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Teacher profile fields on profiles (public signup stays student-only!)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS subject_specialty TEXT,
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS qualification TEXT,
  ADD COLUMN IF NOT EXISTS experience_years INTEGER DEFAULT 0;

CREATE OR REPLACE FUNCTION public.is_teacher()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('teacher', 'admin')
  );
$$;

-- Scheduled & Live Online Classes
CREATE TABLE IF NOT EXISTS public.live_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT 'General Studies',
  description TEXT,
  room_code TEXT NOT NULL UNIQUE,
  teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes BETWEEN 10 AND 360),
  status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'LIVE', 'ENDED')),
  max_students INTEGER NOT NULL DEFAULT 50 CHECK (max_students BETWEEN 2 AND 200),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_live_classes_status_sched
  ON public.live_classes (status, scheduled_at DESC);
CREATE INDEX IF NOT EXISTS idx_live_classes_teacher
  ON public.live_classes (teacher_id, scheduled_at DESC);

ALTER TABLE public.live_classes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "live_classes_admin_all" ON public.live_classes;
CREATE POLICY "live_classes_admin_all"
  ON public.live_classes FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT ALL ON TABLE public.live_classes TO service_role;

-- Attendance tracking for Live Online Classes
CREATE TABLE IF NOT EXISTS public.live_class_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.live_classes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  left_at TIMESTAMPTZ,
  UNIQUE (class_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_live_class_attendance_class
  ON public.live_class_attendance (class_id, last_seen_at DESC);

ALTER TABLE public.live_class_attendance ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "live_class_attendance_admin_all" ON public.live_class_attendance;
CREATE POLICY "live_class_attendance_admin_all"
  ON public.live_class_attendance FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT ALL ON TABLE public.live_class_attendance TO service_role;

-- ============================================================================
-- COURSE-BASED CLASSROOMS, DAILY AUTO-START SCHEDULE & ANNOUNCEMENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT 'General Studies',
  description TEXT,
  announcement TEXT,
  teacher_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  daily_auto_start_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  daily_start_time TEXT NOT NULL DEFAULT '19:00', -- HH:MM (24h IST)
  duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes BETWEEN 10 AND 360),
  active_days INTEGER[] NOT NULL DEFAULT ARRAY[1,2,3,4,5,6], -- 0=Sun..6=Sat
  max_students INTEGER NOT NULL DEFAULT 50 CHECK (max_students BETWEEN 2 AND 200),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('UPCOMING', 'ACTIVE', 'COMPLETED', 'ARCHIVED')),
  visible_to_students BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_courses_teacher ON public.courses (teacher_id);
CREATE INDEX IF NOT EXISTS idx_courses_status ON public.courses (status, visible_to_students);

ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "courses_admin_all" ON public.courses;
CREATE POLICY "courses_admin_all"
  ON public.courses FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
GRANT ALL ON TABLE public.courses TO service_role;

-- Course & Teacher Announcements Feed
CREATE TABLE IF NOT EXISTS public.course_announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL DEFAULT 'Faculty',
  author_role TEXT NOT NULL DEFAULT 'teacher' CHECK (author_role IN ('admin', 'teacher', 'student')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_course_announcements_course
  ON public.course_announcements (course_id, pinned DESC, created_at DESC);

ALTER TABLE public.course_announcements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "course_announcements_admin_all" ON public.course_announcements;
CREATE POLICY "course_announcements_admin_all"
  ON public.course_announcements FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
GRANT ALL ON TABLE public.course_announcements TO service_role;

-- Link live_classes to courses + support daily auto-start & manual stop guard
ALTER TABLE public.live_classes
  ADD COLUMN IF NOT EXISTS course_id UUID REFERENCES public.courses(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS session_date DATE,
  ADD COLUMN IF NOT EXISTS auto_started BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS manually_ended BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_live_classes_course_date_auto
  ON public.live_classes (course_id, session_date)
  WHERE course_id IS NOT NULL AND session_date IS NOT NULL AND auto_started = TRUE;

CREATE INDEX IF NOT EXISTS idx_live_classes_course_status
  ON public.live_classes (course_id, status);

-- ============================================================================
-- COURSE FEES & STUDENT ENROLLMENT PROCESS (UPI QR + WALLET + SPLIT SUPPORT)
-- ============================================================================
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS fee NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (fee >= 0);

-- Allow 'COURSE_FEE' source inside wallet_transactions ledger
ALTER TABLE public.wallet_transactions
  DROP CONSTRAINT IF EXISTS wallet_transactions_source_check;
ALTER TABLE public.wallet_transactions
  ADD CONSTRAINT wallet_transactions_source_check
  CHECK (source IN ('EXAM_WIN', 'WITHDRAWAL', 'ADMIN_ADJUST', 'TOPUP', 'EXAM_FEE', 'COURSE_FEE'));

CREATE TABLE IF NOT EXISTS public.course_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_no TEXT NOT NULL UNIQUE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  original_fee NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (original_fee >= 0),
  wallet_amount_used NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (wallet_amount_used >= 0),
  fee_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (fee_amount >= 0),
  status TEXT NOT NULL DEFAULT 'AWAITING_SCREENSHOT'
    CHECK (status IN ('AWAITING_SCREENSHOT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED')),
  payment_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  utr_number TEXT,
  screenshot_path TEXT,
  screenshot_original_name TEXT,
  screenshot_uploaded_at TIMESTAMPTZ,
  rejection_reason TEXT,
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (course_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_course_enrollments_course_status
  ON public.course_enrollments (course_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_course_enrollments_user
  ON public.course_enrollments (user_id, created_at DESC);

-- Course & Registration window dates + banner image (for landing page spotlight & cards)
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS banner_image_url TEXT,
  ADD COLUMN IF NOT EXISTS start_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS registration_start_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS registration_end_date TIMESTAMPTZ;

ALTER TABLE public.course_enrollments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "course_enrollments_admin_all" ON public.course_enrollments;
CREATE POLICY "course_enrollments_admin_all"
  ON public.course_enrollments FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
GRANT ALL ON TABLE public.course_enrollments TO service_role;

-- ============================================================================
-- COURSE RECORDED REPLAYS, DAILY PDF NOTES & LIVE MODERATION
-- ============================================================================
ALTER TABLE public.live_classes
  ADD COLUMN IF NOT EXISTS is_locked BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.course_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  live_class_id UUID REFERENCES public.live_classes(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('REPLAY', 'NOTES')),
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_course_resources_course
  ON public.course_resources (course_id, created_at DESC);

ALTER TABLE public.course_resources ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "course_resources_admin_all" ON public.course_resources;
CREATE POLICY "course_resources_admin_all"
  ON public.course_resources FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
GRANT ALL ON TABLE public.course_resources TO service_role;

-- Course Promo Code columns on course_enrollments
ALTER TABLE public.course_enrollments
  ADD COLUMN IF NOT EXISTS promo_code TEXT,
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0);

-- Optional course targeting on promo_codes (100% backwards-compatible with exams)
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'promo_codes'
  ) THEN
    ALTER TABLE public.promo_codes
      ADD COLUMN IF NOT EXISTS course_id UUID REFERENCES public.courses(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ============================================================================
-- STUDENT REFERRAL PROGRAM (WALLET CREDIT ON FIRST APPROVED ENROLLMENT)
-- ============================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS referral_code TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS referred_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.wallet_transactions
  DROP CONSTRAINT IF EXISTS wallet_transactions_source_check;
ALTER TABLE public.wallet_transactions
  ADD CONSTRAINT wallet_transactions_source_check
  CHECK (source IN ('EXAM_WIN', 'WITHDRAWAL', 'ADMIN_ADJUST', 'TOPUP', 'EXAM_FEE', 'COURSE_FEE', 'REFERRAL_BONUS'));

CREATE TABLE IF NOT EXISTS public.referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  referee_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  referral_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CREDITED')),
  bonus_amount NUMERIC(10, 2) NOT NULL DEFAULT 50 CHECK (bonus_amount >= 0),
  credited_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_referrals_referrer
  ON public.referrals (referrer_id, created_at DESC);

ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "referrals_admin_all" ON public.referrals;
CREATE POLICY "referrals_admin_all"
  ON public.referrals FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
GRANT ALL ON TABLE public.referrals TO service_role;

-- ============================================================================
-- FREE DEMO PREVIEW RESOURCES & ADMIN IN-APP ANNOUNCEMENT BLASTS
-- ============================================================================
ALTER TABLE public.course_resources
  ADD COLUMN IF NOT EXISTS is_free_preview BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.student_broadcasts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  href TEXT NOT NULL DEFAULT '/dashboard',
  target_course_id UUID REFERENCES public.courses(id) ON DELETE CASCADE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_broadcasts_created
  ON public.student_broadcasts (created_at DESC);

ALTER TABLE public.student_broadcasts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "student_broadcasts_admin_all" ON public.student_broadcasts;
CREATE POLICY "student_broadcasts_admin_all"
  ON public.student_broadcasts FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
GRANT ALL ON TABLE public.student_broadcasts TO service_role;

-- ============================================================================
-- COURSE LMS: SYLLABUS TRACKER, HOMEWORK, DOUBT FORUM & CLASS RATINGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.course_modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'UPCOMING' CHECK (status IN ('UPCOMING', 'IN_PROGRESS', 'COMPLETED')),
  completed_at TIMESTAMPTZ,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_course_modules_course
  ON public.course_modules (course_id, sort_order ASC, created_at ASC);

ALTER TABLE public.course_modules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "course_modules_admin_all" ON public.course_modules;
CREATE POLICY "course_modules_admin_all"
  ON public.course_modules FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
GRANT ALL ON TABLE public.course_modules TO service_role;

CREATE TABLE IF NOT EXISTS public.course_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  instructions TEXT,
  due_date TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_course_assignments_course
  ON public.course_assignments (course_id, created_at DESC);

ALTER TABLE public.course_assignments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "course_assignments_admin_all" ON public.course_assignments;
CREATE POLICY "course_assignments_admin_all"
  ON public.course_assignments FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
GRANT ALL ON TABLE public.course_assignments TO service_role;

CREATE TABLE IF NOT EXISTS public.assignment_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES public.course_assignments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  submission_url TEXT,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('SUBMITTED', 'REVIEWED')),
  teacher_remark TEXT,
  score NUMERIC(6, 2),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  UNIQUE (assignment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_assignment_submissions_assignment
  ON public.assignment_submissions (assignment_id, submitted_at DESC);

ALTER TABLE public.assignment_submissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "assignment_submissions_admin_all" ON public.assignment_submissions;
CREATE POLICY "assignment_submissions_admin_all"
  ON public.assignment_submissions FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
GRANT ALL ON TABLE public.assignment_submissions TO service_role;

CREATE TABLE IF NOT EXISTS public.course_doubts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL DEFAULT 'Student',
  author_role TEXT NOT NULL DEFAULT 'student',
  question TEXT NOT NULL,
  answer TEXT,
  answered_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  answered_name TEXT,
  answered_at TIMESTAMPTZ,
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_course_doubts_course
  ON public.course_doubts (course_id, pinned DESC, created_at DESC);

ALTER TABLE public.course_doubts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "course_doubts_admin_all" ON public.course_doubts;
CREATE POLICY "course_doubts_admin_all"
  ON public.course_doubts FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
GRANT ALL ON TABLE public.course_doubts TO service_role;

CREATE TABLE IF NOT EXISTS public.live_class_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.live_classes(id) ON DELETE CASCADE,
  course_id UUID REFERENCES public.courses(id) ON DELETE SET NULL,
  teacher_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (class_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_live_class_feedback_teacher
  ON public.live_class_feedback (teacher_id, created_at DESC);

ALTER TABLE public.live_class_feedback ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "live_class_feedback_admin_all" ON public.live_class_feedback;
CREATE POLICY "live_class_feedback_admin_all"
  ON public.live_class_feedback FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
GRANT ALL ON TABLE public.live_class_feedback TO service_role;

-- ============================================================================
-- PERSISTENT LIVE CLASS CHAT (SURVIVES REFRESHES & LATE JOINS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.live_class_chat (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.live_classes(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  sender_name TEXT NOT NULL DEFAULT 'Participant',
  is_host BOOLEAN NOT NULL DEFAULT FALSE,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_live_class_chat_class
  ON public.live_class_chat (class_id, created_at ASC);

ALTER TABLE public.live_class_chat ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "live_class_chat_admin_all" ON public.live_class_chat;
CREATE POLICY "live_class_chat_admin_all"
  ON public.live_class_chat FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
GRANT ALL ON TABLE public.live_class_chat TO service_role;

-- ============================================================================
-- TEACHER COURSE SCHEDULE CHANGE REQUESTS (REQUIRES ADMIN APPROVAL)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.course_schedule_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  requested_daily_auto_start BOOLEAN NOT NULL DEFAULT TRUE,
  requested_start_time TEXT NOT NULL DEFAULT '19:00',
  requested_duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (requested_duration_minutes BETWEEN 10 AND 360),
  requested_active_days INTEGER[] NOT NULL DEFAULT ARRAY[1,2,3,4,5,6],
  requested_start_date TIMESTAMPTZ,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  admin_note TEXT,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_course_schedule_requests_status
  ON public.course_schedule_requests (status, created_at DESC);

ALTER TABLE public.course_schedule_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "course_schedule_requests_admin_all" ON public.course_schedule_requests;
CREATE POLICY "course_schedule_requests_admin_all"
  ON public.course_schedule_requests FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
GRANT ALL ON TABLE public.course_schedule_requests TO service_role;

-- ============================================================================
-- DONE!
-- ============================================================================
