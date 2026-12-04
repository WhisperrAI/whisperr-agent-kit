# Reviewer notes for the OpenAI plugin portal

Paste the text between the lines into the OpenAI dashboard: **Metadata &
Skills → Review information → Review details**. Replace `<REVIEWER_EMAIL>`
and `<PASSWORD>` there, never in this file. This file is not in the plugin
ZIP (`scripts/build-openai-zip.sh` copies only the package files).

---

Test account
- Login URL: https://app.whisperr.net/signin/reviewer
- Work email: <REVIEWER_EMAIL>
- Password: <PASSWORD>
- Password sign-in only: no email code, no magic link, no MFA.
- Workspace: "Whisperr Demo", with sample data for every test case.

Connect
1. In ChatGPT, click Connect on the Whisperr plugin.
2. On the Whisperr sign-in page that opens, click "Sign in with a reviewer password" (at the bottom of the form, after "Reviewing Whisperr for a directory?"), then sign in with the account above. You can also sign in at the login URL first; Connect then goes straight to step 3.
3. On the consent screen, choose Whisperr Demo if it is not already selected, then click "Allow access". You return to ChatGPT.

Test cases
- Test case 5 pauses the "coupon limit recovery" intervention in the demo workspace. To undo it, ask: "Resume the coupon limit recovery intervention."

---
