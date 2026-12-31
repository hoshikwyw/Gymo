-- Demo data for local development: the same Power House Gym as the offline demo.
-- Loaded by `supabase db reset`. Never run this against the production project.
--
-- App logins (phone / password gymo1234):
--   Ko Zaw (owner)        09 123 456 789
--   Ma Thiri              09 250 111 222
--   Ko Htet (3 days left) 09 420 333 444
--   Aung Paing (expired)  09 790 555 666
--   Ma Hnin (front desk)  09 450 888 999
-- Su Myat, Nay Lin, Thura and Ei Mon were added by the owner and have no app
-- account yet: joining with code POWER1 and their phone links the account.
--
-- The app signs in with the phone as an email-style login: <959…>@phone.gymo.app

-- Auth accounts
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt('gymo1234', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
from (values
  ('30000000-0000-4000-8000-000000000001'::uuid, '959123456789@phone.gymo.app'),
  ('30000000-0000-4000-8000-000000000002'::uuid, '959250111222@phone.gymo.app'),
  ('30000000-0000-4000-8000-000000000003'::uuid, '959420333444@phone.gymo.app'),
  ('30000000-0000-4000-8000-000000000004'::uuid, '959790555666@phone.gymo.app'),
  ('30000000-0000-4000-8000-000000000009'::uuid, '959450888999@phone.gymo.app')
) as u(id, email);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email), 'email', now(), now(), now()
from auth.users u
where u.email like '%@phone.gymo.app';

-- Gym
insert into public.gyms (id, name, join_code, phone, address) values
  ('10000000-0000-4000-8000-000000000001', 'Power House Gym', 'POWER1', '09 123 456 789', 'Bahan, Yangon');

-- Opening hours (Monday first) and the weekly class timetable. Same as src/data/seed.ts.
update public.gyms set hours = '[
  {"open": "05:30", "close": "21:30"}, {"open": "05:30", "close": "21:30"}, {"open": "05:30", "close": "21:30"},
  {"open": "05:30", "close": "21:30"}, {"open": "05:30", "close": "21:30"}, {"open": "06:00", "close": "20:00"},
  {"open": "07:00", "close": "12:00"}]'
where id = '10000000-0000-4000-8000-000000000001';

-- Where members pay when they renew in the app.
insert into public.gym_pay_to (gym_id, method, account_name, account_no) values
  ('10000000-0000-4000-8000-000000000001', 'kbzpay', 'Power House Gym', '09 123 456 789'),
  ('10000000-0000-4000-8000-000000000001', 'wavepay', 'Ko Zaw', '09 123 456 789');

