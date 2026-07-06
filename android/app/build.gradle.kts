plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// 构建前自动把 Web 文件复制到 assets
tasks.register<Copy>("copyWebAssets") {
    from("../../") {
        include("index.html", "manifest.json", "sw.js")
        include("css/**")
        include("js/**")
        include("vendor/**")
        include("icon-*.png")
    }
    into("src/main/assets")
}

tasks.named("preBuild") {
    dependsOn("copyWebAssets")
}

android {
    namespace = "com.meter.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.meter.app"
        minSdk = 24
        targetSdk = 36
        versionCode = 30001
        versionName = "3.2.0"

        // Dev server URL — emulator uses 10.0.2.2 to reach host localhost
        buildConfigField("String", "DEV_SERVER_URL", "\"http://10.0.2.2:3000\"")
    }

    buildTypes {
        debug {
            isDebuggable = true
        }
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.12.1")
}
