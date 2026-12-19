
import { createClient } from "@supabase/supabase-js";
import { config } from "./config.js";

if (!config.SUPABASE_URL || !config.SUPABASE_SECRET_KEY) {
  throw new Error("Supabase credentials are missing from .env");
}

const supabase = createClient(
  config.SUPABASE_URL,
  config.SUPABASE_SECRET_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

export default supabase;
