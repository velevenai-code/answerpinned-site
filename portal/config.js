// Public client settings only.
// Do not put the Stripe secret, the webhook secret, the service-role key,
// or the model API key in this file. Those belong in Supabase secrets.
// The anon key is public by design. Leave demo true until both Supabase
// values below are filled in, then set demo to false.
window.ANSWERPINNED_PORTAL_CONFIG = {
  demo: true,
  supabaseUrl: "",
  supabaseAnonKey: "",
  stripePublishableKey: "",
};
