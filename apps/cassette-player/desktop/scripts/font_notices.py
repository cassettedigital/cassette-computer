"""The typefaces the app ships, and the licence each one travels under.

Every font file in the window's server (its own faces in .next-desktop/static/media, the drawn covers' faces in
public/cover-fonts, any a package carries, like Next's Noto Sans) is under the SIL Open Font License 1.1 or the
Apache License 2.0. Both ask that the face's copyright notice and the licence's whole text travel with it, so
collect-notices.py puts every one in the app's Licenses folder, and stops the build when a face has neither.

Where each file's notice and licence come from, first that answers:
  1. A face folder (apps/cassette/src/fonts/<face>/) holding a file with the very same bytes: next/font/local copies a
     face into static/media unchanged under a new name. Its LICENSE.txt is the notice, and names the licence.
  2. The file's own name table: its copyright (name 0), and the licence it names (name 13 or 14).
  3. A list of faces (assets/cover-fonts/fonts.json) naming the licence of a file of the same name; the notice is
     still the file's own copyright. The covers' faces were cut down, and the cut kept the copyright but not the
     licence's name.
The whole text is the face folder's own when it holds it, or else licences/<id>.txt beside this folder's scripts.

Stdlib only. A woff2 can't be read without Brotli, so a woff2 must match a face folder.
"""

import hashlib
import json
import os
import re
import struct
import zlib

FONT_EXT = (".woff2", ".woff", ".ttf", ".otf")
OFL = "OFL-1.1"
APACHE = "Apache-2.0"
LICENCE_NAMES = {OFL: "SIL Open Font License 1.1", APACHE: "Apache License 2.0"}
# what a licence's whole text holds, and not a pointer to it
WHOLE = {
    OFL: ("SIL OPEN FONT LICENSE Version 1.1", "PERMISSION & CONDITIONS", "DISCLAIMER"),
    APACHE: ("TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION", "END OF TERMS AND CONDITIONS"),
}


def which_licence(text):
    """The licence a notice, address or name points to, or None."""
    t = (text or "").lower()
    if "scripts.sil.org/ofl" in t or "openfontlicense.org" in t or "open font license" in t:
        return OFL
    if "apache.org/licenses/license-2.0" in t or "apache license" in t or "apache 2.0" in t:
        return APACHE
    return None


def holds_whole(text, lic):
    return all(marker in text for marker in WHOLE[lic])


def _tables(data):
    if data[:4] == b"wOFF":  # WOFF 1: zlib-compressed tables
        count = struct.unpack(">H", data[12:14])[0]
        out = {}
        for i in range(count):
            tag, off, clen, olen, _ = struct.unpack(">4sIIII", data[44 + 20 * i: 64 + 20 * i])
            raw = data[off: off + clen]
            out[tag] = zlib.decompress(raw) if clen < olen else raw
        return out
    if data[:4] in (b"\x00\x01\x00\x00", b"OTTO", b"true"):
        count = struct.unpack(">H", data[4:6])[0]
        out = {}
        for i in range(count):
            tag, _, off, length = struct.unpack(">4sIII", data[12 + 16 * i: 28 + 16 * i])
            out[tag] = data[off: off + length]
        return out
    return {}


def font_names(path):
    """A TTF, OTF or WOFF's name table, {name id: text}, the Windows/Unicode entries first; {} for one we can't read."""
    try:
        with open(path, "rb") as f:
            t = _tables(f.read()).get(b"name")
        if not t:
            return {}
        _, count, start = struct.unpack(">HHH", t[:6])
        names = {}
        for i in range(count):
            pid, _, _, nid, length, off = struct.unpack(">HHHHHH", t[6 + 12 * i: 18 + 12 * i])
            raw = t[start + off: start + off + length]
            text = raw.decode("utf-16-be", "replace") if pid in (0, 3) else raw.decode("latin-1")
            if nid not in names or pid in (0, 3):
                names[nid] = text.strip()
        return names
    except (OSError, struct.error, zlib.error):
        return {}


def _text(path):
    with open(path, encoding="utf-8") as f:
        return f.read().strip()


def _sha(path):
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def shipped_fonts(server_dir):
    """Every font file in the server tree, each once: links are followed, each real folder and file read once (a
    package folder linked into node_modules from its store is one folder, and a loop of links ends)."""
    dirs, files, out = set(), set(), []
    todo = [server_dir]
    while todo:
        d = todo.pop()
        real = os.path.realpath(d)
        if real in dirs:
            continue
        dirs.add(real)
        for e in sorted(os.scandir(d), key=lambda e: e.name):
            if e.is_dir():
                todo.append(e.path)
            elif e.is_file() and e.name.lower().endswith(FONT_EXT):
                r = os.path.realpath(e.path)
                if r not in files:
                    files.add(r)
                    out.append(e.path)
    return sorted(out)


