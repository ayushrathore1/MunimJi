@echo off
cd /d "%~dp0"
java --enable-native-access=ALL-UNNAMED -cp "lib\*" com.munimji.desktop.Launcher
if errorlevel 1 echo Check that 64-bit Java 21 or newer is installed and the full ZIP is extracted.
pause
