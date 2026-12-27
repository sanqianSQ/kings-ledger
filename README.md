# 王者总账 · KING'S LEDGER

酒红、金黄、黑三色的骑士主场皮肤刷题页。题还是那 60 道《财务会计期末复习题》客观题，玩法是从「税税念」扒下来重新练成詹皇味：**把每一道题，打成你的主场。** 页面里已经换上骑士 C 标、皇冠 LJ 字标、WITNESS 眼标和 2016 冠军横幅。

纯静态网页，没有后端、不用登录。数据只存在本机浏览器的 `localStorage`。

## 先看怎么用

直接双击 `index.html` 能开（`questions.js` / `app.js` 都是本地路径），但更推荐起个本地服务，手机和电脑同一 Wi-Fi 也能刷：

```powershell
cd D:\kings-ledger
python -m http.server 8000
```

浏览器打开 `http://localhost:8000/`。手机用电脑局域网 IP 加 `:8000`。在线版见下面「部署」。

## 部署

- 线上地址：<https://sanqiansq.github.io/kings-ledger/>
- 仓库：<https://github.com/sanqianSQ/kings-ledger>（公开）
- 方式：和旧站「税税念」一样，GitHub Pages 从 `main` 分支根目录直接发布（legacy），带 `.nojekyll`；没有绑定自定义域名。
- 有效期：GitHub Pages 免费版**没有按天/月到期的时间**，只要账号正常、仓库和 Pages 保持开启、仓库保持公开，页面就一直在（改动 push 到 `main` 后自动重新发布）。免费方案限额：站点 ≤ 1 GB、每月约 100 GB 流量、每小时最多 10 次构建；超了可能被限流。
- 2026-12-28 首次部署后已用无头 Edge 打开线上地址做真实 Audio 冒烟：四支音频实际解码、进场/答题 BGM 实际播放、答对扣篮与压低、反馈浮层上静音（只静音不关反馈）、返回全停，全部通过，无控制台报错、无失败请求。
- 分享：`assets/qr.png` 是纯二维码；`assets/share-card.png` 是酒红金分享卡（1080×1440）。两者都已用 zxing 解码校验，内容为线上地址；分享卡缩到 360×480 仍能识别。

`manifest.webmanifest` 和图标已配好，可以「添加到主屏幕」；没有写 Service Worker，离线断网未做缓存。

## 题库

- 来源：`work/accounting-final/财务会计期末复习题_参考答案标注版.docx`（`build_data.py` 里的 `DEFAULT_DOCX`，可用命令行参数覆盖）。
- 共 **60 题**：单项选择 20（`single-01..20`）、多项选择 20（`multiple-01..20`）、判断 20（`judge-01..20`）。判断题选项为「正确 / 错误」，对应 `T / F`。
- 每题满分 2 分，一轮 60 题满分 **120 分**；生涯总分跨轮累加，答对才 +2，答错/超时 +0。
- 答案与标注版一致：单选 `A C B B A A D D A D D C B A D D C D B A`；多选 `ABD BD ABCD ABC BD CD AB ABC ABC CD AB ABCD ABC AD BCD AB BD AB ACD BCD`；判断 `√ × × √ √ √ × × × √ √ √ √ √ × √ √ √ × ×`。
- `build_data.py` 读 docx 生成 `questions.json` 和 `questions.js`。改了题库就重跑：

```powershell
python build_data.py
node tests/data.cjs
```

## 玩法和命名

| 原来的 | 现在 | 说明 |
| --- | --- | --- |
| 开始刷题 | 抛镁粉 · 上场 | 点它先撒一把镁粉粒子，再进「赛前布置」 |
| 经典版 | 经典版 | 原卷题序与选项顺序 |
| 乱序版 | 乱序版 | 单选、多选选项每轮重新洗牌；判断题固定 对/错；一轮内刷新不变 |
| 全部 / 单选 / 多选 / 判断 / 随机抽题 | 同左 | 范围 60 / 20 / 20 / 20；随机抽 10、20、全部 60 且题序打乱 |
| 错题本 | 录像回放 | 答错或 24 秒违例自动收进来；重练命中变「已订正」，再打铁重新挂回待订正 |
| 收藏 | 高光集锦 | 题卡右上角星星，可专门重练 |
| 答题卡 | 战术板 | 底部中间按钮，看 60 格命中/打铁/当前状态 |
| 连击 | 连击 → 连续得分上双 | 答对累计，答错或超时清零；1–4 连击显示「连击」，5 连击起（一排 5 球 = 10 分）记分牌改喊「连续得分上双」；3、5、10 连击有专属台词 |
| 结算 | 赛后数据 | 正确率圆环、本轮得分、分题型统计 |
| 彩蛋 | 我不是彩蛋 | 戳满 10 下看 2016 年 1 比 3 逆转那段 |

