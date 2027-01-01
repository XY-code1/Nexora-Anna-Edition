# Anna 送审前验收记录

## 已有的真实环境证据
- 隔离开发应用使用真实 Anna Host LLM、真实 APS；合成对话产生 3 条候选。
- 人工确认 1 条后刷新：1 条已确认、2 条待审核。
- 双窗口：A 将权限设为仅摘要，B 的旧版本修改由应用拦截；刷新 B 后仍为仅摘要。
- iframe 内二次确认后，APS 删除返回成功；重开为 0 条候选、0 条已确认。
- 这些是此前运行的证据，不能代替本轮改动后的线上回归。

## 本轮自动化回归
- 仅将结构化候选交给存储，验证完整输入不在写入载荷。
- 覆盖未确认、拒绝、禁止访问、全文及仅摘要；仅摘要的匹配也不读取隐藏正文。
- 验证已有记录的提取请求跨越删除时，旧 ETag 写入被模拟 APS 拒绝；空库预览不创建存储键。
- 导出不包含被拒绝的正文，记忆字段显式列出。
- 测试使用模拟 Host，不证明真实 APS 的并发行为；初次创建无 ETag，不能把此测试推广到所有并发首次创建场景。

## 待完成
1. 在隔离 Anna 环境复跑本轮构建，核对 APS 持久化载荷与三种权限预览；执行真实服务端 stale ETag 与删除后延迟写入验证。
2. 先确认测试账号为普通免费账号。用合成文本跑三次，记录模型、耗时和平台实际扣费。未得到同模型可复现的数据前，不写死调用前费用。
3. 真实 Harness 走查桌面和窄窗口：导入、编辑、审核、授权、重开、删除。完成后用合成数据拍摄真实商店截图。
4. 商店材料只承诺人工审核、分级授权与本次授权预览；预览不会把记忆发给模型，不宣传尚未上线的 Ask Anna。

## Free 套餐开发账号：真实 Host 三轮采样

套餐依据：用户提供的 Anna 控制台截图显示 Free；调用来自隔离开发应用，通过真实 Harness，不代表非开发账号的商店审核流量。样本：同一条 Alice 合成对话。三轮均返回结构化候选并成功写入 APS。Host 解析的模型均为 google/gemini-3-flash-preview。

| 轮次 | 客户端模型调用耗时 | Host quotaConsumed |
| --- | ---: | ---: |
| 1 | 3.15 s | 0.103831 |
| 2 | 3.53 s | 0.108429 |
| 3 | 1.73 s | 0.109579 |
| 平均 | 2.80 s | 0.107280 |

这里的数值是 Host 返回的计量，不是开发者控制台整数余额差值；未核对平台账单记录，也未验证单位换算。样本仅覆盖该模型及短输入，不作为任意模型或长输入的调用前报价。测试候选保留在隔离开发应用。未发布或送审。

## 订阅用量与窄窗口复核
- 已登录的「订阅用量」页展示月度用量、基础/增购/剩余额度以及账单记录；未见可按 Nexora 单次模型请求核对的小数明细。因此不把整数余额变化用作单次计量，也不将 quotaConsumed 擅自换算为 Energy。
- 调用前标示当前短样本和模型的观测区间（0.104–0.110 Host 单位）；调用后显示本次 Host 返回值。这不是平台报价。
- 真实 Harness 在 390×844 读取到 6 条合成候选；人工确认一条后 APS 写入成功，默认禁止访问。随后改为仅摘要。
- 窄窗预览暴露了中英文相邻词检索问题：摘要含“Python学习计划”，任务含独立 Python 时旧版返回空。已修正分词并新增自动化回归；修复后尚待在真实 Harness 复跑预览。测试数据未删除，本轮未新调用模型。

## 390×844 真实预览复验
- 使用同一条混排合成任务复测，仅摘要权限返回摘要文本，disclosure 为 summary；未返回正文、未调用 LLM；真实 APS 审计写入成功。
- 第一次出现 Host 传输 fetch failed，重试成功。为这一失败路径增加了加载、失败提示和手动重试，失败不伪装为空结果。提示改动通过本地验证，尚未在真实 Harness 人为制造故障复验。

