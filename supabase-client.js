import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabaseUrl = "https://fxojvsbhopqkrfiitnpf.supabase.co";
const supabasePublishableKey = "sb_publishable_L2up96AdOpe9_q5-3HcxkA_AMxP4Ph5";

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});
