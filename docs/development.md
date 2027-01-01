---
title: "Development"
---

# Development

## Commands

| Command                              | Result                                                           |
| ------------------------------------ | ---------------------------------------------------------------- |
| `npm run check`                      | Types, lint, unit tests and build                                |
| `npm run test:browser`               | Browser tests with a small local city. Run `npm run build` first |
| `SOFTWARE_GL=1 npm run test:browser` | The same tests without a graphics card, as in CI                 |
| `npm run format`                     | Formats the code                                                 |
| `npm run retime` | Corrects the timing of a generated clip. See [the example](features/reference-frames.md#step-4-correct-the-timing) |
| `npm run docs:catalog`               | Writes the [object catalog](reference/catalog.md) from the code  |
| `npm run docs:images`                | Takes the pictures of this documentation again                   |

To also test the import on a real old project, set `GEOPREVIS_LEGACY_DIR` to its folder.

The browser tests use the Chrome of your computer. No test sends a request to Google or to a search service.

## Folders

| Folder                                        | Content                                             |
| --------------------------------------------- | --------------------------------------------------- |
| `src/core`                                    | File format, catalog, shapes, geography and physics |
| `src/scene`                                   | Everything that uses Cesium                         |
| `src/ui`                                      | The panel and the overlay                           |
| `server`                                      | Command line, server and storage                    |
| `tests/unit`, `tests/server`, `tests/browser` | The tests                                           |
| `.agents/skills`                              | The skill for agents. `.claude/skills` has a link to it |
| `scripts`                                     | The timing tool, and the tools for the documentation      |

`CLAUDE.md` contains the rules of the code, and `AGENTS.md` is a link to it. Read it before a change. Node runs the TypeScript files directly, so use only syntax that Node can erase: no `enum` and no parameter properties.

## Documentation

- Each page starts with a `title`.
- When you add, move or rename a page, update `README.md`, `docs/README.md` and `docs/llms.txt`. A test finds a missing page and a broken link.
- When you change a command, a field, a button or a limit, change its page in the same commit.
- The pictures show a fictional city from `server/demoCity.ts`. Only `docs/assets/open-city.jpg` shows a real place: it comes from the open city and has its credits. `npm run docs:images` does not make it. Do not use pictures of the Google city or of a real film project.
- Nano Banana 3, Veo 3.1 and Gemini Omni 1.2 Flash made the files `docs/assets/result*`, and `npm run retime` corrected the Omni clip. `npm run docs:images` does not make them. If you change `HELICOPTER_SHOT` in `server/sampleProject.ts`, make them again with the prompts of [the example](features/reference-frames.md).
- Look at each picture after `npm run docs:images`, before you commit it.

## Continuous Integration

GitHub Actions runs 3 jobs for each push to `main` and for each pull request: `check`, `browser`, and `secrets`, which looks for credentials in the complete history.
