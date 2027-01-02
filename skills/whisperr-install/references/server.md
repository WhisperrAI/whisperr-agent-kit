# Node and other servers

Source: https://docs.whisperr.net/sdks/node/

Server events carry the highest-value churn signals: payment failed,
subscription cancelled, subscription ended.

## Install

`<pm> add @whisperr/node@<version>` (Node 18+).

## Keys

| Key | Where it comes from | Use it for |
|---|---|---|
| Publishable (`wpk_…`) | The app's public config or `get_publishable_key` | The client SDK: identity, session, the user's own consent answer, push |
| Events-only server key (`wrk_…`, `events_write`) | The install skill's "Server key" step | Backend `track(userId, ...)` only |
| Standard Server key (`wrk_…`) | The founder creates it in **Settings → API keys** | Backend `track` and `identify()`, contact changes, authoritative consent grants, catalog API |

Both server keys go in `WHISPERR_API_KEY`, never in a client. The "Server key"
step writes its key to the local `.env` and adds the empty name to
`.env.example`. The deployed backend needs the key in its own secret store: the
founder sets it there.

With the events-only key, `identify` and every other call get HTTP 403
`events_write_only`. Wire only `track` with it. When this backend must do more,
tell the founder to replace it with a standard Server key.

The installer writes only to a `.env` file that git ignores and does not track,
and never replaces a key. On `write_failed`, tell the founder to revoke the
`key_id` it prints. It needs Node 20 or later.

## Use

```ts
import { createWhisperr } from "@whisperr/node";
export const whisperr = createWhisperr({ apiKey: process.env.WHISPERR_API_KEY! });

whisperr.track(userId, "subscription_cancelled", { reason: "too_expensive" });
```

The user id is always explicit and must be the same id that the client SDK
passes to `identify`. No email or phone in properties.

## Consent

The client SDK sends the user's own answer as `emailOptedIn` and can always opt
out. Whether its "yes" opts the email in depends on the owner's answer to "Does
your signup get permission to email users?" in the dashboard: see the client
reference, such as [web.md](web.md). With **No**, no answer yet, or when the app
requires the server key for email, only a backend with a standard Server key
can opt it in. A client can never opt in a phone.

Sync every channel opt-out the app stores, push as well as email, in the code
path that saves it (an unsubscribe link, a settings API, an admin tool). Either
server key can do it:

```ts
whisperr.track(userId, "marketing_consent_changed", { channel: "email", status: "opted_out" });
```

No other event changes Whisperr's consent. An `"opted_in"` status counts only
from a standard Server key.

For an in-app push switch (not the OS permission), track the same event with
`channel: "push"` where the app saves the switch, client or server. When the
user turns it back on, send `"opted_in"` from a backend with a standard Server
key.

## Only with a standard Server key

Skip this section when the backend has the events-only key: each call here gets
HTTP 403 `events_write_only`.

Where the backend stores the user's consent, confirm it with `identify`. This
makes the contact sendable, also for an address the app sent first. Send the
app's own flags, never a guess:

```ts
whisperr.identify(userId, {
  channels: [
    { type: "email", address: user.email, optedIn: user.emailOptIn, verified: user.emailVerified },
  ],
});
```

Same privacy rules as the client: no email or phone as traits.

In the Node, Python, PHP and .NET SDKs, an email or push channel without
`optedIn` is sent as opted in, and so are the `email` and push token shortcuts.
The `phone` shortcut sends the number without consent, so a new number stays
pending. Wire a channel only when the app holds consent for it, or pass
`optedIn: false`. Every `identify` that sends this user's email must pass the
stored choice, so use the `channels` form, not the `email` shortcut.

After an email opt-out, that means:

```ts
whisperr.identify(userId, {
  channels: [{ type: "email", address: user.email, optedIn: false }],
});
```

Python and PHP name the field `opted_in` (`"opted_in": False`,
`'opted_in' => false`). .NET: `new WhisperrChannel(WhisperrChannelType.Email,
email, optedIn: false)`.

`POST /v1/consent/assertions` records consent proof or an opt-out. It does not
make a contact sendable by itself. Docs:
https://docs.whisperr.net/concepts/consent/

