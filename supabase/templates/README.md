# Auth emails (Supabase → Resend)

Supabase sends the auth emails (confirm sign-up, magic link, password reset, email change, invite, reauthentication) through Resend's SMTP, with the UAE Resell templates in this folder. Each template picks English or Arabic from the user's `locale` (saved in `user_metadata` at sign-up).

Regenerate the HTML after changing the copy or `lib/email/layout.ts`:

```bash
pnpm emails:auth
```

## 1. SMTP (Supabase → Authentication → Emails → SMTP Settings)

| Field | Value |
|---|---|
| Enable custom SMTP | On |
| Sender email | `noreply@uaeresell.com` |
| Sender name | `UAE Resell` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | A Resend API key with "Sending access" for `uaeresell.com` |

With custom SMTP on, raise the email rate limit in Authentication → Rate Limits (the default is low).

## 2. Templates (Supabase → Authentication → Emails → Templates)

For each template, paste the subject from `subjects.md` and the whole content of the matching file:

| Supabase template | File |
|---|---|
| Confirm signup | `confirmation.html` |
| Magic Link | `magic_link.html` |
| Reset Password | `recovery.html` |
| Change Email Address | `email_change.html` |
| Invite user | `invite.html` |
| Reauthentication | `reauthentication.html` |

## 3. Check

Sign up with a new email on uaeresell.com (and once from `/ar`): the email must come from `noreply@uaeresell.com`, with the UAE Resell header, in the right language.

Preview locally (development only): `http://localhost:3000/api/email-preview?name=confirmation&locale=ar`.
