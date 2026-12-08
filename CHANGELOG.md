# Changelog

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
## [0.5.0] - 2026-12-8

### Added

- Zed: ready for the Zed extension store. 
- INI: go to definition on the network name in `network = ...` jumps to the network declaration.

## [0.4.0] - 2026-11-10

### Added

- VS Code: `ned.logLevel` setting for the language server's log level.
- VS Code: syntax highlighting for NED files, so no other extension is needed for it anymore.
- VS Code: `.ned` and `.ini` files that `files.associations` maps to another language are left to that extension, so ned_ls can be used alongside other OMNeT++ extensions.
- VS Code: if the official extension is installed, ned_ls will ask which extension is allowed to claim the `.ned` and `.ini` files. 

### Changed

- VS Code: the language IDs are now `nedls-ned` and `nedls-ini` instead of `OMNeT++ NED` and `OMNeT++ INI`, which the official omnetpp-vscode extension uses as well. Update `files.associations` entries and language-specific settings such as `"[OMNeT++ NED]"` accordingly.
- VS Code: the extension only attaches to files with its own language IDs, no longer to every `*.ned` / `*.ini` path.

### Fixed

- NED: hover over a type reference was not working correctly → only for the type declaration

## [0.3.0] - 2026-10-29

### Added

- INI: warning when a parameter is assigned in NED without `default()`, since OMNeT++ ignores the INI value in that case.
- Hover shows the documentation of parameters, gates and submodules, including trailing comments.

### Fixed

- NED: parametric channel types (`<chanType> like IChannel`) no longer report the parameter name as an unknown type.
