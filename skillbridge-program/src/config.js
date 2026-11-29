// Public Supabase settings. The anon key is designed to be public: Row Level Security protects the data.
// Never put the service_role key or any LINE secret in this file.
export const SUPABASE_URL = 'https://xcxvcuqhwmqbhpmpjqku.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhjeHZjdXFod21xYmhwbXBqcWt1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NjU4MTAsImV4cCI6MjExMTQ0MTgxMH0.2hpfZbpD3U6vDGEyyJ-LQbG3AxDEyObmaxH-OvQ-zmA';
export const SUPABASE_JS_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
export const LINE_PROVIDER = 'custom:line';
// 'auto' = grade with the AI Edge Function below (Claude by default) when it is deployed and the user is signed in,
// otherwise the built-in mock. 'mock' = always the mock. 'real' = AI only (errors instead of falling back).
export const ASSESSOR_MODE = 'auto';
export const ASSESSOR_FUNCTION = 'assess-skills';
