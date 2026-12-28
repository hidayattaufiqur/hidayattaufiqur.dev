# hidayattaufiqur.dev

Static Astro site. The photos come from a private Google Drive folder through `photo-sync/`.

```mermaid
flowchart LR
  D["Drive folder"] --> S["sync<br/>web copies, camera details, AI text"]
  S --> B["build and verify<br/>in this folder"]
  B -->|only if everything is fine| L["live folder"]
  L --> M["Discord message"]
  S -.->|a problem| M
  B -.->|a problem, live site unchanged| M
```

- `npm run photos`: one full run. Copy `photo-sync/config.example.json` to `photo-sync/config.json` first.
- `npm run photos -- --rebuild`: also publishes changes to pages, when no photo changed.
- `npm run photos -- --config config.trial.json`: the same with other folders, for a trial.
- `npm test`: tests of the photo pipeline. `npm run check`: tests of the built site, needs Edge.

`notes.json` holds texts written by hand, keyed by Drive file id. They win over the AI texts.
A photo with readable coordinates stays offline until it has a note there.
