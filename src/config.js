// Public Supabase settings. The anon key is designed to be public: Row Level Security protects the data.
// Never put the service_role key or any LINE secret in this file.
export const SUPABASE_URL = 'https://oihupjxuhvkxjfgjkbmc.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9paHVwanh1aHZreGpmZ2prYm1jIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg1MjEwNTMsImV4cCI6MjExNDA5NzA1M30.TXkxfHpJDMNhK3z7vkWKNmG1zhsiWAQueh09WACDJVQ';
// Supabase JS SDK v2.49.4 (official npm package, dist/umd), served from this site instead of a CDN.
export const SUPABASE_JS_URL = new URL('./vendor/supabase-js-2.49.4.js', import.meta.url).href;
export const LINE_PROVIDER = 'custom:line';
// 'auto' = grade with the AI Edge Function below (Claude by default) when it is deployed and the user is signed in,
// otherwise the built-in mock. 'mock' = always the mock. 'real' = AI only (errors instead of falling back).
export const ASSESSOR_MODE = 'auto';
export const ASSESSOR_FUNCTION = 'assess-skills';
