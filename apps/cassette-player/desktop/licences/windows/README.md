# Licence texts the Windows build carries

The Windows app's Licenses folder (collect-notices.py, `--platform windows`) takes each program's licence from
the program's own package: MSYS2's package records, the ffmpeg zip's LICENSE.txt, mpv's source at the commit the
build ships. A few of those packages hold no licence file, so their texts are kept here, each copied unchanged
from the program's own source (2026-12-14):

| Folder | For | Taken from |
| --- | --- | --- |
| `libcdio/COPYING` | MSYS2 `mingw-w64-x86_64-libcdio` (cd-info, libcdio, libiso9660) | `libcdio-2.4.0.tar.bz2` in MSYS2's source package `mingw-w64-libcdio-2.4.0-1` |
| `libcdio-paranoia/COPYING` | MSYS2 `mingw-w64-x86_64-libcdio-paranoia` (cd-paranoia, libcdio_cdda, libcdio_paranoia) | `libcdio-paranoia-10.2+2.0.2.tar.bz2` in `mingw-w64-libcdio-paranoia-10.2+2.0.2-2` |
| `libcddb/COPYING` | MSYS2 `mingw-w64-x86_64-libcddb` (libcddb, which cd-info loads) | `libcddb-1.3.2.tar.bz2` in `mingw-w64-libcddb-1.3.2-6` |
| `chromaprint/LICENSE.md` | fpcalc 1.5.1 (Chromaprint's own Windows build, whose zip holds only fpcalc.exe) | Chromaprint's source at tag `v1.5.1` |
| `chromaprint/COPYING.LGPLv2.1` | the LGPL 2.1 that Chromaprint's LICENSE.md names for the FFmpeg code inside fpcalc | FFmpeg's source at tag `n4.4` |
| `ffmpeg/COPYING.GPLv3` | the GPL 3 that the LGPL 3 of BtbN's ffmpeg build (its LICENSE.txt) builds on | FFmpeg's source at tag `n7.1` |
| `nsis/COPYING` | NSIS 3.13, whose uninstall.exe the installer writes beside the app (Tauri fetches NSIS during its build, after the Licenses folder is made) | `nsis-3.13.zip` from tauri-apps/binary-releases, the one tauri-bundler downloads (`NSIS_URL`) |
| `nsis-tauri-utils/LICENSE_MIT`, `LICENSE_APACHE-2.0` | nsis_tauri_utils 0.6.1, Tauri's plug-in the installer runs while it installs (tauri-bundler's `NSIS_TAURI_UTILS`) | tauri-apps/nsis-tauri-utils at tag `nsis_tauri_utils-v0.6.1` |

`chromaprint/`, `ffmpeg/`, `nsis/` and `nsis-tauri-utils/` are always used: those downloads hold no such licence file. An MSYS2 folder here is used
only when MSYS2's package holds no licence file of its own. An MSYS2 package with neither stops the build
(`collect-notices: the app would ship programs without their licence`), so a new one is never shipped bare.