def face_folders(faces_dirs):
    """{sha256 of a face file: (face name, its LICENSE.txt text)} from each <faces dir>/<face>/."""
    by_bytes = {}
    for faces in faces_dirs:
        for face in sorted(os.listdir(faces)) if os.path.isdir(faces) else []:
            d = os.path.join(faces, face)
            lic = os.path.join(d, "LICENSE.txt")
            if not os.path.isdir(d):
                continue
            text = _text(lic) if os.path.isfile(lic) else ""
            # "Abril Fatface, from Google Fonts (2026-12-11), ..." names the face; else the folder does
            m = re.match(r"([^,\n]+), from ", text)
            name = m.group(1).strip() if m else face.replace("-", " ").title()
            for n in os.listdir(d):
                if n.lower().endswith(FONT_EXT):
                    by_bytes[_sha(os.path.join(d, n))] = (name, text)
    return by_bytes


def font_lists(paths):
    """{file name without its ending: (family, licence named)} from each list of faces (fonts.json)."""
    out = {}
    for p in paths:
        with open(p, encoding="utf-8") as f:
            rows = json.load(f)
        for row in rows:
            out[os.path.splitext(row["file"])[0]] = (row.get("family", ""), row.get("license", ""))
    return out


def collect(server_dir, faces_dirs, list_paths, licences_dir):
    """The faces the server ships: ({face name: {licence, notices, files, whole}}, [problems])."""
    by_bytes = face_folders(faces_dirs)
    listed = font_lists(list_paths)
    texts = {}
    for lic in (OFL, APACHE):
        p = os.path.join(licences_dir, lic + ".txt")
        texts[lic] = _text(p) if os.path.isfile(p) else ""
    faces, problems = {}, []
    for path in shipped_fonts(server_dir):
        # named with forward slashes on every computer: check-licences.py compares these with its own "/" names,
        # and Windows' relpath gives back slashes (every face read as unlicensed, Windows run 49404065029)
        rel = os.path.relpath(path, server_dir).replace(os.sep, "/")
        hit = by_bytes.get(_sha(path))
        if hit:
            name, notice = hit
            lic = which_licence(notice)
            if not notice:
                problems.append(f"{rel}: its face folder ({name}) has no LICENSE.txt")
                continue
        else:
            names = font_names(path)
            stem = os.path.splitext(os.path.basename(path))[0]
            family, listed_licence = listed.get(stem, ("", ""))
            name = family or names.get(16) or names.get(1) or stem
            lic = which_licence(names.get(13, "") + " " + names.get(14, "")) or which_licence(listed_licence)
            copyright_ = names.get(0, "")
            if not names:
                problems.append(f"{rel}: matches no face folder, and its own names can't be read")
                continue
            if not copyright_:
                problems.append(f"{rel} ({name}): no copyright notice in the file")
                continue
            notice = f"{name}, as its file gives it:\n\n{copyright_}"
        if not lic:
            problems.append(f"{rel} ({name}): names no licence this script knows (the SIL OFL 1.1 or Apache 2.0)")
            continue
        whole = notice if holds_whole(notice, lic) else texts[lic]
        if not holds_whole(whole, lic):
            problems.append(f"{rel} ({name}): no whole text of the {LICENCE_NAMES[lic]} to carry")
            continue
        face = faces.setdefault(name, {"licence": lic, "notices": [], "files": [], "whole": whole})
        if face["licence"] != lic:
            problems.append(f"{rel} ({name}): under the {LICENCE_NAMES[lic]}, another file of {name} under the {LICENCE_NAMES[face['licence']]}")
            continue
        if notice not in face["notices"]:
            face["notices"].append(notice)
        face["files"].append(rel)
    return faces, problems


def entries(faces):
    """Each face as a notices entry: (name, licence, [(heading, text)]), the whole text once, after its notices."""
    out = []
    for name in sorted(faces, key=str.lower):
        f = faces[name]
        texts = [("files", "\n".join(f["files"]))]
        texts += [("copyright", n) for n in f["notices"] if n != f["whole"]]
        texts.append((f["licence"] + ".txt" if f["whole"] not in f["notices"] else "LICENSE.txt", f["whole"]))
        out.append((name, LICENCE_NAMES[f["licence"]], texts))
    return out
