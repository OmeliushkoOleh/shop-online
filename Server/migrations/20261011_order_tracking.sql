ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS "isChecked" boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "isProcessed" boolean NOT NULL DEFAULT false;