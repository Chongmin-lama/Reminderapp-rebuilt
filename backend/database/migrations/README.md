# Database migrations

Migration files are numbered in the order they must be applied:

```text
001-initial-schema.js
002-example-future-change.js
003-another-future-change.js
```

`001-initial-schema.js` creates the initial 15 collections, their indexes, and
the global settings document. It is safe to run again because it adds missing
objects without dropping existing indexes or duplicating the settings record.

After this initial schema is shared or deployed, keep it stable. Put later
database changes in a new numbered migration instead of silently changing the
original database history.

The current commands run the initial migration because it is the only migration
that exists. When `002` is added, introduce a small migration runner that
records applied migration names before using these commands in deployment.

Run the current migration from the `backend` folder:

```powershell
npm.cmd run db:check
npm.cmd run db:migrate
```
