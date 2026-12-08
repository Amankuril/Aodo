# Android upload keystores

Put these three files here:

| File | App |
|---|---|
| `aodo-user-upload.jks` | `com.aodo.user` |
| `aodo-driver-upload.jks` | `com.aodo.driver` |
| `aodo-partner-upload.jks` | `com.aodo.partner` |

Git tracks only the `.jks` files and this README in this folder.

- **No passwords here.** Store password, key alias and key password are saved in the developer panel: `/developer/app-keys`.
- A release build reads them from `~/.gradle/gradle.properties`; the panel has a button that copies those lines.
- Keep this repository private: anyone who can read it can download the keystores, including from git history.