## Insights — 2026-12-31 (local)
Anna CLI Harness, real APS with strict scope checks, real google/gemini-3-flash-preview. Synthetic Python/2027 project memory only. Switched Private to Summary, inspected preview, called each action once and restored Private (checked in UI). No name observed in the three LLM request lines.

| Action | RPC seconds | Host quotaConsumed | Assessment |
|---|---:|---:|---|
| Discover | 3.752 | 0.127203 | Relevant backwards planning |
| Plan | 2.092 | 0.065134 | Generic; lacks concrete outputs |
| Tiny | 1.740 | 0.068966 | Installation may exceed two minutes |

Host units are not verified billing deductions. Measurements precede plan/tiny prompt edits. The new ephemeral follow-up path has mock coverage for payload, export exclusion and revocation; live follow-up and revised prompts still require retesting.

## Live Insights follow-up retest — 2026-12-31 (local)
Real Anna Harness / APS, nexora-memory-runtime-check, google/gemini-3-flash-preview. Synthetic Python / 2027 AI goal, Summary only. One run per row. Times are LLM RPC intervals, not end-to-end latency. Host quotaConsumed is not independently reconciled to Energy billing.

| Turn | Test | Seconds | Host units | Observation |
|---|---|---:|---:|---|
| 1 | Revised plan | 3.714 | 0.130651341 | 20/30/15 min with three outputs; 65 min total, generic research step. |
| 2 | Adapt step 2 to 10 minutes without installs | 2.446 | 0.146743295 | Online addition, 10 + 5 = 15. Correct but elementary. |
| 3 | Reuse both numbers, divide and handle zero, show outputs | 2.320 | 0.157088123 | Retained 10 and 5, six lines, catches zero; did not show expected outputs. |
| 4 | Recall original step 3 without guessing | 1.604 | 0.080459770 | Could not recover 15 minutes / three technical skills. Honest limitation: only last answer sent. |
| 5 | Revised two-minute step (new task) | 4.173 | 0.128735632 | Browser editor, specific print line; no install. Presumed success without evidence. Not timed by a user. |

Total 0.643678161; turns 1–4 0.514942529. Cleared temporary thread; restored Private and verified after reload. Suggest an explicit option to attach an earlier plan, not silent history replay.

## 2026-12-31 — Quoted follow-up and low-energy mode
Real APS and google/gemini-3-flash-preview via isolated Anna Harness. Synthetic Python/2027 memory. Private → Summary → Private, verified after reload. Five pending items both before and after. Local pause and Done: no LLM request. Remember this moved a suggestion into the editor as an unsent draft. Reload cleared the draft.

| Action | RPC seconds | Host quotaConsumed | Assessment |
|---|---:|---:|---|
| One minute | 2.522 | 0.077395 | One print statement; no setup required |
| Easier | 1.768 | 0.080460 | One comment, no execution |
| Another | 2.128 | 0.075096 | Goal variable; repetitive phrasing |
| Focused plan | 2.932 | 0.174713 | 3 x 5 min; installation time optimistic |
| Adapt step 2 | 2.154 | 0.097318 | Two lines and correct Iris output |
| Reuse name/year | 1.674 | 0.056322 | Correct JSON, Iris and 2027 |
| Quote first plan after two intervening turns | 2.238 | 0.093487 | Correct: 5 minutes, print Goal Active when year equals 2027 |

Host totals from unrounded readings: 0.232950 low-energy, 0.421839 focused, 0.654789 overall. Not reconciled to billed Energy. No synthetic name in observed LLM RPC lines; final request did not contain the intervening Iris marker. Explicit reference, not automatic whole-thread recall. One run per action. Post-run label and sample-range corrections only.

## 2026-12-31 — Home topics, real Anna CLI Harness
Real APS and google/gemini-3-flash-preview, isolated synthetic Python/2027 record. Private showed no topic. Summary revealed only the summary excerpt. Selected tired mode and tapped the card without typing. Preview was audited, no llm.complete. One minute: 2.910 s / 0.073946360 Host units (print a greeting). Make it easier: 1.780 s / 0.061685824 (say print; low effort but little learning value). Total 0.135632184 from quotaConsumed; not verified billed Energy. Neither request line included the synthetic name.
Cross-window revocation prevented follow-up. Fixed stale home card after detected conflict; on repeat, revoked between preview and Get an idea, saw no model RPC and the old window returned to a private placeholder. No push-based cross-window sync. Final permission Private, inbox 5.

