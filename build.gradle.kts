plugins {
    kotlin("jvm") version "2.0.21" apply false
    id("com.google.devtools.ksp") version "2.0.21-1.0.28" apply false
}

val ktlint by configurations.creating

dependencies {
    ktlint("com.pinterest.ktlint:ktlint-cli:1.5.0:all") { isTransitive = false }
}

tasks.register<JavaExec>("ktlintCheck") {
    group = "verification"
    classpath = ktlint
    mainClass.set("com.pinterest.ktlint.Main")
    args("*.gradle.kts", "desktop/build.gradle.kts", "android/core/*/*.gradle.kts", "android/core/*/src/**/*.kt")
}

// During the JVM-only phase these tasks produce library JARs and run their unit tests.
tasks.register("assembleDebug") {
    dependsOn(":android:core:ledger:jar", ":android:core:database:jar")
}

tasks.register("testDebugUnitTest") {
    dependsOn(":android:core:ledger:test", ":android:core:database:test", ":desktop:test")
}
