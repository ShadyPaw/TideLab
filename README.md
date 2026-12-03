# Tide Lab

Tide Lab is an offline water-sorting puzzle with 18 levels. Open `index.html` in a browser to play. Select **Rules** in the game for instructions.

## Build

Edit the template, game logic, or background under `src/`. Run `node scripts/build.cjs` to rebuild the standalone `index.html`. The build uses Node.js and has no third-party dependencies.

## Test

Run `npm test` to verify the puzzle rules and all 18 solutions. The optional browser checks cover touch input, animations, English rules, layout, and saved progress.

```sh
npm install
npx playwright-core install chromium
npm run test:browser
```
