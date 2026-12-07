// AnswerPinned intake config. Nothing secret lives here: this URL can only ADD client records, never read them.
//
// ONE-TIME SETUP: deploy intake/apps-script/Code.gs as a Google Apps Script web app under hello@answerpinned.com
// (see intake/README.md) and paste the web app URL (ends in /exec) between the quotes below.
// Until it is set, the form falls back to a pre-filled email to hello@answerpinned.com (text details only).
window.AP_INTAKE = {
  endpoint: "",
  // Supabase (public, insert-only). This is the anon/publishable key, safe in the browser: RLS lets it INSERT into
  // public.intake_submissions and nothing else (no select, update or delete).
  supabase: { url: "https://yrwrfewnmltksyrdonmo.supabase.co", key: "sb_publishable_qzGU9EBsbqWqSasxmiTu_g_OsWviB9n", table: "intake_submissions" },
  agreementVersion: "v1"
};
