import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/useAuth";

export function useAccess() {
  const { user, session, loading } = useAuth();
  const roles = useQuery({
    queryKey: ["access-roles", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
      if (error) throw error;
      return data?.map((row) => row.role) ?? [];
    },
  });
  const isAdmin = Boolean(user && roles.data?.includes("admin"));
  return { session, isAdmin, isVendor: Boolean(user && (isAdmin || roles.data?.includes("vendor"))), loading: loading || Boolean(user && roles.isPending) };
}