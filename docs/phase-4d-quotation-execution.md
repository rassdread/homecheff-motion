# Quotation and execution

A quote is bound to the operation hash from Phase 4C. Execution reads that confirmation.

The runner keeps its own ledger for the isolated test:

- Reserve the HC that this run will use.
- Capture it when the local file is written.
- On a failure before the file, capture only the steps that finished and release the rest.
- A second call with the same key returns the same version and does not build another file.

`hcConsumed` and `walletReservations` stay 0. `reserveCentralHc` and `captureCentralHc` are not called. The ledger follows the same reserve, capture, and release order. It is not the Growth wallet.