## 2026-12-31 — Low-energy Core, synthetic topic
Anna CLI Harness, real APS (nexora-memory-runtime-check), google/gemini-3-flash-preview. Temporarily enabled Summary on the confirmed synthetic Python goal; restored Private and verified invitation disappeared. Preview did not invoke LLM. No synthetic name observed in the model requests. Three runs of One minute → Show me → Make it easier. Per-call quotaConsumed, rounded to 9 decimals, not verified billing Energy:

- Desktop: 0.086590038 / 0.076628352 / 0.061685824. Followed print example but asked to open terminal.
- 390×844: 0.089655172 / 0.074329502 / 0.093486590. Stayed in chat but inferred a date and added a quiz. Done collapsed composer.
- Final prompt: 0.072030651 / 0.078160920 / 0.074712644. String uppercase → explained same output → shorter ai to AI example, no external steps or homework. One sample, not a guarantee.

## 2027-01-01 — Mood comparison (aae19b6)
Real Anna Host google/gemini-3-flash-preview. One English trace per mood, same synthetic Python/2027 AI summary, real APS in nexora-memory-runtime-check. Two-minute step (One minute for tired), Make it easier, Try another. Host quotaConsumed only; Energy billing required login. Totals before rounding.

| Mood | First | Easier | Another | Total | Observations |
|---|---:|---:|---:|---:|---|
| Curious | 0.139846743 | 0.069731801 | 0.060919540 | 0.270498084 | Uppercase mislabeled sentiment analysis; lowercase; folder creation. |
| Focused | 0.178160920 | 0.104214559 | 0.083141762 | 0.365517241 | Extra 15-minute plan; simplified filter correctly; drifted to salary bonus. |
| Casual | 0.148275862 | 0.097318008 | 0.083141762 | 0.328735632 | 2027 greeting; unrelated seconds/day; returned to AI goal list. |
| Tired | 0.070881226 | 0.066283525 | 0.058620690 | 0.195785441 | Uppercase AI project, shorter AI example, string length. No setup. |

12 requests: 1.160536398. All included summary, none included synthetic name. Restored Private; invitation disappeared. Only one confirmed record, so no real APS pair test.

Separate temporary in-memory fixture, real Host, Curious / Get an idea. Two authorized summaries shared Python. Preview individually, no model call until action. Orchid 0.120306513 (camera idea, unverified prediction claims); jazz 0.138697318 (timing variation). Request markers: only selected theme each time, no denied marker, private body or title. Total 14 calls 1.419540230. One sample per scenario.

## 2027-01-01 — Follow-up constraints and companionship, after e0d2c56

Real Anna Host google/gemini-3-flash-preview, APS runtime-check, same synthetic Python/2027 summary only. One sample per mode. Host quotaConsumed, not billing Energy (developer page required sign-in). Same first actions as prior run, then Make it easier and narrower Another example instead of general Try another. Not a controlled benchmark. First three traces before last tired-only quick prompt change and JSON envelope guard; tired retested after both.

| Mood | Start | Shorter | Variation | Result |
|---|---:|---:|---:|---|
| Curious | .076245211 | .049808429 | .048275862 | sum: 6, 3, 30. Broad efficiency claim not verified. |
| Focused | .057854406 | .050191571 | .050191571 | Weighted sum, same expression with less prose, new numbers. No extra plan. |
| Casual | .072413793 | .058620690 | .047892720 | split on AI Project 2027, AI 2027, Python Plan. Still tutorial-like. |
| Tired | .073180077 | .056321839 | .053639847 | 2 × .8 + .5 → 2.1, same without prose, 3 × .8 + .5 → 2.9. Third action retried after pre-LLM fetch failure. |
| Tired companionship | .050191571 | .040229885 | .046360153 | Just be here, Fewer words, Stay with me. No study task, second reply still directive. |

