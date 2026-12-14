#!/usr/bin/env python3
"""Write the Licenses folder of the Mac app (BUG-780) and of the Windows app (BUG-1415).

Everything Cassette ships that someone else wrote, with its licence, in one
place a person (or a lawyer) can open: Contents/Resources/Licenses on the Mac,
<install folder>/Licenses on Windows (Help > Open-Source Licenses opens it).

  README.txt                 what is here and where each GPL/LGPL source lives
  THIRD-PARTY-NOTICES.txt    every component, its version, licence and licence text
  tools/<name-version>/      the rip and transcode tools' own licence files
  source/                    those tools' exact upstream source tarballs
  navidrome/                 Navidrome's licence and the fork commit it was built from
  cassette/                  Cassette's own licence and the public release its source is at
  PROGRAMS.txt               (Windows) every program file in the app and the notice that covers it

Sources of the list, each read from what is actually being shipped:
  the tools build (build-tools-macos.sh output) on the Mac; on Windows the
  programs fetched ready-made (bundle-windows.sh's staged list) and MSYS2's own
  package records (program_notices.py); the Navidrome fork checkout, the bundled
  Node archive, the UI server's node_modules, the hub's and Navidrome's Go
  modules (for the platform they are built for), the shell's Rust crates (for
  its target), and every font file in the UI server (font_notices.py). A font
  file, or on Windows a program file, whose licence can't be found stops it.

--fonts-only writes the fonts alone (THIRD-PARTY-NOTICES.txt with only them), for a
rehearsal or a check on a server tree without the rest of a release's inputs.

Stdlib only; reads the Go and Cargo caches offline.
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import font_notices  # noqa: E402
import program_notices  # noqa: E402

# Per platform: the name in the notices, the Rust target the shell is built for, and how each Go program is built
# (bundle-*.sh): Windows' hub without cgo, its Navidrome with it (the database driver is C).
PLATFORMS = {
    "mac": {"name": "Mac", "rust": "aarch64-apple-darwin", "hub_env": {}, "navidrome_env": {}},
    "windows": {"name": "Windows", "rust": "x86_64-pc-windows-msvc",
                "hub_env": {"GOOS": "windows", "GOARCH": "amd64", "CGO_ENABLED": "0"},
                "navidrome_env": {"GOOS": "windows", "GOARCH": "amd64", "CGO_ENABLED": "1"}},
}
# The NSIS that writes the Windows installer and its uninstall.exe (tauri-bundler's NSIS_URL, nsis-3.13.zip), and
# Tauri's own NSIS plug-in the installer runs (its NSIS_TAURI_UTILS url, nsis_tauri_utils-v0.6.1). Tauri fetches both
# during its own build, after this folder is made, so their licences are carried in licences/windows/.
INSTALLER = [("NSIS", "3.13", "zlib/libpng, bzip2, CPL-1.0", "nsis"),
             ("nsis_tauri_utils (Tauri's installer plug-in)", "0.6.1", "MIT OR Apache-2.0", "nsis-tauri-utils")]

LICENSE_RE = re.compile(r"^(licen[cs]e|copying|notice|copyright|unlicense)([._-].*)?$", re.I)


def licence_files(d):
    try:
        names = sorted(os.listdir(d))
    except OSError:
        return []
    return [os.path.join(d, n) for n in names if LICENSE_RE.match(n) and os.path.isfile(os.path.join(d, n))]


def read(path):
    with open(path, "rb") as f:
        return f.read().decode("utf-8", "replace").strip()


class Notices:
    def __init__(self, platform="Mac"):
        self.platform = platform
        self.entries = {}  # (group, name, version) -> (licence, [texts])

    @staticmethod
    def header(name, version, licence):
        """An entry's first line in THIRD-PARTY-NOTICES.txt (PROGRAMS.txt and check-licences.py name entries by it)."""
        return f"{name} {version}".rstrip() + (f"  ({licence})" if licence else "")

    def where(self, group, name, version):
        """Where an entry is, as PROGRAMS.txt says it; None if there is no such entry."""
        key = (group, name, version or "")
        if key not in self.entries:
            return None
        return f"THIRD-PARTY-NOTICES.txt > {group} > {self.header(name, version, self.entries[key][0])}"

    def add(self, group, name, version, licence, d):
        key = (group, name, version or "")
        if key in self.entries:
            return
        texts = [(os.path.basename(p), read(p)) for p in licence_files(d)] if d else []
        self.entries[key] = (licence or "", texts)

    def add_texts(self, group, name, version, licence, texts):
        self.entries.setdefault((group, name, version or ""), (licence or "", texts))

    def write(self, path):
        groups = {}
        for (group, name, version), v in sorted(self.entries.items()):
            groups.setdefault(group, []).append((name, version, v))
        with open(path, "w", encoding="utf-8") as out:
            out.write(f"Cassette for {self.platform}: third-party software notices\n\n")
            out.write("Cassette includes the open-source software listed below. Each is used under\n")
            out.write("its own licence, reproduced in full after its name. See README.txt for where\n")
            out.write("to get the source of the GPL and LGPL components.\n")
            for group, items in groups.items():
                out.write("\n\n" + "=" * 78 + "\n" + group + "\n" + "=" * 78 + "\n")
                for name, version, (licence, texts) in items:
                    out.write("\n" + "-" * 78 + "\n")
                    out.write(self.header(name, version, licence) + "\n")
                    if not texts:
                        out.write("\n(No licence file in the package; licence as declared above.)\n")
                    for fname, text in texts:
                        out.write(f"\n[{fname}]\n{text}\n")
        return sum(len(i) for i in groups.values())


