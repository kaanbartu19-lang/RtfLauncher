#!/usr/bin/env python3
"""RTFLauncher için Microsoft Store (MSIX) paketi üretir.

Kullanım:
  python3 build/make-msix.py --name <Package/Identity/Name> --publisher "<Package/Identity/Publisher>" \
      --publisher-name "<PublisherDisplayName>" [--version 1.2.0] [--src dist/win-unpacked] [--out dist/RTFLauncher.msix]

Paket imzasızdır: Store'a yüklenince Microsoft kendisi imzalar.
Dosyalar sıkıştırılmadan (stored) yazılır; blok haritası 64 KB bloklardan oluşur.
"""
import argparse, base64, hashlib, io, os, struct, sys, time, zlib
from xml.sax.saxutils import escape
from urllib.parse import quote

BLOCK = 65536

def png_assets(icon_path, out_dir):
    from PIL import Image
    src = Image.open(icon_path).convert('RGBA')
    os.makedirs(out_dir, exist_ok=True)
    sizes = {
        'StoreLogo.png': (50, 50), 'Square44x44Logo.png': (44, 44), 'Square150x150Logo.png': (150, 150),
        'Square44x44Logo.targetsize-256_altform-unplated.png': (256, 256),
        'Square44x44Logo.targetsize-48_altform-unplated.png': (48, 48),
        'Square44x44Logo.targetsize-32_altform-unplated.png': (32, 32),
        'Square44x44Logo.targetsize-24_altform-unplated.png': (24, 24),
        'Square44x44Logo.targetsize-16_altform-unplated.png': (16, 16),
        'Wide310x150Logo.png': (310, 150), 'SplashScreen.png': (620, 300),
    }
    for name, (w, h) in sizes.items():
        canvas = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        side = min(w, h)
        # kare logolarda kenar boşluğu, geniş olanlarda ortalanmış logo
        pad = 0 if 'altform-unplated' in name else int(side * 0.08)
        ic = src.resize((side - 2 * pad, side - 2 * pad), Image.LANCZOS)
        canvas.paste(ic, ((w - ic.width) // 2, (h - ic.height) // 2), ic)
        canvas.save(os.path.join(out_dir, name))

def manifest(a):
    v = a.version + '.0' if a.version.count('.') == 2 else a.version
    return f'''<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap rescap">
  <Identity Name="{escape(a.name)}" Publisher="{escape(a.publisher, {'"': '&quot;'})}" Version="{v}" ProcessorArchitecture="x64" />
  <Properties>
    <DisplayName>{escape(a.display)}</DisplayName>
    <PublisherDisplayName>{escape(a.publisher_name)}</PublisherDisplayName>
    <Logo>assets\\StoreLogo.png</Logo>
    <Description>RTFMC topluluğu için Minecraft launcher</Description>
  </Properties>
  <Resources>
    <Resource Language="tr-tr" />
    <Resource Language="en-us" />
  </Resources>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>
  <Capabilities>
    <Capability Name="internetClient" />
    <rescap:Capability Name="runFullTrust" />
    <DeviceCapability Name="microphone" />
  </Capabilities>
  <Applications>
    <Application Id="RTFLauncher" Executable="RTFLauncher.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="{escape(a.display)}" Description="RTFMC Minecraft launcher"
        BackgroundColor="transparent" Square150x150Logo="assets\\Square150x150Logo.png" Square44x44Logo="assets\\Square44x44Logo.png">
        <uap:DefaultTile Wide310x150Logo="assets\\Wide310x150Logo.png" />
        <uap:SplashScreen Image="assets\\SplashScreen.png" />
      </uap:VisualElements>
    </Application>
  </Applications>
</Package>
'''

CT = {'exe': 'application/x-msdownload', 'dll': 'application/x-msdownload', 'png': 'image/png', 'json': 'application/json',
      'html': 'text/html', 'txt': 'text/plain', 'xml': 'application/xml'}

def content_types(exts):
    d = ''.join(f'<Default Extension="{e}" ContentType="{CT.get(e.lower(), "application/octet-stream")}"/>' for e in sorted(exts))
    return ('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            + d + '<Override PartName="/AppxManifest.xml" ContentType="application/vnd.ms-appx.manifest+xml"/>'
            '<Override PartName="/AppxBlockMap.xml" ContentType="application/vnd.ms-appx.blockmap+xml"/></Types>').encode('utf-8')

class Zip:
    def __init__(self, f):
        self.f = f; self.entries = []
        t = time.localtime(); self.dt = ((t.tm_hour << 11) | (t.tm_min << 5) | (t.tm_sec // 2), ((t.tm_year - 1980) << 9) | (t.tm_mon << 5) | t.tm_mday)
    def add(self, part, data):
        name = part.encode('utf-8')
        crc = zlib.crc32(data) & 0xffffffff
        off = self.f.tell()
        flags = 0x800 if any(b > 127 for b in name) else 0
        lfh = struct.pack('<IHHHHHIIIHH', 0x04034b50, 20, flags, 0, self.dt[0], self.dt[1], crc, len(data), len(data), len(name), 0) + name
        self.f.write(lfh); self.f.write(data)
        self.entries.append((name, crc, len(data), off, flags))
        return len(lfh)
    def close(self):
        cd = self.f.tell()
        for name, crc, size, off, flags in self.entries:
            self.f.write(struct.pack('<IHHHHHHIIIHHHHHII', 0x02014b50, 20, 20, flags, 0, self.dt[0], self.dt[1], crc, size, size, len(name), 0, 0, 0, 0, 0, off) + name)
        end = self.f.tell()
        n = len(self.entries)
        self.f.write(struct.pack('<IHHHHIIH', 0x06054b50, 0, 0, n, n, end - cd, cd, 0))

def part_name(rel):
    # OPC parça adı: her segment yüzde-kodlanır
    return '/'.join(quote(seg, safe="!$&'()*+,;=@-._~") for seg in rel.split('/'))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--name', required=True); ap.add_argument('--publisher', required=True)
    ap.add_argument('--publisher-name', required=True); ap.add_argument('--display', default='RTFLauncher')
    ap.add_argument('--version', default='1.2.0'); ap.add_argument('--src', default='dist/win-unpacked')
    ap.add_argument('--icon', default='src/assets/icon.png'); ap.add_argument('--out', default='dist/RTFLauncher.msix')
    a = ap.parse_args()
    if not a.publisher.startswith('CN='): sys.exit('Publisher "CN=..." ile başlamalı (Partner Center\'daki Package/Identity/Publisher değeri).')
    assets = os.path.join('/tmp', 'msix-assets'); png_assets(a.icon, assets)
    files = []
    for root, _, fs in os.walk(a.src):
        for fn in sorted(fs):
            full = os.path.join(root, fn); rel = os.path.relpath(full, a.src).replace(os.sep, '/')
            files.append((rel, full))
    files.sort()
    for fn in sorted(os.listdir(assets)): files.append(('assets/' + fn, os.path.join(assets, fn)))
    man = manifest(a).encode('utf-8')
    blockmap = ['<?xml version="1.0" encoding="UTF-8"?>\n<BlockMap xmlns="http://schemas.microsoft.com/appx/2010/blockmap" HashMethod="http://www.w3.org/2001/04/xmlenc#sha256">']
    exts = set()
    os.makedirs(os.path.dirname(a.out) or '.', exist_ok=True)
    with open(a.out, 'wb') as f:
        z = Zip(f)
        def put(rel, data):
            lfh = z.add(part_name(rel), data)
            blocks = ''.join('<Block Hash="%s"/>' % base64.b64encode(hashlib.sha256(data[i:i + BLOCK]).digest()).decode() for i in range(0, len(data), BLOCK))
            blockmap.append('<File Name="%s" Size="%d" LfhSize="%d">%s</File>' % (escape(rel.replace('/', '\\'), {'"': '&quot;'}), len(data), lfh, blocks))
            if '.' in rel.split('/')[-1]: exts.add(rel.rsplit('.', 1)[1])
        for rel, full in files:
            with open(full, 'rb') as fh: put(rel, fh.read())
        put('AppxManifest.xml', man)
        blockmap.append('</BlockMap>')
        z.add('AppxBlockMap.xml', '\n'.join(blockmap).encode('utf-8'))
        z.add('[Content_Types].xml', content_types(exts))
        z.close()
    print('MSIX hazır:', a.out, round(os.path.getsize(a.out) / 1048576, 1), 'MB,', len(files) + 1, 'dosya')

if __name__ == '__main__':
    main()
