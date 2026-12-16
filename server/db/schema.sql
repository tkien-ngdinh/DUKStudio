-- The seed applies this reset in a transaction against the configured database.
DROP TABLE IF EXISTS
  reminders, selected_photos, photo_selections, previews, staff_jobs, payments, bookings,
  messages, proposals, conversation_extras, conversations, staff_busy_slots,
  studio_settings, catalog_reviews, sample_photos, accessories, package_extras,
  extras, packages, services, rooms, staff, users;

CREATE TABLE users (
  id text PRIMARY KEY,
  username text NOT NULL UNIQUE CHECK (username = lower(username)),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('customer', 'admin', 'staff', 'superadmin')),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE staff (
  user_id text PRIMARY KEY REFERENCES users (id),
  specialty text NOT NULL CHECK (specialty IN ('makeup', 'photographer'))
);

CREATE TABLE rooms (
  id text PRIMARY KEY,
  name text NOT NULL UNIQUE
);

CREATE TABLE services (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL
);

CREATE TABLE packages (
  id text PRIMARY KEY,
  service_id text NOT NULL REFERENCES services (id),
  default_room_id text REFERENCES rooms (id),
  name text NOT NULL,
  price_vnd integer NOT NULL CHECK (price_vnd > 0),
  price_unit text NOT NULL,
  includes text[] NOT NULL,
  makeup_minutes integer NOT NULL CHECK (makeup_minutes >= 0),
  shoot_minutes integer NOT NULL CHECK (shoot_minutes > 0),
  max_select integer NOT NULL CHECK (max_select BETWEEN 1 AND 30)
);

CREATE TABLE extras (
  id text PRIMARY KEY,
  name text NOT NULL
);

CREATE TABLE package_extras (
  package_id text REFERENCES packages (id),
  extra_id text REFERENCES extras (id),
  PRIMARY KEY (package_id, extra_id)
);

CREATE TABLE accessories (
  id text PRIMARY KEY,
  name text NOT NULL,
  price_vnd integer NOT NULL CHECK (price_vnd >= 0),
  unit text NOT NULL,
  description text NOT NULL
);

CREATE TABLE sample_photos (
  id text PRIMARY KEY,
  service_id text NOT NULL REFERENCES services (id),
  title text NOT NULL,
  url text NOT NULL,
  description text NOT NULL
);

CREATE TABLE catalog_reviews (
  id text PRIMARY KEY,
  package_id text NOT NULL REFERENCES packages (id),
  author text NOT NULL,
  stars integer NOT NULL CHECK (stars BETWEEN 1 AND 5),
  body text NOT NULL,
  review_date date NOT NULL
);

CREATE TABLE studio_settings (
  id integer PRIMARY KEY CHECK (id = 1),
  opens_at time NOT NULL,
  closes_at time NOT NULL,
  reminder_hours_before integer NOT NULL CHECK (reminder_hours_before > 0),
  CHECK (opens_at < closes_at)
);

CREATE TABLE staff_busy_slots (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  staff_id text NOT NULL REFERENCES staff (user_id),
  work_date date NOT NULL,
  starts_at time NOT NULL,
  ends_at time NOT NULL,
  reason text NOT NULL,
  CHECK (starts_at < ends_at)
);

CREATE TABLE conversations (
  id text PRIMARY KEY,
  customer_id text NOT NULL REFERENCES users (id),
  package_id text REFERENCES packages (id),
  preferred_date date,
  preferred_time time,
  participant_count integer CHECK (participant_count > 0),
  notes text,
  status text NOT NULL DEFAULT 'Chưa trả lời'
    CHECK (status IN ('Chưa trả lời', 'Đang tư vấn', 'Đã chốt lịch', 'Hoàn thành')),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((package_id IS NULL AND preferred_date IS NULL) OR
         (package_id IS NOT NULL AND preferred_date IS NOT NULL))
);

CREATE TABLE conversation_extras (
  conversation_id text REFERENCES conversations (id),
  extra_id text REFERENCES extras (id),
  PRIMARY KEY (conversation_id, extra_id)
);

CREATE TABLE proposals (
  id text PRIMARY KEY,
  conversation_id text NOT NULL REFERENCES conversations (id),
  shoot_date date NOT NULL,
  shoot_start time NOT NULL,
  shoot_end time NOT NULL,
  photographer_id text REFERENCES staff (user_id),
  makeup_start time,
  makeup_end time,
  makeup_staff_id text REFERENCES staff (user_id),
  room_id text REFERENCES rooms (id),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'agreed', 'declined', 'replaced')),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (shoot_start < shoot_end),
  CHECK ((makeup_start IS NULL AND makeup_end IS NULL) OR
         (makeup_start IS NOT NULL AND makeup_end IS NOT NULL AND makeup_start < makeup_end))
);

