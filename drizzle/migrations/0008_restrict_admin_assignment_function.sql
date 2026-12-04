REVOKE EXECUTE ON FUNCTION public.grant_fastdata_admin() FROM public, anon, authenticated;

DROP INDEX IF EXISTS public.wallet_transactions_user_id_created_at_idx;