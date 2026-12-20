# Changesets

Each Markdown file here is one changeset: how the package's version moves (`patch`, `minor` or `major`) and one line
for its changelog. Add one with `npx changeset` in any PR that changes what a user of the package sees.

The release workflow turns them into the "chore(repo): version packages" PR, which bumps the version, writes
`CHANGELOG.md` and deletes them. See "Changesets" and "Releasing" in CONTRIBUTING.md.

The repo root's `package.json` is private (dist/ is what gets published), so `privatePackages` is on: changesets still
versions and tags it.
