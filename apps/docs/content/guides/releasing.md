# Releasing

This is the current procedure for maintainers who publish packages. The [3.0 acceptance record](releasing-3.0.md) is an archive; its review exception does not authorize later releases.

Two kinds of tags publish packages:

| Tag                                               | Publishes                                                                                                                             |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `vX.Y.Z`                                          | The release train at one version: styles, engine, core, react, react-mantine and vue, plus any independent package with a new version |
| `<package>-vX.Y.Z`, such as `rehype-katex-v1.0.0` | One independently versioned package: `rehype-katex`, `remark-mark-highlight` or `code-language-detector`                              |

[`scripts/release-packages.mjs`](../../../../scripts/release-packages.mjs) is the source of both lists.

## Prepare a version

Choose the next version, set `NEXT_VERSION`, then update the manifests and lockfile:

```bash
pnpm version-packages "${NEXT_VERSION:?Set NEXT_VERSION to the intended release version}"
pnpm install
```

Review the complete diff, including package peer ranges and current documentation. Add the release notes under a `### <version>` heading in `release-highlights.md`: the publishing workflow extracts that section until the next level-two or level-three heading. Preserve historical version descriptions when updating current guidance.

## Candidate acceptance

Use a new version and tag for every release. Update the package train, lockfile and current documentation before validating the candidate; published versions and tags are immutable.

1. Run `pnpm preflight` on the final source. It covers builds, lint, formatting, declarations, unit and control tests, tarballs, consumer integration, Storybook and browser/lifetime checks.
2. Require CI, including the packed consumer Node matrix and core contract job, to pass. CI and release verification run `pnpm check:soak-coverage`. Changes to the leg test files, suite inventory, shared task contract or launcher also run `pnpm test:soak-smoke` while retaining the full release requirement.
3. Commit a clean candidate and run `pnpm check:soak-impact`. Follow [soak coverage and approval](soak-coverage.md) when the change requires a campaign, and validate its evidence with `pnpm check:release-soak --evidence .soak-logs/<run-id>`. The release profile requires every leg of the suites named in the report, with at least 14 shards each. Also run `pnpm check:reused-versions`: an independently versioned package whose files changed outside `README.md` and `devDependencies` since its published version needs a new version in the same candidate. Preflight runs it too once the train version is bumped, against the committed `HEAD`, and the release workflow repeats it before it publishes anything.
4. Tag the verified version. The release workflow must pass automated verification and, when required, human `soak-approval` review. Retain the reviewed evidence.
5. Use trusted publishing for existing packages. Prereleases use their corresponding `beta` or `rc` channel; stable releases use `latest`. The independently versioned packages listed in `scripts/release-packages.mjs` (`remark-mark-highlight`, `code-language-detector`, `rehype-katex`) follow their own versions and channels; a train tag publishes them before styles, engine, core, react, react-mantine and vue. A package that does not exist on npm yet bootstraps its first version with `FIRST_PUBLISH_NPM_TOKEN`: run the release workflow manually from the release tag with `first_publish_package` set to that package, which alone receives the token; configure its trusted publisher after that publication. Leave bootstrap authentication disabled for existing packages.
6. Require post-publication registry and consumer verification. The workflow archives its report before creating the GitHub release; the read-only verification workflow can check an existing release again.

A local green run does not replace remote CI, published-artifact verification or required human review. Record actual run URLs and evidence identifiers after they exist.

### Keep one record per candidate

Write down what was checked, for which commit, and what was not. A reviewer should be able to accept or reject the candidate from this record alone:

```text
Version and tag:
Commit (full SHA):
Packages and versions published by this tag:
Preflight: date, Node version, result
CI run URL:
Soak: suites and legs required by check:soak-impact, run IDs, tested commit, result
Applications tried: framework versions, SSR/hydration, streaming, result
Known problems and accepted exceptions, with the person who accepted them:
Decision: release, or replace with a new candidate
After publication: release run URL, published-release-verification result
```

Leave a line marked "not run" when a check was skipped. If the commit changes after a check, record which results still apply; [soak coverage](soak-coverage.md#when-a-release-needs-soak) defines this for soak evidence.

## Promote a candidate

Install the published candidate in representative React, Mantine and Vue applications, record the runtime versions and SSR/hydration and streaming results, and allow a feedback period. Resolve candidate regressions first, choose a new stable version, update the train and integration peer ranges, and validate the resulting tarballs. Reassess soak impact for the final committed candidate. Stable releases use npm `latest` and a non-prerelease GitHub release. Preserve existing tags and artifacts; correct published defects with a new patch or candidate.

## Repeatable published-artifact verification

After publication, the release workflow runs `pnpm test:published-release "$RELEASE_TAG"`
before creating the GitHub release. It downloads npm artifacts and installs them outside
the workspace, reusing the packed-consumer probes for ESM/CJS, development conditions,
React/Mantine/Vue SSR, CSS, declarations, private API boundaries and Vue 3.5.13.
Stable train verification additionally installs all packages without version pins and
checks that npm selects the expected release versions. RC verification uses exact
artifacts and checks the prerelease channel without changing `latest`.

Set `RELEASE_TAG` to an existing tag whose expected npm channel still points to that release, then run:

```bash
pnpm test:published-release "${RELEASE_TAG:?Set RELEASE_TAG to an existing release tag}" .local-notes/published-release
```

An independent package release checks its own metadata/provenance and exercises it alongside the train versions recorded at that tag.

Use an existing tag and a checkout containing its full Git history. No workspace build
or dependency installation is required for these registry checks. The Node version
must satisfy the package engine range; `npm`, `pnpm`, `git` and `tar` must be available.
An independent package's version comes from the tag's manifest, not a hardcoded version.
The `Verify published release` GitHub workflow provides the same read-only check for
an existing tag, without publishing or requiring a soak approval.

Verification checks npm channels, dependency and engine metadata, tarball SHA-512,
and provenance repository, workflow, source tag, commit and tarball subject. This is
provenance **content and source consistency** verification, not cryptographic Sigstore
signature verification. Reused independent-package versions and publication retries retain their
original provenance invocation; the original source must be an ancestor with unchanged
package implementation sources. The independently versioned packages permit top-level README-only drift when reusing an existing artifact; implementation changes still require a new version. Train packages additionally require unchanged package/lockfile inputs.
Do not require a reused artifact to name the current workflow run.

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

`pnpm version-packages` already updated the version statement and install snippets in both languages. Before tagging, review the release notes in English and Chinese, and any guide whose behavior changed. After publication, [verify the public documentation deployment](documentation-site.md#verify-the-public-deployment). Leave old measurements and release records at their original versions.