- 答对：金框题卡亮一下，记分牌「本轮得分」弹跳一下，屏幕中间篮球入网 + 金色闪光 + 「+2」跳分；音效是「dunk.wav」扣篮重砸篮筐（低频下潜 + CC0 篮筐、球网录音）。旧答对喊名已撤，等爸爸给好听的 LeBron 喊名素材再加。
- 答错：题卡抖一下、变暗，篮球弹框而出；音效是网上玩梗的那声“man~”。
- **总冠军**：一轮全部答对（100%）获封「总冠军！」，结算卡顶部亮出金色冠军戒指和 `CLEVELAND · 2016 · CHAMPIONS` 横幅；80% 以上「全明星之夜」，60% 以上「首发表现」，其余「比赛结束」。
- **24 秒进攻计时**：赛前布置第三步可开，**默认关**。开启后每道未答题从 24 秒倒数，最后 5 秒变红闪烁；走到 0 算「24 秒违例」，记一次未答错题（进录像回放、清连击、不加分）；打开战术板、弹窗、切后台时停表，回来接着走；换题或「再做一次」重新给 24 秒。开关选择会记住。
- **断点续刷**：中途回首页或关页面，回来点「回到场上」接着答；24 秒超时未答也会作为已答题保存。
- **静音与 BGM**：右上角喇叭一键全静音（两段 BGM + 扣篮 / 打铁 / 超时音效），状态持久化。从首页点「抛镁粉 · 上场 / 开新的一轮」进赛前布置，即播 LeBron 进场播报循环；点「开打」切到答题 BGM；回首页、进录像回放 / 高光集锦、结算、整轮答完、离开答题、标签页切后台时全部停。录像回放 / 高光集锦里点「重练」进布置页**不播**进场 BGM，开打才播答题 BGM。答对 / 答错音效响起时 BGM 自动压低到 32%，1.5 秒后恢复；作答反馈不会重启 BGM。
- **随时可按**：顶栏吸顶并压在反馈等浮层上方，反馈打开时右上角静音和左上角返回照样即时生效；静音只切声音，不会误关反馈（旧版这里会被浮层吃掉点击）。

## 音频与素材

四支音频都在 `assets/sounds/`：

| 文件 | 用途 | 来源与处理 |
| --- | --- | --- |
| `arena-entry.mp3`（13.84s，循环） | 赛前布置 BGM（首页点上场进入布置时播） | 爸爸提供的抖音 LeBron 骑士进场视频（原片 17.3s，960×720 HEVC/AAC）。取前 14.19s 播报 + 进场音乐，去掉之后的静音和抖音片尾短音；`[0.35, 14.19]` 为主体、`[0, 0.35]` 接回，0.35s 三角交叉淡化做无缝循环，+8.5dB，128k mp3。ffmpeg loudnorm 测 −15.9 LUFS / −4.9 dBTP |
| `arena-quiz.mp3`（12.93s，循环） | 答题 BGM | 爸爸提供的抖音合集录屏（原片 13.4s，592×1280，画面是迈阿密热火队标，标题「NBA 几支球队在进攻或是防守时的音乐原声」）。取 0–13.33s 连续有声段，`[0.40, 13.33]` + `[0, 0.40]` 以 0.40s 交叉淡化循环，+8.5dB，128k mp3。ffmpeg loudnorm 测 −15.3 LUFS / −3.7 dBTP |
| `dunk.wav`（1.05s） | 答对扣篮重击 | 合成低频 sub-boom 下潜 + 低通噪声 thud + 92Hz 空腔，叠加真实篮筐声（0.038s）和球网 swish（0.125 / 0.135s）。原始录音为 SamsterBirdies 的 CC0 素材（Freesound，经 memesoundboards.org 的 `basketball-rim-sound-effect.mp3` / `basketball-swish-sound-effect.mp3` 取得）。混音：三千。44.1k 16-bit stereo，−13.5 LUFS，峰 −0.5 dBTP |
| `man.mp3`（约 1.6s） | 答错 / 超时 | <https://soundbuttons.cc> 的 Kobe Bryant MAN（id 587887），即网上玩梗的 “man~” |

旧 `arena-dj.mp3`（Kevin MacLeod）和 `lebron-call.mp3`（instantsbutton 上的拖长喊名段子）已从项目删除，页面、说明弹窗和本 README 都不再含旧垫乐署名或旧喊名。爸爸之后给好听的 LeBron 喊名素材，再加回「答对喊名」。两段 BGM 来自爸爸给的素材；全部素材只作本地自己玩，不商用、不二次分发。中间文件在 workspace 的 `.tmp/audio_in/`，没进项目。

