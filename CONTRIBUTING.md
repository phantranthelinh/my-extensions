# Adding an extension

1. Create a folder for it, with its own README that says how to install it.
2. For VSCode, package it to a `.vsix` in that folder, named after the folder. The download link is:

   ```
   https://github.com/phantranthelinh/my-extensions/raw/main/<name>/<name>.vsix
   ```

3. Add a row to the table in the [main README](README.md). It only lists the extensions; install steps stay in each extension's README.

`install.bat` installs every `.vsix` in this repo at once (needs `code` in `PATH`).

If an extension publishes GitHub Releases, use `gh release create --latest=false`: the browser-bridge install command downloads from this repo's latest release.