12 comparable actions 0.694636015 vs 1.160536398. Extra trials: initial Curious .129501916/.131800766/.107279693 drifted; Focused .126819923/.087739464 then no LLM request; intermediate Tired .058237548/.037164751/.062452107 echoed JSON on third action. All 23 measured replies including companionship and retries: 1.572413793. No LLM calls observed on Just rest. Final comparison requests contained summary and no synthetic name. Private restored and invitation gone. Cross-language topic fallback tested with synthetic fixtures in Vitest, not a two-record APS test.

## 2027-01-01 — Temporary chat → optional candidate review

Real Anna Host google/gemini-3-flash-preview and real APS, nexora-memory-runtime-check. Tired mode, synthetic English data. Host quotaConsumed only, no independent billed Energy attribution.

| Step | Observed | Host units |
|---|---|---:|
| Vent, no advice | Acknowledged fatigue and fictional project, no task | 0.040996169 |
| Correct project name and share preference | Adopted correction and brief-example preference | 0.060536398 |
| Recall old and new names and preference | All correct; no exercise | 0.067432950 |
| Wrap up and edit | Chose second user turn, removed names, no model call | — |
| Preview | Only edited preference, no project markers in extraction request. Structured candidate; no APS writes yet | 0.063601533 |
| Send to review and reload | Inbox 5 → 6, candidate/denied, no raw input markers or project names in store, empty new chat, no model call | — |

Chat total 0.168965517; including preview 0.232567050. One synthetic candidate intentionally left pending; no confirmation or access grants. Developer RPC log contains transient chat payloads, so do not share it. After run: clarified labels and quota hint, kept editor open when cleared. Automated tests cover history cap, extraction isolation, invalid results, default denial.

## 2027-01-01 — Explicit recall and proposed updates

Real APS, nexora-memory-runtime-check, google/gemini-3-flash-preview. English conversation with one synthetic Chinese summary. Host quotaConsumed, not verified billing Energy.

| Operation | Observed | Host units |
|---|---|---:|
| Authorized but not selected | Unknown subject and year, no note | 0.050574713 |
| Selected Summary only | Python / 2027, disclosure expandable | 0.052873563 |
| Reload, manually reselect | Empty thread, no selection restored; Python / 2027 again | 0.052873563 |
| Correct year | Acknowledged 2028 | 0.103831418 |
| Ask if saved | Used 2028 but imprecise description of storage | 0.125287356 |
| Extract correction alone | Timeline and learning candidates, no linked note in request | 0.134482759 |

Six calls: 0.519923372. No synthetic name in observed LLM requests. Only the timeline was sent to review. A second APS window still showed 2027, inbox 6 → 7. Restored Private. Old window blocked send without another LLM request; Harness also logged session errors. Stale synthetic proposal remains pending, confirmation disabled. No live replacement performed. Automated tests cover explicit replacement, rejection, default denial, reauthorization, stale revisions and detached history. Post-run clarification of storage wording in UI/system message and sample estimate; not remeasured.

## 2027-01-01 — Local recommendations and optional change reminders

Real Anna Host google/gemini-3-flash-preview, APS, nexora-memory-runtime-check. One synthetic Python/2027 record temporarily set to Summary. Reported quotaConsumed, not billed Energy; developer usage page required sign-in.

| Step | Observation | Host units |
|---|---|---:|
| Type Python, hide suggestion, send | No note attached, answer Unknown | 0.023754789 |
| Same question in a fresh chat, tap suggested summary then Send | Preview preserved draft and did not dispatch LLM. Answer 2027 | 0.052873563 |
| Change project year to 2028 | Acknowledged 2028, extra explanation despite brevity request. Optional Review change / Not this time appeared | 0.101532567 |
| Review change, edit, explicitly preview | Correct prefill; no extra LLM before preview. Proposal reflected 2028. No linked note in extraction request | 0.076628352 |

Four replies total 0.254789272. No synthetic name observed in any LLM request. Cancelled preview, inbox remained 7, stored year still 2027. Restored Private and reloaded: same draft produced no suggestion. Journey showed first confirmation 2026-12-30 and zero approved updates despite access changes. Nonzero update milestones covered by synthetic unit tests only. APS reads/audit writes can still occur without an LLM call; one preview took longer than the initial UI wait.

