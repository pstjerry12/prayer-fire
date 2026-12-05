# Prayer Fire — R8 rules for the RELEASE build (minifyEnabled true in app/build.gradle).
#
# R8 renames and removes code that looks unused. Anything found by NAME at run time must be kept here, or the
# app breaks only in the Play Store build (debug builds are not shrunk). The libraries ship most rules themselves:
# Capacitor keeps every @CapacitorPlugin / Plugin subclass and its @PluginMethod methods (the web app calls them
# by name), Google Mobile Ads, AndroidX and RevenueCat's SDK bring their own. Activities, services, receivers and
# the widget in AndroidManifest.xml are kept automatically.

# Prayer Fire's own native code (alarm engine, read-aloud, MainActivity). Small, and called from the web app
# and from the system by name, so it is kept whole and readable.
-keep class com.prayerfire.app.** { *; }

# RevenueCat's Capacitor bridge and its shared hybrid layer (purchase data is passed to the web app as maps).
-keep class com.revenuecat.purchases.capacitor.** { *; }
-keep class com.revenuecat.purchases.hybridcommon.** { *; }

# Capacitor's web-view bridge and its annotations (read at run time).
-keep class com.getcapacitor.** { *; }
-keepattributes *Annotation*, Signature, InnerClasses, EnclosingMethod

# Methods the web page calls through addJavascriptInterface.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Readable crash reports in Play Console (file and line numbers; R8's mapping file is put inside the .aab,
# so Play turns the renamed names back into real ones).
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
