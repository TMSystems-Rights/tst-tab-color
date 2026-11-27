/**
 * @file tst-tab-color - background.js
 * @description
 * Tree Style Tab (TST) の External API を利用し、URLパターンに合致するタブの
 * 背景色・フォント色・フォントを TST サイドバー上で変更するバックグラウンド処理
 * CSS を register-self で注入し、タブごとに add-tab-state で CSS クラスを付与する
 *
 * 全タブ適用はバッチ方式（課題1 対応）：
 *   1. タブを評価してルール別にバケット化（同期処理）
 *   2. 全タブへ一括 remove-tab-state で旧クラスを除去（1回の送信）
 *   3. ルールごとにマッチしたタブ ID 配列を add-tab-state でまとめて送信
 *   （= 旧「タブ毎に remove/add を直列 await」から往復数を rules 数＋1 程度へ圧縮）
 * 進捗は runtime.sendMessage で自身のポップアップ／オプションへブロードキャストする
 */

const TMS_TTC_BACKGROUND = {

	// ==============================================
	// グローバルな状態管理
	// ==============================================
	State: {
		/** @type {Array} 現在有効なルール一覧（TcRule[]） */
		rules:             [],
		/** @type {boolean} TST への register-self が成功しているかどうか */
		isTstReady:        false,
		/**
		 * @type {number} 本セッションで覚えている「過去の最大ルール件数」
		 * ルール削除で件数が減った際、以前付与されたまま残存する tms-ttc-rule-{n} クラス
		 * （インデックス n が現行配列長以上）を確実に除去するための走査上限として用いる
		 * 機能設計書 §6.3「旧クラスをすべて除去」の要件を満たすためのゴースト防止用
		 * 単調非減少（max で更新）で、本セッション内でのみ有効
		 */
		classCleanupCount: 0,
		/**
		 * @type {object} 直近の進捗情報。ポップアップ／オプションページが開かれた時に
		 * 現在状況を取得できるよう保持する。ApplyRulesToAllTabs の各フェーズで更新される
		 * stage:
		 *   'idle'        … 処理なし（プログレスバー非表示）
		 *   'classifying' … タブ評価中（current=評価済み件数 / total=タブ総数）
		 *   'clearing'    … 旧クラス一括削除送信中
		 *   'applying'    … ルール別 add-tab-state 送信中（current=完了ルール数 / total=ルール数）
		 *   'completed'   … 完了（elapsedMs に所要時間 ms、total にタブ総数）
		 */
		progress:          { stage: 'idle', current: 0, total: 0, elapsedMs: 0 },
		/**
		 * @type {boolean} タブ名（title）マッチのルールが 1 件以上存在するか
		 * false のときは tabs.onUpdated の title 変更を無視し、URL ルールのみの運用での
		 * パフォーマンス劣化を防ぐ。Rules.Load() 実行時に再算出される
		 */
		hasTitleRules:     false
	},

	// ==============================================
	// ルール関連のロジック
	// ==============================================
	Rules: {
		/**
		 * storage.sync からルール一覧を読み込み、State.rules に格納する
		 * @returns {Promise<void>}
		 */
		Load: async function () {
			try {
				// storage.sync から読んだ結果。ルールが保存されていないときは rules を持たない
				const RESULT                   = await browser.storage.sync.get('rules');
				TMS_TTC_BACKGROUND.State.rules = Array.isArray(RESULT.rules) ? RESULT.rules : [];
			} catch (e) {
				console.error('ルール読み込みに失敗しました:', e);
				TMS_TTC_BACKGROUND.State.rules = [];
			}
			// 過去に存在したルール数と現在のルール数のうち大きい方を記録
			// 件数が減った場合に以前のインデックスのクラスを確実に除去するために使用する
			TMS_TTC_BACKGROUND.State.classCleanupCount = Math.max(
				TMS_TTC_BACKGROUND.State.classCleanupCount,
				TMS_TTC_BACKGROUND.State.rules.length
			);
			TMS_TTC_BACKGROUND.State.hasTitleRules     = TMS_TTC_BACKGROUND.State.rules.some(
				function (r) {
					// このルールを v1.4.0 形式に正規化したもの。不正なルールのときは null
					const NORM = TMS_TTC_COMMON.Funcs.NormalizeRule(r);
					return NORM && TMS_TTC_COMMON.Funcs.TrimAll(NORM.titlePattern).length > 0;
				}
			);
		},

		/**
		 * タブにマッチする最初のルールを返す。マッチしなければ null を返す
		 * URL パターンとタブ名パターンの両方が指定されている場合は AND 条件で評価する
		 * マッチ判定：配列インデックス昇順（0 が最高優先）
		 * @param {browser.tabs.Tab} tab - 評価対象のタブ
		 * @param {Array} rules - ルール配列（TcRule[]）
		 * @returns {{ rule: object, index: number }|null} マッチしたルールとインデックス、なければ null
		 */
		MatchRule: function (tab, rules) {
			// タブが無いときは、どのルールにも一致しない
			if (!tab) {
				return null;
			}
			for (let i = 0; i < rules.length; i++) {
				// 最初に一致したルールを、その位置と一緒に返す（位置が小さいほど優先）
				if (TMS_TTC_COMMON.Funcs.RuleMatchesTab(tab, rules[i])) {
					return { rule: rules[i], index: i };
				}
			}
			return null;
		},

		/**
		 * インデックスから CSS クラス名を生成する（例: "tms-ttc-rule-0"）
		 * @param {number} index - ルールのインデックス
		 * @returns {string} CSS クラス名
		 */
		MakeClassName: function (index) {
			return TMS_TTC_COMMON.Const.CSS_CLASS_PREFIX + index;
		}
	},

	// ==============================================
	// TST 連携処理
	// ==============================================
	Tst: {
		/**
		 * TST へ runtime.sendMessage を送るラッパー。TST 未インストール時のエラーは握りつぶす
		 * @param {object} payload - TST に送るメッセージ本体
		 * @returns {Promise<*>} TST の応答（失敗時は null）
		 */
		SendMessage: async function (payload) {
			try {
				return await browser.runtime.sendMessage(TMS_TTC_COMMON.Const.TST_ID, payload);
			} catch {
				// TST 未インストール/未有効時には毎回エラーになるため、ログは出さず握りつぶす
				return null;
			}
		},

		/**
		 * ルール配列から、TST に注入する CSS 文字列を生成する
		 * ブランク項目は出力しない（未指定時はブラウザの既定値に従わせる）
		 * 子タブのインデントをはみ出して背景が描画されないよう、背景色は
		 * タブ本体（.tab）ではなく内側の .background 要素に対して適用する
		 *
		 * 通常時のフォント色指定：
		 *   fontColor を `.tab.tms-ttc-rule-{n}` に対して CSS 変数 --tab-text で書き換える
		 *   これにより .label（color）/ .twisty（fill/background）/ .closebox::after（background）
		 *   の三者が fontColor 色で描画される。.label には直接 color も冗長指定する
		 *
		 * :hover / :active 時の挙動（Phase 8 改訂仕様）：
		 *   backgroundColor 指定時のみオーバーライドを出力する。fontColor の指定有無には依存しない
		 *     - 背景色：invert(bg) を .background に適用
		 *     - 前景色：反転前の bg 値を「タブ直下」の CSS 変数 --tab-text に設定することで
		 *              .label（color）/ .twisty（fill または background）/ .closebox::after（background）
		 *              の三者へ一括伝播させる。TST の .twisty/.closebox は SVG コンテキストフィルで
		 *              色を描画しているため `color` プロパティでは効かず、--tab-text の書き換えが必要
		 *              併せて .label には直接 color も指定する（TST 自身の .label スタイルが
		 *              特異度で勝るケースに備える冗長指定）
		 *   backgroundColor 未指定時はオーバーライドを出力しない（TST 既定のホバー挙動に委ねる）
		 *
		 * @param {Array} rules - ルール配列（TcRule[]）
		 * @returns {string} 注入する CSS 文字列（複数ルールを改行で結合）
		 */
		BuildCss: function (rules) {
			// タブに付けるクラス名の接頭辞
			const PREFIX = TMS_TTC_COMMON.Const.CSS_CLASS_PREFIX;
			// カラーコードを反転する関数
			const INVERT = TMS_TTC_COMMON.Funcs.InvertColor;
			// CSS の行。最後に改行でつなぐ
			const LINES  = [];
			for (let i = 0; i < rules.length; i++) {
				// CSS を作るルール
				const RULE       = rules[i];
				// このルールのタブに付けるクラス名（tms-ttc-rule-{n}）
				const CLASS_NAME = PREFIX + i;
				// このルールのタブのセレクタ
				const TAB_SEL    = `.tab.${CLASS_NAME}`;

				// 通常時 - 背景色（親 .tab ではなく .background へ。子階層のインデント漏れ防止）
				if (RULE.backgroundColor) {
					LINES.push(`${TAB_SEL} .background { background-color: ${RULE.backgroundColor}; }`);
				}

				// 通常時 - フォント色：--tab-text を書き換えることで
				// .label（color）/ .twisty（fill/background）/ .closebox::after（background）に伝播
				if (RULE.fontColor) {
					LINES.push(`${TAB_SEL} { --tab-text: ${RULE.fontColor}; }`);
				}

				// 通常時 - フォント色（.label 保険）・フォント
				const LABEL_DECLS = [];
				// フォント色があれば、.label にも直接 color を指定する
				if (RULE.fontColor) {
					LABEL_DECLS.push(`color: ${RULE.fontColor};`);
				}
				// フォントがあれば、.label に font-family を指定する
				if (RULE.fontFamily) {
					LABEL_DECLS.push(`font-family: ${RULE.fontFamily};`);
				}
				// .label に指定するものが 1 つ以上あるときだけ出す
				if (LABEL_DECLS.length > 0) {
					LINES.push(`${TAB_SEL} .label { ${LABEL_DECLS.join(' ')} }`);
				}

				// :hover / :active 時のオーバーライド
				// 仕様書 §7.2: activeBackgroundColor / activeFontColor が指定されていれば優先し、
				// 未指定時は既存の invert(bg) / bg フォールバック挙動を維持する
				const HAS_BG        = !!RULE.backgroundColor;
				// ホバー・アクティブ時の背景色の指定がある
				const HAS_ACTIVE_BG = !!RULE.activeBackgroundColor;
				// ホバー・アクティブ時のフォント色の指定がある
				const HAS_ACTIVE_FG = !!RULE.activeFontColor;

				// 背景色、ホバー・アクティブ時の背景色、フォント色のどれか 1 つでも指定があるときだけ、ホバー・アクティブ時の CSS を出す
				if (HAS_BG || HAS_ACTIVE_BG || HAS_ACTIVE_FG) {
					// ホバー時のセレクタ
					const HOVER_SEL  = `${TAB_SEL}:hover`;
					// アクティブなタブのセレクタ
					const ACTIVE_SEL = `${TAB_SEL}.active`;

					// 背景色の決定（α は維持したまま出力する。下地への事前合成はしない）
					const HOVER_BG             = HAS_ACTIVE_BG
						? RULE.activeBackgroundColor
						: (HAS_BG ? INVERT(RULE.backgroundColor) : null);
					// ホバー・アクティブ時の背景色が半透明か。背景色が無いときは false
					const HOVER_BG_TRANSLUCENT = TMS_TTC_COMMON.Funcs.IsTranslucent(HOVER_BG);

					// ホバー・アクティブ時の背景色が決まったときだけ、.background の背景を変える
					if (HOVER_BG) {
						// background-image も消して、TST のハイライト用グラデーションが残らないようにする
						LINES.push(
							`${HOVER_SEL} .background, ${ACTIVE_SEL} .background`
							+ ` { background-color: ${HOVER_BG}; background-image: none; }`
						);
					}

					// 前景色の決定
					// activeFontColor 指定時はそれを使う。なければ backgroundColor をフォールバック（既存挙動）
					const HOVER_FG = HAS_ACTIVE_FG
						? RULE.activeFontColor
						: (HAS_BG ? RULE.backgroundColor : null);

					// タブ自身に指定する CSS 変数と背景の宣言
					const TAB_VAR_DECLS = [];
					// ホバー・アクティブ時の背景色があるときだけ、TST の面の色を変える
					if (HOVER_BG) {
						// 半透明の背景色のとき
						if (HOVER_BG_TRANSLUCENT) {
							// 半透明時は TST 既定のアクティブ面を消し、サイドバー地の上に α を乗せる
							// 下地を通常背景色へ合成すると、同色＋透過だけの指定で見た目が変わらなくなる
							TAB_VAR_DECLS.push('--tab-surface-active: transparent;');
							TAB_VAR_DECLS.push('--tab-surface-hover: transparent;');
							TAB_VAR_DECLS.push('--tab-surface-active-hover: transparent;');
							TAB_VAR_DECLS.push('background-color: transparent;');
							TAB_VAR_DECLS.push('background-image: none;');
						} else {
							TAB_VAR_DECLS.push(`--tab-surface-active: ${HOVER_BG};`);
							TAB_VAR_DECLS.push(`--tab-surface-hover: ${HOVER_BG};`);
						}
					}
					// ホバー・アクティブ時の前景色があるときだけ、--tab-text を変える
					if (HOVER_FG) {
						TAB_VAR_DECLS.push(`--tab-text: ${HOVER_FG};`);
					}
					// タブ自身に指定する宣言が 1 つ以上あるときだけ出す
					if (TAB_VAR_DECLS.length > 0) {
						LINES.push(
							`${HOVER_SEL}, ${ACTIVE_SEL}`
							+ ` { ${TAB_VAR_DECLS.join(' ')} }`
						);
					}
					// 半透明の背景色のときは、tab-item-substance の背景も消す
					if (HOVER_BG && HOVER_BG_TRANSLUCENT) {
						LINES.push(
							`${HOVER_SEL} tab-item-substance, ${ACTIVE_SEL} tab-item-substance`
							+ ` { background-color: transparent; background-image: none; }`
						);
					}
					// ホバー・アクティブ時の前景色があるときは、.label にも直接 color を指定する
					if (HOVER_FG) {
						LINES.push(
							`${HOVER_SEL} .label, ${ACTIVE_SEL} .label`
							+ ` { color: ${HOVER_FG}; }`
						);
					}
				}
			}
			return LINES.join('\n');
		},

		/**
		 * TST に register-self を送信する（CSS 注入を含む）。成功有無で State.isTstReady を更新する
		 * @returns {Promise<void>}
		 */
		Register: async function () {
			// この拡張機能の manifest.json の内容。TST へ名前とアイコンを渡すのに使う
			const MANIFEST                      = browser.runtime.getManifest();
			// register-self への TST の応答。TST が無い、または有効でないときは null
			const RESULT                        = await TMS_TTC_BACKGROUND.Tst.SendMessage({
				type:           'register-self',
				name:           MANIFEST.name,
				icons:          MANIFEST.icons,
				listeningTypes: ['ready'],
				style:          TMS_TTC_BACKGROUND.Tst.BuildCss(TMS_TTC_BACKGROUND.State.rules)
			});
			TMS_TTC_BACKGROUND.State.isTstReady = (RESULT !== null);
		},

		/**
		 * タブに付与されている tms-ttc-rule-* クラスを TST から除去する
		 * 現状のルール数分のクラス名を remove-tab-state でまとめて削除する
		 * 単一タブ向け（新規タブ生成時・URL 更新時・ウィンドウ移動時の軽量経路用）
		 * 全タブ一括時は Tst.BatchRemoveAllClasses を使用する
		 * @param {number} tabId - 対象タブの ID
		 * @returns {Promise<void>}
		 */
		ClearTabState: async function (tabId) {
			// 現行ルール数と「過去の最大ルール件数」の大きい方まで走査し、
			// ルール削除後に残存する古いインデックスのクラスも確実に除去する
			const COUNT = Math.max(
				TMS_TTC_BACKGROUND.State.rules.length,
				TMS_TTC_BACKGROUND.State.classCleanupCount
			);
			// ルールが一度も無かったときは、外すクラスが無い
			if (COUNT === 0) {
				// 一度もルールが登録されていない場合は除去対象がないため何もしない
				return;
			}
			// 外すクラス名の一覧（tms-ttc-rule-0 から順に）
			const CLASS_NAMES = [];
			for (let i = 0; i < COUNT; i++) {
				CLASS_NAMES.push(TMS_TTC_BACKGROUND.Rules.MakeClassName(i));
			}
			await TMS_TTC_BACKGROUND.Tst.SendMessage({
				type:  'remove-tab-state',
				tabs:  [tabId],
				state: CLASS_NAMES
			});
		},

		/**
		 * 1タブに対してルール評価と CSS クラス適用を行う
		 * まず旧クラスを除去し、マッチするルールがあれば新クラスを付与する
		 * 新規タブ生成・URL 更新・別ウィンドウ移動時の単発経路用
		 * @param {browser.tabs.Tab} tab - 対象タブ
		 * @returns {Promise<void>}
		 */
		ApplyRuleToTab: async function (tab) {
			// タブが無い、またはタブ ID が無いときは、何もしない
			if (!tab || typeof tab.id !== 'number') {
				return;
			}
			await TMS_TTC_BACKGROUND.Tst.ClearTabState(tab.id);

			// このタブに一致したルールと位置。一致しないときは null
			const MATCH = TMS_TTC_BACKGROUND.Rules.MatchRule(tab, TMS_TTC_BACKGROUND.State.rules);
			// どのルールにも一致しないときは、クラスを付けない
			if (!MATCH) {
				return;
			}
			await TMS_TTC_BACKGROUND.Tst.SendMessage({
				type:  'add-tab-state',
				tabs:  [tab.id],
				state: TMS_TTC_BACKGROUND.Rules.MakeClassName(MATCH.index)
			});
		},

		/**
		 * 進捗情報を State に格納し、自身の他コンテキスト（popup/options）へブロードキャストする
		 * 受信側が存在しない場合に runtime.sendMessage は reject されるため catch で握りつぶす
		 * @param {object} progress - 進捗情報（stage/current/total/elapsedMs 等）
		 * @returns {Promise<void>}
		 */
		SendProgress: async function (progress) {
			TMS_TTC_BACKGROUND.State.progress = progress;
			try {
				await browser.runtime.sendMessage({ type: 'tm-progress', payload: progress });
			} catch {
				// 受信側（ポップアップ／オプションページ）が未オープンの場合、
				// Firefox は「Could not establish connection」で reject するため握りつぶす
			}
		},

		/**
		 * 全タブへのルール適用をバッチで実行する（課題1 パフォーマンス対策）
		 * 旧実装はタブ毎に remove-tab-state/add-tab-state を直列 await していたため、
		 * 約 2,000 タブで 1 分半を要していた。本実装は往復数をルール数＋1 程度に圧縮する
		 *   Phase 1: 全タブを同期的に評価し、ルール別にタブ ID をバケット化
		 *   Phase 2: 全タブへ一括 remove-tab-state（旧クラス除去）を 1 回送信
		 *   Phase 3: ルールごとに該当タブ ID 配列を add-tab-state で 1 回ずつ送信
		 * 各フェーズで進捗を SendProgress 経由でブロードキャストする
		 * @returns {Promise<void>}
		 */
		ApplyRulesToAllTabs: async function () {
			// 処理を始めた時刻（ミリ秒）。所要時間を出すのに使う
			const START_TIME = performance.now();
			// すべてのウィンドウのタブ
			const TABS       = await browser.tabs.query({});
			// タブの総数
			const TOTAL      = TABS.length;
			// 今のルールの一覧
			const RULES      = TMS_TTC_BACKGROUND.State.rules;
			// ルールの数
			const RULE_COUNT = RULES.length;
			console.log('★★★★★タブ総数：', TOTAL, '／ルール数：', RULE_COUNT);

			// Phase 1: 評価バケット化（同期処理。ここは I/O なしで高速）
			await TMS_TTC_BACKGROUND.Tst.SendProgress({
				stage:     'classifying',
				current:   0,
				total:     TOTAL,
				elapsedMs: 0
			});
			/** @type {Map<number, number[]>} ルール index → マッチしたタブ ID の配列 */
			const BUCKETS     = new Map();
			/** @type {number[]} 有効タブ ID の全リスト（remove-tab-state の送信先） */
			const ALL_TAB_IDS = [];
			for (let i = 0; i < TABS.length; i++) {
				// 評価するタブ
				const TAB = TABS[i];
				// タブが無い、またはタブ ID が無いときは飛ばす
				if (!TAB || typeof TAB.id !== 'number') {
					continue;
				}
				ALL_TAB_IDS.push(TAB.id);
				// このタブに一致したルールと位置。一致しないときは null
				const MATCH = TMS_TTC_BACKGROUND.Rules.MatchRule(TAB, RULES);
				// 一致したときだけ、そのルールのバケットへ入れる
				if (MATCH) {
					// そのルールのバケットがまだ無いときは作る
					if (!BUCKETS.has(MATCH.index)) {
						BUCKETS.set(MATCH.index, []);
					}
					BUCKETS.get(MATCH.index).push(TAB.id);
				}
			}
			await TMS_TTC_BACKGROUND.Tst.SendProgress({
				stage:     'classifying',
				current:   TOTAL,
				total:     TOTAL,
				elapsedMs: 0
			});

			// Phase 2: 全タブへ一括 remove-tab-state（旧クラスを全件除去）
			// 現行ルール数と過去最大ルール件数の大きい方まで走査対象に含める
			await TMS_TTC_BACKGROUND.Tst.SendProgress({
				stage:     'clearing',
				current:   0,
				total:     1,
				elapsedMs: 0
			});
			// タブが 1 つ以上あるときだけ、古いクラスを外す
			if (ALL_TAB_IDS.length > 0) {
				// 外すクラスの数。今のルール数と、これまでの最大のルール数の大きいほう
				const CLEANUP_COUNT = Math.max(RULE_COUNT, TMS_TTC_BACKGROUND.State.classCleanupCount);
				// ルールが一度でもあったときだけ外す
				if (CLEANUP_COUNT > 0) {
					// 外すクラス名の一覧（tms-ttc-rule-0 から順に）
					const CLASS_NAMES = [];
					for (let i = 0; i < CLEANUP_COUNT; i++) {
						CLASS_NAMES.push(TMS_TTC_BACKGROUND.Rules.MakeClassName(i));
					}
					await TMS_TTC_BACKGROUND.Tst.SendMessage({
						type:  'remove-tab-state',
						tabs:  ALL_TAB_IDS,
						state: CLASS_NAMES
					});
				}
			}
			await TMS_TTC_BACKGROUND.Tst.SendProgress({
				stage:     'clearing',
				current:   1,
				total:     1,
				elapsedMs: 0
			});

			// Phase 3: ルール毎に add-tab-state を 1 回ずつ送信
			for (let i = 0; i < RULE_COUNT; i++) {
				await TMS_TTC_BACKGROUND.Tst.SendProgress({
					stage:     'applying',
					current:   i,
					total:     RULE_COUNT,
					elapsedMs: 0
				});
				// このルールに一致したタブ ID。一致したタブが無いときは undefined
				const TAB_IDS = BUCKETS.get(i);
				// 一致したタブが 1 つ以上あるときだけ送る
				if (TAB_IDS && TAB_IDS.length > 0) {
					await TMS_TTC_BACKGROUND.Tst.SendMessage({
						type:  'add-tab-state',
						tabs:  TAB_IDS,
						state: TMS_TTC_BACKGROUND.Rules.MakeClassName(i)
					});
				}
			}

			// 完了通知。elapsedMs は整数丸めしてログと UI 表示の両方に使う
			const ELAPSED_MS = Math.round(performance.now() - START_TIME);
			console.log('★★★★★完了（タブ総数／所要ms）：', TOTAL, '/', ELAPSED_MS);
			await TMS_TTC_BACKGROUND.Tst.SendProgress({
				stage:     'completed',
				current:   TOTAL,
				total:     TOTAL,
				elapsedMs: ELAPSED_MS
			});
		}
	},

	// ==============================================
	// イベントハンドラ
	// ==============================================
	Handlers: {
		/**
		 * browser.tabs.onCreated ハンドラ。新規タブに即座にルール適用
		 * @param {browser.tabs.Tab} tab - 新規作成されたタブ
		 */
		OnTabCreated: function (tab) {
			TMS_TTC_BACKGROUND.Tst.ApplyRuleToTab(tab);
		},

		/**
		 * browser.tabs.onUpdated ハンドラ。URL 変更時、またはタブ名ルール存在時の title 変更時に再評価
		 * @param {number} tabId - タブ ID
		 * @param {object} changeInfo - 変更情報
		 * @param {browser.tabs.Tab} tab - 更新後のタブ
		 */
		OnTabUpdated: function (tabId, changeInfo, tab) {
			// URL が変わった
			const URL_CHANGED   = changeInfo.url !== undefined;
			// タブ名が変わり、かつタブ名のルールがある。タブ名のルールが無いときは、タブ名の変化を無視する
			const TITLE_CHANGED = changeInfo.title !== undefined
				&& TMS_TTC_BACKGROUND.State.hasTitleRules;
			// URL もタブ名も、見る必要のある変化が無いときは、何もしない
			if (!URL_CHANGED && !TITLE_CHANGED) {
				return;
			}
			TMS_TTC_BACKGROUND.Tst.ApplyRuleToTab(tab);
		},

		/**
		 * browser.tabs.onAttached ハンドラ
		 * 別ウィンドウへタブが移動した際に TST 側のタブ状態（tms-ttc-rule-* クラス）が
		 * リセットされるため、移動後のタブに対してルールを再評価・再適用する
		 * 第2引数の attachInfo（newWindowId / newPosition）は本処理では不要なため受け取らない
		 * @param {number} tabId - 移動したタブの ID
		 * @returns {Promise<void>}
		 */
		OnTabAttached: async function (tabId) {
			try {
				// 移動したタブ
				const TAB = await browser.tabs.get(tabId);
				await TMS_TTC_BACKGROUND.Tst.ApplyRuleToTab(TAB);
			} catch {
				// タブが即座に閉じられた等で取得失敗した場合は何もしない
			}
		},

		/**
		 * browser.runtime.onMessageExternal ハンドラ（TST からのメッセージ）
		 * type=`ready` 受信時（TST 再起動時）に再初期化する
		 * @param {object} message - メッセージ本体
		 * @param {object} sender - 送信元情報
		 */
		OnTstMessage: function (message, sender) {
			// TST 以外からのメッセージは無視する
			if (sender.id !== TMS_TTC_COMMON.Const.TST_ID) {
				return;
			}
			// TST の準備ができた（TST が再起動・再読み込みされた）
			if (message.type === 'ready') {
				// TST が再起動／再ロードされた場合は再初期化（CSS 再注入＋全タブ再適用）
				TMS_TTC_BACKGROUND.Init();
			}
		},

		/**
		 * browser.runtime.onMessage ハンドラ（自身の他コンテキスト＝popup/options からのメッセージ）
		 * type='tm-get-progress' 受信時は State.progress を返す
		 * ポップアップ／オプションページが後から開かれた場合にも現在の進捗を復元できるよう、
		 * sendResponse ではなく Promise を返すスタイルで実装する（Firefox MV3 推奨形式）
		 * @param {object} message - メッセージ本体
		 * @returns {Promise<object>|undefined} 応答 Promise（type が未対応なら undefined）
		 */
		OnRuntimeMessage: function (message) {
			// メッセージが無い、またはオブジェクトでないときは、応答しない
			if (!message || typeof message !== 'object') {
				return undefined;
			}
			// 進捗を問い合わせてきたときは、今の進捗を返す
			if (message.type === 'tm-get-progress') {
				return Promise.resolve(TMS_TTC_BACKGROUND.State.progress);
			}
			return undefined;
		},

		/**
		 * browser.storage.onChanged ハンドラ。rules の変更を検知したら再適用
		 * @param {object} changes - 変更内容
		 * @param {string} areaName - ストレージ領域名（'sync' / 'local' 等）
		 * @returns {Promise<void>}
		 */
		OnStorageChanged: async function (changes, areaName) {
			// storage.sync 以外の変更は無視する
			if (areaName !== 'sync') {
				return;
			}
			// ルール以外の変更は無視する
			if (!changes.rules) {
				return;
			}
			await TMS_TTC_BACKGROUND.Rules.Load();
			await TMS_TTC_BACKGROUND.Tst.Register();
			await TMS_TTC_BACKGROUND.Tst.ApplyRulesToAllTabs();
		}
	},

	/**
	 * バックグラウンドスクリプトのエントリーポイント
	 * 各種イベントリスナー登録 → ルール読み込み → TST 登録 → 全タブ適用 の順で実行
	 * TST ready イベント受信時にも再実行される
	 * @returns {Promise<void>}
	 */
	Init: async function () {
		// イベントリスナー登録（addListener は同一関数参照なら冪等なので、再 Init 時に重複登録されない）
		browser.tabs.onCreated.addListener(TMS_TTC_BACKGROUND.Handlers.OnTabCreated);
		browser.tabs.onUpdated.addListener(TMS_TTC_BACKGROUND.Handlers.OnTabUpdated);
		browser.tabs.onAttached.addListener(TMS_TTC_BACKGROUND.Handlers.OnTabAttached);
		browser.runtime.onMessageExternal.addListener(TMS_TTC_BACKGROUND.Handlers.OnTstMessage);
		browser.runtime.onMessage.addListener(TMS_TTC_BACKGROUND.Handlers.OnRuntimeMessage);
		browser.storage.onChanged.addListener(TMS_TTC_BACKGROUND.Handlers.OnStorageChanged);

		// ルール読み込み → TST 登録 → 全タブ適用
		await TMS_TTC_BACKGROUND.Rules.Load();
		await TMS_TTC_BACKGROUND.Tst.Register();
		await TMS_TTC_BACKGROUND.Tst.ApplyRulesToAllTabs();
	}
};

// 意図しない変更を防ぐためにメソッド群を凍結
DeepFreeze(TMS_TTC_BACKGROUND.Rules);
DeepFreeze(TMS_TTC_BACKGROUND.Tst);
DeepFreeze(TMS_TTC_BACKGROUND.Handlers);

// State は値の変更を許可するため、シールする（プロパティ追加は NG だが、値の変更は可）
Object.seal(TMS_TTC_BACKGROUND.State);

// トップレベルの名前空間を凍結し、新たなプロパティの追加などを防ぐ
Object.freeze(TMS_TTC_BACKGROUND);

// バックグラウンド初期化を開始
TMS_TTC_BACKGROUND.Init();