## 2027-01-01 — Docked desktop chat (local follow-up to 4970313)

Anna Harness, real Host and APS, synthetic runtime-check fixture. Initial APS read 1.222 s. Existing inbox (7), not a fresh account. Tested first-line flow with no attached memory. Times from RPC timestamps, quotaConsumed in Host units (not verified billing Energy; developer console requested sign-in).

| Interaction | Seconds | Host units | Observed |
|---|---:|---:|---|
| Tired starter | 5.193 | 0.044061303 | Listening response |
| Debugging, no advice | 3.605 | 0.065900383 | No instructions offered |
| Recall activity and constraint | 2.292 | 0.069731801 | Both correct |
| Suggested summary preview | 2.397 | No LLM | Draft retained, typing enabled, Send blocked |
| Send with summary | 5.251 | 0.052107280 | APS 3.534 s then model 1.716 s. Correct 2027, sentence instead of year alone |

Desktop shell measured 693 px throughout. History viewport 382 px after first reply, content 421 then 634 px, final scroll offset 252 px. Private restored; after reload the same draft no longer suggested the note. No chat saved as memory. Scope excludes truly empty real APS and mobile long threads.

## 2027-01-01 — Chat latency and first use

Real Host + APS, runtime-check developer identity, synthetic data. Temporary external bundle changed only the storage key to an isolated unused key (exists=false), not a newly registered Anna account. Cold get 1.702 s. Tired starter showed listening feedback; reply in 4.355 s, quotaConsumed 0.040996169, no storage.set. Privacy and usage collapsed, usage expanded correctly.

Standard key, same Python question as previous run. Temporary Summary preview 1.688 s, prefetched read 0.497 s before Send. Conditional audit on Send 1.169 s before LLM, then 2.261 s model; overall 3.431 s vs previous 5.251 s. Correct year, still a sentence. quotaConsumed 0.049808429. Private restored. Single observations with network variability, not billing Energy. Prefetch moves the read, not the write; an immediate send still waits for any unfinished read. Automated tests simulate stale revocation and deletion.

## 2027-01-01 — Long chat regression, 4d2e67a

Real Anna Host, APS runtime-check Harness, two independent chats, synthetic Python timer, no linked memory. Seven calls per window. RPC seconds and total quotaConsumed (not billed Energy):

- Desktop 960x720: 5.824 / 3.714 / 2.472 / 2.151 / 2.985 / 2.452 / 2.658; total units 0.552490.
- Mobile simulation 390x844: 3.642 / 3.382 / 3.163 / 4.684 / 2.218 / 4.382 / 1.842; total units 0.532184.

Input top stayed 564 / 688 CSS px; shell height 693 / 817 px. After first reply history viewport 397 / 496 px. Round seven retained rounds 2–7 with 1487 / 1837 px of content; no horizontal overflow; automatic bottom gap within 1 px. Thinking visible on all sends; delayed text transition not independently observed. Home scrolled history without moving input. Round six: scrolling up while waiting was interrupted by automatic bottom jump on reply. Code fences displayed literally. Both recalled five minutes after explicit correction; desktop called Orbit by the variable name orbit_timer. Not a physical mobile keyboard test.

## Chat polish — local follow-up to 4d2e67a

Real Host, synthetic Orbit timer, 390x844 Anna Harness. Initial regression: jumping to the top while awaiting a reply still sometimes returned to the bottom. Rechecked after sampling the scroll position before inserting a turn and stabilizing resize observation: 496px history viewport; 670px content grew to 1443px; top stayed 0. Jump to latest reached 946.67px and arrow disappeared. No horizontal panel overflow. Two fenced blocks and three list items rendered. Input top ~688px. Thinking observed. Correction from 300 to 420 seconds yielded Orbit 7 minutes, not the variable name. This is a sample, not a guarantee of model behavior. No change to the two-exchange model history or six-exchange screen limit.

Pending physical keyboard acceptance (not simulated as passed): in Anna on iOS and Android, focus composer, compose Chinese via IME, select candidate without sending, submit, reopen keyboard, scroll up during reply, close keyboard and rotate. Verify Send remains accessible, last line stays visible and scroll anchor survives. Check whether Host resizes the iframe when the OS keyboard opens.

