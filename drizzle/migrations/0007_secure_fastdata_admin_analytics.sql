CREATE OR REPLACE FUNCTION public.grant_fastdata_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL
     AND lower(COALESCE(NEW.email, '')) = 'degreemoney123@gmail.com' THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'admin')
    ON CONFLICT DO NOTHING;
  ELSIF TG_OP = 'UPDATE'
        AND lower(COALESCE(OLD.email, '')) = 'degreemoney123@gmail.com' THEN
    DELETE FROM public.user_roles
    WHERE user_id = NEW.id AND role = 'admin';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_fastdata_admin ON auth.users;
CREATE TRIGGER on_auth_user_fastdata_admin
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.grant_fastdata_admin();

DROP TRIGGER IF EXISTS on_auth_user_fastdata_admin_updated ON auth.users;
CREATE TRIGGER on_auth_user_fastdata_admin_updated
AFTER UPDATE OF email, email_confirmed_at ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.grant_fastdata_admin();

INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'
FROM auth.users
WHERE lower(email) = 'degreemoney123@gmail.com'
  AND email_confirmed_at IS NOT NULL
ON CONFLICT DO NOTHING;

DROP POLICY IF EXISTS orders_select_own ON public.orders;
CREATE POLICY orders_select_own ON public.orders
FOR SELECT TO authenticated
USING (
  (select auth.uid()) = user_id
  OR (select public.has_role((select auth.uid()), 'admin'))
);

DROP POLICY IF EXISTS vendor_wallets_select_own ON public.vendor_wallets;
CREATE POLICY vendor_wallets_select_own ON public.vendor_wallets
FOR SELECT TO authenticated
USING (
  (select auth.uid()) = user_id
  OR (select public.has_role((select auth.uid()), 'admin'))
);

DROP POLICY IF EXISTS wallet_tx_select_own ON public.wallet_transactions;
CREATE POLICY wallet_tx_select_own ON public.wallet_transactions
FOR SELECT TO authenticated
USING (
  (select auth.uid()) = user_id
  OR (select public.has_role((select auth.uid()), 'admin'))
);

DROP POLICY IF EXISTS vendor_referrals_select_own ON public.vendor_referrals;
CREATE POLICY vendor_referrals_select_own ON public.vendor_referrals
FOR SELECT TO authenticated
USING (
  (select auth.uid()) = referrer_id
  OR (select auth.uid()) = referred_id
  OR (select public.has_role((select auth.uid()), 'admin'))
);

DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
FOR SELECT TO authenticated
USING (
  (select auth.uid()) = id
  OR (select public.has_role((select auth.uid()), 'admin'))
);

CREATE INDEX IF NOT EXISTS orders_user_id_created_at_idx
ON public.orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wallet_transactions_user_id_created_at_idx
ON public.wallet_transactions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS vendor_referrals_referrer_id_idx
ON public.vendor_referrals (referrer_id);
CREATE INDEX IF NOT EXISTS vendor_referrals_referred_id_idx
ON public.vendor_referrals (referred_id);

CREATE OR REPLACE FUNCTION public.get_admin_analytics()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result jsonb;
BEGIN
  IF (select auth.uid()) IS NULL
     OR NOT public.has_role((select auth.uid()), 'admin') THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  WITH vendor_ids AS (
    SELECT user_id FROM public.vendor_wallets
    UNION
    SELECT user_id FROM public.wallet_transactions
    UNION
    SELECT referrer_id FROM public.vendor_referrals
    UNION
    SELECT referred_id FROM public.vendor_referrals
  ), vendor_order_stats AS (
    SELECT
      user_id,
      count(*)::int AS order_count,
      COALESCE(sum(amount) FILTER (
        WHERE status IN ('Paid & Processing', 'Delivered', 'Completed')
      ), 0) AS total_sales
    FROM public.orders
    WHERE provider = 'wallet' AND user_id IS NOT NULL
    GROUP BY user_id
  )
  SELECT jsonb_build_object(
    'generatedAt', now(),
    'totalOrders', (SELECT count(*)::int FROM public.orders),
    'paidOrders', (SELECT count(*)::int FROM public.orders WHERE status IN ('Paid & Processing', 'Delivered', 'Completed')),
    'pendingOrders', (SELECT count(*)::int FROM public.orders WHERE status NOT IN ('Paid & Processing', 'Delivered', 'Completed')),
    'vendorCount', (SELECT count(*)::int FROM vendor_ids),
    'revenue', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'currency', totals.currency,
        'amount', totals.amount
      ) ORDER BY totals.currency), '[]'::jsonb)
      FROM (
        SELECT currency, sum(amount) AS amount
        FROM public.orders
        WHERE status IN ('Paid & Processing', 'Delivered', 'Completed')
        GROUP BY currency
      ) totals
    ),
    'payouts', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'currency', totals.currency,
        'amount', totals.amount
      ) ORDER BY totals.currency), '[]'::jsonb)
      FROM (
        SELECT currency, sum(balance) AS amount
        FROM public.vendor_wallets
        GROUP BY currency
      ) totals
    ),
    'orders', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'reference', recent.reference,
        'orderId', recent.order_id,
        'recipient', recent.recipient,
        'customerEmail', recent.customer_email,
        'item', recent.item,
        'amount', recent.amount,
        'currency', recent.currency,
        'country', recent.country,
        'status', recent.status,
        'provider', recent.provider,
        'userId', recent.user_id,
        'createdAt', recent.created_at
      ) ORDER BY recent.created_at DESC), '[]'::jsonb)
      FROM (
        SELECT reference, order_id, recipient, customer_email, item, amount,
               currency, country, status, provider, user_id, created_at
        FROM public.orders
        ORDER BY created_at DESC
        LIMIT 100
      ) recent
    ),
    'vendors', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'userId', vendor_list.user_id,
        'name', COALESCE(NULLIF(vendor_list.full_name, ''), vendor_list.email, 'Vendor ' || substr(vendor_list.user_id::text, 1, 8)),
        'email', vendor_list.email,
        'phone', vendor_list.phone,
        'balance', COALESCE(vendor_list.balance, 0),
        'currency', COALESCE(vendor_list.currency, 'GHS'),
        'orderCount', COALESCE(vendor_list.order_count, 0),
        'totalSales', COALESCE(vendor_list.total_sales, 0),
        'joinedAt', vendor_list.joined_at
      ) ORDER BY vendor_list.balance DESC NULLS LAST), '[]'::jsonb)
      FROM (
        SELECT v.user_id, p.full_name, p.email, p.phone, w.balance, w.currency,
               s.order_count, s.total_sales, p.created_at AS joined_at
        FROM vendor_ids v
        LEFT JOIN public.profiles p ON p.id = v.user_id
        LEFT JOIN public.vendor_wallets w ON w.user_id = v.user_id
        LEFT JOIN vendor_order_stats s ON s.user_id = v.user_id
      ) vendor_list
    )
  ) INTO result;

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_admin_analytics() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_analytics() TO authenticated, service_role;