-- Personal training packs the front desk sells.
insert into public.pt_packages (id, gym_id, name, sessions, price, days) values
  ('70000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '10 sessions', 10, 250000, 60),
  ('70000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '20 sessions', 20, 450000, 120),
  ('70000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Single session', 1, 30000, null);

-- Spots: members book these in the app; Aerobics is walk-in.
insert into public.gym_classes (gym_id, weekday, starts_at, minutes, name, coach, spots)
select '10000000-0000-4000-8000-000000000001', d, c.starts_at::time, c.minutes, c.name, c.coach, c.spots
from (values
  ('06:30', 60, 'Boxing basics', 'Ko Zaw', array[2, 4, 6], 12),
  ('18:00', 60, 'Aerobics', 'Ma Hnin', array[1, 3, 5], null),
  ('18:30', 45, 'Zumba', 'Ma Hnin', array[2, 4], 20),
  ('08:00', 60, 'Yoga', 'Daw Khin', array[6, 7], 8)
) as c(starts_at, minutes, name, coach, days, spots), unnest(c.days) as d;

-- A fixed check-in code for the demo (real gyms get a random one).
update public.gym_checkin_codes set code = 'BAHAN234' where gym_id = '10000000-0000-4000-8000-000000000001';

-- Exercises
insert into public.exercises (id, gym_id, name, name_my, muscle) values
  ('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Barbell Squat', 'ဘားဘဲလ် စကွပ်', 'legs'),
  ('40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Bench Press', 'ဘင့်ချ် ပရက်စ်', 'chest'),
  ('40000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Deadlift', 'ဒက်လစ်ဖ်', 'back'),
  ('40000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'Overhead Press', 'ခေါင်းပေါ် တွန်းမ', 'shoulders'),
  ('40000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', 'Barbell Row', 'ဘားဘဲလ် ရိုး', 'back'),
  ('40000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', 'Pull-up', 'ချိတ်ဆွဲ', 'back'),
  ('40000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001', 'Push-up', 'ပုရှ်အပ်', 'chest'),
  ('40000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000001', 'Walking Lunge', 'လမ်းလျှောက် လန့်ချ်', 'legs'),
  ('40000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000001', 'Dumbbell Curl', 'ဒမ်ဘဲလ် ကာ', 'arms'),
  ('40000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000001', 'Triceps Dips', 'ထရိုင်ဆက်ပ် ဒစ်', 'arms'),
  ('40000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000001', 'Plank', 'ပလန့်ခ်', 'core'),
  ('40000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000001', 'Treadmill Run', 'ပြေးစက်', 'cardio');

-- Plans (exercise ids: 01 squat, 02 bench, 03 deadlift, 04 ohp, 05 row, 06 pull-up,
-- 07 push-up, 08 lunge, 09 curl, 10 dips, 11 plank, 12 treadmill)
insert into public.plans (id, gym_id, name, level, days) values
  ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Beginner Full Body', 'beginner', '[
    {"title": "Day A", "items": [
      {"exerciseId": "40000000-0000-4000-8000-000000000001", "sets": 3, "reps": "8-10"},
      {"exerciseId": "40000000-0000-4000-8000-000000000002", "sets": 3, "reps": "8-10"},
      {"exerciseId": "40000000-0000-4000-8000-000000000005", "sets": 3, "reps": "10"},
      {"exerciseId": "40000000-0000-4000-8000-000000000011", "sets": 3, "reps": "30s"}]},
    {"title": "Day B", "items": [
      {"exerciseId": "40000000-0000-4000-8000-000000000003", "sets": 3, "reps": "5"},
      {"exerciseId": "40000000-0000-4000-8000-000000000004", "sets": 3, "reps": "8"},
      {"exerciseId": "40000000-0000-4000-8000-000000000006", "sets": 3, "reps": "max"},
      {"exerciseId": "40000000-0000-4000-8000-000000000008", "sets": 3, "reps": "12"}]},
    {"title": "Cardio + Core", "items": [
      {"exerciseId": "40000000-0000-4000-8000-000000000012", "sets": 1, "reps": "20 min"},
      {"exerciseId": "40000000-0000-4000-8000-000000000011", "sets": 3, "reps": "45s"},
      {"exerciseId": "40000000-0000-4000-8000-000000000007", "sets": 3, "reps": "15"}]}
  ]'),
  ('50000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Push / Pull / Legs', 'intermediate', '[
    {"title": "Push", "items": [
      {"exerciseId": "40000000-0000-4000-8000-000000000002", "sets": 4, "reps": "6-8"},
      {"exerciseId": "40000000-0000-4000-8000-000000000004", "sets": 3, "reps": "8-10"},
      {"exerciseId": "40000000-0000-4000-8000-000000000010", "sets": 3, "reps": "10-12"}]},
    {"title": "Pull", "items": [
      {"exerciseId": "40000000-0000-4000-8000-000000000003", "sets": 3, "reps": "5"},
      {"exerciseId": "40000000-0000-4000-8000-000000000006", "sets": 4, "reps": "8"},
      {"exerciseId": "40000000-0000-4000-8000-000000000005", "sets": 3, "reps": "10"},
      {"exerciseId": "40000000-0000-4000-8000-000000000009", "sets": 3, "reps": "12"}]},
    {"title": "Legs", "items": [
      {"exerciseId": "40000000-0000-4000-8000-000000000001", "sets": 4, "reps": "6-8"},
      {"exerciseId": "40000000-0000-4000-8000-000000000008", "sets": 3, "reps": "12"},
      {"exerciseId": "40000000-0000-4000-8000-000000000011", "sets": 3, "reps": "60s"}]}
  ]');

-- People (profile ids: 01 owner, 02 Thiri, 03 Htet, 04 Paing, 05 Su Myat, 06 Nay Lin, 07 Thura, 08 Ei Mon,
-- 09 Ma Hnin, front-desk staff)
insert into public.profiles
  (id, gym_id, auth_user_id, role, name, phone, created_at, membership_end, plan_id, plan_day, goal, goal_weight_kg, height_cm)
values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001',
   'owner', 'Ko Zaw', '09 123 456 789', now() - interval '200 days', null, null, 0, null, null, null),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002',
   'member', 'Ma Thiri', '09 250 111 222', now() - interval '90 days', now() + interval '42 days',
   '50000000-0000-4000-8000-000000000001', 1, 'Lose 5 kg before Thingyan', 55, 158),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000003',
   'member', 'Ko Htet', '09 420 333 444', now() - interval '60 days', now() + interval '3 days',
   '50000000-0000-4000-8000-000000000002', 0, 'Bench 80 kg', 75, 172),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000004',
   'member', 'Aung Paing', '09 790 555 666', now() - interval '40 days', now() - interval '5 days',
   '50000000-0000-4000-8000-000000000001', 2, null, null, 168),
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', null,
   'member', 'Su Myat', '09 960 777 888', now() - interval '20 days', now() + interval '6 days', null, 0, null, null, 160),
  ('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', null,
   'member', 'Nay Lin', '09 455 999 000', now() - interval '10 days', now() + interval '150 days',
   '50000000-0000-4000-8000-000000000002', 1, 'Gain 4 kg muscle', null, 175),
  ('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000001', null,
   'member', 'Thura', '09 430 222 111', now() - interval '4 days', now() + interval '26 days',
   '50000000-0000-4000-8000-000000000001', 0, null, null, 170),
  ('20000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000001', null,
   'member', 'Ei Mon', '09 795 444 333', now() - interval '10 days', now() + interval '80 days',
   null, 0, 'Run 5 km without stopping', null, 155),
  ('20000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000009',
   'staff', 'Ma Hnin', '09 450 888 999', now() - interval '150 days', null, null, 0, null, null, null);

