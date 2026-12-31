# Build a phone APK for Ludex

Use the same Render API for the website and Android app. Only Render connects to Neon.

## Check the server

1. Follow the [Render and Neon Blueprint guide](render.md). Apply the latest migrations. Open the Render service URL with `/api/health` added. Check for HTTP 200 and `"status":"ready"`.
2. Register the Render origin and the exact HTTPS callback ending in `/api/auth/google/callback` on the Google web client. The current Android flow opens Google in a browser. The server sends the user back to the app through `ludex://auth`. Keep the HTTPS callback in Google.
3. Join the website with Google and the invitation from Render. Save a private journal entry. Reload the page to check it persists.
4. Choose a stable service URL. A new API URL requires a new APK. The Cloud preview needs separate authentication. Do not point the APK at it.

## Link Expo

Install Node.js 24 and the pnpm version specified in the root package.json. Sign in to [Expo](https://expo.dev/). From a clean checkout of the release branch, run these commands.

```sh
pnpm install --frozen-lockfile
cd apps/mobile
npx eas-cli@latest login
npx eas-cli@latest init
```

Link the existing Ludex project if available. Otherwise create one. The app has a dynamic `app.config.ts`. If the CLI cannot write the project ID, copy the ID from Expo project settings. Add it to the existing `extra` object. Keep the other fields.

```ts
extra: {
  stage: "A",
  apiUrl,
  eas: { projectId: "YOUR_EXPO_PROJECT_UUID" },
},
```

For an organization project, set the top-level `owner` field to its Expo account name. Check the link with `npx eas-cli@latest project:info`. Save the configuration in the release branch. Run all EAS commands from `apps/mobile`.

## Set the API URL and build

In the Expo project, open **Environment variables**. Create a plain text variable named `EXPO_PUBLIC_API_URL` for both **Preview** and **Production**. Enter the real URL, such as `https://YOUR-SERVICE.onrender.com/api`. Include `/api` exactly once, with no trailing slash. Check that no local .env file overrides this URL. Set the same URL in your terminal so local config resolution uses the same value.

```sh
export EXPO_PUBLIC_API_URL=https://YOUR-SERVICE.onrender.com/api
npx eas-cli@latest build --platform android --profile preview
```

The preview profile creates a signed APK. Use the existing Android keystore for updates. For the first build of a new app, let EAS generate one and back it up securely. Never include Neon credentials, OAuth secrets or provider keys in the APK. The existing emulator and USB artifacts target local servers.

## Test on Android

1. On the phone, open the completed build link and download the APK. Allow installation from that source for this install. Restore the previous permission afterward.
2. Turn off Wi-Fi and test over mobile data. Check Browse, movie posters and game details. A free Render service can take time to wake.
3. Sign in to the same Google account. Confirm that the browser returns to Ludex and the private entry appears. Rate a second title on Android. Reload the web library and confirm the rating.
4. Check a plan invitation with a second account. Verify the private journal entry stays private. Check a small import and its accepted row count.
5. If you enable Azure, check cloud consent and a title chat. Check external scores on a film with OMDb coverage.
6. For Google Play, run `npx eas-cli@latest build --platform android --profile production`. This creates an AAB. Increment the Android version code for subsequent submissions. Prepare a public privacy policy URL and complete the Play data safety and account deletion requirements before publication.

See [Expo monorepos](https://docs.expo.dev/build-reference/build-with-monorepos/), [APK builds](https://docs.expo.dev/build-reference/apk/) and [environment variables](https://docs.expo.dev/eas/environment-variables/manage/).

## GitHub Actions APK builds

Download the [latest signed Android test APK](https://github.com/velgardey/ludex/releases/download/android-preview/Ludex.apk) and its [checksum](https://github.com/velgardey/ludex/releases/download/android-preview/Ludex.apk.sha256). Successful builds from pushes to `main` update the public `android-preview` prerelease. Other branches and manual runs produce Actions artifacts only.

The [Android APK workflow](../../.github/workflows/android-apk.yml) runs on every branch or tag push. You can also start it from **Actions → Android APK → Run workflow**. It uses Expo prebuild and Gradle on GitHub. No Expo account or EAS token is needed for this path.

1. In **Settings → Secrets and variables → Actions → Variables**, set `EXPO_PUBLIC_API_URL` if you change the API address. The default is `https://ludex-dk8g.onrender.com/api`. This URL is public and included in the APK.
2. Open a successful run. Download **Ludex-Android** under **Artifacts** within 14 days. Extract the ZIP, check the SHA-256 digest, and install the APK. The build contains the JavaScript bundle and runs without Metro.
3. Without a signing secret, each run creates a temporary test key. Uninstall the previous test app before installing a build with a different key. This clears local app data. Sync important entries first.
4. For updates on `main`, use a dedicated, backed-up test keystore. Set the repository **Secrets** named `ANDROID_KEYSTORE_BASE64` (base64 of the keystore file), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD` (defaults to the store password). Protect the main branch and workflow edits. Keep the Google Play signing key separate. Other branches and tags always use temporary keys.

If the Actions page is empty after a push by a GitHub integration, run the workflow manually or push from a normal Git checkout. Check that GitHub Actions is enabled for the repository.
