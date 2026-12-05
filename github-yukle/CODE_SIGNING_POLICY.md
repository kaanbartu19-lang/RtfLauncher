# Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

## Scope
Signed artifacts are `RTFLauncher.exe` and `RTFLauncher-Setup-<version>.exe`, built by GitHub Actions
(`.github/workflows/release.yml`) from this public repository. The in-game Fabric mod (`mod/`) is built
from source in the same workflow and bundled with the launcher. Third-party components (Electron,
Node.js packages) are not signed with this certificate.

## Team roles
| Role | Members |
|---|---|
| Committers and reviewers | Project owner |
| Approvers | Project owner |

Every signing request is approved manually by an approver. Maintainers use multi-factor authentication on GitHub and SignPath.

## Privacy
See [PRIVACY.md](PRIVACY.md). The launcher does not transfer information to other networked systems
except those listed there, and only to provide its features.
