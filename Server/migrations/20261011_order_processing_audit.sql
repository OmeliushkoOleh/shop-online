ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS "processedAt" timestamptz,
  ADD COLUMN IF NOT EXISTS "processedBy" text;