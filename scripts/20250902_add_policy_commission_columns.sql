-- Add commission tracking columns on policies for dashboard aggregation
ALTER TABLE IF EXISTS public.policies
    ADD COLUMN IF NOT EXISTS commission_amount NUMERIC DEFAULT 0,
    ADD COLUMN IF NOT EXISTS commission_received NUMERIC DEFAULT 0,
    ADD COLUMN IF NOT EXISTS commission_date DATE NULL;
