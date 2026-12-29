
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
console.log('Supabase URL:', import.meta.env.VITE_SUPABASE_URL);
console.log('Supabase Key Available:', !!import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
if (!supabaseUrl || !supabaseKey) {
  throw new Error('Supabase environment variables missing');
}

export const supabase = createClient(
  supabaseUrl,
  supabaseKey
);
