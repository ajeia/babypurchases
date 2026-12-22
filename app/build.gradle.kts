import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
}

android {
    namespace = "com.malish.purchases"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.malish.purchases"
        minSdk = 24
        targetSdk = 35
        versionCode = 19
        versionName = "1.18"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

base {
    archivesName.set("baby")
}

val apkOutputsDir = layout.buildDirectory.dir("outputs/apk")
val debugApkDir = layout.buildDirectory.dir("outputs/apk/debug")
val releaseApkDir = layout.buildDirectory.dir("outputs/apk/release")

listOf(
    "packageDebug" to debugApkDir,
    "packageRelease" to releaseApkDir
).forEach { (taskName, targetDirProvider) ->
    tasks.matching { it.name == taskName }.configureEach {
        doLast {
            val dir = targetDirProvider.get().asFile
            val rootOut = apkOutputsDir.get().asFile
            val staleInnerBaby = dir.resolve("baby.apk")
            if (staleInnerBaby.exists()) {
                staleInnerBaby.delete()
            }

            val generatedApk = dir.listFiles()
                ?.firstOrNull { it.isFile && it.extension == "apk" && it.name != "baby.apk" }
            if (generatedApk != null) {
                rootOut.mkdirs()
                generatedApk.copyTo(rootOut.resolve("baby.apk"), overwrite = true)
            }
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.JVM_17
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
}
