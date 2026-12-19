# iangchan.github.io

The landing page for [ContractDemo](https://github.com/iangchan/QAsample), my QA and DevOps portfolio project: what it demonstrates, three case studies, how a release reaches production, and a short tour of the live demo.

Plain HTML and CSS with a little JavaScript, no framework or build step.

## The status strip

`assets/status.js` does two things when the page opens, and neither shows an error to a visitor:

- **Wakes the demo.** Prod's free-tier database pauses after an hour without traffic, and the first sign-in waits for it to resume. One request to the app's `/health/ready` starts that while the visitor reads. The request is sent without CORS, so the app doesn't need to allow this site; the response can't be read and isn't needed.
- **Shows what prod runs**, from prod's deployment record, which every prod deploy commits to the QAsample repository. If the record can't be read, the strip stays hidden.

## Tests

Playwright checks the page in Chromium, Firefox, WebKit and a phone-sized Chromium, and axe-core checks accessibility in the light and dark themes. Every request to another host is answered by the tests, so a run doesn't depend on GitHub or the demo.

```bash
npm ci
npx playwright install chromium firefox webkit
npx playwright test
```

To look at the page locally, `npm run serve` and open http://127.0.0.1:4173.

## Publishing

`.github/workflows/site.yml` runs the tests on every push and pull request. A push to `main` that passes them publishes `index.html` and `assets/` to GitHub Pages.
