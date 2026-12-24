<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo-dark.svg">
    <img alt="Clyvora Lens" src=".github/assets/logo.svg" width="340">
  </picture>
</p>

<p align="center">
  <strong>Inspect, search, filter and convert JSON and CSV files without uploading them.</strong>
</p>

<p align="center">
  <a href="https://www.lens.clyvora.tech/">Website</a>
  ·
  <a href="PRIVACY.md">Privacy</a>
  ·
  <a href="CHANGELOG.md">Changelog</a>
  ·
  <a href="https://github.com/Clyvora/Lens/issues">Issues</a>
</p>

<p align="center">
  <a href=".github/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Clyvora/Lens/ci.yml?branch=main&style=flat-square&label=CI&labelColor=4b5563&color=94a3b8" alt="CI status"></a>
  <img src="https://img.shields.io/badge/Node.js-22.12%2B-4b5563?style=flat-square&logo=nodedotjs&logoColor=white&labelColor=4b5563" alt="Node.js 22.12+">
  <img src="https://img.shields.io/badge/React-19-4b5563?style=flat-square&logo=react&logoColor=white&labelColor=4b5563" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-7-4b5563?style=flat-square&logo=typescript&logoColor=white&labelColor=4b5563" alt="TypeScript 7">
  <img src="https://img.shields.io/badge/Vite-8-4b5563?style=flat-square&logo=vite&logoColor=white&labelColor=4b5563" alt="Vite 8">
</p>

![Clyvora Lens](public/og.png)

## What Lens does

Lens opens JSON and CSV files in your browser and shows them in a readable way. Your files never leave your device.

- Open files by dropping, choosing or pasting them
- Explore JSON as a collapsible tree or formatted text
- Search keys and values, and copy paths or parts of the data
- Search, filter and sort CSV files in a table
- Convert CSV to JSON and JSON to CSV, with a preview
- Choose the CSV delimiter, line ending and handling of nested data
- Protect CSV exports against spreadsheet formulas
- Download the original file or a formatted copy
- Use the keyboard, a light or dark theme, and reduced motion

> Lens is in beta. Keep a copy of important files and check converted output before you rely on it.

## Large files and numbers

Large files are processed in a web worker, so the page stays usable. Lens warns you before it opens an unusually large file.

JavaScript cannot read every large whole number exactly. When a JSON file contains such a number, Lens shows the original text and does not convert the file. **Download original** always returns the file you opened.

## Privacy

Lens has no backend, accounts, cloud storage, advertising, visitor analytics or cookies. It does not log file contents.

It only uses `localStorage` for your conversion preferences and theme. Read the full [privacy statement](PRIVACY.md) and the [network boundary](NETWORK.md).

## Quick start

### Requirements

- Node.js 22.12 or newer
- npm

### Run Lens

```sh
git clone https://github.com/Clyvora/Lens.git
cd Lens
npm ci
npm run dev
```

Open the local address that Vite prints.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Check types and create a production build |
| `npm run preview` | View the production build locally |
| `npm test` | Run the tests |
| `npm run lint` | Check the code with Oxlint |

## Architecture

```mermaid
flowchart LR
  File[File or pasted text] --> App[React app]
  App --> Worker[Web worker]
  Worker --> Data[Parse, search and convert]
  Data --> View[Tree, table or original text]
  View --> Export[Local download]
```

- `src/App.tsx` handles file intake and the workbench
- `src/components/` contains the start screen, JSON tree and CSV table
- `src/lib/data.ts` contains parsing, detection, analysis and conversion
- `src/workers/` keeps heavy work off the main thread
- `tests/` contains the tests for the data layer and worker

## Quality and CI

```sh
npm test
npm run lint
npm run build
```

The [CI workflow](.github/workflows/ci.yml) runs all three for every push to `main` and every pull request.

## Contributing

Bug reports, focused improvements, and accessibility and performance fixes are welcome.

1. Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).
2. Keep each change small and focused on one bug or feature.
3. Add tests for new behavior.
4. Run the tests, lint and build before you open a pull request.

Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## License

Lens is source-available under the [PolyForm Shield License 1.0.0](LICENSE). You may use, change and share it, but not to offer a product that competes with Lens or another Clyvora product. This is not an open-source license. Versions published earlier under MIT keep their MIT terms.

---

<p align="center">
  <a href="https://www.lens.clyvora.tech/">Lens</a>
  ·
  <a href="https://github.com/Clyvora/Lens">GitHub</a>
  ·
  <a href="PRIVACY.md">Privacy</a>
  ·
  <a href="https://www.clyvora.tech/">Clyvora</a>
</p>
