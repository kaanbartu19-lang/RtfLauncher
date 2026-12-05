# RTFLauncher

RTFMC topluluğu için Minecraft Java Edition launcher'ı (Electron) ve oyun içi kozmetik modu (Fabric 1.21.11).

- Microsoft girişi, Fabric profilleri, Modrinth'ten mod/shader/modpaket kurulumu
- Kozmetikler ve skinler, oyun içinde RTF kozmetik modu ile
- Arkadaşlar, metin ve ses kanalları, görevler

## İndir
[Releases](../../releases) sayfasından `RTFLauncher-Setup-<sürüm>.exe`.

## Derleme
```
npm ci
npx electron-builder --win dir --x64
```
Mod: `cd mod && gradle build` (JDK 25, Gradle 9.9). Sürümler GitHub Actions ile otomatik derlenir.

## Code signing
Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org). See [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md).

## License
MIT. Minecraft is a trademark of Mojang/Microsoft; this project is not affiliated with them.
