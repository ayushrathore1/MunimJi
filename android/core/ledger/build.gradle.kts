plugins {
    kotlin("jvm")
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20250107")
}

tasks.processTestResources {
    from(rootProject.file("evals/edge_cases.jsonl"))
}
