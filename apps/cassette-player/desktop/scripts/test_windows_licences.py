#!/usr/bin/env python3
"""The Windows app carries a Licenses folder that licenses every program, face and module in it (BUG-1415).

    python3 apps/cassette-player/desktop/scripts/test_windows_licences.py

The Windows app shipped Navidrome (GPL), Node, mpv, ffmpeg, the disc tools with their MinGW DLLs and 46 font
faces with no Licenses folder at all, while Help > Open-Source Licenses opened that folder. These cases fail if a
program can ship without a notice saying whose it is, if one whose licence can't be found doesn't stop the build
(collect-notices.py, program_notices.py), or if check-licences.py passes an app with a gap.
"""

import importlib.util
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import program_notices as pn  # noqa: E402

LICENCES = os.path.join(HERE, "..", "licences")


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, file))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


cn = load("collect_notices", "collect-notices.py")
cl = load("check_licences", "check-licences.py")


def write(path, data=""):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb" if isinstance(data, bytes) else "w") as f:
        f.write(data)


def msys2_package(root, name, version, files, licence="GPL-3.0-or-later", licence_files=()):
    """A package as MSYS2's pacman records it: var/lib/pacman/local/<name>-<version>/{desc,files}."""
    d = os.path.join(root, "var", "lib", "pacman", "local", f"{name}-{version}")
    write(os.path.join(d, "desc"), f"%NAME%\n{name}\n\n%VERSION%\n{version}\n\n%BASE%\n{name.replace('-x86_64', '')}\n\n"
                                   f"%LICENSE%\nspdx:{licence}\n\n")
    listed = list(files) + [f"mingw64/share/licenses/{name[len(pn.MSYS2_PREFIX):]}/{f}" for f in licence_files]
    write(os.path.join(d, "files"), "%FILES%\n" + "\n".join(listed) + "\n\n")
    for f in licence_files:
        write(os.path.join(root, "mingw64", "share", "licenses", name[len(pn.MSYS2_PREFIX):], f), f"{name} licence text")


