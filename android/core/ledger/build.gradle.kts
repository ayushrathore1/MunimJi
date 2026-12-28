plugins {
    kotlin("jvm") version "2.0.21"
}

val ktlint by configurations.creating

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20250107")
    ktlint("com.pinterest.ktlint:ktlint-cli:1.5.0:all") { isTransitive = false }
}

tasks.processTestResources {
    from(rootProject.file("evals/edge_cases.jsonl"))
}

tasks.register<JavaExec>("ktlintCheck") {
    group = "verification"
    classpath = ktlint
    mainClass.set("com.pinterest.ktlint.Main")
    workingDir = rootDir
    args("*.gradle.kts", "android/core/ledger/*.gradle.kts", "android/core/ledger/src/**/*.kt")
}

// Keep the repository's verification commands usable during the JVM-only phase.
tasks.register("assembleDebug") { dependsOn("jar") }
tasks.register("testDebugUnitTest") { dependsOn("test") }
