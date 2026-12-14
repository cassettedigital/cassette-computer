#!/usr/bin/env python3
"""Every face the app ships carries its copyright notice and its licence's whole text (font_notices.py).

    python3 apps/cassette-player/desktop/scripts/test_font_notices.py

The SIL OFL and the Apache License both ask that the licence travel with the face. The Mac and Windows apps shipped
48 font files and the Licenses folder named none of them (release review, 2026-12-14). These cases fail if a face
the app ships has no licence to carry, if the build doesn't stop on one, or if a licence travels as a pointer only.
"""

import json
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import font_notices as fn  # noqa: E402

REPO = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
LICENCES = os.path.join(HERE, "..", "licences")
OFL_POINTER = "Flow Circular, from Google Fonts (2026-12-11), as its files say:\n\nCopyright 2020 The Flow Project Authors\n\nhttps://scripts.sil.org/OFL\n"


def name_table(names):
    """A font's name table holding {name id: text}, as Windows/Unicode entries."""
    recs, data = b"", b""
    for nid, text in sorted(names.items()):
        raw = text.encode("utf-16-be")
        recs += struct.pack(">HHHHHH", 3, 1, 0x409, nid, len(raw), len(data))
        data += raw
    return struct.pack(">HHH", 0, len(names), 6 + len(recs)) + recs + data


def sfnt(names):
    """A TrueType file whose only table is its name table."""
    table = name_table(names)
    return struct.pack(">IHHHH", 0x00010000, 1, 16, 0, 0) + struct.pack(">4sIII", b"name", 0, 28, len(table)) + table


def woff(names):
    """A WOFF 1 file whose only table is its name table, compressed."""
    table = name_table(names)
    packed = zlib.compress(table)
    head = struct.pack(">4sIIHHIHHIIIII", b"wOFF", 0x00010000, 44 + 20 + len(packed), 1, 0, 0, 0, 0, 0, 0, 0, 0, 0)
    return head + struct.pack(">4sIIII", b"name", 64, len(packed), len(table), 0) + packed


