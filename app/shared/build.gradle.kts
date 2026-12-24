plugins {
    alias(libs.plugins.multiplatform)
    alias(libs.plugins.android.library)
    alias(libs.plugins.compose)
    alias(libs.plugins.compose.compiler)
}

kotlin {
    android {
        namespace = "com.clasp.dot.shared"
        compileSdk { version = release(37) { minorApiLevel = 2 } }
        minSdk = 26
        androidResources { enable = true }
    }
    listOf(iosArm64(), iosSimulatorArm64()).forEach {
        it.binaries.framework { baseName = "Shared"; isStatic = true }
    }
    jvm() // only for tests and the previews in jvmTest; there is no desktop app

    sourceSets {
        commonMain.dependencies {
            implementation(libs.compose.runtime)
            implementation(libs.compose.foundation)
            implementation(libs.compose.ui)
            implementation(libs.compose.backhandler)
            implementation(libs.compose.resources)
            implementation(libs.coroutines.core)
            implementation(libs.kable)
            implementation(libs.settings)
        }
        commonTest.dependencies {
            implementation(kotlin("test"))
            implementation(libs.coroutines.test)
            implementation(libs.settings.test)
        }
        androidMain.dependencies { implementation(libs.activity.compose) }
        jvmTest.dependencies { implementation(compose.desktop.currentOs) }
    }
}

compose.resources { packageOfResClass = "com.clasp.dot.res" }

tasks.withType<Test> {
    listOf("DOT_CORE", "SHOTS").forEach { k -> System.getenv(k)?.let { environment(k, it) } }
}
