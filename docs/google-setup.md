# Switching on Google sign-in

Until these steps are done, the app hides the sign-in button and works as before. All of it is free.

Google sometimes renames its menus, so a label may differ slightly.

## 1. Make the Google project

1. Go to https://console.cloud.google.com and sign in with the Google account that should own the app.
2. Create a project named `Little Amen`.
3. Open **APIs & Services > Library**, search for **Google Drive API**, and press **Enable**.

## 2. Describe the app to Google

1. Open **Google Auth Platform** and press **Get started**.
2. App name `Little Amen`, your support email, audience **External**.
3. Under **Data access**, add this one scope and no others: `https://www.googleapis.com/auth/drive.appdata`
4. While trying it on your own computer, add your own address under **Audience > Test users**. In testing, Google signs people out after 7 days.

## 3. Get the ID and secret

1. Under **Clients**, create a client of type **Web application**.
2. Add these **Authorized redirect URIs**, exactly as written:
   - `http://localhost:4173/api/google/callback`
   - `https://YOUR-ADDRESS/api/google/callback` once the site has an address
3. Copy the client ID and client secret. Treat the secret like a password: never put it in a chat, an email or Git.

## 4. Try it on this computer

1. Copy `.dev.vars.example` to `.dev.vars`. Git ignores the copy.
2. Fill in the ID and the secret. For `COOKIE_KEY`, use the output of:

   ```
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

3. Run `npm run build`, then `npm run preview`, and open http://localhost:4173/app/

## 5. Switch it on for everyone

1. In Cloudflare Pages, open the project, then **Settings > Variables and Secrets**. Add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and a new `COOKIE_KEY`. Choose **Encrypt** for each, then deploy again. Use a different `COOKIE_KEY` from the one on your computer.
2. In Google, under **Audience**, press **Publish app**. This ends the 7-day sign-outs and the test user list.
3. Check that the privacy page at `/privacy/` still matches what the app does, and link to it in Google's **Branding** page.

Google shows only your web address on its sign-in page until the name "Little Amen" is verified. Verification is optional for this scope. It needs a web address that you own.

## Before a wide launch

`/api/google/` has no rate limit yet. Cloudflare's free rate limiting rule needs your own web address, so add one for that path when you have it.
