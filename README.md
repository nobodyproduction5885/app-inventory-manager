# Inventory Manager

Track individual items, stock lots and salvage in a local workspace. Two identical boards can have separate histories, while a length of wire stays one record with a measured quantity.

**Nobody Production** · Travis William Jones · Application under review

[Current scope](docs/STATUS.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [License](LICENSE)

![Synthetic inventory showing two separate development boards and a 3.5 metre lot of wire](docs/portfolio/preview.png)

*Inventory Managerâ€™s synthetic workspace contains six records. The current build retains the earlier Nobodyworld label.*

## Compare an item with a stock lot

1. Run `npm run demo` with Node 24 and open the private local URL it prints. Keep the URL out of shared logs and screenshots.
2. Find **Development board A** and **Development board B**. Each represents one physical item in the same drawer.
3. Select **Ready to use**. The **3.5 m** of hook-up wire qualifies. The two untested boards still need checking.

See the [demo records](app/demo.mjs) and [example LED lot](examples/add-led-lot.json). To check recovery, restore a backup to an empty workspace and compare the quantities and photo references.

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