## 骑士皮肤换装

- **官方 Cavaliers C**：`#i-cavs` 内联自 NBA CDN 的 `https://cdn.nba.com/teams/uploads/sites/1610612739/2022/03/Asset-4-3.svg`，外层用 `currentColor`、内层用 `var(--cavs-inner)` 跟着酒红金主题走。商标归克利夫兰骑士队，仅本地自用。
- **自绘标记**：`#i-lj`（皇冠 + LJ 字标）、`#i-witness`（WITNESS 眼标）、`#i-crown`（王冠）。
- **铺装位置**：固定全场底纹（巨大的 C、LJ、王冠、`WITNESS` / `KING JAMES` 淡字）；顶栏品牌标换成骑士 C；酒红金跑马灯（`CLEVELAND CAVALIERS ◆ KING JAMES 23 ◆ WITNESS ◆ THE LAND · 216 ◆ STRIVE FOR GREATNESS`）；首页主视觉的 C 盾、LJ 印、三枚徽章 chip 与 `STRIVE FOR GREATNESS / THE LAND · 216` 誓词；赛前布置 / 录像回放 / 高光集锦页头和面板水印；首页菜单卡、记分牌、题卡、战术板底部按钮、反馈与战术板抽屉、信息 / 确认 / 彩蛋浮层、结算卡两侧的 C 与 LJ 标记；满分总冠军显示 `CLEVELAND · 2016 · CHAMPIONS` 横幅。
- **图标**：`favicon.svg`、`assets/icon-192.png`、`assets/icon-512.png`、`assets/apple-touch-icon.png` 都换成酒红金 Cavs C；`manifest.webmanifest` 仍可添加到主屏幕。

## 文件一览

```
D:\kings-ledger
├─ index.html              页面结构（顶栏、首页、布置、答题、录像、集锦、各种浮层）
├─ styles.css              「税税念」原始底子样式，保留未动
├─ arena.css               王者总账暗色主题覆盖 + 新组件（记分牌/开关/动效/王冠）
├─ app.js                  全部交互逻辑（约 1535 行）
├─ questions.json / .js    题库数据（json 给脚本看，js 给页面直接加载）
├─ build_data.py           docx → questions.json/js 的生成脚本
├─ favicon.svg             酒红金 Cavs C 图标（矢量）
├─ manifest.webmanifest    PWA 清单
├─ assets/
│  ├─ icon-192.png / icon-512.png / apple-touch-icon.png  由 favicon 重新生成的酒红金 Cavs C 图标
│  ├─ qr.png / share-card.png                               新站分享二维码（纯码 / 酒红金分享卡）
│  └─ sounds/             arena-entry.mp3、arena-quiz.mp3、dunk.wav、man.mp3
├─ previews/              e2e 跑出来的 16 张验收截图
├─ tests/
│  ├─ data.cjs            题库、答案、静态资源校验
│  └─ e2e.cjs             Playwright 端到端验收脚本
└─ package.json            serve / test / test:data / test:e2e
```

## 测试

需要 Node 20+ 和本机 Edge（默认 `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`，可用环境变量 `EDGE_PATH` 指别处）。`playwright-core` 已从旧项目拷到 `node_modules/`；重装则 `npm install`（不会下浏览器）。

```powershell
cd D:\kings-ledger
node tests\data.cjs        # 题库结构与答案校验
node tests\e2e.cjs         # 端到端 + 重新生成 previews/*.png
# 或者 npm test 一起跑
```

`e2e.cjs` 会在本机临时起静态服务，用无头 Edge 跑四组：

