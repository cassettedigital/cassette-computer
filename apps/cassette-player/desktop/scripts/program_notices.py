#!/usr/bin/env python3
"""Every program the Windows app ships, and whose licence covers it (BUG-1415).

The Windows app carries programs from four places, and each says whose it is in its own way:

  Cassette's own and its two runtimes   cassette-sidecar.exe (Cassette), navidrome.exe (the Navidrome fork),
                                        node.exe (Node.js): named here, their notices written by collect-notices.py
  the UI server's native modules        server/.../node_modules/<package>/...node: the npm package around it
  programs fetched ready-made           mpv, ffmpeg, fpcalc: bundle-windows.sh lists each as it stages it
                                        (the staged list: file, name, version, licence, licence texts, source)
  MSYS2's programs and DLLs             flac, cd-paranoia, cd-info and every MinGW DLL they or Navidrome load:
                                        MSYS2's own package records (var/lib/pacman/local/<package>/desc and files)
                                        say which package each file came from, its version, its licence and its
                                        licence files

collect() maps every .exe, .dll and .node in the package to one of these, with the licence texts to carry, and
names any it can't. PROGRAMS.txt (Licenses/) is that map written out, so check-licences.py can hold the
installed app to it.

Stdlib only.
"""

import os

PROGRAM_EXT = (".exe", ".dll", ".node")
OWN = {
    "cassette-sidecar.exe": "cassette",
    "navidrome.exe": "navidrome",
    "node.exe": "node",
}
TOOLS = "Playback, transcode and disc tools (Windows)"
MSYS2_PREFIX = "mingw-w64-x86_64-"
LICENCE_HINTS = ("licen", "copying", "copyright", "notice", "unlicense")


def _read(path):
    with open(path, "rb") as f:
        return f.read().decode("utf-8", "replace").strip()


def programs(package_dir, skip=("Licenses",)):
    """Every program file in the package, as paths relative to it with forward slashes, Licenses/ left out."""
    out = []
    for dirpath, dirnames, filenames in os.walk(package_dir):
        rel_dir = os.path.relpath(dirpath, package_dir)
        if rel_dir == ".":
            dirnames[:] = [d for d in dirnames if d not in skip]
        for f in filenames:
            if f.lower().endswith(PROGRAM_EXT):
                out.append(f if rel_dir == "." else rel_dir.replace(os.sep, "/") + "/" + f)
    return sorted(out)


def _fields(text):
    out, key = {}, None
    for line in text.splitlines():
        if line.startswith("%") and line.endswith("%") and len(line) > 2:
            key = line.strip("%")
            out[key] = []
        elif line and key:
            out[key].append(line)
    return out


def msys2_packages(root):
    """MSYS2's installed packages, from its own records: {"mingw64/bin/<file>" lower-cased: package}, each package
    {name, base, version, licence, url, licence_files (absolute paths)}."""
    local = os.path.join(root, "var", "lib", "pacman", "local")
    owners = {}
    if not os.path.isdir(local):
        return owners
    for d in sorted(os.listdir(local)):
        desc, files = os.path.join(local, d, "desc"), os.path.join(local, d, "files")
        if not (os.path.isfile(desc) and os.path.isfile(files)):
            continue
        f = _fields(_read(desc))
        listed = _fields(_read(files)).get("FILES", [])
        if not f.get("NAME"):
            continue
        pkg = {
            "name": f["NAME"][0],
            "base": (f.get("BASE") or f["NAME"])[0],
            "version": (f.get("VERSION") or [""])[0],
            "licence": " ".join(f.get("LICENSE", [])).replace("spdx:", ""),
            "url": (f.get("URL") or [""])[0],
            # (path, name): a file under mingw64/share/licenses/<package>/ is named by its path below that folder,
            # so intl/COPYING.LIB and libasprintf/COPYING.LIB stay two files.
            "licence_files": [(os.path.join(root, *p.split("/")), p.split("/share/licenses/", 1)[1].split("/", 1)[-1])
                              for p in listed if not p.endswith("/") and "/share/licenses/" in p],
        }
        for p in listed:
            if p.startswith("mingw64/bin/") and not p.endswith("/"):
                owners[p.lower()] = pkg
    return owners


