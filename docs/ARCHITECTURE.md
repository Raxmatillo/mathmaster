# Architecture
React SPA (Vite) -> Supabase: Auth, PostgREST (RLS), Realtime, Storage, Edge Functions.
- Plain reads and teacher CRUD: supabase-js + RLS, cached by TanStack Query.
- Anything that awards points: Postgres RPC (SECURITY DEFINER, one transaction, fixed search_path, checks auth.uid()).
- Account management: Edge Function `admin-users` verifies the caller is an active admin; only it holds the service role key.
- Login: username maps to `username@students.invalid`. Renaming updates the Auth email too. No self-signup (disable it in Auth settings). Teacher resets passwords.
- Deactivation: ban in Auth and `profiles.is_active=false`; RLS helpers check it, so live tokens stop working.
- Time limits use server time. Expired attempts are finalized from saved answers by a scheduled job or the next request.
- Correct answers live in separate tables with no student SELECT (RLS filters rows, not columns). Review comes from an RPC after submission.

# Database
All tables: uuid `id`, `created_at`, `updated_at`, foreign keys, RLS.
| Table | Key columns / constraints |
|---|---|
| profiles | id=auth.users.id, username unique, display_name, avatar_url, role(admin/student), is_active, chat_enabled |
| classes, class_students | teacher_id; unique(class_id, student_id) |
| assignments, assignment_students | starts_at, ends_at, duration_sec, max_attempts, published; unique(assignment_id, student_id) |
| questions, answer_options | assignment_id, body, image_url, points, position; unique(question_id, position) |
| question_keys (added) | question_id unique, correct_option_id; admin only |
| test_attempts, student_answers | unique(assignment_id, student_id, attempt_no); deadline_at, submitted_at, score; unique(attempt_id, question_id) |
| trainer_sessions, trainer_answers | operation, digits, difficulty, totals, best_streak; answers unique(session_id, seq) |
| race_rooms, race_players | status, version, winner_id; unique(room_id, student_id); partial unique index: one active room per student |
| race_questions, race_answers | unique(room_id, seq), winner_id; unique(question_id, student_id) |
| race_keys (added) | race_question_id, correct_value; no client access |
| leaderboard_scores | student_id, source(quiz/trainer/race), source_id, points; unique(student_id, source, source_id) |
| scoring_rules (added) | source, points_per_correct, bonus, daily_cap |
| achievements, student_achievements | unique(student_id, achievement_id) |
| chat_rooms, chat_members, messages, notifications | room type(private/announcement/class); unique(room_id, user_id); deleted_at; last_read_at |
| message_reports (added) | unique(message_id, reporter_id) |

Race: `submit_race_answer` locks the question row, records the answer, and sets winner_id only if null. Clients subscribe to room state and refetch on reconnect. A question with no correct answer times out. Ties on 15 questions are a draw.
Trainer: questions and checking happen server-side; unlimited mode saves only a capped number of points per day.
Leaderboards: sum the ledger by period (Asia/Tashkent), exposing only nickname, avatar and totals.

# Roadmap (done when)
1. Setup, design system: typecheck and build pass.
2. Migrations, RLS: policy tests pass as student, other student, admin.
3. Auth, students, Excel student import: deactivated user is blocked.
4. Student dashboard: real queries, empty states.
5. Assignments, question Excel import: bad rows shown, never dropped.
6. Quiz engine: timeout and double submit tested; no key leaks.
7. Trainer: all operations and modes saved.
8. Leaderboard: live, no duplicate awards.
9. Messaging: student-to-student private chat impossible.
10. Racing: two browsers, disconnect, simultaneous answers.
11. Analytics, Excel export.
12. Security audit, device testing, deployment.
