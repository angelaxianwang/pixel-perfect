-- Shortlist schema. All access goes through server functions (service role);
-- RLS is enabled with no public policies so tallies stay hidden server-side.

CREATE TABLE public.trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  title text NOT NULL,
  occasion text NOT NULL,
  date_start date,
  date_end date,
  group_size int NOT NULL CHECK (group_size BETWEEN 2 AND 40),
  home_cities text NOT NULL DEFAULT '',
  budget_per_person int NOT NULL CHECK (budget_per_person > 0),
  hard_nos text NOT NULL DEFAULT '',
  final_option_id uuid,
  final_checklist jsonb,
  locked_at timestamptz,
  is_demo boolean NOT NULL DEFAULT false,
  is_template boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.trips TO service_role;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
  token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  is_organizer boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX members_trip_name_unique ON public.members (trip_id, lower(name));
GRANT ALL ON public.members TO service_role;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  number int NOT NULL,
  deadline timestamptz NOT NULL,
  closed_at timestamptz,
  close_reason text,
  ai_summary text,
  change_summary text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (trip_id, number)
);
GRANT ALL ON public.rounds TO service_role;
ALTER TABLE public.rounds ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  round_id uuid NOT NULL REFERENCES public.rounds(id) ON DELETE CASCADE,
  position int NOT NULL DEFAULT 0,
  kind text NOT NULL DEFAULT '',
  name text NOT NULL,
  pitch text NOT NULL,
  cost_per_person int NOT NULL,
  cost_includes text NOT NULL DEFAULT '',
  travel_effort text NOT NULL DEFAULT '',
  best_for text NOT NULL DEFAULT '',
  watch_out_for text NOT NULL DEFAULT '',
  change_note text,
  based_on_option_id uuid,
  eliminated boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.options TO service_role;
ALTER TABLE public.options ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.ballots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id uuid NOT NULL REFERENCES public.rounds(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  approvals uuid[] NOT NULL DEFAULT '{}',
  star_option_id uuid NOT NULL,
  veto_option_id uuid,
  veto_reason text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (round_id, member_id),
  CHECK (veto_option_id IS NULL OR char_length(btrim(coalesce(veto_reason, ''))) >= 3)
);
-- One veto per member per trip (members belong to exactly one trip).
CREATE UNIQUE INDEX ballots_one_veto_per_member ON public.ballots (member_id) WHERE veto_option_id IS NOT NULL;
GRANT ALL ON public.ballots TO service_role;
ALTER TABLE public.ballots ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id uuid NOT NULL REFERENCES public.rounds(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  option_id uuid NOT NULL REFERENCES public.options(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 140),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (member_id, option_id)
);
GRANT ALL ON public.comments TO service_role;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;

CREATE INDEX ON public.members (trip_id);
CREATE INDEX ON public.rounds (trip_id);
CREATE INDEX ON public.options (round_id);
CREATE INDEX ON public.ballots (round_id);
CREATE INDEX ON public.comments (round_id);

-- ---------------------------------------------------------------
-- Demo template: 6-person bachelorette weekend, round 1 fully voted.
-- "Try the demo" clones this into a fresh trip per visitor.
-- ---------------------------------------------------------------
INSERT INTO public.trips (id, code, title, occasion, date_start, date_end, group_size, home_cities, budget_per_person, hard_nos, is_template)
VALUES ('00000000-0000-4000-a000-000000000001', 'demo-template', 'Jess''s Bachelorette',
  'Bachelorette weekend for Jess: dancing, great food, one fancy dinner, nothing too exhausting.',
  '2027-04-16', '2027-04-18', 6, 'New York, Boston, Philadelphia', 900,
  'No camping. No red-eye flights. Nothing over $1,000 all-in.', true);

INSERT INTO public.members (id, trip_id, name, is_organizer) VALUES
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000001', 'Maya', true),
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-a000-000000000001', 'Jess', false),
  ('00000000-0000-4000-b000-000000000003', '00000000-0000-4000-a000-000000000001', 'Priya', false),
  ('00000000-0000-4000-b000-000000000004', '00000000-0000-4000-a000-000000000001', 'Sam', false),
  ('00000000-0000-4000-b000-000000000005', '00000000-0000-4000-a000-000000000001', 'Lena', false),
  ('00000000-0000-4000-b000-000000000006', '00000000-0000-4000-a000-000000000001', 'Tori', false);

