# The iPhone app

A Capacitor shell that opens **https://kudoskeepdigging.com**. The game itself is not inside the app: every push to the site (Netlify) updates the app too. Only changes to this folder (icon, name, plugins) need a new App Store build.

- Bundle ID: `com.kudoskeepdigging.app`. Sign-in comes back through `com.kudoskeepdigging.app://auth` (Info.plist URL type; js/app.js).
- Plugins: App (the sign-in link back), Browser (Google/Apple sign-in in a Safari sheet: Google refuses sign-in inside an app's web view), Haptics (vibration).
- `www/` is only the "needs the internet" page shown if the site can't load.

## On the Mac (first time)
1. Install Xcode (App Store) and Node 24+ (nodejs.org).
2. In this folder: `npm install`, then `npx cap sync ios`, then `npx cap open ios`.
3. In Xcode: App target → Signing & Capabilities → Team = your Apple developer team. Pick an iPhone (or a simulator) and press Run.

## Updating
- Game changes: just push the site. Nothing to do here.
- App changes (icon, plugins, capacitor.config.json): `npx cap sync ios`, then in Xcode Product → Archive → Distribute App → App Store Connect.