insert into public.payments (gym_id, member_id, amount, method, months, paid_at) values
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', 135000, 'kbzpay', 3, now() - interval '48 days'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', 50000, 'cash', 1, now() - interval '27 days'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000005', 50000, 'wavepay', 1, now() - interval '24 days'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000006', 250000, 'kbzpay', 6, now() - interval '30 days'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000007', 50000, 'kbzpay', 1, now() - interval '4 days'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000008', 135000, 'wavepay', 3, now() - interval '10 days');

insert into public.body_logs (gym_id, member_id, date, weight_kg, waist_cm) values
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', now() - interval '42 days', 61.5, 80),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', now() - interval '28 days', 60.2, 78),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', now() - interval '14 days', 59.4, 77),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', now() - interval '2 days', 58.6, 76);

insert into public.food_logs (gym_id, member_id, date, meal, name, kcal) values
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002',
   (now() at time zone 'Asia/Yangon')::date, 'breakfast', 'Mohinga', 450);

insert into public.posts (id, gym_id, author_id, kind, text, created_at) values
  ('60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002',
   'progress', '3 kg down in 6 weeks! 💪 Thank you Coach Zaw.', now() - interval '2.4 hours'),
  ('60000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000006',
   'food', 'Lunch: rice, chicken curry, and lots of vegetables. High protein day.', now() - interval '14.4 hours'),
  ('60000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003',
   'goal', 'Goal for this month: 80 kg bench press. Who wants to train with me?', now() - interval '2 days');

insert into public.post_likes (post_id, profile_id) values
  ('60000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003'),
  ('60000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000006'),
  ('60000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002');

insert into public.comments (post_id, author_id, text, created_at) values
  ('60000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', 'Respect! 🔥', now() - interval '1.2 hours');

insert into public.announcements (gym_id, title, body, created_at) values
  ('10000000-0000-4000-8000-000000000001', 'New opening hours',
   'From next week the gym opens 5:30 AM – 9:30 PM every day.', now() - interval '1 day');

insert into public.check_ins (gym_id, member_id, at) values
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', now() - interval '1 minute'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000006', now() - interval '2 minutes');

-- Earlier visits (never today), for streaks, the leaderboard and the owner's report. Times
-- follow a typical gym day (early morning, lunch, after work), the same pattern as src/data/seed.ts.
insert into public.check_ins (gym_id, member_id, at)
select '10000000-0000-4000-8000-000000000001', v.member_id::uuid,
  ((now() at time zone 'Asia/Yangon')::date - d
    + make_interval(hours => (array[6,6,7,7,8,12,17,17,18,18,18,19,19,20])[1 + (d * 3 + v.k) % 14], mins => (d * 7) % 50)
  )::timestamp at time zone 'Asia/Yangon'