def npm_installed(roots):
    """Every package in the full installs (node_modules folders, hoisted or pnpm's): {(name, version): folder}, a
    copy with a licence file first. Next's standalone copy keeps only the files the server loads, which leaves most
    packages' LICENSE behind; the same package at the same version in the install the copy was made from has it."""
    found, seen = {}, set()

    def scan(nm):
        # A workspace links its packages into each other's node_modules, so a folder can be reached again through a
        # link; each real folder is read once.
        real = os.path.realpath(nm)
        if real in seen:
            return
        seen.add(real)
        try:
            names = sorted(os.listdir(nm))
        except OSError:
            return
        for n in names:
            d = os.path.join(nm, n)
            if n == ".pnpm":
                for store in sorted(os.listdir(d)) if os.path.isdir(d) else []:
                    scan(os.path.join(d, store, "node_modules"))
                continue
            if n.startswith(".") or not os.path.isdir(d):
                continue
            for pkg in ([os.path.join(d, s) for s in sorted(os.listdir(d))] if n.startswith("@") else [d]):
                try:
                    with open(os.path.join(pkg, "package.json"), encoding="utf-8") as f:
                        j = json.load(f)
                except (OSError, ValueError):
                    continue
                key = (j.get("name"), j.get("version"))
                if key not in found or (licence_files(pkg) and not licence_files(found[key])):
                    found[key] = pkg
                if os.path.isdir(os.path.join(pkg, "node_modules")):
                    scan(os.path.join(pkg, "node_modules"))

    for r in roots:
        scan(r)
    return found


# sharp's prebuilt packages hold libvips and the libraries built into it (LGPL-3.0 and others), which they list only
# in their README.md; their LICENSE, where there is one, is sharp's own Apache-2.0. Their notice carries that list
# and the LGPL-3.0's text as well.
BUILT_IN_LIST = re.compile(r"^@img/sharp-(libvips-)?(darwin|linux|linuxmusl|win32|wasm32)")