- **A** 首页（四支音频已建但全静、无任何播放）、静音开关与刷新持久、抛镁粉粒子、布置页（进场 BGM 起、循环、音量 0.46）、开打（进场暂停归零、答题 BGM 起、循环、音量 0.34）、答对（好球 +2 / `dunk.wav` 播放一次 / 答题 BGM 压低到 0.34×0.32 / 不重启 BGM / 扣篮动效 / 生涯总分）、**反馈浮层打开时用普通点击按喇叭**（只静音、不关闭反馈、四支音频全停；再点恢复答题 BGM 到 0.34，不复活进场 BGM 或旧扣篮声）、答错（打铁 / `man.mp3` / 抖动变暗 / BGM 压低 / 等 1.5 秒后音量恢复 / 录像回放入账）、战术板、回首页全静、从首页再开一轮进场 BGM 再起、续刷卡片、24 秒开关 → 倒计时 → 开战术板暂停 → 恢复 → 超时违例（`man.mp3` 第二次）→ 换题重置 24 秒、刷新后断点续刷（答题 BGM 恢复，不放进场 BGM）、**反馈浮层打开时用普通点击按返回**（关浮层回首页，四支音频全停）。
- **B** 经典版 60 题从头到尾全选对：单选 20、多选 20（多选必须手动提交）、判断 20；核对 120 分、总冠军、三题型 20/20/20、最高连击 60、60 次扣篮音效、答题 BGM 整轮只起一次、答完自动停、最后一题反馈里扣篮声仍响、满分结算显示 `CLEVELAND · 2016 · CHAMPIONS` 且音频全停、「再打一场」清零新一轮并重新起答题 BGM（不放进场 BGM）。
- **C** 错题入录像回放 → 重练（布置页不放进场 BGM，开打才放答题 BGM）命中变已订正 → 1/1 总冠军显示冠军横幅、结算后音频全停；收藏进高光集锦 → 重练（布置页同样不放进场 BGM）答错 → 0% 比赛结束、无戒指无横幅、音频全停，并重新挂回待订正；彩蛋 10 连戳（不再被裁切）；说明弹窗（含新音频说明和 SamsterBirdies / CC0，已无 Kevin MacLeod / 拖长喊名）；重开确认（取消 / 确认，重置后答题 BGM 再起且不切回进场 BGM）；清空录像不影响收藏。
- **D** 360×740、390×844、768×1024 三个视口在首页、布置、随机抽题、答题、战术板、录像、集锦下无横向溢出。

测试里用 `window.Audio` 打桩记录 `play/pause`、`src`、`loop`、`volume`、`currentTime`，用 `Date.now` 偏移快进 24 秒计时，不依赖真实声卡，也不会等真实 24 秒。截图在 `previews/`：`01-home.png`、`02-setup.png`、`03-quiz-single.png`、`04-feedback-good.png`、`05-feedback-bad.png`、`06-tactics-board.png`、`07-setup-shotclock-on.png`、`08-shotclock-timeout.png`、`09-quiz-multiple.png`、`10-result-champion.png`、`11-home-resume.png`、`12-film-room.png`、`13-result-miss.png`、`14-easter-real.png`、`15-info.png`、`16-quiz-shotclock.png`。

另外做过无头 Edge **真实 Audio**（不加载测试桩）的冒烟：四支音频实际解码时长 13.84s / 12.93s / 1.05s / 1.56s；布置页 & 答题页 `paused=false` 且播放时钟实际推进；答对时扣篮与压低后的 BGM 同时在走；反馈浮层打开时用普通点击按喇叭会静音四支音频且不关反馈，再点恢复答题 BGM；普通点击返回会关掉反馈回首页并全部暂停。`file://` 双击模式也能解码四支音频并正常作答，无控制台错误。

## 本机记录

`localStorage` 键名 `kings-ledger-v1`（与旧「税税念」的 `shuishuinian-v1` 隔离，两站各自独立）：

```json
{
  "seen": { "single-01": true },
  "totals": { "attempts": 2, "correct": 1 },
  "wrong": { "single-02": { "status": "active", "wrongCount": 1 } },
  "favorites": ["single-02"],
  "maxCombo": 1,
  "points": 2,
  "audioOn": true,
  "shotClock": false,
  "lastMode": "classic",
  "session": { "id": 0, "mode": "classic", "scope": "all", "order": ["..."], "answers": { "..." : {} }, "pos": 2 }
}
```

清微信缓存、换手机、无痕模式都会丢记录；在旧站「税税念」里刷的错题和收藏不会自动搬过来（题库也不同）。「清空录像回放」只清 `wrong`，不动 `points`、`seen`、`favorites` 和当前轮进度；「重新开打」只重排当前轮，也不动生涯总分。

## 已知边界

- 每题标注均为爸爸手写定稿，题库没有小注字段（`note` 全空，反馈里的「场边小注」不会出现）。
- 一轮之内改答案只能用「再做一次」：该题会先被删掉再重答，重答命中仍会再加 2 分并累计作答次数（和旧站规则一致）；超时题被「再做一次」答对也一样。
- 两段 BGM 来自爸爸提供的视频素材，已剪掉静音段和抖音片尾音；不是官方授权音源，只作本地自用。`dunk.wav` 是合成低频叠 SamsterBirdies 的 CC0 篮筐 / 球网录音，不是现场采样。`e2e.cjs` 只验证播放、暂停、循环、切歌、音量压低 / 恢复等调用逻辑；听感由爸爸自己拍板。LeBron 喊名素材等爸爸发来再加。
- 不要提交 `node_modules/`（已在 `.gitignore` 里）。