def write(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb" if isinstance(data, bytes) else "w") as f:
        f.write(data)


class Fixture(unittest.TestCase):
    """A server tree, a folder of face folders and a cover-fonts list, as a Mac bundle passes them."""

    def setUp(self):
        self.root = tempfile.mkdtemp()
        self.server = os.path.join(self.root, "server")
        self.faces = os.path.join(self.root, "fonts")
        self.list = os.path.join(self.root, "fonts.json")
        with open(os.path.join(LICENCES, "OFL-1.1.txt")) as f:
            whole_ofl = f.read()
        # a face folder whose licence is a pointer, and one whose LICENSE.txt already holds the whole text
        write(os.path.join(self.faces, "flow-circular", "400-latin.woff2"), b"flow face bytes")
        write(os.path.join(self.faces, "flow-circular", "LICENSE.txt"), OFL_POINTER)
        write(os.path.join(self.faces, "jost", "400-latin.woff2"), b"jost face bytes")
        write(os.path.join(self.faces, "jost", "LICENSE.txt"), "Jost, from Google Fonts (2026-12-11). Its copyright notice:\n\nCopyright 2020 The Jost Project Authors\n\n" + whole_ofl)
        # next/font/local's copies, under new names
        write(os.path.join(self.server, "app", "static", "media", "a1b2-s.p.woff2"), b"flow face bytes")
        write(os.path.join(self.server, "app", "static", "media", "c3d4.woff2"), b"jost face bytes")
        # a cover face cut down to its copyright, its licence in the list; a package's face naming its own licence
        write(os.path.join(self.server, "app", "public", "cover-fonts", "rock-salt-400.woff"), woff({0: "Copyright (c) 2010 by Font Diner, Inc DBA Sideshow.", 1: "Rock Salt"}))
        write(self.list, json.dumps([{"file": "rock-salt-400.ttf", "family": "Rock Salt", "license": "Apache License 2.0"}]))
        write(os.path.join(self.server, "node_modules", "og", "noto-sans.ttf"), sfnt({0: "Copyright 2015-2021 Google LLC.", 1: "Noto Sans", 14: "http://scripts.sil.org/OFL"}))

    def tearDown(self):
        shutil.rmtree(self.root)

    def collect(self):
        return fn.collect(self.server, [self.faces], [self.list], LICENCES)


class Carries(Fixture):
    def test_every_face_carries_its_notice_and_whole_licence(self):
        faces, problems = self.collect()
        self.assertEqual(problems, [])
        self.assertEqual(sorted(faces), ["Flow Circular", "Jost", "Noto Sans", "Rock Salt"])
        self.assertEqual({n: f["licence"] for n, f in faces.items()}, {"Flow Circular": fn.OFL, "Jost": fn.OFL, "Noto Sans": fn.OFL, "Rock Salt": fn.APACHE})
        for name, licence, texts in fn.entries(faces):
            body = "\n".join(t for _, t in texts)
            self.assertTrue(fn.holds_whole(body, faces[name]["licence"]), f"{name}: the {licence} travels whole, not as an address")
            self.assertIn("Copyright", body, f"{name}: its copyright notice travels with it")
        self.assertEqual(faces["Flow Circular"]["files"], ["app/static/media/a1b2-s.p.woff2"], "a next/font copy is known by its bytes")
        self.assertIn("Font Diner", faces["Rock Salt"]["notices"][0], "a cut-down face's copyright is read from the face itself")

    def test_files_are_named_with_forward_slashes_on_windows_too(self):
        """check-licences.py names every font in the app with "/", and Windows' relpath gives back slashes: every
        face in the Windows app read as unlicensed (run 49404065029, 2026-12-14) while the Mac passed. Played here
        as Windows would: back slashes from relpath, and a back slash for the computer's separator."""
        from unittest import mock
        real = os.path.relpath
        with mock.patch.object(fn.os.path, "relpath", lambda p, start=os.curdir: real(p, start).replace("/", "\\")), \
                mock.patch.object(fn.os, "sep", "\\"):
            faces, problems = self.collect()
        self.assertEqual(problems, [])
        files = [f for face in faces.values() for f in face["files"]]
        self.assertTrue(files)
        self.assertEqual([f for f in files if "\\" in f], [])
        self.assertIn("app/static/media/a1b2-s.p.woff2", files)

    def test_a_licence_already_whole_travels_once(self):
        faces, _ = self.collect()
        jost = dict((n, t) for n, _, t in fn.entries(faces))["Jost"]
        self.assertEqual(sum("SIL OPEN FONT LICENSE Version 1.1" in t for _, t in jost), 1)

    def test_the_notices_name_every_face(self):
        out = os.path.join(self.root, "Licenses")
        r = subprocess.run([sys.executable, os.path.join(HERE, "collect-notices.py"), "--fonts-only", "--out", out, "--server", self.server,
                            "--faces", self.faces, "--font-list", self.list], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        with open(os.path.join(out, "THIRD-PARTY-NOTICES.txt")) as f:
            notices = f.read()
        for line in ["Flow Circular  (SIL Open Font License 1.1)", "Rock Salt  (Apache License 2.0)", "Noto Sans  (SIL Open Font License 1.1)", "END OF TERMS AND CONDITIONS"]:
            self.assertIn(line, notices)


class Stops(Fixture):
    def assertStops(self, why):
        faces, problems = self.collect()
        self.assertTrue(any(why in p for p in problems), f"expected a problem naming {why!r}, got {problems}")
        out = os.path.join(self.root, "Licenses")
        r = subprocess.run([sys.executable, os.path.join(HERE, "collect-notices.py"), "--fonts-only", "--out", out, "--server", self.server,
                            "--faces", self.faces, "--font-list", self.list], capture_output=True, text=True)
        self.assertNotEqual(r.returncode, 0, "the build goes on with a face whose licence it can't carry")
        self.assertIn(why, r.stderr)

    def test_a_face_folder_without_its_licence(self):
        os.remove(os.path.join(self.faces, "flow-circular", "LICENSE.txt"))
        self.assertStops("has no LICENSE.txt")

    def test_a_shipped_face_from_nowhere(self):
        write(os.path.join(self.server, "app", "static", "media", "e5f6.woff2"), b"a face nobody listed")
        self.assertStops("e5f6.woff2: matches no face folder")

    def test_a_cover_face_missing_from_the_list(self):
        write(self.list, "[]")
        self.assertStops("rock-salt-400.woff (Rock Salt): names no licence")

    def test_a_face_without_its_copyright(self):
        write(os.path.join(self.server, "node_modules", "og", "noto-sans.ttf"), sfnt({1: "Noto Sans", 14: "http://scripts.sil.org/OFL"}))
        self.assertStops("no copyright notice")

    def test_no_whole_text_to_carry(self):
        os.remove(os.path.join(self.faces, "jost", "LICENSE.txt"))
        write(os.path.join(self.faces, "jost", "LICENSE.txt"), OFL_POINTER)
        empty = os.path.join(self.root, "no-licences")
        os.makedirs(empty)
        _, problems = fn.collect(self.server, [self.faces], [self.list], empty)
        self.assertTrue(any("no whole text" in p for p in problems), problems)


class TheRepo(unittest.TestCase):
    def test_every_face_the_window_can_ship_has_its_licence(self):
        # the window's own faces and the drawn covers' faces, as the server tree would hold them
        web = os.path.join(REPO, "apps", "cassette")
        root = tempfile.mkdtemp()
        try:
            for src, dst in [("src/fonts", "media"), ("public/cover-fonts", "cover-fonts")]:
                shutil.copytree(os.path.join(web, src), os.path.join(root, dst), ignore=shutil.ignore_patterns("*.txt", "*.json"))
            faces, problems = fn.collect(root, [os.path.join(web, "src", "fonts")], [os.path.join(web, "assets", "cover-fonts", "fonts.json")], LICENCES)
            self.assertEqual(problems, [])
            self.assertGreaterEqual(sum(len(f["files"]) for f in faces.values()), 80)
        finally:
            shutil.rmtree(root)

    @unittest.skipUnless(os.path.isdir(os.path.join(REPO, "apps", "cassette", "scripts", "font-licences")), "no website licence texts in this checkout")
    def test_the_whole_texts_are_the_websites_own(self):
        site = os.path.join(REPO, "apps", "cassette", "scripts", "font-licences")
        for name in ("OFL-1.1.txt", "Apache-2.0.txt"):
            with open(os.path.join(site, name), "rb") as a, open(os.path.join(LICENCES, name), "rb") as b:
                self.assertEqual(a.read(), b.read(), f"{name} differs from the website's copy (apps/cassette/scripts/font-licences)")


if __name__ == "__main__":
    unittest.main(verbosity=1)
