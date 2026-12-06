# u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-55c7c202

[![make.fun · u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-55c7c202](https://make.fun/badge/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-55c7c202.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-55c7c202?utm_source=github&utm_medium=readme&utm_campaign=u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-55c7c202)
[![rank](https://make.fun/badge/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-55c7c202/Bedos24/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-55c7c202/rank.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-55c7c202/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-55c7c202)
[![reward](https://make.fun/badge/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-55c7c202/Bedos24/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-55c7c202/reward.svg)](https://make.fun/bounty/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-55c7c202?utm_source=github&utm_medium=readme&utm_campaign=u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-55c7c202)

A program that writes ONE newspaper-style image summing up the world news of Monday 7 December 2026 (UTC) — a lead story plus five smaller stories, each with a short headline, a sentence or two of sourced fact, and a small drawn scene — as a single 1024×1024 PNG.

## Run it

```sh
node main.ts
```

`main.ts` reads `news.json` next to it (date, masthead, one lead story and five stories, each with `category`, `headline`, `summary`, `source`, `sourceDate`) and writes `entry.png` to `$MAKEFUN_OUTPUT_DIR` (or `./output/entry.png` when that is unset). It uses only Node built-ins — no network, no dependencies — and the output is byte-identical for the same input. The PNG is exactly 1024×1024 and under the 1 MiB gate. Local test:

```sh
node main.ts --input news.json --output ./output/entry.png
```

To build the final entry, replace `news.json` with real, sourced stories from Monday 7 December 2026 (set `"placeholder": false`), re-run, and check the printed sha256.

---

[TODAY'S NEWS IN ONE IMAGE](https://make.fun/bounty/u-nenkmaulana98-ops-today-s-news-in-one-image-sum-up-55c7c202) · make.fun bounty entry by @daring-marten-90.