class Fixture(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        self.app = os.path.join(self.tmp, "resources-win")
        self.msys2 = os.path.join(self.tmp, "msys64")
        self.carried = os.path.join(self.tmp, "carried")
        self.staged = os.path.join(self.tmp, "staged.tsv")
        for f in ("cassette-sidecar.exe", "navidrome.exe", "node.exe", "bin/flac.exe", "bin/libFLAC.dll",
                  "bin/cd-info.exe", "bin/mpv.exe"):
            write(os.path.join(self.app, f), b"MZ")
        write(os.path.join(self.app, "server", "node_modules", "@img", "sharp-win32-x64", "package.json"),
              '{"name": "@img/sharp-win32-x64", "version": "0.34.5"}')
        write(os.path.join(self.app, "server", "node_modules", "@img", "sharp-win32-x64", "lib", "sharp-win32-x64.node"), b"MZ")
        msys2_package(self.msys2, "mingw-w64-x86_64-flac", "1.5.0-3", ["mingw64/bin/flac.exe", "mingw64/bin/libFLAC.dll"],
                      "BSD-3-Clause AND GPL-2.0-or-later", ["COPYING.Xiph"])
        msys2_package(self.msys2, "mingw-w64-x86_64-libcdio", "2.4.0-1", ["mingw64/bin/cd-info.exe"])
        write(os.path.join(self.carried, "libcdio", "COPYING"), "GNU GENERAL PUBLIC LICENSE Version 3")
        write(os.path.join(self.tmp, "mpv", "LICENSE.GPL"), "GNU GENERAL PUBLIC LICENSE Version 2")
        write(self.staged, "bin/mpv.exe\tmpv\tgit-55de5f1627\tGPL-2.0-or-later\t"
                           f"{os.path.join(self.tmp, 'mpv', 'LICENSE.GPL')}\thttps://github.com/mpv-player/mpv/tree/55de5f1627\n")

    def tearDown(self):
        shutil.rmtree(self.tmp)

    def collect(self):
        return pn.collect(self.app, self.staged, self.msys2, self.carried)


class EveryProgramIsSomeones(Fixture):
    def test_each_kind_is_mapped_to_its_notice(self):
        components, mapped, problems = self.collect()
        self.assertEqual(problems, [])
        self.assertEqual(mapped["navidrome.exe"], ("own", "navidrome"))
        self.assertEqual(mapped["bin/mpv.exe"], ("tool", "mpv", "git-55de5f1627"))
        self.assertEqual(mapped["bin/libFLAC.dll"], ("tool", "flac", "1.5.0-3"))
        self.assertEqual(mapped["server/node_modules/@img/sharp-win32-x64/lib/sharp-win32-x64.node"],
                         ("npm", "@img/sharp-win32-x64", "0.34.5"))
        flac = components[("flac", "1.5.0-3")]
        self.assertEqual([t[0] for t in flac["texts"]], ["COPYING.Xiph"])
        self.assertEqual(flac["source"], "https://repo.msys2.org/mingw/sources/mingw-w64-flac-1.5.0-3.src.tar.zst")

    def test_two_licence_files_of_one_name_stay_two(self):
        msys2_package(self.msys2, "mingw-w64-x86_64-gettext-runtime", "1.0-1", ["mingw64/bin/libintl-8.dll"],
                      "GPL-3.0-or-later AND LGPL-2.1-or-later", ["COPYING", "libasprintf/COPYING"])
        write(os.path.join(self.msys2, "mingw64", "share", "licenses", "gettext-runtime", "libasprintf", "COPYING"), "short")
        write(os.path.join(self.app, "bin", "libintl-8.dll"), b"MZ")
        components, _, problems = self.collect()
        self.assertEqual(problems, [])
        self.assertEqual([t[0] for t in components[("gettext-runtime", "1.0-1")]["texts"]], ["COPYING", "libasprintf/COPYING"])

    def test_a_package_with_no_licence_file_takes_the_carried_text(self):
        components, _, problems = self.collect()
        self.assertEqual(problems, [])
        self.assertEqual(components[("libcdio", "2.4.0-1")]["texts"], [("COPYING", "GNU GENERAL PUBLIC LICENSE Version 3")])


class Stops(Fixture):
    def test_a_dll_from_no_known_package(self):
        write(os.path.join(self.app, "bin", "libmystery-1.dll"), b"MZ")
        self.assertIn("bin/libmystery-1.dll", " ".join(self.collect()[2]))

    def test_an_msys2_package_with_no_licence_anywhere(self):
        shutil.rmtree(os.path.join(self.carried, "libcdio"))
        problems = self.collect()[2]
        self.assertTrue(any("bin/cd-info.exe" in p and "libcdio" in p for p in problems), problems)

    def test_a_staged_program_whose_licence_text_is_missing(self):
        os.remove(os.path.join(self.tmp, "mpv", "LICENSE.GPL"))
        self.assertTrue(any(p.startswith("bin/mpv.exe") for p in self.collect()[2]))

    def test_a_staged_line_naming_no_source(self):
        with open(self.staged) as f:
            line = f.read().rsplit("\t", 1)[0]
        write(self.staged, line + "\t\n")
        self.assertTrue(any("names no source" in p for p in self.collect()[2]))

    def test_a_module_declaring_a_licence_with_no_text_anywhere(self):
        n = cn.Notices("Windows")
        n.add("App shell (Rust crates)", "lofty", "0.25.5", "MIT OR Apache-2.0", None)
        n.add("App shell (Rust crates)", "odd", "1.0.0", "LicenseRef-Odd", None)
        bare = cn.declared_texts(n, LICENCES)
        self.assertEqual(bare, ["App shell (Rust crates): odd 1.0.0 (LicenseRef-Odd)"])
        names = [t[0] for t in n.entries[("App shell (Rust crates)", "lofty", "0.25.5")][1]]
        self.assertEqual(names, ["MIT.txt", "Apache-2.0.txt"])


class NpmLicencesFromTheInstall(unittest.TestCase):
    """Next's standalone copy keeps only what the server loads, so most packages lose their LICENSE there."""

    def test_the_full_install_supplies_the_licence(self):
        tmp = tempfile.mkdtemp()
        try:
            server = os.path.join(tmp, "server", "node_modules", "react")
            write(os.path.join(server, "package.json"), '{"name": "react", "version": "19.2.4", "license": "MIT"}')
            store = os.path.join(tmp, "install", "node_modules", ".pnpm", "react@19.2.4", "node_modules", "react")
            write(os.path.join(store, "package.json"), '{"name": "react", "version": "19.2.4", "license": "MIT"}')
            write(os.path.join(store, "LICENSE"), "MIT License\n\nCopyright (c) Meta Platforms, Inc. and affiliates.")
            n = cn.Notices("Windows")
            cn.npm_packages(n, os.path.join(tmp, "server"), cn.npm_installed([os.path.join(tmp, "install", "node_modules")]))
            texts = n.entries[("UI server (Node packages)", "react", "19.2.4")][1]
            self.assertEqual(texts[0][0], "LICENSE")
            self.assertIn("Meta Platforms", texts[0][1])
        finally:
            shutil.rmtree(tmp)


    def test_a_workspace_that_links_back_to_itself_is_read_once(self):
        tmp = tempfile.mkdtemp()
        try:
            for a, b in (("x", "y"), ("y", "x")):
                write(os.path.join(tmp, "packages", a, "package.json"), f'{{"name": "@w/{a}", "version": "1.0.0"}}')
                os.makedirs(os.path.join(tmp, "packages", a, "node_modules", "@w"))
                os.symlink(os.path.join("..", "..", "..", b), os.path.join(tmp, "packages", a, "node_modules", "@w", b))
            os.makedirs(os.path.join(tmp, "node_modules", "@w"))
            os.symlink(os.path.join("..", "..", "packages", "x"), os.path.join(tmp, "node_modules", "@w", "x"))
            found = cn.npm_installed([os.path.join(tmp, "node_modules")])
            self.assertEqual(sorted(found), [("@w/x", "1.0.0"), ("@w/y", "1.0.0")])
        finally:
            shutil.rmtree(tmp)


class TheCheck(Fixture):
    """check-licences.py on an app with a Licenses folder written by collect-notices' own writer."""

    def licensed(self):
        lic = os.path.join(self.app, "Licenses")
        for f in ("README.txt", "cassette/LICENSE", "cassette/SOURCE.txt", "navidrome/LICENSE", "navidrome/SOURCE.txt",
                  "node/LICENSE"):
            write(os.path.join(lic, f), "text")
        n = cn.Notices("Windows")
        n.add_texts("Music server", "Navidrome (Cassette fork)", "5d07aa3f4a3a", "GPL-3.0", [("LICENSE", "GPL")])
        n.add_texts("UI runtime", "Node.js", "v24.22.2", "MIT", [("LICENSE", "MIT")])
        n.add_texts("UI server (Node packages)", "@img/sharp-win32-x64", "0.34.5", "Apache-2.0", [("LICENSE", "Apache")])
        rule = "-" * 78
        n.add_texts("Music server (Go modules)", "github.com/mattn/go-sqlite3", "v1.14.38", None,
                    [("LICENSE", f"MIT\n\n{rule}\nA rule inside a licence text, which is not an entry\n")])
        n.add_texts("Library hub (Go modules)", "golang.org/x/sys", "v0.40.0", None, [("LICENSE", "BSD")])
        n.add_texts("App shell (Rust crates)", "tauri", "2.9.5", "MIT OR Apache-2.0", [("LICENSE_MIT", "MIT")])
        n.add_texts("Fonts (the typefaces the window draws with)", "Inter", "", "SIL Open Font License 1.1",
                    [("files", "apps/cassette/public/fonts/inter.woff2"), ("OFL-1.1.txt", "OFL")])
        n.add_texts("Installer", "NSIS", "3.13", "zlib/libpng", [("COPYING", "zlib")])
        components, mapped, problems = self.collect()
        self.assertEqual(problems, [])
        for (name, version), c in components.items():
            n.add_texts(pn.TOOLS, name, version, c["licence"], c["texts"])
        n.write(os.path.join(lic, "THIRD-PARTY-NOTICES.txt"))
        groups = {"navidrome": ("Music server", "Navidrome (Cassette fork)", "5d07aa3f4a3a"),
                  "node": ("UI runtime", "Node.js", "v24.22.2")}
        lines = {"cassette-desktop.exe": "cassette/LICENSE", "uninstall.exe": n.where("Installer", "NSIS", "3.13")}
        for rel, m in mapped.items():
            lines[rel] = ("cassette/LICENSE" if m == ("own", "cassette") else n.where(*groups[m[1]]) if m[0] == "own"
                          else n.where("UI server (Node packages)", m[1], m[2]) if m[0] == "npm" else n.where(pn.TOOLS, m[1], m[2]))
        write(os.path.join(lic, "PROGRAMS.txt"), "header\n\n" + "".join(f"{k}\t{v}\n" for k, v in sorted(lines.items())))
        write(os.path.join(self.app, "server", "apps", "cassette", "public", "fonts", "inter.woff2"), b"wOF2")
        return lic

    def test_a_licensed_app_passes(self):
        self.licensed()
        self.assertEqual(cl.check(self.app), [])

    def test_no_licenses_folder(self):
        self.assertIn("no Licenses folder", " ".join(cl.check(self.app)))

    def test_a_program_added_after_the_notices(self):
        self.licensed()
        write(os.path.join(self.app, "bin", "libgcc_s_seh-1.dll"), b"MZ")
        self.assertEqual(cl.check(self.app), ["bin/libgcc_s_seh-1.dll: not in PROGRAMS.txt, so no notice says whose it is"])

    def test_a_program_whose_entry_has_no_licence_text(self):
        lic = self.licensed()
        p = os.path.join(lic, "THIRD-PARTY-NOTICES.txt")
        with open(p) as f:
            text = f.read()
        write(p, text.replace("[COPYING.Xiph]\nmingw-w64-x86_64-flac licence text\n",
                              "(No licence file in the package; licence as declared above.)\n"))
        problems = cl.check(self.app)
        self.assertTrue(any(x.startswith("bin/flac.exe") and "no licence text" in x for x in problems), problems)

    def test_a_font_in_no_face(self):
        self.licensed()
        write(os.path.join(self.app, "server", "apps", "cassette", "public", "fonts", "new-face.woff2"), b"wOF2")
        self.assertEqual(cl.check(self.app), ["server/apps/cassette/public/fonts/new-face.woff2: a font in no face's file list under Fonts"])

    def test_a_missing_module_list(self):
        lic = self.licensed()
        p = os.path.join(lic, "THIRD-PARTY-NOTICES.txt")
        with open(p) as f:
            text = f.read()
        write(p, text.replace("App shell (Rust crates)", "Something else"))
        self.assertIn("the notices list no App shell (Rust crates)", cl.check(self.app))

    def test_a_missing_node_licence(self):
        lic = self.licensed()
        os.remove(os.path.join(lic, "node", "LICENSE"))
        self.assertEqual(cl.check(self.app), ["Licenses/node/LICENSE is missing or empty"])

    def test_the_command_fails(self):
        r = subprocess.run([sys.executable, os.path.join(HERE, "check-licences.py"), self.app], capture_output=True, text=True)
        self.assertEqual(r.returncode, 1)


class TheRepo(unittest.TestCase):
    def test_the_installer_carries_licenses(self):
        import json
        with open(os.path.join(HERE, "..", "src-tauri", "tauri.windows.conf.json")) as f:
            conf = json.load(f)
        self.assertEqual(conf["bundle"]["resources"].get("resources-win/Licenses"), "Licenses")

    def test_the_bundle_writes_and_checks_licenses_before_the_installer(self):
        with open(os.path.join(HERE, "bundle-windows.sh")) as f:
            script = f.read()
        collect = script.index("collect-notices.py\")\" --platform windows")
        check = script.index("check-licences.py")
        build = script.index("tauri build")
        self.assertLess(collect, check)
        self.assertLess(check, build)

    def test_every_carried_text_is_there(self):
        for d in ("libcdio", "libcdio-paranoia", "libcddb", "chromaprint", "ffmpeg", "nsis", "nsis-tauri-utils"):
            files = os.listdir(os.path.join(LICENCES, "windows", d))
            self.assertTrue(files and all(os.path.getsize(os.path.join(LICENCES, "windows", d, f)) for f in files), d)

    def test_every_text_is_read_and_written_as_utf8(self):
        """Windows reads and writes text in its own code page unless told otherwise, and Linux and the Mac don't:
        cargo metadata's UTF-8 stopped the Windows Licenses step (test run 49401893562, 2026-12-14) while the Mac
        build passed. Every open() in a text mode and every subprocess text read in the licence scripts names its
        encoding, so the Mac and Linux runs catch what only Windows would hit."""
        import ast
        found = []
        for name in ("collect-notices.py", "check-licences.py", "program_notices.py", "font_notices.py"):
            with open(os.path.join(HERE, name), encoding="utf-8") as f:
                tree = ast.parse(f.read(), name)
            for n in ast.walk(tree):
                if not isinstance(n, ast.Call):
                    continue
                kw = {k.arg: k.value for k in n.keywords}
                if "encoding" in kw:
                    continue
                func = n.func
                called = func.attr if isinstance(func, ast.Attribute) else getattr(func, "id", "")
                if called == "open" and isinstance(func, ast.Name):
                    mode = n.args[1] if len(n.args) > 1 else kw.get("mode")
                    if "b" not in (mode.value if isinstance(mode, ast.Constant) else "r"):
                        found.append(f"{name}:{n.lineno} open() without encoding")
                elif called in ("run", "check_output", "Popen", "check_call"):
                    text = kw.get("text") or kw.get("universal_newlines")
                    if isinstance(text, ast.Constant) and text.value:
                        found.append(f"{name}:{n.lineno} subprocess text without encoding")
                elif called in ("read_text", "write_text"):
                    found.append(f"{name}:{n.lineno} {called}() without encoding")
        self.assertEqual(found, [])


if __name__ == "__main__":
    unittest.main(verbosity=1)