def read_staged(path):
    """bundle-windows.sh's list of the programs it fetched ready-made: one per line, tab-separated:
    file (in the package), name, version, licence, licence texts (|-separated paths), where its source is."""
    out = {}
    if not path:
        return out
    with open(path, encoding="utf-8") as f:
        for n, line in enumerate(f, 1):
            line = line.rstrip("\r\n")
            if not line or line.startswith("#"):
                continue
            cols = line.split("\t")
            if len(cols) != 6:
                raise ValueError(f"{path}:{n}: {len(cols)} columns, not 6")
            file, name, version, licence, texts, source = cols
            out[file.replace("\\", "/")] = {"name": name, "version": version, "licence": licence,
                                            "texts": [t for t in texts.split("|") if t], "source": source}
    return out


def _unique(texts):
    """Licence texts with exact repeats dropped, and each name its own (a package can hold two COPYING files)."""
    out, seen, names = [], set(), set()
    for name, text in texts:
        if text in seen:
            continue
        seen.add(text)
        n, k = name, 2
        while n in names:
            n, k = f"{name}.{k}", k + 1
        names.add(n)
        out.append((n, text))
    return out


def _npm_package(package_dir, rel):
    """The npm package a native module sits in: the nearest folder above it with a package.json naming one."""
    import json
    d = os.path.dirname(os.path.join(package_dir, rel))
    stop = os.path.join(package_dir, "server")
    while d.startswith(stop) and d != stop:
        pj = os.path.join(d, "package.json")
        if os.path.isfile(pj):
            try:
                with open(pj, encoding="utf-8") as f:
                    p = json.load(f)
                if p.get("name") and p.get("version"):
                    return p["name"], p["version"]
            except (OSError, ValueError):
                pass
        d = os.path.dirname(d)
    return None


def collect(package_dir, staged_path, msys2_root, carried_dir):
    """Map every program in the package to the notice that covers it.

    Returns (components, programs, problems):
      components  {(name, version): {name, version, licence, texts [(file name, text)], source, files [...]}},
                  the ready-made and MSYS2 ones, for the tools group
      programs    {path: ("own", key) | ("npm", name, version) | ("tool", name, version)}
      problems    one line per program whose licence can't be found
    """
    staged = read_staged(staged_path)
    owners = msys2_packages(msys2_root) if msys2_root else {}
    components, mapped, problems = {}, {}, []

    def add(key, name, version, licence, texts, source, rel):
        c = components.setdefault(key, {"name": name, "version": version, "licence": licence, "texts": texts,
                                        "source": source, "files": []})
        c["files"].append(rel)

    for rel in programs(package_dir):
        base = rel.rsplit("/", 1)[-1]
        if rel in OWN:
            mapped[rel] = ("own", OWN[rel])
        elif rel.startswith("server/"):
            pkg = _npm_package(package_dir, rel)
            if pkg:
                mapped[rel] = ("npm",) + pkg
            else:
                problems.append(f"{rel}: a program in the UI server that sits in no npm package")
        elif rel in staged:
            s = staged[rel]
            texts = []
            for t in s["texts"]:
                if os.path.isfile(t) and _read(t):
                    texts.append((os.path.basename(t), _read(t)))
                else:
                    problems.append(f"{rel} ({s['name']}): its licence text {t} is missing or empty")
            if not s["texts"]:
                problems.append(f"{rel} ({s['name']}): the staged list names no licence text")
            if not s["source"]:
                problems.append(f"{rel} ({s['name']}): the staged list names no source")
            add((s["name"], s["version"]), s["name"], s["version"], s["licence"], _unique(texts), s["source"], rel)
            mapped[rel] = ("tool", s["name"], s["version"])
        elif f"mingw64/bin/{base}".lower() in owners:
            p = owners[f"mingw64/bin/{base}".lower()]
            short = p["name"][len(MSYS2_PREFIX):] if p["name"].startswith(MSYS2_PREFIX) else p["name"]
            files = [(f, n) for f, n in p["licence_files"] if os.path.isfile(f)]
            carried = os.path.join(carried_dir, short) if carried_dir else ""
            if not files and carried and os.path.isdir(carried):
                files = [(os.path.join(carried, f), f) for f in sorted(os.listdir(carried))]
            texts = _unique([(n, _read(f)) for f, n in files if _read(f)])
            if not texts:
                problems.append(f"{rel}: MSYS2's {p['name']} {p['version']} ({p['licence'] or 'no licence named'}) "
                                f"holds no licence file, and licences/windows/{short}/ has none")
            source = f"https://repo.msys2.org/mingw/sources/{p['base']}-{p['version']}.src.tar.zst"
            add((short, p["version"]), short, p["version"], p["licence"], texts, source, rel)
            mapped[rel] = ("tool", short, p["version"])
        else:
            problems.append(f"{rel}: no notice says whose it is (not Cassette's own, not staged, not MSYS2's)")
    return components, mapped, problems