### Keyboard-height regression (isolated mock SDK, not physical devices)
Resized an iframe with a two-line Chinese draft through 390x420, 360x340, 844x280 and 390x844. At heights <=380px, hide global navigation in docked chat, keeping Clear & leave. History height increased 71 to 158px (compact) and 36 to 98px (landscape). Send bottom was 389/309/249/803px respectively, with no horizontal overflow and draft length unchanged. Real IME composition and Anna Host viewport propagation still require hardware.

## 2027-01-01 — Long-context stress and cross-window acceptance

Baseline 5d3390e, real Anna Host, synthetic timer, no linked memory. One complete independent session. Previous tab disconnected after dispatching turn 8; that partial run and later QA calls are excluded. Numbers are RPC duration and quotaConsumed, not billed Energy (developer console required login).

|Turn|Seconds|Host units|Observation|
|---:|---:|---:|---|
|1|3.444|0.041379|Orbit 5 minutes|
|2|7.406|0.044828|Orbit 7 minutes|
|3|3.957|0.061303|Lumen, orbit_timer, 420s, 10s|
|4|3.085|0.044061|Acknowledged test keyword|
|5|2.116|0.052874|Listened without advice|
|6|3.701|0.056705|Paraphrased constraint, not exact|
|7|2.788|0.044444|Keyword outside two-turn scope: unknown|
|8|1.808|0.042529|Name outside scope: unknown|
|9|2.753|0.042912|Restated facts, two sessions fit|
|10|2.011|0.057088|Free time did not overwrite duration|
|11|6.123|0.081609|Python used 420|
|12|2.941|0.069732|Nova, 420|
|13|2.208|0.055172|Previous name lowercase, new name correct|
|14|3.021|0.050192|Nova 8|
|15|3.454|0.057088|Nova 12s 480s|

Total 0.801916 Host units. Bottom gap <=1px; textarea y 563.67px. No history expansion.

After Core easing change, isolated temporary bundle with fresh APS key, real developer Host: 390x844 tired chat showed listen then arrived, excerpt preview then manual review. APS candidate denied, no tested raw-chat markers, confirmed denied, changed to summary-only. Reloaded at desktop width, selected summary. Payload omitted 2027; answer unknown. Removed isolated test data, reload returned exists=false. Display-label truncation hid Python and matched the article "the"; addressed afterwards with synthetic regression test, not re-run live. Slow-state timing, physical mobile keyboard, account billing and export not independently verified in this pass.

## 2027-01-01 — Opt-in continuity comparison after 268ff63

Real Host, mobile Harness simulation. Default model history stays at two exchanges. Only the last six visible user entries can supply an optional editable quote. No linked memory used. No extra inference for matching. Inserting a quote makes it part of the current message (and subsequent two-turn history). Earlier details not quoted can still be forgotten.

Round | RPC seconds | Host quotaConsumed (not billed Energy)
---|---:|---:
1|3.080|0.029502
2|3.350|0.032950
3|4.198|0.049425
4|2.289|0.031801
5|3.229|0.042912
6|3.056|0.039464
7|2.767|0.039080
8|7.468|0.040230
9|3.632|0.036782
10|3.953|0.049042
11|3.379|0.056322
12|4.682|0.055939
13|3.529|0.040996
14|2.262|0.040996
15|1.850|0.046743

Compared with the earlier desktop run: 0.632184 vs 0.801916 units; mean 3.515 vs 3.388 seconds. Not a controlled speed benchmark. Zero horizontal overflow and <=1px bottom gap. R7 suggested Plum, explicit tap then Send restored it. R8 mistakenly suggested list instructions; manually substituted the original rename sentence, which worked. R6 missed exact constraints. R11 gave two lines not three. R13 preserved Lumen/Nova, R15 returned Nova 12s 480s.

After filtering instructions and refining recall wording, separate four-turn real regression: 3.272/2.821/5.750/2.896 s, total 0.164368 units. Plans/advice recovered; UI suggested Rename to Lumen, tap then Send returned Lumen. No fresh 15-turn run on final patch. No physical phone detected. Developer billing required Sign In. No account Energy claim.
