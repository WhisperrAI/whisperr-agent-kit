# Node and other servers

Source: https://docs.whisperr.net/sdks/node/

Server events carry the highest-value churn signals: payment failed,
subscription cancelled, subscription ended.

## Install

`<pm> add @whisperr/node@<version>` (Node 18+).

## Key

Server key (`wrk_…`) in `WHISPERR_API_KEY`. The install skill's "Server key"
step writes it to the local `.env` and adds the empty name to `.env.example`.
Never send it to a client. The deployed backend needs it in its own secret
store: the founder sets it there.

The key from that step only sends events (`track`). Whisperr refuses `identify`
and every other call with HTTP 403 `events_write_only`. When this backend also
calls `identify`, for example to confirm consent, tell the founder to replace
it with a full server key from **Settings → API keys** in the dashboard.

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
passes to `identify`. Same privacy rules: no email or phone as traits.

## Confirm consent

Consent must be confirmed from your backend with the server key. Client code
cannot do it. Where the backend stores the user's consent, send it with
`identify`:

```ts
whisperr.identify(userId, {
  channels: [
    { type: "email", address: user.email, optedIn: user.emailOptIn, verified: user.emailVerified },
  ],
});
```

Send the app's own flags, never a guess. This server-key `identify` is what
makes the contact sendable, also for an address the app sent first.

The Node, Python, PHP and .NET SDKs send `opted_in: true` when `optedIn` is
omitted, and their `email` and `phone` shortcuts do the same. Wire a channel only when
the app holds consent for it, or pass `optedIn: false`.

Sync every channel opt-out the app stores, push as well as email, in the code
path that saves it. When the backend records an email opt-out (an unsubscribe
link, a settings API, an admin tool), call `identify` in that code path with
the email channel opted out. A plain event does not change Whisperr's consent (only
`marketing_consent_changed` with `channel` and `status` does), and the client
may never identify the user again. Use the `channels` form: the `email`
shortcut always opts the address in. For the same reason, every other server
`identify` that sends this user's email must pass the stored choice.

```ts
whisperr.identify(userId, {
  channels: [{ type: "email", address: user.email, optedIn: false }],
});
```

Python and PHP name the field `opted_in` (`"opted_in": False`,
`'opted_in' => false`). .NET: `new WhisperrChannel(WhisperrChannelType.Email,
email, optedIn: false)`.

For an in-app push switch (not the OS permission), track
`marketing_consent_changed` with `channel: "push"` and `status: "opted_out"`
where the app saves the switch, client or server. Send `"opted_in"` from the
server when the user turns it back on: a publishable key can only opt out.

`POST /v1/consent/assertions` (server key only) records consent proof or an
opt-out. It does not make a contact sendable by itself. Docs:
https://docs.whisperr.net/concepts/consent/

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
