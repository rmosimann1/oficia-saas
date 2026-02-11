ALTER TABLE "public"."oficios"
ADD COLUMN "status" text NOT NULL DEFAULT 'ativo',
ADD CONSTRAINT "oficios_status_check" CHECK (status IN ('ativo', 'cancelado'));