## Flush and Express

Serverless (Lambda, Vercel functions): `await whisperr.flush()` before the
handler returns. Long-running servers: `await whisperr.shutdown()` on exit.

Express helper: `app.use(whisperrExpress(whisperr))` from
`@whisperr/node/express`, after auth middleware.

## Keep Whisperr on in local dev, off in tests and seeds

When the key is set, Whisperr stays **on** in local development
(`NODE_ENV=development`, `npm run dev`, dev routes), so the founder sees live
events at once. Turn it off only in automated tests, CI and seed scripts.

A test that starts the real server, or loads the `.env` that holds
`WHISPERR_API_KEY`, sends its test users to the live app. So does a seed
script or simulator that drives a locally running server. Read the
repository's test scripts, CI config and seed scripts, and set the SDK's
`disabled` option from the flag that marks that run (`NODE_ENV` is `test`, or
a seed or simulator flag). Never use a flag that is also on in normal local
development. A README
note is not enough. The option is `disabled: true` in Node, `disabled=True` in Python
(the `WHISPERR_DISABLED` setting in Django; read the key with
`os.environ.get`), `'disabled' => true` in PHP
(the `WHISPERR_DISABLED` env var in Laravel), `Disabled = true` in .NET. The web and
React Native SDKs take `disabled: true` too.

Without a key the SDK is off as well, never a startup crash: every server SDK
throws at startup when it is on without one (Node `apiKey is required`). Log one warning when the key
is missing.

```ts
const apiKey = process.env.WHISPERR_API_KEY?.trim() ?? "";
if (!apiKey) console.warn("WHISPERR_API_KEY is not set: Whisperr is off");
export const whisperr = createWhisperr({
  apiKey,
  // Add the flag of every seed or simulator script. Keep local dev on.
  disabled: !apiKey || process.env.NODE_ENV === "test",
});
```

Leave `WHISPERR_API_KEY` out of test env files. When the unit tests
run locally without other services, run them once and check with
`get_received_events` that none of the test users' events arrived.

## Billing events

Use this section when the app bills through Stripe (SDK or webhooks), App
Store Server Notifications, Google Play RTDN or its own billing backend.
Whisperr has no direct source for these yet. With RevenueCat, Superwall or
Adapty, use [revenuecat.md](revenuecat.md), [superwall.md](superwall.md) or
[adapty.md](adapty.md) instead.

Add the call to the server code that already handles the purchase or the
webhook, **after** the app updates its own state (for example, after the
database write succeeds). Send each event once per billing fact:

| Event | Slot | When |
|---|---|---|
| `subscription_started` | `membership_started` | A paid subscription starts |
| `subscription_renewed` | `renewal_succeeded` | A renewal payment succeeds |
| `subscription_payment_failed` | `billing_issue_started` | A real failed-payment or billing-retry webhook arrives. Never from a dev, test or simulation route |
| `subscription_cancelled` | `auto_renew_disabled` | The user turns off renewal |
| `subscription_expired` | `membership_ended` | Access ends (only when the app records it) |
| `trial_started` | `trial_started` | A trial starts (only when the app has trials) |
| `trial_converted` | `trial_converted` | A trial turns into the first paid period (only when the app has trials) |

```ts
// In the Stripe webhook handler, after the app saved the new state:
whisperr.track(appUserId, "subscription_renewed", {
  price: invoice.amount_paid / 100, // major units; check zero-decimal currencies such as JPY
  currency: invoice.currency.toUpperCase(), // ISO 4217
  plan_period: "month", // week, month, year or lifetime
  product_id: priceId,
});
```

- `appUserId` is the app's own user id, the same id as `identify`. Map the
  provider's customer id to it with the app's own data. Never use an email.
- `price` is a number in major units (`9.99`), not cents. When
  `get_event_guide` gives another unit for a field, follow the guide.
- Webhooks can arrive twice. Send the event only when the app's own handler
  accepts the webhook as new.
- Register these events (install skill, phase 4) when they are not
  registered.
- Never send these events from the client.

## Other languages

Python, PHP/Laravel and .NET have SDKs with the same calls. Follow the quick
start for the stack at https://docs.whisperr.net/ and the same rules.
