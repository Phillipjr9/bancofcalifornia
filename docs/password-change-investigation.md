# "Password is incorrect after changing it" — root cause

Branch: `arena/c0e3769e-bancofcalifornia` · reproduced against the currently deployed code
(`5a358ab` + PR #13, which is what `bancofcali.vercel.app` is serving).

## How auth works here (important context)

There is no password hashing or auth service. Sign-in is a plain string compare against
`password` inside the `banc-admin:customers-v2` array (`SignIn.tsx:182`):

```ts
if (!matchedCustomer.password || matchedCustomer.password !== password) {
  setErrors({ password: "Incorrect password for this account." });
```

That array is a single "book" shared by every customer and every admin, cached in
`localStorage` and synced to Neon as a whole-array `PUT`. Every password bug below comes
from that whole-array write.

## Cause 1 — pre-hydration writes were dropped (main cause)

`src/lib/dbSync.ts` (deployed code):

```ts
export function syncKeyToDatabase(key: string, value: unknown): void {
  const apiUrl = getStateApiUrl();
  if (!apiUrl) return;
  if (!hydrationAttempted) return;   // <-- write silently thrown away
```

`hydrateFromDatabase()` is fired from `App`'s mount effect, and the console is usable
immediately (markers are in `localStorage`). If the admin sets a password before that GET
returns — first seconds of a session, a slow response, a backgrounded tab — the new
password is written to `localStorage` only. The UI shows "Password updated", the audit log
records it, and nothing is sent to the server.

Reproduced (deployed code, fake cloud):

```
tab says:         true              <- "Password updated"
local password:   BrandNewPass123!   <- this tab only
cloud password:   Password123!       <- what every other tab/device reloads
-> customer sign-in with BrandNewPass123! => "Incorrect password for this account."
```

Same run with the change made *before* the first hydration also left a customer's password
unchanged on the server while the console reported success.

## Cause 2 — "Change password" edits the wrong record when emails duplicate

`SignIn` picks the customer with a non-anchored `.find()` on email **or username or id**
(`SignIn.tsx:120-127`), taking the first match in array order. The console's change-password
form edits the record selected by id. `createCustomer` (Admin Console) and `OpenAccount`
both mint ids from `customers.length`, so duplicates are easy to produce, and nothing
prevents two records sharing an email.

Reproduced with `CUS-1000` (old password) + `CUS-1001` (new password), same email:

```
sign in with the NEWER record's password => "Incorrect password"
sign in with the OLDER   record's password => signed in as CUS-1000
```

So the admin can change the password on the record shown in the console and the customer
still cannot sign in — the login keeps resolving to the other record.

## Cause 3 — sign-in is case/space sensitive

`SignIn` lowercases the typed user id but compares the password exactly:

```ts
if (!matchedCustomer.password || matchedCustomer.password !== password)
```

The customer password typed into the admin console and the password field on the sign-in
page are both stored verbatim, so a trailing space (easy with autofill/paste) or a
different capitalisation makes a freshly set password fail. The console form also only
enforces `length >= 8`, so e.g. `"Passw0rd "` is accepted with the space.

## Also seen while reproducing

* `SignIn`'s duplicate lookup uses `email`/`username`/`id` with no trimming, while other
  code paths trim, so an email saved with a trailing space can never match.
* There is **no way for a customer to change their own password** — Settings only edits
  name/email/username/phone/city. "Forgot password?" tells them to call or ask an admin.
* Changing the username in Settings does not update `boc-active-customer`, so sign-in by
  the new username fails until the customer signs in again with the old one.
* The admin console does not verify the id it generates is unique before writing.

## Proposed fix

1. **Never drop a write**: queue pre-hydration writes (already fixed on this branch in
   commit `97ed704` — `syncKeyToDatabase` no longer early-returns).
2. **Merge instead of overwrite**: persist customers per record (or merge by id with
   local edits winning) so one tab's stale book cannot revert another tab's password.
3. **Make the identity unambiguous**: enforce a unique id and unique (case-insensitive)
   email on create, and reconcile existing duplicates; make `SignIn` reject an ambiguous
   email instead of silently picking one.
4. **Normalise and validate passwords**: trim inputs on both sides, reject
   leading/trailing whitespace, and compare with exact case.
5. Add the missing customer-side password change (and keep `boc-active-customer` in sync
   when the username changes).

The deployed authentication model is client-side and is not suitable for production
without a server-side identity provider — worth calling out separately.

## Reproducing

Harness (kept out of the repo): a JSDOM driver that renders the real `App` / `AdminConsole`,
a fake `/api/state` that persists to JSON between processes, then:

```bash
# 1) admin sets a password in the first moments of a session
node admin-change-early.mjs "BrandNewPass123!"
# 2) customer reloads and signs in
node customer-signin.mjs "jane@example.com" "BrandNewPass123!"
# => incorrect password
```
