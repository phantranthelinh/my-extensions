@echo off
rem Installs the .vsix file found in each extension folder.
for /d %%d in ("%~dp0*") do for %%f in ("%%d\*.vsix") do call code --install-extension "%%f" --force
pause
