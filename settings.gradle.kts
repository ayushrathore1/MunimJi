pluginManagement {
    repositories {
        mavenCentral()
    }
}

dependencyResolutionManagement {
    repositories {
        google { content { includeGroupByRegex("androidx[.].*") } }
        mavenCentral()
    }
}

rootProject.name = "MunimJi"
include(":android:core:ledger", ":android:core:database")
include(":desktop")
