plugins {
    kotlin("jvm")
    id("com.google.devtools.ksp")
}

dependencies {
    api(project(":android:core:ledger"))
    api("androidx.sqlite:sqlite:2.5.2")
    implementation("androidx.room:room-runtime:2.7.2")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-core:1.8.1")
    ksp("androidx.room:room-compiler:2.7.2")
    testImplementation("androidx.sqlite:sqlite-bundled:2.5.2")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20250107")
}

ksp {
    arg("room.schemaLocation", file("schemas").absolutePath)
}

tasks.processTestResources {
    from(rootProject.file("evals/edge_cases.jsonl"))
    from("schemas") { include("**/1.json", "**/2.json") }
}
