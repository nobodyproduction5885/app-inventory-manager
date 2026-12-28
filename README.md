# Inventory Manager

**Application** · Source under review

Track stock, photographs and salvage batches in a local inventory workspace.

[Current scope](docs/STATUS.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

## Try a small example

Start with [`examples/add-led-lot.json`](examples/add-led-lot.json).

Inspect the example lot and photo references. Add a fictional batch, create a backup and compare quantities and photos after restoring it to an empty workspace.

## Scope and data

Start with fictional inventory and sample photos. Test a backup and restore in an empty workspace before relying on it for real stock.

Use fictional inputs in a separate workspace. Keep credentials, personal data, exports and backups outside the checkout.

## Check the source

GitHub Actions checks documentation, lints the source, runs the Node tests and builds the application. Browser and device acceptance remain separate.

Use Node 24.18 or a compatible later 24.x release and npm. See [package scripts](package.json) for the available checks. Start in a clean checkout at the repository root.

```sh
npm ci --ignore-scripts
npm run build
```

These checks cover selected components. See [validation boundaries](docs/STATUS.md) before using the results to assess a release.

## License

[Source-available evaluation](LICENSE) applies to the original project material. Third-party components retain their own terms.
