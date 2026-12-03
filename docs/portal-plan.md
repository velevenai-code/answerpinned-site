# Client portal plan

The page at `/portal/` is a static prototype. It does not create accounts, store data, call Google, or hold secrets. Refreshing the page clears everything the visitor typed. The password field is wiped before the next screen. The Google button only updates the sample screen.

This note is the architecture for the real portal. It is not implemented here.

## What the prototype is showing

1. Create an account.
2. Choose a tier: free audit, the $260 Google identity fix, Keep Pinned at $99/month, or Keep Pinned Plus at $249/month.
3. Connect a Google Business Profile. The live control will be Google's official sign-in. The prototype button does not contact Google.
4. A chat where the client asks to update listing info, change hours, or post a sale. Each reply is a change preview marked **pending approval**.

Keep Pinned Plus is the bigger-business tier: up to 9 locations and profiles, more posts and photo updates, and priority turnaround. Both monthly tiers include a monthly report. Neither tier guarantees rankings. The $260 fix stays a separate one-time payment. Website builds are not a portal tier yet. They are requested on `signup.html?plan=website`, and the price is confirmed on intake. Do not create Stripe products for websites until that offer is ready to charge.

## Sign-in and Google access

Use Google's official OAuth sign-in. Request only the Business Profile scope:

`https://www.googleapis.com/auth/business.manage`

That scope is restricted. The OAuth consent screen has to be verified by Google before customers outside a test-user list can grant it. Store the refresh token on the server, tied to the customer, encrypted at rest. The browser should receive a session cookie, not the Google token.

After consent, read the account and locations with the Business Profile APIs:

- Account Management API, to list the accounts the signed-in user can manage.
- Business Information API, to read and later patch a location: title, phone, address or service area, regular hours, categories, and profile description.
- The Google Business Profile local posts and media methods, to create a post or attach a photo the client already approved.

Do not write to Google from the chat itself.

## Approval queue

A client message becomes a proposed change, not an API write.

1. The assistant drafts a structured change: field, current value, proposed value, and the location it applies to. Sale requests become a local-post draft.
2. The draft is stored with status `pending approval`.
3. The client sees the same preview the prototype shows.
4. A person at AnswerPinned, or the client when the action is one they are allowed to approve, moves it to `approved` or `rejected`.
5. Only an approved item is sent to the Business Information API or the local-posts method.
6. The result, including a Google error, is written back on the queue item. The profile is not described as updated until that call succeeds.

Posts and hours follow the rule already on the marketing site: nothing goes live until someone says yes.

## Tiers and Stripe

The live payment links for the fix, Keep Pinned, and Keep Pinned Plus already exist and are unchanged. Signup adds `prefilled_email` and `client_reference_id` and then redirects to those links. The reference id is how a future server can match the Stripe checkout to the intake record.

Tier changes after someone is a customer should use the Stripe customer portal, not a second payment link:

- Map Keep Pinned ($99/month) and Keep Pinned Plus ($249/month) as the two subscription prices a customer may switch between.
- Open a Stripe Billing customer-portal session from the portal when they ask to change tier.
- Treat the portal webhook as the source of the active tier. The chat may describe the new tier only after Stripe says the subscription changed.
- The $260 fix stays a one-time payment. It is not part of the subscription switch.
- Website builds have no Stripe product. Leave them on the intake form until a product is deliberately created. This plan does not create one.

## Next steps

1. Stand up a server session and a database for customers, locations, and the approval queue. The static prototype is not that server.
2. Create the Google Cloud project, the OAuth client, and the `business.manage` verification request.
3. Record `client_reference_id` from the existing payment links onto the customer row.
4. Turn on the Stripe customer portal for switches between the $99 and $249 subscriptions.
5. Ship the approval worker that calls the Business Profile APIs only after approval.
6. Keep `/portal/` out of the sitemap and `noindex` until the real sign-in replaces the prototype.
