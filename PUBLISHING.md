# Publishing

This guide describes how to distribute the extension as a `.vsix` package or through the Visual Studio
Marketplace. Readiness for the current version is tracked in
[`project-context/3.deliver/release.md`](project-context/3.deliver/release.md).

## Marketplace publisher setup (one-time)

Complete these steps only when creating the publisher or renewing local Marketplace authentication.
They are not per-release gates; use the release-readiness document for the current candidate's
verification, packaging, and publication authorization.

1. Create a Marketplace publisher at `https://marketplace.visualstudio.com/manage/publishers/`.
2. Confirm that the `"publisher"` field in `package.json` matches your real Marketplace publisher ID.
3. Create an Azure DevOps Personal Access Token with Marketplace `Manage` scope.
4. Log in locally:

```bash
npx vsce login <publisher-id>
```

## Release gates before packaging

Before creating a VSIX, confirm that the source-verification and manual-smoke gates for the
current candidate are complete in
[`project-context/3.deliver/release.md`](project-context/3.deliver/release.md), including the final
Extension Development Host smoke. Finalize the approved release notes and record the source commit.
Obtain explicit maintainer approval for the packaging step. Archive inspection and clean-profile
installation follow packaging and must pass before publication.

To preview included files without creating a VSIX or publishing:

```bash
npm run build
npx --no-install vsce ls --no-yarn
```

The listing uses the existing build output and `.vscodeignore`; it does not run the prepublish
hook. Confirm the extension/webview runtime and layout worker are present and internal artifacts
are excluded. This preview does not establish that a generated archive or installation works.

## Localized publication documents

The root `README.md` and `CHANGELOG.md` are the English Marketplace
documents. They link to translated quick-start guides and release notes in
`docs/i18n/<locale>/`. For a release with translated notes, update the links
under its changelog entry and land the linked pages on the repository branch
used for publishing. VSCE rewrites the relative links to that branch on GitHub.

The translated Markdown files live on GitHub. The VSIX carries the
`package.nls.*.json` and runtime catalogs. The VS Code manifest reader can
localize the installed extension description. Marketplace surfaces use the
English description from the default `package.nls.json`.

## Package the approved candidate VSIX

```bash
npm ci
npm test
npm run package:vsix
```

VSCE runs `vscode:prepublish` before packaging, which performs a clean production build even when
`out/` is missing or stale. `npm test` remains a separate required release gate.

Inspect the generated `.vsix`, record its filename, SHA-256 checksum, size, and embedded package
version in the release-readiness document, then install it in a clean VS Code profile. The generated
`.vsix` can be installed via `Extensions: Install from VSIX...`.

## Publish to Marketplace

Publish only after the VSIX inspection and clean-profile installation have passed, all release gates
are complete, and the maintainer has given separate explicit authorization for Marketplace
publication. For the approved current candidate, whose version is already set in `package.json`:

```bash
npm run publish:current
```

The publish commands use the same VSCE `vscode:prepublish` lifecycle and therefore rebuild the
production output before upload. They do not replace the required test, packaging inspection, or
release-readiness gates. Record the publication timestamp and installed-version evidence after the
Marketplace action succeeds.

## Future version increments

Do not use the commands below for an already versioned release candidate. Use them only after
the next version and release scope have been explicitly approved; each can change package metadata
and create a Git version commit or tag.

Patch release:

```bash
npm test
npm run publish:patch
```

Minor release:

```bash
npm test
npm run publish:minor
```

Major release:

```bash
npm test
npm run publish:major
```

## Notes

- `vsce publish` publishes the current version from `package.json` when no explicit version argument is provided.
- `vsce publish <patch|minor|major>` updates the extension version and, inside a Git repository, can create a version commit and tag.
- The Marketplace does not allow SVG files as the extension icon in `package.json`. This project uses `media/icon.png`.
- Images referenced by `README.md` and `CHANGELOG.md` must use `https`.
