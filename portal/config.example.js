// Copy to config.js. See PORTAL_SETUP.md.
// stripePublishableKey is optional for this phase: Checkout uses a server
// redirect, not Stripe.js. It must be a test key (pk_test_...) if you set it.
window.ANSWERPINNED_PORTAL_CONFIG = {
  demo: true,
  supabaseUrl: "https://YOUR_PROJECT_REF.supabase.co",
  supabaseAnonKey: "YOUR_SUPABASE_ANON_KEY",
  stripePublishableKey: "pk_test_YOUR_KEY",
};
