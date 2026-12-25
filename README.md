# そらみち

実在する日本の21空港を、管制官と英語で交信しながら離陸から着陸まで飛ぶ、ブラウザ用フライトシミュレータです。機体・航空会社・画面はすべてオリジナルです。

## GitHub Pages で公開する

1. GitHub で新しいリポジトリを作る（Public）
2. **Add file → Upload files** で、このフォルダの中身をすべてアップロードして Commit する
3. **Settings → Pages** の Source を **Deploy from a branch**、Branch を **main / (root)** にして Save
4. 1〜2分後に `https://ユーザー名.github.io/リポジトリ名/` で開ける

動作に必要なのは `index.html` だけです（ビルド済み）。`sw.js`・`manifest.webmanifest`・`icon.svg` はホーム画面への追加用、`src/` はソースコードです。
手元で試すときは `index.html` をダブルクリックで開けます。

## 必要な環境

- WebGL2 が動く Chrome / Edge / Safari / Firefox の最新版。PC推奨
- 実写の風景には通信が必要（つながらないときは架空の地形に切り替わる）
- 声での応答は、音声認識に対応したブラウザ（Chrome・Edge など）とマイクの許可が必要。https での公開が前提

## 使っている技術

| 分野 | 内容 |
|---|---|
| 3D描画 | Three.js / WebGL2、対数深度バッファ、HDR、ブルーム、自作トーンマップ |
| 空と雲 | レイリー・ミー散乱とオゾン吸収のレイマーチング、Perlin-Worley 3Dノイズによるボリューメトリック雲 |
| 地形 | 四分木LOD、空中写真と標高PNGのストリーミング、ベクトルタイル(MVT)から建物を3D化、写真の色から樹木を配置 |
| 並列処理 | Web Worker プールでタイル復号・メッシュ生成 |
| 飛行 | 120Hzの6自由度運動、失速・地面効果・乱気流、降着装置、フライバイワイヤ、オートパイロット、ILS自動着陸 |
| 管制 | ジェネレータによる会話進行、復唱の正誤判定、レーダー誘導経路の自動生成、逸脱監視、復行 |
| 音 | Web Audio によるエンジン音・無線音の合成、Web Speech API の読み上げと音声認識 |
| 入力 | キーボード、マウス、タッチ、ゲームパッド |

## 改造する

```
npm install
npm run build   # src/ → index.html
npm test        # 全自動飛行テスト
```

## 出典

- 空中写真・標高・建物：[国土地理院（地理院タイル）](https://maps.gsi.go.jp/development/ichiran.html)。画面の出典表示は消さないでください。
- 滑走路座標・周波数：[OurAirports](https://ourairports.com/data/)（パブリックドメイン）
- 海岸線：Natural Earth（パブリックドメイン）
- three.js、earcut、pbf、@mapbox/vector-tile（MIT / ISC / BSD）、フォント B612（SIL OFL 1.1）

建物の高さは種別と面積からの推定です。管制の手順と周波数は簡略化しており、実際の運航には使えません。
