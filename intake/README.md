# AnswerPinned intake backend (one-time setup, about 3 minutes)

The signup form (`/signup.html`) posts to a free Google Apps Script web app. Everything is stored in
John's Google Drive under **hello@answerpinned.com**. No payment, no servers, no keys in the website code.

## Deploy (do this once, signed in as hello@answerpinned.com)
1. Open https://script.google.com/home/start and click **New project**.
2. Delete the sample code and paste all of `intake/apps-script/Code.gs`. Rename the project "AnswerPinned intake".
3. Pick the function **setup** in the toolbar and click **Run**. Approve the permission prompts
   (Advanced, then Go to AnswerPinned intake, then Allow). This creates the Drive folder and the sheet.
4. Click **Deploy, New deployment**, gear icon, type **Web app**.
   - Execute as: **Me (hello@answerpinned.com)**
   - Who has access: **Anyone**
   - Click Deploy and copy the **Web app URL** (ends in `/exec`).
5. Put that URL into `assets/intake-config.js` as `endpoint`, commit and push (or send it to the bot that maintains the site).

## Where client records live
Google Drive, folder **AnswerPinned Clients** (owner hello@answerpinned.com):
- **AnswerPinned Client Records** (Google Sheet): one row per signup, with every field, the private street address, hours, and agreement version and timestamp.
- One folder per client named `AP-YYMMDD-XXXXXX - Business name` with `record.json`, `agreement-acceptance.txt` and `files/` (logo and photos, named by tag: `exterior-01-...jpg`).
- Every signup also emails hello@answerpinned.com a summary (without the street address).

## Matching a payment to a record
The form sends Stripe `client_reference_id = <Client ID>` and `prefilled_email` for the $260 fix, Keep Pinned ($99/month), and Keep Pinned Plus ($249/month). In the Stripe Dashboard, a payment's
"Client reference ID" equals the Client ID in the sheet, so you can find the folder the moment a client pays.
A website request uses the same form (`?plan=website`) and the same agreement checkbox, but it is not sent to Stripe. The price is confirmed on intake.

## Notes
- The endpoint can only ADD records. It never returns client data (GET returns a health check only).
- After changing `Code.gs`, use Deploy, Manage deployments, Edit, New version.
- If the endpoint is blank, the form falls back to a pre-filled email to hello@answerpinned.com (text only).