def npm_packages(notices, server_dir, installed=None, licences_dir=None):
    seen = set()
    root = os.path.join(server_dir, "node_modules")
    for dirpath, dirnames, filenames in os.walk(root, followlinks=False):
        if "package.json" not in filenames:
            continue
        real = os.path.realpath(dirpath)
        if real in seen:
            continue
        seen.add(real)
        try:
            with open(os.path.join(dirpath, "package.json"), encoding="utf-8") as f:
                pkg = json.load(f)
        except (OSError, ValueError):
            continue
        name, version = pkg.get("name"), pkg.get("version")
        if not name or not version or name.startswith("@discovery/"):
            continue
        lic = pkg.get("license")
        if isinstance(lic, dict):
            lic = lic.get("type")
        if not lic and isinstance(pkg.get("licenses"), list):
            lic = " OR ".join(x.get("type", "") for x in pkg["licenses"] if isinstance(x, dict))
        full = (installed or {}).get((name, version))
        notices.add("UI server (Node packages)", name, version, lic,
                    dirpath if licence_files(dirpath) or not full else full)
        if BUILT_IN_LIST.match(name) and licences_dir:
            key = ("UI server (Node packages)", name, version)
            licence, texts = notices.entries[key]
            readme = next((os.path.join(d, "README.md") for d in (dirpath, full)
                           if d and os.path.isfile(os.path.join(d, "README.md"))), None)
            if not any(t[0] == "README.md" for t in texts):
                if not readme:
                    sys.exit(f"collect-notices: {name} {version} holds libraries it lists only in its README.md,"
                             " and there is none (pass the full install with --npm-install)")
                extra = [("README.md", read(readme))]
                extra.append(("LGPL-3.0-or-later.txt", read(os.path.join(licences_dir, "spdx", "LGPL-3.0-or-later.txt"))))
                notices.entries[key] = (licence, texts + extra)


def go_modules(notices, group, module_dir, tags, build_env=None):
    """Every module the program links, as `go list` sees it for the platform it is built for (build_env: GOOS,
    GOARCH, CGO_ENABLED as the bundle script builds it; a cross listing otherwise turns cgo off and drops C-backed
    packages)."""
    env = dict(os.environ, GOFLAGS="-mod=mod", GOPROXY="off", **(build_env or {}))
    fmt = "{{with .Module}}{{if not .Main}}{{.Path}}\t{{.Version}}\t{{with .Replace}}{{.Dir}}{{else}}{{.Dir}}{{end}}{{end}}{{end}}"
    cmd = ["go", "list", "-deps", "-f", fmt]
    if tags:
        cmd += ["-tags", tags]
    out = subprocess.run(cmd + ["."], cwd=module_dir, env=env, check=True, capture_output=True, text=True, encoding="utf-8").stdout
    for line in sorted(set(out.splitlines())):
        parts = line.split("\t")
        if len(parts) == 3 and parts[2]:
            notices.add(group, parts[0], parts[1], None, parts[2])


def rust_crates(notices, manifest, target="aarch64-apple-darwin"):
    out = subprocess.run(
        ["cargo", "metadata", "--format-version", "1", "--offline",
         "--filter-platform", target, "--manifest-path", manifest],
        # cargo answers in UTF-8; Windows would read it in its own code page and stop on a crate author's name
        check=True, capture_output=True, text=True, encoding="utf-8").stdout
    meta = json.loads(out)
    pkgs = {p["id"]: p for p in meta["packages"]}
    nodes = {n["id"]: n for n in meta["resolve"]["nodes"]}
    root = meta["resolve"]["root"]
    shipped, todo = set(), [root]
    while todo:  # only what is linked into the app: normal dependencies, not build or dev
        nid = todo.pop()
        if nid in shipped:
            continue
        shipped.add(nid)
        for dep in nodes[nid]["deps"]:
            if any(k.get("kind") is None for k in dep["dep_kinds"]):
                todo.append(dep["pkg"])
    shipped.discard(root)
    for nid in shipped:
        p = pkgs[nid]
        notices.add("App shell (Rust crates)", p["name"], p["version"], p.get("license"),
                    os.path.dirname(p["manifest_path"]))


MODULES = ("UI server (Node packages)", "Music server (Go modules)", "Library hub (Go modules)",
           "App shell (Rust crates)")
