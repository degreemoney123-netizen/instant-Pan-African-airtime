function createSupabaseClient() {
  const SUPABASE_URL =
    import.meta.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    "https://pznjskschkibdlsignku.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    "sb_publishable_N09vuRuWdCdobeQzUBSkcw_2wOPhCAB";

  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    const missing = [
      !SUPABASE_URL ? "VITE_SUPABASE_URL" : null,
      !SUPABASE_PUBLISHABLE_KEY ? "VITE_SUPABASE_PUBLISHABLE_KEY" : null,
    ].filter(Boolean);
    const message = `Missing Supabase environment variable(s): ${missing.join(", ")}. Connect Lovable Cloud or configure your Vite/Supabase environment variables.`;
    console.error(`[Supabase] ${message}`);
    throw new Error(message);
  }

  const authStorage =
    brokeredPreviewStorage() ??
    (typeof localStorage !== "undefined" ? localStorage : undefined);

  return createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: {
      fetch: createSupabaseFetch(SUPABASE_PUBLISHABLE_KEY),
    },
    auth: {
      storage: authStorage,
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}
