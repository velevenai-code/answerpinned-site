// AnswerPinned intake config. Nothing secret lives here: this URL can only ADD client records, never read them.
//
// ONE-TIME SETUP: deploy intake/apps-script/Code.gs as a Google Apps Script web app under hello@answerpinned.com
// (see intake/README.md) and paste the web app URL (ends in /exec) between the quotes below.
// Until it is set, the form falls back to a pre-filled email to hello@answerpinned.com (text details only).
window.AP_INTAKE = {
  endpoint: "",
  agreementVersion: "v1"
};