SPDX_WORDS = {"AND", "OR", "WITH"}


def declared_texts(notices, licences_dir):
    """A module whose package holds no licence file (some crates and npm packages are published without one) carries
    the standard text of each licence it declares, from licences/spdx/ (or licences/, for Apache-2.0), saying so.
    Returns the modules still without any licence text, which the caller stops on."""
    bare = []
    for (group, name, version), (licence, texts) in sorted(notices.entries.items()):
        if group not in MODULES or texts:
            continue
        ids = [i for i in re.findall(r"[A-Za-z0-9.+-]+", licence or "") if i not in SPDX_WORDS]
        found = []
        for i in ids:
            i = {"Apache-2": "Apache-2.0", "Apache2": "Apache-2.0"}.get(i, i)
            path = next((p for p in (os.path.join(licences_dir, "spdx", f"{i}.txt"), os.path.join(licences_dir, f"{i}.txt"))
                         if os.path.isfile(p)), None)
            if not path:
                found = []
                break
            found.append((f"{i}.txt", f"(The package holds no licence file of its own. It declares {licence}; "
                                       f"this is {i}'s standard text.)\n\n" + read(path)))
        if found:
            notices.entries[(group, name, version)] = (licence, found)
        else:
            bare.append(f"{group}: {name} {version} ({licence or 'no licence declared'})")
    return bare


FONTS = "Fonts (the typefaces the window draws with)"


def fonts(notices, a):
    """Every font file in the UI server, with its copyright notice and its licence's whole text; stops the build on
    a file whose licence can't be found (font_notices.py says where each comes from)."""
    faces, problems = font_notices.collect(a.server, a.faces, a.font_list, a.font_licences)
    if problems:
        sys.exit("collect-notices: the app would ship fonts without their licence:\n  " + "\n  ".join(problems))
    for name, licence, texts in font_notices.entries(faces):
        notices.add_texts(FONTS, name, "", licence, texts)
    return len(faces), sum(len(f["files"]) for f in faces.values())


def node_licence(archive, version, out_dir):
    """Node's LICENSE from the very archive whose binary ships: the Mac's tarball or Windows' zip."""
    want = re.compile(rf"^node-{re.escape(version)}-[^/]+/LICENSE$")
    os.makedirs(out_dir)
    if archive.lower().endswith(".zip"):
        import zipfile
        with zipfile.ZipFile(archive) as z:
            names = [n for n in z.namelist() if want.match(n)]
            if not names:
                sys.exit(f"collect-notices: no node-{version}-*/LICENSE in {archive}")
            data = z.read(names[0])
    else:
        with tarfile.open(archive) as t:
            names = [m for m in t.getmembers() if want.match(m.name)]
            if not names:
                sys.exit(f"collect-notices: no node-{version}-*/LICENSE in {archive}")
            data = t.extractfile(names[0]).read()
    with open(os.path.join(out_dir, "LICENSE"), "wb") as out:
        out.write(data)


def safe(name):
    return re.sub(r"[^A-Za-z0-9.+_-]+", "-", name).strip("-")


