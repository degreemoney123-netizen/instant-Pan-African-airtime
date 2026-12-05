INSERT INTO public.user_roles (user_id, role)
SELECT user_id, 'vendor'::public.app_role FROM public.vendor_wallets
ON CONFLICT (user_id, role) DO NOTHING;
CREATE OR REPLACE FUNCTION public.can_use_vendor_wallet()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = (select auth.uid()) AND role IN ('vendor', 'admin'));
$$;
REVOKE ALL ON FUNCTION public.can_use_vendor_wallet() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_use_vendor_wallet() TO authenticated, service_role;
ALTER POLICY vendor_wallets_select_own ON public.vendor_wallets TO authenticated USING (((select auth.uid()) = user_id AND (select public.can_use_vendor_wallet())) OR (select public.has_role((select auth.uid()), 'admin')));
ALTER POLICY wallet_tx_select_own ON public.wallet_transactions TO authenticated USING (((select auth.uid()) = user_id AND (select public.can_use_vendor_wallet())) OR (select public.has_role((select auth.uid()), 'admin')));
ALTER POLICY vendor_referrals_select_own ON public.vendor_referrals TO authenticated USING ((((select auth.uid()) = referrer_id OR (select auth.uid()) = referred_id) AND (select public.can_use_vendor_wallet())) OR (select public.has_role((select auth.uid()), 'admin')));
CREATE OR REPLACE FUNCTION public.lookup_order(p_reference text, p_recipient text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT jsonb_build_object('reference', reference, 'order_id', order_id, 'item', item, 'amount', amount, 'currency', currency, 'country', country, 'status', status, 'paid_at', paid_at, 'created_at', created_at, 'recipient', left(recipient, 3) || '•••••' || right(recipient, 2))
 FROM public.orders
 WHERE reference = p_reference AND length(p_reference) BETWEEN 6 AND 64
 AND ((user_id = (select auth.uid())) OR recipient = p_recipient OR (reference ~ '^FD-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
 LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.lookup_order(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lookup_order(text, text) TO anon, authenticated, service_role;
REVOKE INSERT, UPDATE, DELETE ON public.orders FROM anon, authenticated;
REVOKE ALL ON public.vendor_wallets, public.wallet_transactions, public.vendor_referrals FROM anon;
GRANT SELECT ON public.vendor_wallets, public.wallet_transactions, public.vendor_referrals TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM anon, authenticated;
CREATE INDEX IF NOT EXISTS vendor_referrals_referrer_idx ON public.vendor_referrals(referrer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wallet_transactions_owner_created_idx ON public.wallet_transactions(user_id, created_at DESC);
COMMENT ON FUNCTION public.lookup_order(text, text) IS 'Single masked order only: verified owner, matching reference and recipient, or cryptographically random checkout reference capability. Never returns phone-wide history.';