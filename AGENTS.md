# Notes for AI assistants

- Read `README.md` for the structure, `docs/method.md` for the science, and `CONTRIBUTING.md` for the house rules.
- Run `npm run check` after every change, and `npm run smoke` after changes to the page.
- Files in `data/` are built by `pipeline/`, and `vendor/` by `npm run vendor`. Do not edit them by hand.
- When data changes, `test/data.test.js` lists the sentences in `index.html` that must change with it.
- The CO₂ values per hectare exist twice on purpose: `js/model/carbon.js` and `pipeline/forest.py`. A test compares them.