def windows_programs(notices, a, groups):
    """Every program file in the Windows package and the notice that covers it (program_notices.py): the tools'
    licence texts into tools/, their entries into the notices, and PROGRAMS.txt. Stops on a program whose licence
    can't be found."""
    carried = os.path.join(a.licences_dir, "windows")
    components, mapped, problems = program_notices.collect(a.package, a.staged, a.msys2_root, carried)
    for (name, version), c in sorted(components.items()):
        notices.add_texts(program_notices.TOOLS, name, version, c["licence"], c["texts"])
        d = os.path.join(a.out, "tools", safe(f"{name}-{version}"))
        os.makedirs(d, exist_ok=True)
        for fname, text in c["texts"]:
            os.makedirs(os.path.dirname(os.path.join(d, fname)), exist_ok=True)
            with open(os.path.join(d, fname), "w", encoding="utf-8") as f:
                f.write(text + "\n")
        with open(os.path.join(d, "SOURCE.txt"), "w", encoding="utf-8") as f:
            f.write(f"{name} {version} ({c['licence'] or 'licence as its files say'})\n\nIn this app: "
                    + ", ".join(c["files"]) + f"\n\nIts source:\n  {c['source']}\n")
    for name, version, licence, folder in INSTALLER:
        d = os.path.join(carried, folder)
        notices.add_texts("Installer", name, version, licence, [(f, read(os.path.join(d, f))) for f in sorted(os.listdir(d))])
    # The window itself (Cargo's cassette-desktop, which the installer puts beside these) and NSIS's uninstaller:
    # both are made by Tauri's build, after this folder.
    lines = {"cassette-desktop.exe": "cassette/LICENSE",
             "uninstall.exe": notices.where("Installer", "NSIS", INSTALLER[0][1])}
    for rel, m in mapped.items():
        if m[0] == "own":
            where = {"cassette": "cassette/LICENSE"}.get(m[1]) or notices.where(*groups[m[1]])
        elif m[0] == "npm":
            where = notices.where("UI server (Node packages)", m[1], m[2])
        else:
            where = notices.where(program_notices.TOOLS, m[1], m[2])
        if not where:
            problems.append(f"{rel}: its notice ({' '.join(m[1:])}) is not in THIRD-PARTY-NOTICES.txt")
        lines[rel] = where
    if problems:
        sys.exit("collect-notices: the app would ship programs without their licence:\n  " + "\n  ".join(problems))
    with open(os.path.join(a.out, "PROGRAMS.txt"), "w", encoding="utf-8") as out:
        out.write("Every program file in Cassette for Windows, and where its licence is (in this folder).\n\n")
        for rel in sorted(lines):
            out.write(f"{rel}\t{lines[rel]}\n")
    return components


