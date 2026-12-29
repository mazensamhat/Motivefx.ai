# Existing RevenueCat Amazon 9.29.0 consumer protections, excluding only the
# global -dontoptimize directive (RevenueCat purchases-android issue #3496).
# Exact upstream: https://github.com/RevenueCat/purchases-android/blob/9.29.0/feature/amazon/consumer-rules.pro
-dontwarn com.amazon.**
-keep class com.amazon.** {*;}
-keepattributes *Annotation*
