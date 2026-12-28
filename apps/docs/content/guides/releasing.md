# Releasing

Pushing a version tag starts the release workflow. The review exception in the [3.0 acceptance record](releasing-3.0.md) applies only to that release.

| Tag                                                 | Publishes                                                                                                                             |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `vX.Y.Z`                                            | The release train at one version: styles, engine, core, react, react-mantine and vue, plus any independent package with a new version |
| `<directory>-vX.Y.Z`, such as `rehype-katex-v1.0.0` | One independently versioned package: `rehype-katex`, `remark-mark-highlight` or `code-language-detector`                              |

[`scripts/release-packages.mjs`](../../../../scripts/release-packages.mjs) is the source of both lists.

## Prepare a version

**One independent package** - Update `version` only in `packages/<directory>/package.json` and run `pnpm install` to sync the lockfile. Skip `pnpm version-packages`. GitHub generates release notes for the `<directory>-vX.Y.Z` tag.

**Release train** - If any independent packages are shipping new versions, update their manifests first. Set `NEXT_VERSION` to the new train version, then update the root, the six train packages and the lockfile.

```bash
pnpm version-packages "${NEXT_VERSION:?Set NEXT_VERSION to the intended release version}"
pnpm install
```

For a train tag, add release notes under `### <version>` in `release-highlights.md`. The workflow reads the English section up to the next level-two or level-three heading.

## Candidate acceptance

Review the complete diff, including peer ranges, lockfile and current documentation. Commit the candidate with a clean working tree and set `RELEASE_TAG` to the planned tag. Always use a new version and tag.

1. Run `pnpm preflight` on the final source. It covers builds, lint, formatting, declarations, unit and control tests, tarballs, consumer integration, Storybook and browser/lifetime checks.
2. Require CI to pass, including the packed consumer Node matrix and core contract job. CI and release verification run `pnpm check:soak-coverage` and, when required, `pnpm test:soak-smoke`.
3. Run `pnpm check:soak-impact --release-tag "$RELEASE_TAG"`. For a train that requires [soak](soak-coverage.md), preview the affected suites with `pnpm soak plan` and start `pnpm soak run`. Check the candidate with `pnpm check:release-soak --tag "$RELEASE_TAG"`. Independent tags skip the full campaign and its approval, retaining required smoke checks.
4. For a train, run `pnpm check:reused-versions` against the committed `HEAD`. An independent package needs a new version if anything besides its top-level `README.md` or `devDependencies` changed since publication. Preflight checks unpublished trains, and the workflow checks the independent packages covered by the tag before uploading.
5. Tag the verified commit and push the tag. The workflow requires automated verification and, when indicated, human `soak-approval` review. Before approval repeat the local check with `--check CHECK_ID`. For manual recovery include `--workflow-sha SHA` with the actual workflow commit. Keep the reviewed evidence and the check ID.
6. Use trusted publishing for existing packages. The npm channels for stable, beta and RC releases are `latest`, `beta` and `rc` respectively. A train tag publishes new independent versions first, each on its own channel.
7. Require post-publication registry and consumer verification. The workflow archives its report before creating the GitHub release. The read-only verification workflow can check an existing release again.

**First publication only** - For a package that does not yet exist on npm, run the workflow manually from the release tag. Set `release_tag` to that tag and `first_publish_package` to the full name of the only package that should receive `FIRST_PUBLISH_NPM_TOKEN`. Configure its trusted publisher after publication and leave `first_publish_package` empty for existing packages.

A local green run does not replace remote CI, published-artifact verification or required human review. Record actual run URLs and evidence identifiers after they exist.

### Keep one record per candidate

Write down what was checked, for which commit, and what was not. A reviewer should be able to accept or reject the candidate from this record alone:

```text
Version and tag:
Commit (full SHA):
Packages and versions published by this tag:
Preflight: date, Node version, result
CI run URL:
Soak: required suites, run IDs, tested commits, check ID, history snapshot, result
Applications tried: framework versions, SSR/hydration, streaming, result
Known problems and accepted exceptions, with the person who accepted them:
Decision: release, or replace with a new candidate
After publication: release run URL, published-release-verification result
```

Leave a line marked "not run" when a check was skipped. If the commit changes after a check, record which results still apply; [soak coverage](soak-coverage.md#when-a-release-needs-soak) defines this for soak evidence.

## Promote a candidate

For a train candidate, install it in representative React, Mantine and Vue applications. Record the runtime versions and SSR/hydration and streaming results, and allow a feedback period.

Resolve regressions, choose a new stable version and repeat [preparation](#prepare-a-version) and [acceptance](#candidate-acceptance) for the same type of tag. Check the final peer ranges, tarballs and soak impact.

Stable releases use npm `latest` and a non-prerelease GitHub release. Preserve existing tags and artifacts and correct published defects with a new patch or candidate.

## Repeatable published-artifact verification

After publishing to npm and before creating the GitHub release, the workflow runs `pnpm test:published-release "$RELEASE_TAG"`. It installs the published artifacts outside the workspace.

- **Independent tag** - Check only the tagged package's metadata, provenance and isolated installation. The pre-publication tarball tests still cover the whole workspace.
- **Train tag** - Test the packages together for ESM/CJS, development conditions, React/Mantine/Vue SSR, CSS, declarations, private API boundaries and Vue 3.5.13. Stable releases also check which versions npm installs without pins. RC verification checks exact versions and the prerelease channel without changing `latest`.

Set `RELEASE_TAG` to an existing tag whose expected npm channel still points to that release, then run:

```bash
pnpm test:published-release "${RELEASE_TAG:?Set RELEASE_TAG to an existing release tag}" .local-notes/published-release
```

Use an existing tag and a checkout containing its full Git history. No workspace build
or dependency installation is required for these registry checks. The Node version
must satisfy the package engine range; `npm`, `pnpm`, `git` and `tar` must be available.
An independent package's version comes from the tag's manifest, not a hardcoded version.
The `Verify published release` GitHub workflow provides the same read-only check for
an existing tag, without publishing or requiring a soak approval.

Verification checks npm channels, dependency and engine metadata, tarball SHA-512,
and provenance repository, workflow, source tag, commit and tarball subject. This is
provenance **content and source consistency** verification, not cryptographic Sigstore
signature verification.

Reused versions and publication retries retain the original workflow run in their provenance. The source commit must be an ancestor with unchanged package implementation sources. The [same reuse rules](#candidate-acceptance) apply to independent packages, while train packages also require unchanged package and lockfile inputs.

Registry visibility checks retry for up to 12 attempts, with 5 seconds between attempts
and a 30-second timeout per request. Persistent mismatches fail verification. The JSON
report records the target SHA, Node version, source invocations, hashes and results,
including partial results on failure. CI archives it as `published-release-verification`.
A retry can verify existing uploads and leave an existing published GitHub release intact.
When recovering an incomplete upload, run the release workflow from the release tag so
new provenance records that tag; never move a tag or overwrite an npm version.
Historical audits require the expected channel to still point at that version; once a
newer release advances the channel, the older audit intentionally fails its channel check.

## Update the documentation

For a train, `pnpm version-packages` updates the [current version and examples](documentation-site.md#keep-current-versions-accurate) in both languages. Review the English and Chinese release notes before tagging.

For either tag, update the guides whose behavior changed. Leave old measurements and release records at their original versions. After publication, [verify the public deployment](documentation-site.md#verify-the-public-deployment).
