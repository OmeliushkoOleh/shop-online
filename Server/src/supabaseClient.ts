import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

if (!supabaseUrl || !supabaseSecretKey) {
  throw new Error("Проверьте файл .env: отсутствуют ключи Supabase!");
}

export const supabase = createClient(supabaseUrl, supabaseSecretKey);
