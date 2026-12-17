# Release signing

Every APK is signed so Android knows updates come from the same developer.

- `release.p12` is ReadyMade's private release key, **locked with the `SIGNING_PASSWORD` repository secret**.
  It was created on GitHub's runner by the "Create signing key" workflow; it has never been unlocked anywhere else.
  Without the password the file is useless, so it is safe to keep here (and this repo is its backup).
- `fingerprint.txt` is the key's public SHA-256 certificate fingerprint. Google's Android Developer Console
  asks for it when registering the app.
- Keep the password in a password manager. **If the password is lost, updates can't be signed and everyone
  has to uninstall and reinstall.** Never paste it into chat, code or an issue.

Until both the secret and `release.p12` exist, builds fall back to the shared debug key (testing only).
