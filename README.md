# graphman

**Turn any JSON into a dependency graph you can actually read.** One HTML file — no install, no server, no dependencies. Just open it.

![graphman](docs/overview.png)

graphman lays your nodes out left-to-right in dependency order, colors them by status, and flags what's blocked or ready. Drag in some JSON, click around, switch between light and dark, and export the result as **PNG or SVG** for your reports.

## Open it

Download `graph.html` and **double-click it.** That's the whole install — it runs in your browser, offline, straight from a `file://` path.

It starts on a built-in sample so you can poke at it first. To load your own,
**drag a `.json` onto the page** — or use the **Import** menu (Load file, Paste
JSON, or the data schema). Whatever you load is remembered — **refresh and it's
still there** (Import → Load sample resets back to the demo).

## Click anything

![Inspect a node, in light mode](docs/detail.png)

Click a node to trace its chain — prerequisites light up one way, everything it
unblocks the other. **Drag a node** to rearrange the layout (its edges follow);
drag the background to pan, scroll to zoom, press `r` to refit. (Shown above in
light mode — there's a one-click **light / dark** toggle in the corner.)

## Put it in a report

Open **Save** and pick **PNG** (crisp raster) or **SVG** (scales forever). The
export is the whole graph on a **transparent background**, in your current theme
— it drops straight onto any report page. No screenshot tools, no cropping.

## Your data

A list of nodes and directed edges. Only `id` is required; everything else is
optional. `from` is a prerequisite of `to`.

```json
{
  "nodes": [
    { "id": "a", "label": "Design the API", "status": "done" },
    { "id": "b", "label": "Build it",        "status": "doing" }
  ],
  "edges": [ { "from": "a", "to": "b" } ]
}
```

Add a `status` and graphman colors the nodes and works out what's blocked vs.
ready for you.

<details>
<summary><b>All the optional fields</b></summary>

| Field | On | What it does |
|---|---|---|
| `id` | node *(required)* | unique key — string or number |
| `label` | node | the title (falls back to `id`) |
| `sublabel` | node | small mono line above the title |
| `status` | node | colors the status dot, edges, and dimming |
| `doneStatus` | top level | which status counts as "complete" (default `done`) |
| `group` | node | index into a color palette → node border |
| `groupLabels` | top level | names for those `group` colors (legend) |
| `color` | node | an explicit border color, overrides `group` |
| `url` | node | adds an "Open ↗" button in the detail panel |
| `meta` | node | free-form key/values shown in the detail panel |
| `title` | top level | the heading shown top-left |

Blocked/ready badges appear only when your data has statuses. Cyclic data still
renders — cycles are parked to the side instead of breaking the layout.
</details>

Already on **agentman**? Its graph endpoint loads as-is:

```sh
curl -s http://127.0.0.1:8787/api/projects/<slug>/graph > g.json   # then: Load file
```

## Good to know

- **No backend, ever** — nothing is fetched or sent. The file *is* the tool, so you can read every line of it.
- **Tested** — `node test_core.mjs` runs the layout/parse tests with zero dependencies.

---

MIT © RamiAltai
