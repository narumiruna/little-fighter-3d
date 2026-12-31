# Little Fighter 3D

[Play on GitHub Pages](https://narumiruna.github.io/little-fighter-3d/)

A single-player Three.js fighting game inspired by Little Fighter 2. Play as John, a short-wand mage, on A5 大磡村. The spell wind-up and pink projectile take cues from [John's move animations](https://lf2-nostalgia.info/analysis/characters/john/). The game does not load the reference sprites.

The game uses a side view. Move left or right to scroll, move along the court's depth to change lanes, and jump independently. On narrow screens, the camera looks ahead so you can see the barrier when you cast it. John is a 3D model with an 18-joint skeleton. The court has 3D hoops, fences and benches, with real-time puddle reflections and a layered skyline.

## Play a round

Choose a mode on the opening screen:

1. **決鬥 (Duel)** — Fight 岳衡, an AI swordsman. Both fighters start with 500 HP and 200 MP. Reduce the other fighter's HP to zero to win. A simultaneous knockout is a draw. Select **再戰** to fight again or **返回** to return to the menu.
2. **練習靶 (Target)** — Practice against a striking post. Hit it, step out of its lane and try again. It recovers after a knockout.
3. **自由練習 (Free practice)** — Explore the court and try spells without an opponent.

The swordsman crouches before charging in a straight line. Step out of his lane with W or S, then return and strike during his recovery. Alternatively, cast a barrier before he reaches you. It appears 1.9 m ahead of you after 0.15 seconds and stops one charge or hostile projectile. It cannot stop a sword slash or a charge that has already passed the barrier's position.

Your bolt travels from the wand to the selected point or straight ahead. The swordsman can parry one frontal bolt during a short guard window. Casting costs MP immediately, even if a hit interrupts the wind-up. Repeated hits can knock either fighter down. Fighters are protected while down and briefly after getting up.

## Run locally

Use a browser with WebGL 2. From the repository root, run:

```sh
npm ci
npm run dev
```

Open the local URL that Vite prints (normally `http://127.0.0.1:5173/`). To preview a production build, run `npm run build`, then `npm start`.

## Controls

The game uses one keyboard layout. The movement keys appear in an inverted T on the HUD.

| Action                   | Control                             |
| ------------------------ | ----------------------------------- |
| Move left / right        | A / D                               |
| Move away / toward you   | W / S                               |
| Sprint                   | Hold Shift while moving             |
| Jump                     | Space                               |
| Close strike · 近身擊    | J                                   |
| Cast a barrier · 氣功壁  | K or right-click                    |
| Fire a bolt · 氣功波     | L to fire forward or click a target |
| Zoom out / in            | V                                   |
| Pause / resume           | F1 or Esc                           |
| Reset                    | Pause and select **重新開始**       |
| Return to mode selection | Pause and select **返回**           |

On touch screens, drag the stick to move, push it to the edge to sprint, and tap a target or an action button. Losing focus pauses the game. Resume with **繼續**, F1 or Esc.

Edit [`packages/game/src/config.ts`](packages/game/src/config.ts) to tune movement, damage, attack reach, reactions, MP costs, regeneration and timing. Distances are in metres and times are in seconds. The simulation runs at 60 steps per second. The AI decision interval counts simulation steps, not rendered frames.

For a reproducible combat check, run `npm test --workspace packages/game`. [Combat scenarios](packages/game/tests/combat.test.ts) cover movement and spell timing across display rates, hit detection, counters, knockouts and AI input replay without WebGL.

## Original style previews

[`docs/previews/v1/index.html`](docs/previews/v1/index.html) is a standalone snapshot. It preserves the original silver-haired mage, reference images, effects, camera modes, scores and controls. It is separate from the game. The initial settings are 0 EV exposure, 100% weather density and 100% spell brightness.

| ID  | Style    | Location       |
| --- | -------- | -------------- |
| A1  | 金秋武俠 | 萬里長城       |
| A2  | 山雨寫實 | 獅子山森林     |
| A3  | 月夜飛雪 | 利安道         |
| A4  | 烽火暗黑 | Queen’s Island |
| A5  | 港式街鬥 | 大磡村         |

To compare the five previews, run this command and open `http://127.0.0.1:4318/`:

```sh
uv run --no-project python -m http.server 4318 --bind 127.0.0.1 --directory docs/previews/v1
```

## GitHub Pages

Set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. Each push to `main` runs [Deploy to GitHub Pages](.github/workflows/deploy.yml). To redeploy, run the workflow manually on `main`.

The workflow checks and tests the game, then runs `npm run build --workspace packages/game -- --base ./`. Relative URLs keep the models and textures under `/little-fighter-3d/`. Only `packages/game/dist/` is published.

### Pull request previews

[CI](.github/workflows/ci.yml) builds the exact head commit of a non-draft pull request to `main` from this repository. Forks and runs started by Dependabot are excluded. After CI passes, the Pages workflow on `main` checks the PR and its latest run, then adds the static build without running PR code. The root URL always serves the game from `main`.

Open the **Deploy to GitHub Pages** run summary for the public preview link: `https://narumiruna.github.io/little-fighter-3d/dev-<first 12 characters of the PR head SHA>/`. The preview shares the production site's origin.

Each deployment replaces the previous site and keeps at most one preview. Pushes to `main` and manual runs with `preview_run` left blank select the most recently opened eligible PR with a passing CI run and an unexpired artifact. A PR that closes or becomes a draft is removed on the next deployment.

## Automation

```sh
npm run ci
```

GitHub Actions runs this command after `npm ci`. It checks the repository with Biome, then tests and builds all workspaces.

To enable Git hooks, install [prek](https://prek.j178.dev/installation/) and run `prek install`. For an existing Husky checkout, run `git config --local --unset core.hooksPath` first.

[`prek.toml`](prek.toml) uses the official [Biome hooks](https://github.com/biomejs/pre-commit) to format, organize imports, lint, and apply safe fixes to staged files before each commit. It also uses the official [zizmor hook](https://github.com/zizmorcore/zizmor-pre-commit) with `--pedantic` to audit supported staged YAML files. If a hook changes files, review and stage the changes before retrying the commit.

Run all hooks manually:

```sh
prek run --all-files
```

Keep the Biome hook revision aligned with `@biomejs/biome` in `package.json` and the schema version in `biome.json`. When updating Biome, migrate its configuration with `npm exec -- biome migrate --write`.

GitHub Actions use commit-pinned actions and job-scoped permissions. CI cancels superseded runs. Dependabot waits at least seven days before proposing new dependency versions; security updates are not delayed.

Audit the GitHub Actions and Dependabot configuration:

```sh
prek run zizmor --all-files
```

## Release workflow

The `little-fighter-3d` workspace is private. The release workflow does not publish it to npm.

Create and commit a changeset with each releasable change:

```sh
npm run changeset
```

When changesets reach `main`, [`.github/workflows/release.yml`](.github/workflows/release.yml) opens or updates a version pull request. Merging that pull request publishes the updated public packages and creates Git tags and GitHub releases.

Release runs are serialized per branch and do not cancel an active release.

Publishing uses npm trusted publishing. Configure each public package's trusted publisher with this GitHub repository and the `release.yml` workflow. Also allow GitHub Actions to create pull requests in the repository's Actions settings.

### GitHub changelog

[Changesets](https://github.com/changesets/changesets/tree/main/packages/changelog-github) links changelog entries to commits, pull requests, and authors during versioning.
GitHub Actions supplies `GITHUB_REPOSITORY` automatically.
Configure the repository's `PAT_TOKEN` secret for the release workflow, which passes it to Changesets as `GITHUB_TOKEN`.

To run `npm run changeset -- version` locally, set `GITHUB_REPOSITORY` to `owner/repo` and provide `GITHUB_TOKEN` with access to that repository.
