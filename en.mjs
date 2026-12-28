// 英語版の文言。日本語の文字列を、ビルド時に英語へ置き換える (EN=1 node build.mjs)
export const HTML = `
<html lang="ja">|<html lang="en">
<title>そらみち \\| 管制官と飛ぶフライトシミュレータ</title>|<title>Soramichi: fly Japan with air traffic control</title>
実在の空港と実写の地形で、管制官と交信しながら離陸から着陸まで飛ぶブラウザ用フライトシミュレータ|A browser flight simulator: real Japanese airports, real aerial photography, and a tower that talks back
フライトシミュレータの3D画面|Flight simulator 3D view
WebGL2を利用できませんでした。Chrome、Edge、Safari、Firefoxの最新版で、ハードウェアアクセラレーションを有効にして開いてください。|WebGL2 is not available. Open this page in a current Chrome, Edge, Safari or Firefox with hardware acceleration turned on.
<h1>そらみち</h1><p>離陸から着陸まで、管制官と飛ぶ。</p>|<h1>Soramichi</h1><p>Fly Japan, takeoff to landing, with a tower that talks back.</p>
飛行計画|Flight plan
>内容<|>Flight<
離陸から着陸|Full flight
離陸だけ|Takeoff
着陸だけ|Landing
出発と到着を入れ替え|Swap departure and arrival
<span>出発</span>|<span>From</span>
<span>到着</span>|<span>To</span>
<dt>距離</dt>|<dt>Distance</dt>
<dt>所要</dt>|<dt>Time</dt>
<dt>巡航高度</dt>|<dt>Cruise</dt>
>機体<|>Aircraft<
双発ジェット<small>KZ-180 はやかぜ|Twin jet<small>KZ-180 Hayakaze
単発プロペラ<small>HB-4 ひばり|Propeller<small>HB-4 Hibari
>開始<|>Start<
遠くから<small>脚とフラップも操作|Far out<small>You set gear and flaps
近くから<small>着陸の準備は完了|Close in<small>Ready to land
>管制<|>ATC<
交信あり|Radio on
交信なし|Radio off
>操縦</span>|>Pilot</span>
自分で飛ぶ|You fly
副操縦士に任せる|Co-pilot flies
>天気<|>Weather<
>快晴<|>Clear<
>晴れ<|>Fair<
>曇り<|>Overcast<
>雨<|>Rain<
>時刻<|>Time<
"時刻"|"Time of day"
飛行を始める|Start flight
詳細設定|More settings
>画質<|>Graphics<
>軽量<|>Low<
>標準<|>Medium<
>高画質<|>High<
>風景<|>Scenery<
実写（要通信）|Real photos (online)
架空の地形|Fictional terrain
>音量<|>Volume<
"音量"|"Volume"
交信を音声で読み上げる|Read radio calls aloud
無線は副操縦士が応答する|Co-pilot answers the radio
操縦アシスト（姿勢保持・失速防止）|Flight assist (holds attitude, prevents stalls)
復行指示などの予期せぬ出来事|Unexpected events, such as go-around orders
飛行記録|Logbook
>操縦のしかた</button>|>How to fly</button>
復唱は「指示の数字」と「自分のコールサイン」を正確に。迷ったら Say again を選べます。|Read back the exact numbers and your own callsign. Not sure? Pick "say again".
次にやること|What to do next
視点切替 (C)|Change view (C)
視点：<span id="vname">操縦席|View: <span id="vname">Cockpit
title="副操縦士 (O)">副操縦士|title="Co-pilot (O)">Co-pilot
時間を早める (J)|Speed up time (J)
title="進入手前へ (K)" hidden>進入へスキップ|title="Skip to the approach (K)" hidden>Skip ahead
title="操作一覧 (H)">操作|title="Controls (H)">Controls
title="一時停止 (P)">停止|title="Pause (P)">Pause
title="メニューへ戻る">終了|title="Back to menu">Quit
aria-label="無線"|aria-label="Radio"
周波数を切り替える (Enter)|Switch frequency (Enter)
声で応答 (Space)。押しながら話すか、短く押してから話す|Answer by voice (Space). Hold while you talk, or tap and then talk
声で応答するときの言語を切り替える|Voice language
>声：英語<|>Voice: English<
マイクで応答|Answer by mic
管制官に要求 (V)|Make a request (V)
>要求する<|>Request<
速度 kt|SPEED kt
高度 ft|ALT ft
>方位<|>HDG<
昇降 fpm|V/S fpm
<dt>推力|<dt>THRUST
<dt>フラップ|<dt>FLAPS
<dt>脚|<dt>GEAR
オートパイロット (A)|Autopilot (A)
オートスロットル (T)|Autothrottle (T)
速度を下げる|Decrease speed
速度を上げる|Increase speed
針路を左へ|Heading left
針路を右へ|Heading right
高度を下げる|Decrease altitude
高度を上げる|Increase altitude
ILS進入モード (L)|ILS approach mode (L)
管制指示をAPに自動設定|Feed ATC instructions to the autopilot
ATC追従|Follow ATC
"t-gear">脚|"t-gear">Gear
フラップ＋|Flaps +
フラップ−|Flaps −
減速板|Spoiler
"t-brk">ブレーキ|"t-brk">Brake
"t-rev">逆噴射|"t-rev">Reverse
"推力"|"Thrust"
一時停止中|Paused
再開する|Resume
メニューへ戻る|Back to menu
地図データ：|Map data: 
国土地理院（地理院タイル）|Geospatial Information Authority of Japan (GSI Tiles)
aria-label="操縦のしかた"|aria-label="How to fly"
aria-label="閉じる">閉じる</button><h2>操縦のしかた|aria-label="Close">Close</button><h2>How to fly
画面左上に「次にやること」が順番に出ます。それに沿えば離陸から着陸まで飛べます。離陸後に <kbd>A</kbd> でオートパイロットを入れると、管制官の指示どおりに機体が動きます。|The panel at the top left always tells you what to do next. Follow it and you can fly from takeoff to landing. After takeoff, press <kbd>A</kbd> to engage the autopilot, and the aircraft will follow the controller's instructions.
<caption>操縦|<caption>Flying
機首を上げる・下げる|Nose up / down
左右に傾ける|Bank left / right
ラダー・地上での向き|Rudder, steering on the ground
推力を増やす・減らす|Thrust up / down
フラップを下げる・上げる|Flaps down / up
脚の上げ下げ|Landing gear
スピードブレーキ・スポイラー|Speedbrake, spoilers
ブレーキ（押す間）|Brakes (hold)
駐機ブレーキ|Parking brake
逆噴射（着陸後、押す間）|Reverse thrust (hold, after landing)
マウス操縦の切替|Fly with the mouse
<caption>無線・自動化|<caption>Radio and automation
<kbd>1</kbd>〜<kbd>4</kbd>|<kbd>1</kbd>to <kbd>4</kbd>
応答を選ぶ|Choose a reply
声で応答（押しながら話す。「2番」と番号でも選べる）|Reply by voice (hold and talk, or say "number two")
周波数を切り替える|Switch frequency
管制官に要求する|Make a request
>オートパイロット<|>Autopilot<
>オートスロットル<|>Autothrottle<
>ILS進入モード<|>ILS approach mode<
副操縦士と交代|Swap with the co-pilot
<caption>画面|<caption>Screen
視点を切り替える|Change view
>ドラッグ<|>Drag<
見回す（ダブルクリックで正面）|Look around (double-click to reset)
計器の表示|Show instruments
時間を2・4・8倍に|Time at 2x, 4x, 8x
進入の手前まで進める|Skip ahead to the approach
>一時停止<|>Pause<
この画面|This screen
ゲームパッドも使えます。娯楽用のシミュレータです。周波数や手順は簡略化しており、実際の航空機の運航には使えません。|Gamepads work too. This is a game: frequencies and procedures are simplified and must not be used for real flying.
飛行結果|Flight result
もう一度飛ぶ|Fly again
`;
export const JS = `
'軽量'|'Low'
'標準'|'Medium'
'高画質'|'High'
国土地理院タイルに接続できないため、架空の地形で表示しています|Could not reach the GSI map tiles, so fictional terrain is shown
飛行の準備に失敗しました。もう一度お試しください|The flight could not be prepared. Please try again
国土地理院の空中写真と標高データに接続しています|Connecting to GSI aerial photos and elevation data
\${A.ja}空港の地形を読み込んでいます|Loading terrain around \${A.ja}
滑走路周辺の写真と建物を配置しています|Placing photos and buildings around the runway
準備完了|Ready
復唱が違います|Wrong readback
管制違反：|ATC violation: 
接地 \${|Touchdown \${
'航路追従'|'Follow route'
'ATC追従'|'Follow ATC'
架空の地形で飛行します（地理院タイルに接続できません）|Flying over fictional terrain (GSI tiles unavailable)
\${a.stby.ja}に切替|Switch to \${a.stby.ja}
予備周波数|Standby
復唱を選ぶ|Choose your readback
送信する'|Transmit'
管制官に要求する|Make a request
このブラウザは音声認識に対応していません。数字キーで応答してください|This browser has no speech recognition. Reply with the number keys
いまは送信する内容がありません|Nothing to transmit right now
マイクの使用が許可されていません。ブラウザの設定でこのサイトのマイクを許可してください|Microphone access is blocked. Allow it for this site in your browser settings
マイクが見つかりません。接続と入力の設定を確かめてください|No microphone found. Check the connection and input settings
音声認識サービスに接続できません。ChromeかSafariで開いてください|Could not reach the speech recognition service. Try Chrome or Safari
この言語の音声認識に対応していません|This language is not supported by the speech recognition
声が聞こえませんでした。「話してください」と出てから話してください|No speech heard. Wait for "Speak now", then talk
'マイクで応答'|'Answer by mic'
'話してください'|'Speak now'
話してください（日本語）|Speak now (Japanese)
話してください（英語）|Speak now (English)
音声認識でエラーが起きました：|Speech recognition error: 
認識：|Heard: 
似た候補があり決められません。番号で選んでください：|Two replies are too close to call. Pick one by number: 
候補と一致しませんでした：|No matching reply: 
音声認識を始められませんでした|Speech recognition could not start
'準備中'|'Starting'
マイクを準備しています|Starting the microphone
'声：日本語'|'Voice: Japanese'
'声：英語'|'Voice: English'
固定脚の機体です|This aircraft has fixed gear
脚下げは\${a.spec.gearMax}kt以下で操作してください|Slow below \${a.spec.gearMax} kt to lower the gear
フラップ\${a.spec.flaps[n]}は\${a.spec.fMax[n]}kt以下で操作してください|Slow below \${a.spec.fMax[n]} kt for flaps \${a.spec.flaps[n]}
オートパイロットは離陸後に使用できます|The autopilot is available after takeoff
先にオートパイロット（A）を入れてください|Engage the autopilot (A) first
最終進入の手前へ移動しました|Moved ahead to just before final approach
スキップは巡航中、無線の応答が済んでいるときに使えます|You can skip while cruising, once all radio calls are answered
'操縦席'|'Cockpit'
'後方'|'Chase'
'周回'|'Orbit'
'翼'|'Wing'
'管制塔'|'Tower'
'フライバイ'|'Fly-by'
副操縦士が操縦しています|The co-pilot is flying
あなたが操縦しています|You are flying
マウス操縦：オン|Mouse flying: on
マウス操縦：オフ|Mouse flying: off
副操縦士が操縦中|Co-pilot flying
無線の応答はあなたの担当です|You answer the radio
操縦を代わるときは\${k('O')}|\${k('O')} Take over the controls
無線も副操縦士が応答します|The co-pilot also answers the radio
\`風 \${|\`Wind \${
}°から \${|}° at \${
\${k('Enter')} 無線を\${t.stby.f}に切り替える|\${k('Enter')} Switch the radio to \${t.stby.f}
\${k('1')}〜\${k('4')} 無線に応答する|\${k('1')}to \${k('4')} Answer the radio
飛行承認を受ける|Get your clearance
承認内容（高度・スコーク）を正確に復唱する|Read back the altitude and squawk exactly
'地上走行'|'Taxi'
滑走路手前で待機|Hold short of the runway
許可が出るまで滑走路に入らない|Stay off the runway until cleared
滑走路に入って待機|Line up and wait
\${k('.')} 駐機ブレーキを外す|\${k('.')} Release the parking brake
\${k('W')} を少しだけ。\${k('Q')}\${k('E')}で向きを変え、中心線に乗せる|A little \${k('W')}, steer with \${k('Q')}\${k('E')} onto the centerline
\${k('B')} で停止し、離陸許可を待つ|\${k('B')} Stop and wait for takeoff clearance
\${k('F')} フラップ\${s.flaps[s.toFlap]}|\${k('F')} Flaps \${s.flaps[s.toFlap]}
\${k('W')} を押し続けて推力を最大に|\${k('W')} Hold for full thrust
\${s.vr}ktで\${k('↓')}を引き、機首を\${s.heavy ? 10 : 8}度へ|At \${s.vr} kt hold \${k('↓')} and raise the nose to \${s.heavy ? 10 : 8}°
'上昇'|'Climb'
機首を\${s.heavy ? '10〜15' : '7〜10'}度に保つ|Hold the nose at \${s.heavy ? '10-15' : '7-10'}°
\${k('G')} 脚を上げる|\${k('G')} Gear up
高度\${s.heavy ? '1,500' : '1,000'}ftで終了です|Finish at \${s.heavy ? '1,500' : '1,000'} ft
\${k('A')} オートパイロットを入れる（\${S.silent ? '目的地へ自動で誘導' : '管制指示に自動で追従'}）|\${k('A')} Engage the autopilot (\${S.silent ? 'it flies the route' : 'it follows ATC'})
\${k('R')} フラップを上げる|\${k('R')} Flaps up
'復行'|'Go around'
'降下・進入誘導'|'Descent and vectors'
'出発・巡航'|'Departure and cruise'
\${k('W')} 推力を上げて上昇|\${k('W')} Add thrust and climb
オートパイロットが目的地へ向かっています|The autopilot is flying to your destination
オートパイロットが管制指示に追従しています|The autopilot is following ATC
針路・高度・速度を自分で合わせる|Set heading, altitude and speed yourself
針路 \${String(g.hdg).padStart(3, '0')}°を維持|Hold heading \${String(g.hdg).padStart(3, '0')}°
高度 \${g.alt.toLocaleString()}ftを維持|Hold \${g.alt.toLocaleString()} ft
\${k('K')} 進入の手前まで進める|\${k('K')} Skip ahead to the approach
\${g.spd}ktまで減速|Slow to \${g.spd} kt
（\${k('X')} スピードブレーキ）| (\${k('X')} speedbrake)
ILS進入コースに乗る|Join the ILS
\${k('L')} APPモードを入れる|\${k('L')} Engage APP mode
\${k('F')} フラップを5〜15に|\${k('F')} Flaps 5 to 15
'最終進入'|'Final approach'
\${k('G')} 脚を下げる|\${k('G')} Gear down
速度を\${s.vApp}ktに|Speed \${s.vApp} kt
\${k('X')} スポイラーをアームする|\${k('X')} Arm the spoilers
接地まで自動で降ります。手動着陸はAでAPを切る|The autopilot lands for you. Press A to land it yourself
PAPI（赤2白2）と菱形の指示を中央に保つ|Keep two red, two white PAPI lights and the diamonds centered
停止するまで減速|Slow to a stop
滑走路を離れる|Leave the runway
\${k('B')} ブレーキ|\${k('B')} Brakes
\${k('Z')} 逆噴射を押し続ける|\${k('Z')} Hold for reverse thrust
駐機ブレーキを解除|Parking brake released
オートパイロット解除|Autopilot off
'固定'|'FIXED'
降下率が大きすぎます|SINK RATE
地表接近　引き起こせ|TERRAIN, PULL UP
脚が下りていません|TOO LOW, GEAR
失速　機首を下げて増速|STALL, NOSE DOWN
飛行終了|Flight over
滑走中の中心線からのずれ|Centerline deviation on the roll
\`最大 \${|\`max \${
浮揚した速度|Liftoff speed
（目安 \${| (target \${
}〜\${sp.vr|}-\${sp.vr
14)}kt）|14)} kt)
引き起こしの角度|Rotation pitch
.toFixed(0)}度|.toFixed(0)}°
上昇中の傾き|Bank in the climb
脚上げ|Gear up
下げたまま|Left down
'完了'|'Done'
接地時の降下率'|Touchdown rate'
接地点（滑走路端から）|Touchdown point (from threshold)
中心線からのずれ|Off centerline
復唱の正確さ|Readback accuracy
管制指示の遵守|ATC compliance
違反なし|No violations
\${S.dep.ap.ja}空港を離陸しました|You took off from \${S.dep.ap.ja}
\${S.dst.ap.ja}空港に着陸しました|You landed at \${S.dst.ap.ja}
\${sc}点 / 100点|\${sc} / 100
（副操縦士の操縦）| (flown by the co-pilot)
\${TO ? '離陸' : '着陸'}練習 \${S.dst.ap.ja}|\${TO ? 'Takeoff' : 'Landing'} practice, \${S.dst.ap.ja}
飛行時間|Flight time
/ 60)}分\${|/ 60)} min \${
% 60)}秒|% 60)} s
最高高度|Highest altitude
もう一度離陸する|Take off again
もう一度着陸する|Land again
もう一度飛ぶ|Fly again
'出発'|'From'
'到着'|'To'
'空港'|'Airport'
離陸して場周を回り、同じ滑走路へ|Take off, fly a circuit, land on the same runway
場周飛行|Circuit
約\${min}分|\${min} min
course: 'full'|course: 'takeoff'
'離陸練習'|'Takeoff practice'
'着陸練習'|'Landing practice'
約1分半|about 90 s
約3分|about 3 min
滑走路の端から始まり、\${j ? '1,500' : '1,000'}ftまで上昇したら採点します。|You start on the runway and are scored once you climb through \${j ? '1,500' : '1,000'} ft.
最終進入コースの上から始まります。最初は自動操縦が入っているので、Aキーで切って自分で着陸してください。|You start on final approach with the autopilot on. Press A to switch it off and land the aircraft yourself.
交信なしで、滑走路の上からすぐに離陸できます。Aキーのオートパイロットが目的地まで誘導します。|No radio: you start on the runway, ready to go. Press A after takeoff and the autopilot flies the route.
離陸後はオートパイロットも使えます。復唱も操縦もあなたの担当です。|You fly and you talk. The autopilot is available after takeoff.
副操縦士が操縦\${off ? '' : 'と無線の応答を'}します。いつでもOキーで交代できます。|The co-pilot flies\${off ? '' : ' and answers the radio'}. Press O to take over at any time.
まだ記録がありません|No flights yet
\${l.sc}点|\${l.sc} pts
出発地から遠すぎます（330kmまで）|Too far from your departure (330 km maximum)
地図で空港を選択|Pick an airport on the map
地図で出発地を選択|Pick your departure on the map
地図で到着地を選択|Pick your arrival on the map
手動設定に切り替えました（ATC追従オフ）|Manual settings (no longer following ATC)
'離陸'|'Takeoff'
\${k('F')} フラップを\${s.flaps[s.toFlap]}に|\${k('F')} Flaps \${s.flaps[s.toFlap]}
\${k('F')} フラップを\${s.flaps[s.ldFlap]}に|\${k('F')} Flaps \${s.flaps[s.ldFlap]}
接地時の降下率が大きすぎました（|The touchdown was too hard (
傾いたまま接地し、翼が地面に触れました|A wing touched the ground at touchdown
水面に突っ込みました|You flew into the water
水面に墜落しました|You crashed into the water
脚を下ろさずに接地しました|You landed with the gear up
地表に衝突しました|You hit the ground
速度超過により機体が破損しました|The aircraft broke up from overspeed
はやかぜ|Hayakaze
双発ジェット旅客機|Twin-engine jet airliner
ひばり|Hibari
単発プロペラ機|Single-engine propeller
'快晴'|'Clear'
'晴れ'|'Fair'
'曇り'|'Overcast'
'雨'|'Rain'
デリバリー| Delivery
グランド| Ground
タワー| Tower
ディパーチャー| Departure
アプローチ| Approach
コントロール| Control
Fukuoka: '福岡', Sapporo: '札幌', Tokyo: '東京'|Fukuoka: 'Fukuoka', Sapporo: 'Sapporo', Tokyo: 'Tokyo'
許可なく滑走路に進入|entered the runway without clearance
許可なく離陸滑走を開始|started the takeoff roll without clearance
着陸許可なしで着陸|landed without clearance
指示高度からの逸脱|left the assigned altitude
指示針路からの逸脱|left the assigned heading
進入経路より低すぎる|too low on the approach
({ id, ja, en, city,|({ id, ja: en, en, city,
石狩平野と樽前山|The Ishikari plain and Mount Tarumae
津軽海峡と函館山|Tsugaru Strait and Mount Hakodate
太平洋上からの進入|An approach from over the Pacific
4,000m滑走路|A 4,000 m runway
東京湾と都心の眺め|Tokyo Bay and the city skyline
台地の上、富士山を望む|On a plateau in sight of Mount Fuji
伊勢湾の海上空港|An island airport in Ise Bay
大阪湾の人工島|A man-made island in Osaka Bay
六甲山と明石海峡|Mount Rokko and the Akashi Strait
大阪市街の真上を降下|Descend right over the city of Osaka
讃岐の丘陵地|The hills of Sanuki
土佐湾からの進入|An approach from Tosa Bay
瀬戸内の島々|Islands of the Seto Inland Sea
標高330mの山上空港|A hilltop airport at 330 m
周防灘の海上空港|An island airport in the Suo Sea
博多湾と市街地|Hakata Bay and the city
別府湾と国東半島|Beppu Bay and the Kunisaki Peninsula
阿蘇の外輪山|The rim of the Aso volcano
大村湾の島|An island in Omura Bay
桜島と錦江湾|Sakurajima and Kinko Bay
珊瑚礁の海|Coral reef waters
`;
const parse = s => s.trim().split('\n').map(l => { const t = l.replaceAll('\\|', '\u0001'), i = t.indexOf('|'); return [t.slice(0, i), t.slice(i + 1)].map(x => x.replaceAll('\u0001', '|')); }).sort((a, b) => b[0].length - a[0].length);
const used = new Set();
export const tr = (s, set) => { for (const [a, b] of parse(set)) if (s.includes(a)) { used.add(a); s = s.replaceAll(a, () => b); } return s; };
export const unused = () => [...parse(HTML), ...parse(JS)].map(x => x[0]).filter(a => !used.has(a));
export const CSS = '.msg .ja,.opt em,#vlang{display:none}.lb{width:62px}.plan .note{padding-left:74px}.seg button{font-size:12px;padding:7px 4px}.facts dd{white-space:nowrap}.facts{gap:18px}.mapw{height:170px}#start{position:sticky;bottom:0;z-index:2}';
