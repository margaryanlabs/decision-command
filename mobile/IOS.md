# MOBILE-INT-009 — Native iOS simulator candidate

Android uses the existing Capacitor local-bundle pipeline. iOS now has a matching pinned platform dependency candidate and simulator build script. The iOS dependency pin is aligned with existing core/android/CLI 8.6.3; registry availability and compatibility must be verified before generating the lockfile. No remote server URL, browser redirect, signing credentials, distribution or paid infrastructure added.

## Build on an existing permitted macOS runner

1. Confirm the exact Capacitor iOS pin is available and the compatible Xcode/SDK requirements from its release documentation. Install Node >=22.21.1 and compatible Xcode with simulator SDK.
2. In mobile/, generate and review package-lock.json; commit it before release acceptance. Run npm ci.
3. Run npm run ios:preflight, npm run ios:simulator. The script runs the existing tests and compiles local assets, generates/syncs the iOS platform and attempts an unsigned simulator build.
4. Inspect generated Xcode project, Info.plist, permissions, local bundle, and the resulting app. If the generated layout differs from the expected App project, stop and inspect instead of guessing.
5. Install on a simulator using Xcode or simctl and test physical iPhone separately. No IPA, Apple distribution signing, or App Store submission is implemented by this command.

## Security and release constraints

The local-bundle check requires the app ID, no server override, an executable and an exact SHA256 match of the bundled index.html with dist/index.html. It is not a full asset or runtime verification. Native app API origins differ from the existing exact web preview CORS allowlist. Do not loosen that allowlist, use native transport to bypass it, or activate private flags until a dedicated native API/security acceptance and two-account isolation pass. Native push, background monitoring, haptics and persistent credential storage remain unimplemented. No automatic publication. Physical Android/Fold/iOS, full build, and signing remain HOLD.

Current authoring environment: Linux, Node 22.16.0, no Xcode or adb detected; iOS and Android binaries not built. Tests added, native test execution pending.
