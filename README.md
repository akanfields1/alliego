# System Failure

The complete, offline Android edition of ALLIE GO! — SYSTEM FAILURE. The
five-stage game is bundled in the APK; no internet connection or device
permissions are required. The launcher uses the approved square artwork,
with a padded adaptive foreground to preserve it under launcher masks.

## Install the APK

On GitHub, open **Actions → Build System Failure APK → latest successful run**
and download the **SystemFailure-APK** artifact. Unzip it and install
`SystemFailure.apk` on Android 8.0 or newer (a current Android System WebView
is recommended). The game runs in immersive landscape and stores progress and
volume settings locally. Browser-site progress is separate from Android saves.

## Build locally

Install JDK 17, Android SDK platform/build tools 35, and Gradle 8.9.
Run `gradle :app:assembleDebug`. Output: `app/build/outputs/apk/debug/app-debug.apk`.

This is a debug-signed playtest build, not a Play Store release. To publish
or upgrade installed builds reliably without resetting progress, use a stable
private release signing key kept out of this public repository.