from (values
  ('20000000-0000-4000-8000-000000000002', array[1,3,5,8,10,12,15,17,19,22,24,26,29,31], 0),
  ('20000000-0000-4000-8000-000000000003', array[2,5,9,12,16,23], 1),
  ('20000000-0000-4000-8000-000000000004', array[9,12,20,27], 2),
  ('20000000-0000-4000-8000-000000000005', array[3,10,17], 3),
  ('20000000-0000-4000-8000-000000000006', array[1,2,4,6,7,9], 4),
  ('20000000-0000-4000-8000-000000000007', array[1,2,3], 5),
  ('20000000-0000-4000-8000-000000000008', array[4,8], 6)
) as v (member_id, days, k), unnest(v.days) as d;

-- Nay Lin's account checked in today from a phone it never used: on Home > Shared accounts?
-- His earlier visits were from his own phone. Same as src/data/seed.ts.
update public.check_ins set device_id = 'seed-phone-naylin' where member_id = '20000000-0000-4000-8000-000000000006';
update public.check_ins set device_id = 'seed-phone-friend', new_phone = true
 where member_id = '20000000-0000-4000-8000-000000000006' and at > now() - interval '1 hour';

-- Past workouts with the weights lifted (kg by exercise number: 01 squat, 02 bench, 03 deadlift,
-- 04 ohp, 05 row, 08 lunge, 09 curl), finished 45 minutes after that day's visit. Same rows as src/data/seed.ts.
insert into public.workout_logs (gym_id, member_id, plan_id, day_index, completed, weights, done_at)
select '10000000-0000-4000-8000-000000000001', w.member_id::uuid, w.plan_id::uuid, w.day_index,
  array(select x->>'exerciseId' from jsonb_array_elements(pl.days -> w.day_index -> 'items') x),
  coalesce((select jsonb_object_agg('40000000-0000-4000-8000-0000000000' || key, value) from jsonb_each(w.kg)), '{}'),
  ((now() at time zone 'Asia/Yangon')::date - w.d
    + make_interval(hours => (array[6,6,7,7,8,12,17,17,18,18,18,19,19,20])[1 + (w.d * 3 + w.k) % 14], mins => (w.d * 7) % 50 + 45)
  )::timestamp at time zone 'Asia/Yangon'
from (values
  ('20000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001', 19, 1, '{"03": 40, "04": 12.5, "08": 8}'::jsonb, 0),
  ('20000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001', 17, 2, '{}', 0),
  ('20000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001', 15, 0, '{"01": 30, "02": 20, "05": 20}', 0),
  ('20000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001', 12, 1, '{"03": 45, "04": 15, "08": 10}', 0),
  ('20000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001', 10, 2, '{}', 0),
  ('20000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001', 8, 0, '{"01": 32.5, "02": 22.5, "05": 22.5}', 0),
  ('20000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001', 5, 1, '{"03": 47.5, "04": 15, "08": 10}', 0),
  ('20000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001', 3, 2, '{}', 0),
  ('20000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001', 1, 0, '{"01": 35, "02": 22.5, "05": 25}', 0),
  ('20000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000002', 23, 0, '{"02": 70, "04": 40}', 1),
  ('20000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000002', 16, 1, '{"03": 100, "05": 60, "09": 12}', 1),
  ('20000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000002', 12, 2, '{"01": 85, "08": 16}', 1),
  ('20000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000002', 9, 0, '{"02": 75, "04": 42.5}', 1),
  ('20000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000002', 5, 1, '{"03": 105, "05": 62.5, "09": 14}', 1),
  ('20000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000002', 2, 2, '{"01": 90, "08": 18}', 1)
) as w(member_id, plan_id, d, day_index, kg, k)
join public.plans pl on pl.id = w.plan_id::uuid;

-- Ei Mon paused her membership 3 days ago for 14 days (family visit). Same as src/data/seed.ts.
update public.profiles set paused_until = (now() at time zone 'Asia/Yangon')::date + 10
  where id = '20000000-0000-4000-8000-000000000008';
insert into public.membership_pauses (gym_id, member_id, starts, ends, days, reason) values
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000008',
   (now() at time zone 'Asia/Yangon')::date - 3, (now() at time zone 'Asia/Yangon')::date + 10, 14, 'Visiting family in Mandalay');

-- Ma Hnin (front desk) sent Aung Paing a renewal reminder on Viber yesterday. Same as src/data/seed.ts.
insert into public.reminders (gym_id, member_id, sent_by, channel, created_at) values
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000004',
   '20000000-0000-4000-8000-000000000009', 'viber', now() - interval '1 day');

-- Ma Hnin's salary and morning shift (clocking in after 06:00 counts as late). Same as src/data/seed.ts.
insert into public.staff_pay (staff_id, gym_id, salary, shift_start) values
  ('20000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000001', 250000, '06:00');
