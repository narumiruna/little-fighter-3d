# Little Fighter 3D

[Play on GitHub Pages](https://narumiruna.github.io/little-fighter-3d/)

A single-player Three.js fighting game inspired by Little Fighter 2. Choose from nine fighters on A5 大磡村. The spell wind-up and pink projectile take cues from [John's move animations](https://lf2-nostalgia.info/analysis/characters/john/). The game does not load the reference sprites.

The game uses a side view. Move left or right to scroll, move along the court's depth to change lanes, and jump independently. On narrow screens, the camera looks ahead so you can see the barrier when you cast it. All fighters use animated 3D models. The court has 3D hoops, fences and benches, with real-time puddle reflections and a layered skyline.

## Play a round

The default matchup is John versus Deep. Select the **P1** or **CPU** portrait to choose a fighter. Pick the other side's fighter to swap sides. With a keyboard, use Tab to focus a portrait, Enter to open the roster, the arrow keys to browse and Enter to select. Models load on selection. Rematches and the home screen keep your choices until you reload the page.

1. **決鬥 (Duel)** — Fight the selected AI opponent. Both fighters start with 500 HP and 200 MP. Reduce the other fighter's HP to zero to win. A simultaneous knockout is a draw. Select **再戰** to fight again or **返回** to return to the menu.
2. **練習靶 (Target)** — Practice against a striking post. Hit it, step out of its lane and try again. It recovers after a knockout.
3. **自由練習 (Free practice)** — Explore the court and try moves without an opponent.

## Fighters

Each fighter has three moves in this version. The table uses their in-game names.

| Fighter | J      | K      | L      | Tactics                                                                                          |
| ------- | ------ | ------ | ------ | ------------------------------------------------------------------------------------------------ |
| John    | 近身擊 | 氣功壁 | 氣功波 | Block one projectile or charge with a barrier 1.9 m ahead of you. It cannot stop a close strike. |
| Deep    | 劍斬   | 昇龍斬 | 劍氣斬 | Launch a nearby opponent or use a short-range sword wave.                                        |
| Rudolf  | 雙刀斬 | 隱身術 | 手裏劍 | Move while concealed to evade attacks. Throw three stars across lanes.                           |
| Henry   | 弓擊   | 五連矢 | 穿風箭 | Fire a quick arrow or cover several lanes with a five-arrow fan.                                 |
| Louis   | 重拳   | 鐵壁   | 雷霆撞 | Block frontal hits, then charge to knock the opponent down.                                      |
| Woody   | 直拳   | 瞬移   | 虎翔霸 | Teleport to the far side of a nearby opponent or move forward if no one is in reach.             |
| Dennis  | 踢擊   | 旋風腿 | 追蹤波 | Kick on both sides or launch a shot that follows lane changes.                                   |
| Firen   | 直拳   | 大爆炸 | 火炎彈 | Knock down nearby opponents on either side or throw a fireball.                                  |
| Freeze  | 冰劍斬 | 冰柱   | 冷凍波 | Send spikes along the ground or stun the opponent with a freezing shot.                          |

A fan of projectiles can damage its target only once per cast. Against a charge, step out of the lane with W or S, then return and strike during recovery. Moves consume MP immediately, even if a hit interrupts the wind-up. Repeated hits can knock either fighter down. Fighters are protected while down and briefly after getting up.

## Run locally

Use a browser with WebGL 2. From the repository root, run:

```sh
npm ci
npm run dev
```

Open the local URL that Vite prints (normally `http://127.0.0.1:5173/`). To preview a production build, run `npm run build`, then `npm start`.

## Controls

The game uses one keyboard layout. The movement keys appear in an inverted T on the HUD.

| Action                   | Control                       |
| ------------------------ | ----------------------------- |
| Move left / right        | A / D                         |
| Move away / toward you   | W / S                         |
| Sprint                   | Hold Shift while moving       |
| Jump                     | Space                         |
| Close attack             | J                             |
| Special move             | K or right-click              |
| Projectile or charge     | L or click the court          |
| Zoom out / in            | V                             |
| Pause / resume           | F1 or Esc                     |
| Reset                    | Pause and select **重新開始** |
| Return to mode selection | Pause and select **返回**     |

L fires or charges straight ahead. Click or tap the court to aim a shot in your lane or choose a charge direction. On touch screens, drag the stick to move, push it to the edge to sprint, and tap an action button to use a move. Losing focus pauses the game. Resume with **繼續**, F1 or Esc.

Edit [`packages/game/src/config.ts`](packages/game/src/config.ts) to tune movement, damage, attack reach, reactions, MP costs, regeneration and timing. Distances are in metres and times are in seconds. The simulation runs at 60 steps per second. The AI decision interval counts simulation steps, not rendered frames.

For a reproducible combat check, run `npm test --workspace packages/game`. [Roster tests](packages/game/tests/roster.test.ts) check every fighter's moves and AI. [Combat scenarios](packages/game/tests/combat.test.ts) cover movement and spell timing across display rates, hit detection, counters, knockouts and AI input replay without WebGL.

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

[CI](.github/workflows/ci.yml) builds the exact head commit of a non-draft pull request to `main` from this repository. This includes Dependabot PRs but excludes forks. After CI passes, the Pages workflow on `main` checks the PR and its latest run, then adds the static build without running PR code. The root URL always serves the game from `main`.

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
