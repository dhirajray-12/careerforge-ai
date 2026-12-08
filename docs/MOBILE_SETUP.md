# Flutter mobile app

CareerForge for Android and iOS uses the existing Express API and MongoDB account. The app supports local-password registration and sign-in, profile and career preferences, resume upload and ATS estimates, job comparisons, interviews and reports, streamed Knowledge Lab chat, application tracking, learning plans, communication drafts and in-app reminders.

## Local Android preview

Install Flutter 3.50.2, JDK 17 and the Android SDK, then run `flutter doctor`. The dependency lockfile targets Dart 3.14. Follow the [official Flutter SDK setup](https://docs.flutter.dev/install/manual).

Start MongoDB and CareerForge's API using the repository README. The API binds to loopback. Start an Android emulator, go to `mobile/`, then run:

```shell
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:5000/api/v1
```

For an Android device connected over USB, run `adb reverse tcp:5000 tcp:5000` and use `http://127.0.0.1:5000/api/v1`. That URL also works for an iOS simulator running on the same Mac as the API. Keep HTTP for local development. Sign in with the same account you use in the web workspace.

## Release builds

Supply the deployed HTTPS API URL. The app requires HTTPS in release builds. Configure Android release signing with `mobile/android/key.properties` and an externally managed keystore. Set `storeFile`, `storePassword`, `keyAlias`, and `keyPassword` in that ignored file. Keep that file and all signing keys private. The Android application ID and iOS bundle ID default to `ai.careerforge.mobile`.

```shell
flutter build apk --release --dart-define=APP_ENV=production --dart-define=API_BASE_URL=https://careerforge.example/api/v1
flutter build appbundle --release --dart-define=APP_ENV=production --dart-define=API_BASE_URL=https://careerforge.example/api/v1
```

The iOS runner is in `mobile/ios/`. Open its workspace in Xcode on macOS, configure the bundle ID, signing team and entitlements, and run `flutter build ios` with the same HTTPS endpoint. Configure the production bundle identifiers before provisioning either store.

## Google sign-in

Register the Android signing SHA fingerprint and package ID, and create an iOS OAuth client for the iOS bundle ID. Use a Google Web OAuth client ID as the native token audience. Set it as `GOOGLE_MOBILE_CLIENT_ID` on the API and pass the same public ID to Flutter as `GOOGLE_SERVER_CLIENT_ID`. For iOS, additionally set `GOOGLE_IOS_CLIENT_ID` and add that client's reversed URL scheme to Runner's `Info.plist`. The API verifies Google signatures and account identity before issuing a native session.

## Checks

```shell
dart format --output=none --set-exit-if-changed lib test
flutter analyze
flutter test
flutter test test/live_api_test.dart --dart-define=MOBILE_TEST_API=http://127.0.0.1:5000/api/v1
```

The live test creates a synthetic account, rotates its native session, checks that a browser session sees the same application and removes the test account. The Google route has a synthetic backend integration test. Real Google OAuth testing requires registered Android and iOS clients.

The `Verify Flutter mobile` workflow defines Flutter tests, live API parity, Android APK and AAB packaging, and a macOS iOS compilation check. The local Windows host blocked Flutter's Dart VM, so local Flutter tests and Android packaging could not start.

## Current limits

Remote updates use SSE for chat and polling for ingestion and reminders. The mobile tracker is a paginated list with status editing. The web workspace provides the application board, calendar and CSV export, resume draft builder, and account export and deletion controls. The mobile app needs an active connection for private record reads and writes.
