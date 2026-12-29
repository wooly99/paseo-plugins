# Paseo Plugins

English · [简体中文](README.zh-CN.md)

Two independent plugins for [Paseo](https://paseo.sh). Install either one or use both on the same host.

| Plugin | What it does | Paseo |
| --- | --- | --- |
| [Quote Reply](plugins/quote-notes/README.md) | Quote several passages, reply to each in one draft, or discuss a selection in a side chat. | 0.11.4+ |
| [Create Empty Workspace](plugins/workspace-preview/README.md) | Open a blank New Agent draft and browse Files and Changes without sending a message. | 0.22.1+ |

## Install from GitHub

Run the command for each plugin you want on the host that runs Paseo. Enable plugins on the host and allow them on your device when prompted.

```sh
paseo plugin install git:wooly99/paseo-plugins:plugins/quote-notes
paseo plugin install git:wooly99/paseo-plugins:plugins/workspace-preview
```

**Upgrading from the old root install?** Quote Reply has moved to `plugins/quote-notes` and keeps its ID. [Back up your settings](plugins/quote-notes/README.md#setup) before removing the old installation. Each install command now needs a plugin directory.

## Work from a local checkout

Run the following at the repository root. Both plugins share the npm lockfile. The Quote Reply tests load the installed Paseo desktop bundle. Set `PASEO_BUNDLE` to the path of its main `index-*.js` if the app is installed elsewhere.

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
```

For development, install each directory once. If the same plugin ID is already installed from Git, back up its settings before switching sources.

```sh
paseo plugin install ./plugins/quote-notes
paseo plugin install ./plugins/workspace-preview
```

After editing, run `npm run typecheck` and reload the plugin you changed with `paseo plugin reload quote-notes` or `paseo plugin reload workspace-preview`. Check the active paths with `paseo plugin ls`.

## Publish Quote Reply to npm

Run these commands at the repository root. Use the package's current version for the first release. For subsequent patches, run `npm version patch -w plugins/quote-notes` first and commit the version change with the root lockfile. Sign in with an account that can publish the package.

```sh
npm login --registry=https://registry.npmjs.org/
npm run typecheck -w plugins/quote-notes
npm test -w plugins/quote-notes
npm publish -w plugins/quote-notes --dry-run
```

Check the file list, package name and version. Run `npm publish -w plugins/quote-notes` to publish only Quote Reply with public access.

After the first release, [ask the Paseo registry](https://github.com/getpaseo/plugins/issues/new?template=submit-plugin.yml) to switch the existing `wooly99/quote-notes` listing to npm. Include the package name and version. Once approved, [Paseo's scheduled workflow](https://github.com/getpaseo/plugins/blob/main/.github/workflows/bump.yml) checks npm's `latest` tag and opens review PRs for new releases.

## Credits

Quote Reply builds on [Codex Style Annotations](https://github.com/xzthemeofsss/paseo-plugins) and [paseo-quote](https://github.com/keefeere/paseo-quote). The original [MIT license](LICENSE) and copyright notice are preserved.
