# Releasing Given.js to npm

Releases are cut by dispatching the [Release workflow](../.github/workflows/release.yml) by hand.
There is no npm token anywhere: npm authenticates the workflow through trusted publishing (OIDC),
and signs provenance for each version it publishes that way. The workflow only stages each version:
it goes live when you approve it on npm with your second factor, so neither the workflow's
credential nor your GitHub account alone can publish.

The three packages, `@given-js/core`, `@given-js/vitest` and `@given-js/playwright`, share one
version, which the adapters' dependency on Core pins exactly, so they are always released together.

Every release is rehearsed under npm's `next` tag first. npm never lets a version be replaced or
taken back, so a mistake published under `latest` stays: its fix is a new version.

## Checklist

### 1. Prepare the release commit

- [ ] Run `pnpm deps:outdated` and update what it lists, as AGENTS.md's Dependencies section says:
      a published package's npm `dependencies` only to a release at least two weeks old, a GitHub
      Action's SHA and version comment together, pytest-given's pin with its lock, Node.js in
      `.tool-versions` with its copy in `release.yml`'s `publish` job, pnpm in both `package.json`
      files followed by `pnpm install` in both workspaces, which records its new hashes. After
      updating `setup-uv`, run it again: it lists only a uv that the pinned `setup-uv` has a
      checksum of. Land the updates as their own commits before the bump, and read the release
      notes of a new major.
- [ ] Then drop the advisory workarounds no longer needed: remove all `overrides` and
      `audit.ignore` entries from `pnpm-workspace.yaml` and `website/pnpm-workspace.yaml`, run
      `pnpm install` and `pnpm audit` in both workspaces, and put back only the entries whose
      advisory returns.
- [ ] Actions → **Compat** → Run workflow, on `main`, or `gh workflow run compat.yml`: it tests the
      newest dependencies our ranges allow. Wait for it to go green.
- [ ] On a branch, bump `version` in the three `packages/*/package.json`.
- [ ] In `CHANGELOG.md`, turn `## [Unreleased]` into `## [x.y.z] - YYYY-MM-DD`, dated the day you
      will release it, with a new empty `## [Unreleased]` above it. The workflow uses this exact
      section as the GitHub Release body, and stops before publishing anything when it is missing.
      At the bottom, point `[Unreleased]` at `compare/vx.y.z...HEAD` and add a line for
      `[x.y.z]`, linking `releases/tag/vx.y.z`.
- [ ] For a minor release, cut the docs version as [website/AGENTS.md](../website/AGENTS.md) says.
      A patch release edits that version's copy directly when its fix touches the docs.
- [ ] Run `pnpm check`, commit the bump, the changelog and the docs version as one commit, and push
      the branch.

### 2. Rehearse under `next`

- [ ] Actions → **Release** → Run workflow, from the branch, with target `next`. With a token
      that may start workflows, `gh workflow run release.yml --ref <branch> -f target=next` does
      the same.
- [ ] When the `publish` job waits, approve it in the browser: the run's page → **Review
      deployments** → `npm`.
- [ ] When `publish` has staged the three packages, approve them on npmjs.com: the Staged
      Packages tab → **Approve**, which asks for the second factor. From a terminal,
      `npm stage list @given-js/<name>` shows each one's stage ID, `npm stage download <stage-id>`
      fetches its tarball to inspect, and `npm stage approve <stage-id>` publishes it.
- [ ] Wait for the `published` job to go green. It waits up to two hours for npm to serve the
      version, which takes a few minutes after the approval, then installs each adapter with npm
      in a project of its own, runs the getting-started projects and renders their reports.
      `pnpm test:published <x.y.z-dev.N>` runs the same check locally, with uv.
- [ ] Open `https://www.npmjs.com/package/@given-js/<name>/v/<x.y.z-dev.N>` for each package and
      check that its README renders, its links resolve, and the sidebar shows the repository,
      homepage, license and provenance. This is the only place the page can be seen before it is
      permanent.

Rehearsals publish as `x.y.z-dev.<run number>`, which `npm install` never picks without the `next`
tag, and which sorts before `x.y.z`, so a rehearsal never shadows the release. Nothing is tagged.
A fix is a new commit on the branch and a new rehearsal, with its own number.

### 3. Release under `latest`

- [ ] Fast-forward `main` to the branch and push. The Docs workflow deploys the site, with the new
      docs version, and CI runs.
- [ ] Wait for CI to go green on `main`. The release workflow re-runs `pnpm check`, but on Linux
      and one Node.js only. CI also runs Windows, the current Node.js, the lowest Vitest and
      Playwright the peer ranges allow, pytest-given's rendering of the golden reports, and the
      self-report check.
- [ ] Run the Release workflow from `main` with target `latest`, approve the `npm` environment,
      and approve the three staged packages on npm, as for the rehearsal.
