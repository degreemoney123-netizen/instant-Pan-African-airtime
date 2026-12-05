CREATE OR REPLACE FUNCTION public.lookup_order(p_reference text, p_recipient text DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT jsonb_build_object('reference', reference, 'order_id', order_id, 'item', item, 'amount', amount, 'currency', currency, 'country', country, 'status', status, 'paid_at', paid_at, 'created_at', created_at, 'recipient', left(recipient, 3) || '•••••' || right(recipient, 2))
 FROM public.orders WHERE reference = p_reference AND length(p_reference) BETWEEN 6 AND 64
 AND (user_id = (select auth.uid()) OR recipient = p_recipient OR (p_recipient IS NULL AND reference ~ '^FD-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')) LIMIT 1;
$$;
DROP INDEX IF EXISTS public.wallet_transactions_owner_created_idx;