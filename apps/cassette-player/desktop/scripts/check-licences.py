#!/usr/bin/env python3
"""Fail if the Windows app ships anything its Licenses folder doesn't license (BUG-1415).

    python check-licences.py <app folder>

<app folder> is what becomes the install (bundle-windows.sh: resources-win, before the installer is made) or the
installed app itself (the windows-desktop workflow: %LOCALAPPDATA%\\Cassette). It fails when:

  - there is no Licenses folder, or it lacks README.txt, THIRD-PARTY-NOTICES.txt, PROGRAMS.txt, Cassette's
    licence and source, Navidrome's licence and source, or Node's licence;
  - a program file (.exe, .dll, .node) in the app is not in PROGRAMS.txt, or the entry PROGRAMS.txt names for it
    is not in the notices, or carries no licence text;
  - a font file in the app is in no face's file list under Fonts;
  - the Go modules (the hub's or Navidrome's) or the shell's Rust crates are missing, or one of them carries no
    licence text.

It reads only the app folder and the Licenses folder, so it runs the same on the build machine and on an
installed copy. Stdlib only.
"""

import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import program_notices  # noqa: E402
from font_notices import FONT_EXT  # noqa: E402

SECTION_RE = re.compile(r"^\[[^\[\]\s\\]+\]$")
NO_TEXT = "(No licence file in the package"
NEEDED = ["README.txt", "THIRD-PARTY-NOTICES.txt", "PROGRAMS.txt", "cassette/LICENSE", "cassette/SOURCE.txt",
          "navidrome/SOURCE.txt", "node/LICENSE"]
MODULE_GROUPS = ["Music server (Go modules)", "Library hub (Go modules)", "App shell (Rust crates)"]


GROUP_RE = re.compile(r"\n\n={78}\n([^\n]+)\n={78}\n")
# An entry: a blank line, exactly 78 '-', its first line, a blank line, then its first licence text's name in
# brackets or the no-file line. A rule inside a licence text (musl's COPYRIGHT has one) is followed by prose instead.
ENTRY_RE = re.compile(r"\n\n-{78}\n([^\n]+)\n(?=\n\[[^\n\]]+\]\n|\n\(No licence file)")


def notices_entries(text):
    """THIRD-PARTY-NOTICES.txt (collect-notices.py Notices.write) as
    {(group, entry's first line): {"texts": [licence text names], "files": [font files], "bare": no licence file}}."""
    entries = {}
    heads = list(GROUP_RE.finditer(text))
    for n, g in enumerate(heads):
        body = text[g.end() - 1:heads[n + 1].start() if n + 1 < len(heads) else len(text)]
        found = list(ENTRY_RE.finditer(body))
        for k, m in enumerate(found):
            block = body[m.end():found[k + 1].start() if k + 1 < len(found) else len(body)]
            texts, files, section = [], [], None
            for line in block.split("\n"):
                if SECTION_RE.match(line):
                    section = line[1:-1]
                    if section not in ("files", "copyright"):
                        texts.append(section)
                elif section == "files":
                    if line.strip():
                        files.append(line.strip())
                    else:
                        section = None
            entries[(g.group(1).strip(), m.group(1))] = {"texts": texts, "files": files,
                                                         "bare": block.lstrip("\n").startswith(NO_TEXT)}
    return entries


def check(app_dir):
    problems = []
    lic = os.path.join(app_dir, "Licenses")
    if not os.path.isdir(lic):
        return [f"{app_dir} has no Licenses folder (Help > Open-Source Licenses opens it)"]
    for f in NEEDED:
        p = os.path.join(lic, *f.split("/"))
        if not os.path.isfile(p) or not os.path.getsize(p):
            problems.append(f"Licenses/{f} is missing or empty")
    nav = os.path.join(lic, "navidrome")
    if not any(n.lower().startswith(("licen", "copying")) for n in (os.listdir(nav) if os.path.isdir(nav) else [])):
        problems.append("Licenses/navidrome has no licence file")
    if problems:
        return problems

    with open(os.path.join(lic, "THIRD-PARTY-NOTICES.txt"), encoding="utf-8") as f:
        entries = notices_entries(f.read())
    listed = {}
    with open(os.path.join(lic, "PROGRAMS.txt"), encoding="utf-8") as f:
        for line in f:
            if "\t" in line:
                path, where = line.rstrip("\r\n").split("\t", 1)
                listed[path] = where

    def covered(where):
        prefix = "THIRD-PARTY-NOTICES.txt > "
        if where.startswith(prefix):
            group, _, head = where[len(prefix):].partition(" > ")
            e = entries.get((group, head))
            if not e:
                return "names an entry the notices don't have"
            if not e["texts"] or e["bare"]:
                return "names an entry with no licence text"
            return None
        p = os.path.join(lic, *where.split("/"))
        return None if os.path.isfile(p) and os.path.getsize(p) else f"names Licenses/{where}, which is missing"

    for rel in program_notices.programs(app_dir):
        if rel not in listed:
            problems.append(f"{rel}: not in PROGRAMS.txt, so no notice says whose it is")
            continue
        why = covered(listed[rel])
        if why:
            problems.append(f"{rel}: PROGRAMS.txt {why} ({listed[rel]})")

    font_files = {f for (g, _), e in entries.items() if g.startswith("Fonts") for f in e["files"]}
    for dirpath, dirnames, filenames in os.walk(app_dir):
        if os.path.abspath(dirpath) == os.path.abspath(app_dir):
            dirnames[:] = [d for d in dirnames if d != "Licenses"]
        for n in filenames:
            if n.lower().endswith(FONT_EXT):
                rel = os.path.relpath(os.path.join(dirpath, n), app_dir).replace(os.sep, "/")
                if not any(rel == f or rel.endswith("/" + f) for f in font_files):
                    problems.append(f"{rel}: a font in no face's file list under Fonts")

    for group in MODULE_GROUPS:
        mods = [(h, e) for (g, h), e in entries.items() if g == group]
        if not mods:
            problems.append(f"the notices list no {group}")
        for head, e in mods:
            if not e["texts"]:
                problems.append(f"{group}: {head} carries no licence text")
    return problems


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    problems = check(sys.argv[1])
    if problems:
        print(f"check-licences: {len(problems)} thing(s) in the app without their licence:", file=sys.stderr)
        for p in problems:
            print("  " + p, file=sys.stderr)
        sys.exit(1)
    print(f"check-licences: every program, face and module in {sys.argv[1]} has its licence in Licenses/")


if __name__ == "__main__":
    main()
