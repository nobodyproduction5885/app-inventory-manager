# Inventory Manager · Current scope

Track stock, photographs and salvage batches in a local inventory workspace.

Start with fictional inventory and sample photos. Test a backup and restore in an empty workspace before relying on it for real stock.

## Validation boundaries

Start with the [source instructions](../README.md) and the [example or implementation](../examples/add-led-lot.json). Compare the observed result with the expected behavior before relying on it.

Run `python scripts/check-public-source.py` with Python 3.10 or later for an offline link and inventory check. It does not install dependencies, start a service or validate application behavior.

## Test references

- [`tests/cli-http.test.mjs`](../tests/cli-http.test.mjs)
- [`tests/contracts.test.mjs`](../tests/contracts.test.mjs)
- [`tests/core.test.mjs`](../tests/core.test.mjs)

## Reporting results

Record the commit, operating system, tool versions, exact command and observed output. Distinguish source checks from interactive use, installation and release qualification. Mark checks that require unavailable inputs as unverified.
