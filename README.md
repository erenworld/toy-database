# Toy Database

A small SQLite reimplementation in C.

The database is a single file: a B-tree of 4096-byte pages. File and function names mirror SQLite.

    make            # build ./db
    ./db test.db    # open or create a database
    make test       # run the RSpec tests

    sqlite > insert 1 alice alice@example.com
    sqlite > select
    sqlite > .btree

## Features

- [x] REPL with `insert`, `select` and meta-commands (`.btree`, `.constants`, `.exit`)
- [x] Persistence to a single file (pager, 4 KB pages)
- [x] B-tree leaf node and cursor
- [x] Binary search, sorted keys, duplicate key error

## Roadmap

- [ ] Splitting leaf nodes, internal nodes
- [ ] Crash recovery: rollback journal, then WAL
- [ ] Replication
- [ ] PRAGMAs: `page_size`, `page_count`, `integrity_check`
- [ ] WASM build: run the database in the browser (Emscripten, or wasi-sdk + wasmtime)
- [ ] MVCC: readers never block writers
- [ ] Cloud: store pages in object storage (MinIO locally, then Cloudflare R2)
- [ ] Durable Objects: one database per object, on the edge (`wrangler dev` locally)

All of these tools are free and run locally.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the source layout.
