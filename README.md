# Hanzi App

<img src="assets/icon.png" alt="Hanzi seal" width="88">

Hanzi is an offline Mandarin vocabulary app built with React Native, Expo, and SQLite. Study by HSK level, practice reading and pronunciation, and review words as they come due. Progress stays on your device.

## Features

- **Free HSK decks** unlock in sequence from HSK 1 through 6, followed by a combined HSK 7–9 deck. You can also unlock a level early.
- **Custom offline spaced repetition (SRS)** schedules reviews using your first attempt, even if you retry a missed answer. Learn and Review have separate daily limits.
- **Text-to-speech for polyphonic characters** uses your device’s Mandarin voice. For characters with multiple readings, Hanzi looks for a homophone matching the target pinyin and tone. Install an offline Mandarin voice for playback without a connection.
- **Built-in dictionary** lets you search CC-CEDICT, explore individual characters, and find related words.
- **Nine minimalist Chinese ink-and-paper themes** pair light and dark palettes with subtle SVG backdrops.
- **JSON export and import** let you back up progress, unlocked levels, daily counts, and settings or move them to another device.

## Install (Android APK via GitHub Releases)

1. Open **Releases** in this GitHub repository and select the latest release with an APK.
2. Under **Assets**, download the `.apk` file to your Android device.
3. Open the download. If Android prompts you, allow installation from that browser or file manager, tap **Install**, then turn the permission back off.

**Moving from an earlier build?** The open-source build uses a new application ID and has separate storage. Before uninstalling the old app, use **Settings → Export Progress** if available. In the new app, choose **Settings → Import Progress** and select the JSON file. Import replaces current progress and settings.

## Run & Build Locally

Use Node.js 22 LTS, npm, JDK 17, and Android Studio with the Android SDK. Start an emulator or connect a device with USB debugging enabled. From the repository root, install dependencies and build the Android development client.

```sh
npm install
npx expo run:android
```

For later sessions, run `npx expo start` and press **a** to open Android. Run `npm run lint` to check the app and vocabulary generator.

### Build a standalone APK

Sign in to Expo and link your checkout to your own EAS project. Keep the generated project ID local to your checkout.

```sh
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest build --platform android --profile apk --local
```

Use macOS or Linux for the local EAS build. To build on EAS servers from any platform, omit `--local`. Keep your signing key for future updates.

## License & Third-Party Attributions

- **Application code** is available under the [MIT License](LICENSE).
- **Dictionary** data from [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cedict) is indexed for offline use in `assets/db/hanzi_v3.db` under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- **HSK vocabulary** by Dr.Kameleon is distributed under MIT. Run `node formatData.js` to regenerate `data.js` from `raw_hsk.json`.

See [third-party notices](THIRD_PARTY_NOTICES.md) for the full vocabulary copyright and permission notice and the dictionary license.
