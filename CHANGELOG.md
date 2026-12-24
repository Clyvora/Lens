# Changelog

Notable project changes will be recorded here.

## [Unreleased]

### Changed

- New start screen, light and dark theme, and plainer wording in the Clyvora style.
- Files can be dropped anywhere on the page, also while another file is open.
- The file sidebar is gone, so the data has more room.
- CSV search marks the matching text in each row.
- Visitor analytics are removed.

### Fixed

- JSON with very large numbers, such as long IDs, is shown as its original text. Lens no longer shows or exports rounded versions of them.
- Download original gives back the exact file for JSON too. A formatted copy is a separate button in the Raw view.
- JSON with a mistake in it now shows what is wrong, instead of opening as a one-column CSV.
- Screen readers announce the JSON view as nested lists, which matches how its buttons work.

### Added

- Local JSON and CSV inspection, search, filtering, sorting, and conversion.
- Worker-based processing for responsive handling of larger documents.
- JSON tree, raw-text, path, copy, and download tools.
- CSV data profiles, conversion safeguards, and configurable exports.
- Keyboard, mobile, reduced-motion, and large-file handling.