def main():
    # Which inputs are required depends on the platform, and on --fonts-only (which needs only the UI server).
    pre = argparse.ArgumentParser(add_help=False)
    pre.add_argument("--platform", default="mac")
    pre.add_argument("--fonts-only", action="store_true")
    known, _ = pre.parse_known_args()
    windows = known.platform == "windows"
    rest = not known.fonts_only
    mac, win = rest and not windows, rest and windows
    ap = argparse.ArgumentParser()
    here = os.path.dirname(os.path.abspath(__file__))
    ap.add_argument("--out", required=True)
    ap.add_argument("--platform", choices=sorted(PLATFORMS), default="mac")
    ap.add_argument("--fonts-only", action="store_true", help="write the fonts alone (a rehearsal or a check)")
    ap.add_argument("--tools", required=mac, help="(Mac) build-tools-macos.sh output folder")
    ap.add_argument("--tool-sources", required=mac)
    ap.add_argument("--package", required=win, help="(Windows) the folder that becomes the install (resources-win)")
    ap.add_argument("--staged", required=win, help="(Windows) bundle-windows.sh's list of the programs fetched ready-made")
    ap.add_argument("--msys2-root", required=win, help="(Windows) MSYS2, whose package records say whose each MinGW file is")
    ap.add_argument("--navidrome", required=rest, help="the fork checkout")
    ap.add_argument("--navidrome-url", required=rest)
    ap.add_argument("--node-tarball", "--node-archive", dest="node_archive", required=rest,
                    help="the Node archive whose binary ships (the Mac's .tar.xz, Windows' .zip)")
    ap.add_argument("--node-version", required=rest)
    ap.add_argument("--server", required=True, help="the standalone UI server folder")
    ap.add_argument("--npm-install", action="append", default=[],
                    help="a node_modules folder of the full install the server was built from (its packages' licences)")
    ap.add_argument("--faces", action="append", default=[], help="a folder of face folders (src/fonts), each with its LICENSE.txt")
    ap.add_argument("--font-list", action="append", default=[], help="a list of faces and their licences (cover-fonts/fonts.json)")
    ap.add_argument("--licences", dest="licences_dir", default=os.path.join(here, "..", "licences"),
                    help="the licence texts this repository carries (licences/)")
    ap.add_argument("--font-licences", default=None, help="the fonts' whole licence texts (default: <licences>)")
    ap.add_argument("--sidecar", required=rest)
    ap.add_argument("--cargo", required=rest, help="src-tauri/Cargo.toml")
    ap.add_argument("--cassette-url", required=rest, help="the public repository of the computer app")
    ap.add_argument("--cassette-version", required=rest, help="this release, tagged v<version> there")
    ap.add_argument("--cassette-licence", required=rest, help="the computer app's LICENSE (GPL-3.0)")
    a = ap.parse_args()
    a.font_licences = a.font_licences or a.licences_dir
    plat = PLATFORMS[a.platform]

    if os.path.exists(a.out):
        shutil.rmtree(a.out)
    if a.fonts_only:
        os.makedirs(a.out)
        notices = Notices(plat["name"])
        face_count, file_count = fonts(notices, a)
        notices.write(os.path.join(a.out, "THIRD-PARTY-NOTICES.txt"))
        print(f"    {face_count} faces in {file_count} font files -> {a.out}")
        return
    for d in ("tools", "navidrome", "cassette") + (("source",) if not windows else ()):
        os.makedirs(os.path.join(a.out, d))
    notices = Notices(plat["name"])

    # Cassette itself: GPL-3.0, its source the public export tagged with this release's version
    # (apps/cassette-player/export makes that copy; the tag names the release it was made for).
    shutil.copy2(a.cassette_licence, os.path.join(a.out, "cassette", "LICENSE"))
    tag = f"v{a.cassette_version}"
    with open(os.path.join(a.out, "cassette", "SOURCE.txt"), "w", encoding="utf-8") as out:
        out.write("Cassette for your computer (the hub, the window, the audio helper and the player screens)\n")
        out.write("is free software under the GNU General Public License, version 3 (LICENSE here).\n\n")
        out.write(f"Its complete source for this release is the public repository:\n  {a.cassette_url}\n")
        out.write(f"at the tag {tag}:\n  {a.cassette_url}/tree/{tag}\n\n")
        out.write("The Cassette name and icons are not part of that licence (TRADEMARKS.md there).\n")

    tarballs = []
    if not windows:
        # Rip and transcode tools: licence files, the exact source, and a notice entry each.
        versions = read(os.path.join(a.tools, "VERSIONS.txt"))
        for d in sorted(os.listdir(os.path.join(a.tools, "licenses"))):
            src = os.path.join(a.tools, "licenses", d)
            shutil.copytree(src, os.path.join(a.out, "tools", d))
            name, _, ver = d.rpartition("-")  # "libcdio-paranoia-10.2+2.0.2"
            notices.add("Rip and transcode tools", name, ver, None, src)
        for line in versions.splitlines()[1:]:
            url = line.split()[2]
            f = os.path.join(a.tool_sources, os.path.basename(url.replace("%2B", "+")))
            if not os.path.isfile(f):
                sys.exit(f"missing source tarball {f}")
            shutil.copy2(f, os.path.join(a.out, "source"))
            tarballs.append(os.path.basename(f))

    # Navidrome: GPL-3, built from the public fork at an exact commit.
    nd = subprocess.run(["git", "-C", a.navidrome, "rev-parse", "HEAD"], check=True, capture_output=True, text=True, encoding="utf-8").stdout.strip()
    for f in licence_files(a.navidrome):
        shutil.copy2(f, os.path.join(a.out, "navidrome"))
    with open(os.path.join(a.out, "navidrome", "SOURCE.txt"), "w", encoding="utf-8") as out:
        out.write("Cassette's music server is Navidrome (GPL-3.0), modified by Cassette.\n\n")
        out.write(f"Its complete source, including every change, is the public fork:\n  {a.navidrome_url}\n")
        out.write(f"at commit {nd}.\n\nThe changes are listed in that repository's history on the cassette branch.\n")
    notices.add("Music server", "Navidrome (Cassette fork)", nd[:12], "GPL-3.0", a.navidrome)
    go_modules(notices, "Music server (Go modules)", a.navidrome, "netgo,sqlite_fts5", plat["navidrome_env"])

    # Node, from the very archive whose binary ships.
    node_dir = os.path.join(a.out, "node")
    node_licence(a.node_archive, a.node_version, node_dir)
    notices.add("UI runtime", "Node.js", a.node_version, "MIT, with third-party notices", node_dir)

    npm_packages(notices, a.server, npm_installed(a.npm_install), a.licences_dir)
    face_count, file_count = fonts(notices, a)
    go_modules(notices, "Library hub (Go modules)", a.sidecar, None, plat["hub_env"])
    rust_crates(notices, a.cargo, plat["rust"])
    bare = declared_texts(notices, a.licences_dir)
    if bare:
        sys.exit("collect-notices: the app would ship modules without any licence text (no file in the package, and"
                 " no standard text in licences/spdx/ for what it declares):\n  " + "\n  ".join(bare))
    tools = {}
    if windows:
        groups = {"navidrome": ("Music server", "Navidrome (Cassette fork)", nd[:12]),
                  "node": ("UI runtime", "Node.js", a.node_version)}
        tools = windows_programs(notices, a, groups)
    count = notices.write(os.path.join(a.out, "THIRD-PARTY-NOTICES.txt"))

    with open(os.path.join(a.out, "README.txt"), "w", encoding="utf-8") as out:
        out.write("Open-source software in Cassette\n\n")
        out.write("THIRD-PARTY-NOTICES.txt lists every component Cassette includes, with its licence.\n")
        if windows:
            out.write("PROGRAMS.txt names every program file in the app and where its licence is.\n")
        out.write("\nSource for the GPL and LGPL components:\n\n")
        if windows:
            out.write("- The playback, transcode and disc tools (mpv, ffmpeg, fpcalc, flac, cd-paranoia,\n")
            out.write("  cd-info and the DLLs they load) are their publishers' unmodified builds. Each has\n")
            out.write("  a folder in tools/ with its licence and a SOURCE.txt naming its exact source:\n")
            for (name, version), c in sorted(tools.items()):
                out.write(f"    {name} {version}: {c['source']}\n")
            out.write("  ffmpeg is an LGPL build.\n")
        else:
            out.write("- The rip and transcode tools (ffmpeg, flac, fpcalc, cd-paranoia, cd-info and the\n")
            out.write("  libraries built into them) were built unmodified from the upstream source in\n")
            out.write("  source/: " + ", ".join(tarballs) + ".\n")
            out.write("  Their licences are in tools/. ffmpeg is an LGPL build.\n")
        out.write("- Cassette's own programs are GPL-3.0; cassette/SOURCE.txt names the public\n")
        out.write("  repository and the tag of this release.\n")
        out.write("- The music server is a modified Navidrome; navidrome/SOURCE.txt names the public\n")
        out.write("  repository and the exact commit.\n")
        out.write("- LGPL libraries among the UI server's Node packages (such as libvips, inside\n")
        out.write("  @img/sharp-libvips-*) are the publishers' unmodified builds; their source is at\n")
        out.write("  the project each package's licence names.\n")
        out.write("- The typefaces the window draws with are under the SIL Open Font License 1.1\n")
        out.write("  or the Apache License 2.0; each face's copyright notice and the licence's\n")
        out.write("  whole text are in THIRD-PARTY-NOTICES.txt, under Fonts.\n\n")
        out.write("For a copy of any of this source on a disc or by email, write to\n")
        out.write("hello@cassette.digital. This offer is valid for three years from each release.\n")
    extra = f"{len(tools)} tools" if windows else f"{len(tarballs)} source tarballs"
    print(f"    {count} components ({face_count} faces in {file_count} font files), {extra} -> {a.out}")


if __name__ == "__main__":
    main()
