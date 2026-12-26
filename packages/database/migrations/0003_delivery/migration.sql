-- Delivery has its own schema so a worker never needs control identity tables.
CREATE SCHEMA delivery;
CREATE TABLE delivery.job (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 org uuid NOT NULL REFERENCES "Organization"(id),
 project uuid NOT NULL,
 environment uuid NOT NULL,
 target uuid REFERENCES "Environment"(id) ON DELETE SET NULL,
 stage text NOT NULL,
 actor uuid NOT NULL REFERENCES "User"(id),
 request uuid NOT NULL,
 template text NOT NULL DEFAULT 'campusflow-v1',
 previous uuid REFERENCES delivery.job(id),
 state text NOT NULL DEFAULT 'QUEUED' CHECK (state IN ('QUEUED','VALIDATING','AWAITING_APPROVAL','FAILED','CANCELLED')),
 attempt integer NOT NULL DEFAULT 1,
 created timestamptz NOT NULL DEFAULT now(),
 expires timestamptz NOT NULL DEFAULT now()+interval '30 minutes',
 UNIQUE(org,actor,request),
 CHECK (target IS NOT NULL OR state IN ('FAILED','CANCELLED'))
);
CREATE UNIQUE INDEX active_environment ON delivery.job (environment) WHERE state IN ('QUEUED','VALIDATING','AWAITING_APPROVAL');
CREATE INDEX job_history ON delivery.job(org,project,created DESC);
CREATE TABLE delivery.history (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 job uuid NOT NULL REFERENCES delivery.job(id),
 state text NOT NULL,
 note text NOT NULL,
 created timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX history_job ON delivery.history(job,seq);
CREATE TABLE delivery.outbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 job uuid NOT NULL REFERENCES delivery.job(id),
 attempt integer NOT NULL,
 dead boolean NOT NULL DEFAULT false,
 due timestamptz NOT NULL DEFAULT now(),
 published timestamptz,
 processed timestamptz,
 UNIQUE(job,attempt,dead)
);
CREATE INDEX pending_event ON delivery.outbox(due) WHERE published IS NULL;
