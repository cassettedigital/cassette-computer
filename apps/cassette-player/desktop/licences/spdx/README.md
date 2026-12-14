# Standard licence texts

The text of each licence as the SPDX licence list publishes it (github.com/spdx/license-list-data, `text/<id>.txt`,
fetched 2026-12-14), unchanged.

collect-notices.py uses one only for a module (an npm package, Go module or Rust crate) whose published package
holds no licence file of its own: the notices then carry the standard text of each licence the package declares,
headed with a line saying so. A module that declares a licence with no text here or in `licences/` stops the build,
so add that licence's text here, from the same list.
