plugins {
    application
}

dependencies {
    implementation(project(":android:core:database"))
    implementation("io.github.pasichdev:sealite-jvm:1.0.2")
    implementation("org.json:json:20250107")
    testImplementation("junit:junit:4.13.2")
}

application {
    mainClass.set("com.munimji.desktop.Launcher")
    applicationName = "MunimJi"
}

distributions {
    main {
        contents {
            from("../web/build") {
                into("web")
                // The private resolver uses exact shop names, without the demo spelling model.
                exclude("spelling/indicxlit*", "spelling/vocab.json", "spelling/worker.js")
            }
            from("Start-MunimJi.cmd")
            from("READ-ME.txt")
        }
    }
}
