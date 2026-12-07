// AnswerPinned intake config. The supabase key is the public anon/publishable key; the browser posts only to the intake-submit Edge Function, which rate-limits and inserts with the service role. The key cannot read submissions.
//
// ONE-TIME SETUP: deploy intake/apps-script/Code.gs as a Google Apps Script web app under hello@answerpinned.com
// (see intake/README.md) and paste the web app URL (ends in /exec) between the quotes below.
// Until it is set, the form falls back to a pre-filled email to hello@answerpinned.com (text details only).
window.AP_INTAKE = {
  endpoint: "https://script.google.com/macros/s/AKfycbxXXWSvRADoJKErT4UyUM2i50lHidQj0xGL--nl4uBHd2gRBe4GLWNLJRhfjfEO2Uzcgw/exec",
  // Supabase public anon/publishable key. The form posts to /functions/v1/intake-submit (not the table).
  supabase: { url: "https://yrwrfewnmltksyrdonmo.supabase.co", key: "sb_publishable_qzGU9EBsbqWqSasxmiTu_g_OsWviB9n", table: "intake_submissions" },
  // Starter Bundle checkout. Keep false until the trade name is issued and the bundle Payment Links are re-activated in Stripe.
  bundleOpen: false,
  agreementVersion: "v1"
};
