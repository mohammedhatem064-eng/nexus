plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

val releaseSigningValues = mapOf(
    "storeFile" to (providers.gradleProperty("NEXUS_ANDROID_KEYSTORE_PATH").orNull ?: System.getenv("NEXUS_ANDROID_KEYSTORE_PATH")),
    "storePassword" to (providers.gradleProperty("NEXUS_ANDROID_KEYSTORE_PASSWORD").orNull ?: System.getenv("NEXUS_ANDROID_KEYSTORE_PASSWORD")),
    "keyAlias" to (providers.gradleProperty("NEXUS_ANDROID_KEY_ALIAS").orNull ?: System.getenv("NEXUS_ANDROID_KEY_ALIAS")),
    "keyPassword" to (providers.gradleProperty("NEXUS_ANDROID_KEY_PASSWORD").orNull ?: System.getenv("NEXUS_ANDROID_KEY_PASSWORD")),
)
val releaseSigningConfigured = releaseSigningValues.values.all { !it.isNullOrBlank() }
val configuredApplicationId = providers.gradleProperty("NEXUS_ANDROID_APPLICATION_ID").orNull
    ?: System.getenv("NEXUS_ANDROID_APPLICATION_ID")
val androidApplicationId = configuredApplicationId?.trim()?.takeIf { it.isNotEmpty() }
    ?: "com.example.nexus_client"
if (releaseSigningValues.values.any { !it.isNullOrBlank() } && !releaseSigningConfigured) {
    throw GradleException("Set all NEXUS_ANDROID_KEYSTORE_PATH, NEXUS_ANDROID_KEYSTORE_PASSWORD, NEXUS_ANDROID_KEY_ALIAS and NEXUS_ANDROID_KEY_PASSWORD values to sign a release.")
}

android {
    namespace = "com.example.nexus_client"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    if (releaseSigningConfigured) {
        signingConfigs {
            create("nexusRelease") {
                storeFile = file(releaseSigningValues.getValue("storeFile")!!)
                storePassword = releaseSigningValues.getValue("storePassword")
                keyAlias = releaseSigningValues.getValue("keyAlias")
                keyPassword = releaseSigningValues.getValue("keyPassword")
            }
        }
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = androidApplicationId
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    buildTypes {
        release {
            signingConfig = if (releaseSigningConfigured) signingConfigs.getByName("nexusRelease") else null
        }
    }
}

gradle.taskGraph.whenReady {
    if (allTasks.any { it.name.contains("Release", ignoreCase = true) } && !releaseSigningConfigured) {
        throw GradleException("Refusing an unsigned or debug-signed release. Configure the NEXUS_ANDROID_KEYSTORE_* signing values first.")
    }
    if (allTasks.any { it.name.contains("Release", ignoreCase = true) } && androidApplicationId.startsWith("com.example.")) {
        throw GradleException("Refusing a release with the template package ID. Set an owner-controlled NEXUS_ANDROID_APPLICATION_ID first.")
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
