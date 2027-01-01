# Switching on the feedback form

All of it is free, and none of it needs a payment card. Past a free limit the form stops working for a while. It never sends a bill.

| Service | What it does | Free limit |
|---|---|---|
| Cloudflare Turnstile | checks that a person is writing | 20 widgets, any number of checks |
| Cloudflare KV | counts attempts | 1,000 new counts a day |
| Resend | emails the message | 100 emails a day, 3,000 a month |

The menus may be named a little differently by the time you read this. Treat both secrets like passwords: never put them in a chat, an email or Git.

## 1. The bot check

1. In Cloudflare's dashboard, open **Turnstile** and press **Add widget**.
2. Name it `Little Amen feedback`. Add two hostnames: `little-amen.pages.dev` and `localhost`.
3. Choose the mode **Managed**, leave pre-clearance off, and press **Create**.
4. The **site key** is public. Put it in `TURNSTILE_SITE_KEY` in `src/lib/site.ts`.
5. The **secret key** goes into Cloudflare in step 4, and nowhere else.

## 2. The counter

1. In Cloudflare, open **Storage & Databases > KV** and create a namespace named `feedback_attempts`.
2. Open **Workers & Pages > little-amen > Settings > Bindings**, press **Add**, and choose **KV namespace**.
3. Variable name: `FEEDBACK_ATTEMPTS`. Namespace: `feedback_attempts`. Save.

## 3. The email service

1. Sign up at https://resend.com with the address in `CONTACT` in `server/feedback.ts`. Without a domain of your own, Resend only delivers to the address that owns the account.
2. Under **API Keys**, create a key named `little-amen` with the permission **Sending access**. Resend shows it once.

## 4. The secrets

1. In Cloudflare, open **Workers & Pages > little-amen > Settings > Variables and Secrets**, for **Production**.
2. Add `TURNSTILE_SECRET_KEY` and `RESEND_API_KEY`. Choose **Secret** (or **Encrypt**) for both.
3. They count from the next deployment, so push, or retry the last deployment.

## 5. Try it

Send a message from https://little-amen.pages.dev/contact/ and check your inbox, and the spam folder the first time. Answer it: the reply should go to the address you typed in the form.

To try it on your own computer, add both secrets to `.dev.vars`, then run `npm run build` and `npm run preview`.

## Looking after it

- Delete feedback emails after 12 months, as the privacy page promises.
- If a secret ever leaks, make a new one in the same place, replace it in Cloudflare, and deploy again.
