# Contributing

Corrections, better data, clearer words and code improvements are all welcome. For anything larger, please open an issue
first so we can agree on the idea.

## Before you send a pull request

```sh
npm install
npm run check
npm run smoke        # if you changed the page
```

If you changed `pipeline/`: `pip install ruff`, then `ruff check` and `ruff format` in that folder.

## House rules

- **Plain words.** Write for someone who is curious, not an expert. No em or en dashes.
- **Show the doubt.** Every new number needs its meaning, its method, its source and how sure we are. Link the original
  study in the "sources" window of `index.html`.
- **Suggestions are not projects.** Replant ideas must never look like planting that is really happening.
- **Text lives in `index.html`**, calculations in `js/model/` with a unit test, colours of lights in `js/maps/`.
- **No runtime dependencies, no build step, no outside servers.** Never use `innerHTML`; the security policy blocks it.
- **Comments say why,** or explain a unit or a source. The code should say what.

By contributing, you agree that your work is shared under the [MIT licence](LICENSE).