- [ ] Confirm that the `published` job went green against `x.y.z`, and that the run made the
      `vx.y.z` tag and a GitHub Release carrying the changelog section and the three tarballs.
- [ ] `npm view @given-js/<name> dist-tags` shows `latest: x.y.z` for each package.
- [ ] <https://nwilbert.github.io/given-js/docs/getting-started/> serves the release's docs, and the version
      dropdown lists it.

### 4. After

- [ ] Delete the release branch, locally and on GitHub.

## What the workflow does

| job              | runs                                                      | notes                                                                                     |
| ---------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `verify`         | `pnpm check`, then `uv audit` of the pytest-given lock    | Re-run rather than trusted from CI, since a dispatch can name any ref.                    |
| `pack`           | guards, then `pnpm build` and `pnpm pack` of each package | Sets the version first, never committed, and uploads the tarballs as an artifact.         |
| `publish`        | `npm stage publish` of each tarball, Core first           | In the `npm` environment, with `id-token: write`. Skips a package already at the version. |
| `published`      | `pnpm test:published <version>`                           | Waits for the approvals, installs the version, its dependencies 7 days old, and runs it.  |
| `github-release` | `gh release create`                                       | Tags `vx.y.z` at the dispatched commit and makes the GitHub Release. Skipped for `next`.  |

`pack` refuses to go on when the three packages' versions differ, when a `latest` release was not
dispatched from `main`, when the tag already exists, when npm already has a package at the version,
or when `CHANGELOG.md` has no section for it. It also checks that no tarball still names the
workspace (`workspace:*`, the `@given-js/source` condition).

**The tarballs come from `pnpm pack`**, which writes the version into `workspace:*` and applies
`publishConfig`. Never run `npm publish` in a package's folder: it would ship both as they are.
`npm publish` takes a tarball by a path starting with `./`; without it, npm reads `packed/…` as a
GitHub repository.

**The `publish` job runs no project code.** It checks nothing out and installs nothing: it downloads
the tarballs `pack` checked and stages them, so the one job that can publish under your name never
runs the dependency tree beside it.

**No job restores a cache**, nor does the Docs workflow's build on main. Any job that runs code on
main can write main's caches, and `pack` builds the tarballs from what it installs. The `published`
job, which installs without a lockfile, is the likeliest such job: `test:published` holds what it
pulls in to a minimum release age, as pnpm does for the workspace.

## One-time setup

Done for the three packages. A new package needs all of it.

- **The npm organization** `given-js` owns the `@given-js` scope. Its owner's account has two-factor
  authentication for logins and writes.
- **The first publish is by hand.** A trusted publisher can only be added to a package that exists
  on npm. Pack the package as the workflow does, with a version such as `x.y.z-dev.0`
  (`pnpm --filter "./packages/*" exec npm pkg set version=<version>`, `pnpm build`,
  `pnpm --filter <package> pack --pack-destination <dir>`, then `git checkout` the
  `package.json` files), and publish it under `next` from a terminal of your own:
  `npm publish ./<tarball> --access public --tag next`. npm asks for the second factor in the
  browser, which a shell without a terminal cannot wait for. npm creates a `0.0.0-stage`
  placeholder first, and the first real version takes the `latest` tag from it until a release
  moves it.
- **The trusted publisher.** With npm 11.15 or later, and the second factor:
  `npm trust github @given-js/<name> --file release.yml --repo nwilbert/given-js --env npm --allow-stage-publish`.
  It allows `npm stage publish` only, never `npm publish`: don't add `--allow-publish`. It
  expires unless it stages within two days, so rehearse right away.
  `npm trust list @given-js/<name>` shows it, and `npm trust revoke @given-js/<name> --id=<id>`
  removes one.
- **Publishing access.** Once a rehearsal has published through the trusted publisher, set the
  package's Settings → Publishing access on npmjs.com to "Require two-factor authentication and
  disallow tokens".
- **The `npm` environment** on GitHub requires its owner's review before the `publish` job gets its
  credential, and allows any branch, since rehearsals run from one. That review is no second
  factor: a token that can approve deployments approves it too. The approval on npm is.

### The repository's settings

What the release relies on beyond the workflow, set once for the repository:

- **Rulesets.** `main` refuses deletion, and tags `v*` refuse updates and deletion. Creating a
  tag stays open: `github-release` creates them.
- **Immutable releases.** Once published, a GitHub Release's tag and tarballs cannot change.
- **Actions.** Only GitHub's own actions, `pnpm/action-setup` and `astral-sh/setup-uv` run, each
  pinned to a full commit SHA. Any other action needs adding under Settings → Actions first.
- **Forks.** A pull request from any outside contributor waits for approval before its workflows
  run.