CREATE TABLE messages (
  id text PRIMARY KEY,
  conversation_id text NOT NULL REFERENCES conversations (id),
  sender_id text REFERENCES users (id),
  proposal_id text REFERENCES proposals (id),
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE bookings (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code text GENERATED ALWAYS AS ('GS-' || (1023 + id)::text) STORED UNIQUE,
  conversation_id text NOT NULL UNIQUE REFERENCES conversations (id),
  proposal_id text NOT NULL REFERENCES proposals (id),
  customer_id text NOT NULL REFERENCES users (id),
  package_id text NOT NULL REFERENCES packages (id),
  shoot_date date NOT NULL,
  shoot_start time NOT NULL,
  shoot_end time NOT NULL,
  photographer_id text NOT NULL REFERENCES staff (user_id),
  makeup_start time,
  makeup_end time,
  makeup_staff_id text REFERENCES staff (user_id),
  room_id text REFERENCES rooms (id),
  status text NOT NULL DEFAULT 'Chờ cọc 30%'
    CHECK (status IN ('Chờ cọc 30%', 'Đã đặt lịch', 'Đã hủy', 'Hoàn thành')),
  total_vnd integer NOT NULL CHECK (total_vnd > 0),
  deposit_vnd integer NOT NULL CHECK (deposit_vnd >= 0),
  remaining_vnd integer NOT NULL CHECK (remaining_vnd >= 0),
  max_select integer NOT NULL CHECK (max_select BETWEEN 1 AND 30),
  final_link text,
  cancel_reason text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (shoot_start < shoot_end),
  CHECK ((makeup_start IS NULL AND makeup_end IS NULL) OR
         (makeup_start IS NOT NULL AND makeup_end IS NOT NULL AND makeup_start < makeup_end)),
  CHECK (total_vnd = deposit_vnd + remaining_vnd)
);

CREATE TABLE payments (
  txn_ref text PRIMARY KEY,
  booking_id integer NOT NULL REFERENCES bookings (id),
  kind text NOT NULL CHECK (kind IN ('deposit', 'remaining')),
  amount_vnd integer NOT NULL CHECK (amount_vnd > 0),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'failed', 'expired', 'paid', 'paid_unapplied',
                      'received_late', 'reconciliation_pending', 'captured_extra')),
  payment_method text CHECK (payment_method IN ('bank_transfer', 'vnpay', 'momo')),
  redirect_url text,
  expires_at timestamptz,
  -- Signed vnp_PayDate; NULL when the provider sent no valid timestamp.
  provider_paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- When the server received the verified return.
  processed_at timestamptz,
  CHECK (status <> 'paid_unapplied' OR kind = 'deposit')
);

CREATE UNIQUE INDEX payments_one_paid_per_kind
  ON payments (booking_id, kind) WHERE status = 'paid';

CREATE TABLE staff_jobs (
  id text PRIMARY KEY,
  booking_id integer NOT NULL REFERENCES bookings (id),
  staff_id text NOT NULL REFERENCES staff (user_id),
  kind text NOT NULL CHECK (kind IN ('makeup', 'photographer')),
  status text NOT NULL DEFAULT 'Chưa bắt đầu'
    CHECK (status IN ('Chưa bắt đầu', 'Đang làm', 'Hoàn thành')),
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (booking_id, kind)
);

CREATE TABLE previews (
  id text PRIMARY KEY,
  job_id text NOT NULL REFERENCES staff_jobs (id),
  storage_name text NOT NULL UNIQUE,
  content_type text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0),
  uploaded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE photo_selections (
  booking_id integer PRIMARY KEY REFERENCES bookings (id),
  notes text,
  submitted_at timestamptz NOT NULL
);

CREATE TABLE selected_photos (
  booking_id integer REFERENCES photo_selections (booking_id) ON DELETE CASCADE,
  preview_id text REFERENCES previews (id),
  PRIMARY KEY (booking_id, preview_id)
);

CREATE TABLE reminders (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_id integer NOT NULL UNIQUE REFERENCES bookings (id),
  due_at timestamptz NOT NULL,
  sent_at timestamptz
);
