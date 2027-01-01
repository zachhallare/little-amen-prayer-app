# Switching on visits and error reports

Both are free, and neither needs a payment card. Past a free limit they stop counting until the next month. They never send a bill. If either one asks for a card, stop.

| Service | What it does | Free limit |
|---|---|---|
| Umami Cloud, Hobby plan | counts visits to the public pages | 100,000 a month, 1 website, kept for 6 months |
| Sentry, Developer plan | tells you when something breaks | 5,000 errors a month, 1 person, looks back 30 days |

Nothing here is secret. The website id and the DSN are both visible to every visitor, and can only be used to send, never to read. The menus may be named a little differently by the time you read this.

## 1. Umami

1. Sign up at https://cloud.umami.is and choose the **European Union** as the region, which cannot be changed later. Stay on the free **Hobby** plan.
2. Press **Add website**. Name: `Little Amen`. Domain: `little-amen.pages.dev`.
3. Open the website's **Edit** page and copy the **Website ID**. Skip the tracking code.
4. Put the id in `UMAMI` in `src/lib/visit.ts`.

## 2. Sentry

1. Sign up at https://sentry.io/signup/. For **Data Storage Location**, choose the **European Union**. This cannot be changed later.
2. Create a project. Platform: **Browser JavaScript**. Name: `little-amen`. Keep the alert that emails you about new issues. Skip the code it shows.
3. In the organization's settings, open **Security & Privacy** and turn on **Prevent Storing of IP Addresses** and the data scrubbers. The privacy page promises this.
4. In the project's settings, find **Allowed Domains** and replace `*` with `little-amen.pages.dev`.
5. In the project's settings, open **Client Keys (DSN)** and copy the DSN. It looks like `https://KEY@HOST/PROJECT`.
6. Put its three parts in `SENTRY` in `src/lib/report.ts`, and the host in all three policies in `public/_headers`. A test checks that they match.

New accounts may start with a free trial of a bigger plan. Let it end. The account then becomes the free Developer plan by itself.

## 3. Try it

After the push, open https://little-amen.pages.dev in a browser without an ad blocker. The visit shows in Umami within a minute.

For Sentry, open the browser's console on any public page and run:

```js
setTimeout(() => dispatchEvent(new ErrorEvent('error', { error: new Error('My secret words') })))
```

One issue named `Error` should arrive in Sentry, with no trace of "My secret words" and no IP address.