INSERT INTO public.rounds (id, trip_id, number, deadline, closed_at, close_reason, ai_summary) VALUES
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-a000-000000000001', 1,
   now() + interval '20 hours', now() - interval '1 hour', 'all_voted',
   'New Orleans and Nashville tied at 9 points; New Orleans ranks first on lower cost ($690 vs $780). 5 of 6 are in on each. Sam vetoed the Adirondacks over the 6-hour drive, so it''s out. Tori finds Nashville a bit cliché; Sam would skip the swamp tour.');

INSERT INTO public.options (id, trip_id, round_id, position, kind, name, pitch, cost_per_person, cost_includes, travel_effort, best_for, watch_out_for) VALUES
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-c000-000000000001', 0,
   'Crowd-pleaser', 'Nashville Honky-Tonk Weekend', 'Boots, live music on every corner, and a party bus to tie it together.',
   780, 'Round-trip flights, 2 nights shared Airbnb, party bus, 2 group dinners', '~2h direct flight from all three cities', 'Dancing and live music', 'Lower Broadway is packed with other bachelorettes on weekends'),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-c000-000000000001', 1,
   'Value pick', 'Adirondacks Lake House', 'A big cozy house on the water: hot tub, board games, and a long lazy brunch.',
   420, '2 nights lake house, groceries, split car rental and gas', '5-6h drive each way', 'Low-key bonding on a budget', 'Long drive eats into a 2-night weekend'),
  ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-c000-000000000001', 2,
   'Splurge', 'Miami Beach Cabana Weekend', 'Boutique hotel, a reserved cabana day, and one very fancy dinner.',
   960, 'Round-trip flights, 2 nights boutique hotel (shared rooms), cabana rental, 1 tasting dinner', '~3h direct flight', 'Sun and a glam night out', 'Drinks and cover charges can push this past the $1,000 cap'),
  ('00000000-0000-4000-d000-000000000004', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-c000-000000000001', 3,
   'Wildcard', 'New Orleans Jazz & Brunch', 'Jazz brunches, a second-line parade, and the best food of any option.',
   690, 'Round-trip flights, 2 nights guesthouse, jazz brunch, swamp tour', '~3h direct flight', 'Food lovers and late nights', 'Humid in spring; nights can run very late');

INSERT INTO public.ballots (round_id, member_id, approvals, star_option_id, veto_option_id, veto_reason, submitted_at) VALUES
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000001',
   ARRAY['00000000-0000-4000-d000-000000000001','00000000-0000-4000-d000-000000000004']::uuid[], '00000000-0000-4000-d000-000000000004', NULL, NULL, now() - interval '3 hours'),
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000002',
   ARRAY['00000000-0000-4000-d000-000000000001','00000000-0000-4000-d000-000000000003','00000000-0000-4000-d000-000000000004']::uuid[], '00000000-0000-4000-d000-000000000001', NULL, NULL, now() - interval '3 hours'),
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000003',
   ARRAY['00000000-0000-4000-d000-000000000002','00000000-0000-4000-d000-000000000004']::uuid[], '00000000-0000-4000-d000-000000000002', NULL, NULL, now() - interval '2 hours'),
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000004',
   ARRAY['00000000-0000-4000-d000-000000000001','00000000-0000-4000-d000-000000000004']::uuid[], '00000000-0000-4000-d000-000000000001',
   '00000000-0000-4000-d000-000000000002', 'The 6-hour drive each way eats half the weekend.', now() - interval '2 hours'),
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000005',
   ARRAY['00000000-0000-4000-d000-000000000001','00000000-0000-4000-d000-000000000003']::uuid[], '00000000-0000-4000-d000-000000000003', NULL, NULL, now() - interval '90 minutes'),
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000006',
   ARRAY['00000000-0000-4000-d000-000000000001','00000000-0000-4000-d000-000000000004','00000000-0000-4000-d000-000000000002']::uuid[], '00000000-0000-4000-d000-000000000004', NULL, NULL, now() - interval '1 hour');

UPDATE public.options SET eliminated = true WHERE id = '00000000-0000-4000-d000-000000000002';

INSERT INTO public.comments (round_id, member_id, option_id, body) VALUES
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000002', '00000000-0000-4000-d000-000000000001', 'Line dancing in boots is my dream. Just not the most crowded bar, please.'),
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000004', '00000000-0000-4000-d000-000000000004', 'Love it, but can we skip the swamp tour? Gators are a no from me.'),
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000005', '00000000-0000-4000-d000-000000000003', 'Worth it if we find a hotel deal. Cabana day = yes.'),
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000003', '00000000-0000-4000-d000-000000000004', 'The food here is unreal. Beignets every morning.'),
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000006', '00000000-0000-4000-d000-000000000001', 'Fun, but it feels like every bachelorette ever. Something less cliché?'),
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-d000-000000000004', 'Easy flights for everyone and comfortably under budget.');
