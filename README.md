# 盆栽ブランチ / bonsai branch

盆栽を育てる気分で、git に慣れる 20 問のパズル。

**▶ 遊ぶ: https://bonsai-branch.pages.dev/**

*A puzzle game for getting comfortable with git by pruning bonsai trees. UI is Japanese-only.*

PR を取り込む、こじれたブランチを整える、間違いを巻き戻す——現場でよくある git のシーンを、コマンドを打たずに手で覚えます。コミットは盆栽の節、ブランチは枝。お題どおりの樹形に整えられたらクリアです。

## あそびかた

1. お題を読んで、合いそうな操作を選ぶ（merge / rebase / cherry-pick / squash / revert / reset）
2. 動かす枝の先をつかんで、相手の枝の先に重ねる。つかまずに、押して選ぶ → 相手を押す でも同じ（クリックでもキーボードでも）
3. お題どおりの形に整えばクリア。見本は「見本を見る」でいつでも見られる

重ねている間は、操作したあとの形と、実際に打つ git コマンドが先に見えます。成り立たない操作は、放す前に理由が出ます。迷ったらヒントを——考え方 → 操作の順に書いてあります。7 問目からは、お題に操作の名前が出てきません。

解いた問題は、ホームの棚に小さな盆栽として並びます。鉢を押せば、いつでも解き直せます。

キーボードでも一通り遊べます: 1〜6 = 操作を選ぶ / Z = 一手戻す / R = 最初から / Shift + ← → = 問の移動 / Esc = 選ぶのをやめる。

## 扱う操作

| 章 | 操作 |
|---|---|
| 取り込む | `merge` / `rebase` / `cherry-pick` / `squash` |
| 巻き戻す | `revert` / `reset` |

基本 6 問 → 応用 6 問 → 複合 8 問の順で、hotfix の二重取り込みや連鎖 rebase、merge と rebase の使い分けまで進みます。

## 開発

```sh
npm ci
npm run dev        # http://localhost:5173
npm test           # vitest (DAG ロジックとステージの可解性検証)
npm run typecheck
npm run build
```

React 19 + TypeScript + Vite。盤面は SVG で、ドラッグと動きはブラウザの標準機能だけで作っています。git の DAG 操作は `src/lib/dag.ts` に依存なしで実装してあり、全ステージが BFS ソルバで解けることをテストが保証しています。

## デプロイ

`main` に push すると GitHub Actions が typecheck / test / build を通し、Cloudflare Pages に反映します。手作業のデプロイはありません。

## ライセンス

ライセンスは未設定です（All rights reserved）。利用したい場合は issue でどうぞ。
