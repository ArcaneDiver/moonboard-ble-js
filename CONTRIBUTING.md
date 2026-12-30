# Contributing

Bug reports, fixes and reports from real walls are all welcome. For a new feature, open an issue
first.

If the behaviour of a _controller_ differs from the documentation, report it in the
[protocol repository](https://github.com/ArcaneDiver/moonboard-protocol/issues). The specification
comes first, and the libraries follow it.

## Development

You need Node.js 24 or later and [pnpm](https://pnpm.io/). You do not need a MoonBoard.

```console
git clone --recurse-submodules https://github.com/ArcaneDiver/moonboard-ble-js
cd moonboard-ble-js
pnpm install
pnpm test           # run the tests
pnpm typecheck      # check the types
pnpm fix            # lint and format
pnpm build          # build the package
pnpm test:package   # install the built package in an empty project and use it
pnpm build:docs     # build the API reference in site/
```

To try the example page, run `pnpm build`, serve the repository with any static file server, and open
`examples/` from `localhost`.

Coverage must stay at 100%.

The specification is a git submodule in `spec/`, and its test vectors are part of the tests. If
that directory is empty, run `git submodule update --init`. To move to a new version:

```console
git -C spec fetch --tags
git -C spec checkout vX.Y.Z
git add spec
```

## Pull requests

- Add tests that fail without your change.
- Add a line under _Unreleased_ in `CHANGELOG.md` if users will notice the change.
- If you tried it on a real wall, say which controller you used.

By contributing you agree to license your work under the [MIT license](LICENSE) and to follow the
[code of conduct](CODE_OF_CONDUCT.md).

## Release

1. Set the new version in `package.json`, move the _Unreleased_ entries of the changelog under it,
   and merge that change.
2. Tag the merge commit `vX.Y.Z` and push the tag.
3. Approve the `npm` deployment in GitHub Actions. This stages the version on npm.
4. Approve the staged version on npmjs.com, or with `pnpm stage approve`. Only then can people
   install it. Then publish the draft release on GitHub.

The release workflow uses [trusted publishing][trusted], so there is no token to store. It needs a
one-time setup:

- on npm, a trusted publisher for this repository with workflow `release.yml` and environment `npm`,
  allowed to stage. Create it shortly before a release, because it has to be used within two days:
  `npm trust github moonboard-ble --repo ArcaneDiver/moonboard-ble-js --file release.yml --env npm
  --allow-stage-publish`. npm only accepts it for a package that exists, which is why 0.1.0 was
  published by hand;
- on GitHub, an environment named `npm` with a required reviewer, and Pages set to deploy from GitHub
  Actions. The `github-pages` environment has to allow tags named `v*`.

[trusted]: https://docs.npmjs.com/trusted-publishers
