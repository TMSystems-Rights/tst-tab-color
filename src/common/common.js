/**
 * @file tst-tab-color - common.js
 * @description
 * background・ポップアップ・オプションの各ページで共有する定数と関数
 * 各ページで、ほかのスクリプトより先に読み込む
 */

/** 各ページで共有する定数と関数をまとめた名前空間 */
const TMS_TTC_COMMON = {

	// 共通定数を定義する場所
	Const: {
		/** Tree Style TabのアプリケーションID */
		TST_ID:           'treestyletab@piro.sakura.ne.jp',
		/** タブに付与する CSS クラスの接頭辞（実際は tms-ttc-rule-0, tms-ttc-rule-1 ... の形式で付与される） */
		CSS_CLASS_PREFIX: 'tms-ttc-rule-'
	},

	// 共通関数を定義する場所
	Funcs: {
		/**
		 * 国際化メッセージを取得するショートカット関数
		 * @param {string} key - messages.jsonに定義されたキー
		 * @param {string|string[]} [substitutions] - メッセージ内のプレースホルダを置き換える文字列
		 * @returns {string} 取得したメッセージ（失敗時は key 文字列をそのまま返す）
		 */
		GetMsg: function (key, substitutions) {
			try {
				// substitutionsが未定義なら空配列、文字列なら配列化、配列ならそのまま使う
				const SUBS = !substitutions ? [] : (Array.isArray(substitutions) ? substitutions : [substitutions]);
				return browser.i18n.getMessage(key, SUBS);
			} catch (e) {
				console.error(`i18nキー "${key}" の取得に失敗しました。`, e);
				return key;
			}
		},

		/**
		 * HTMLドキュメント内の国際化テキストを動的に設定する
		 */
		SetDocumentLocale: function () {
			// 翻訳したメッセージを返す関数
			const GET_MSG = this.GetMsg; // this経由で同じオブジェクト内の関数を呼び出す

			// data-i18n属性を持つすべての要素にテキストを設定
			document.querySelectorAll('[data-i18n]').forEach(elem => {
				// この要素の data-i18n 属性の値（messages.json のキー）
				const KEY  = elem.getAttribute('data-i18n');
				// 翻訳した文言
				const TEXT = GET_MSG(KEY);

				// data-i18n-placeholder を持つ入力欄は、プレースホルダへ入れる
				if (elem.hasAttribute('data-i18n-placeholder')) {
					elem.placeholder = TEXT;
					// value 属性を持つ部品（ボタンなど）は、値へ入れる
				} else if (elem.hasAttribute('value')) {
					elem.value = TEXT;
				} else {
					elem.textContent = TEXT;
				}
			});

			// ページタイトルを設定
			const TITLE_ELEM = document.querySelector('title[data-i18n]');
			// data-i18n を持つ title 要素があるときだけ、ページのタイトルを設定する
			if (TITLE_ELEM) {
				// title 要素の data-i18n 属性の値
				const KEY      = TITLE_ELEM.getAttribute('data-i18n');
				document.title = GET_MSG(KEY);
			}
		},

		/**
		 * UUID（v4）を生成して返す。ルール ID の採番等に使用する
		 * @returns {string} ハイフン区切りの UUID 文字列（例: "b1c2d3e4-...-..."）
		 */
		GenerateUUID: function () {
			return crypto.randomUUID();
		},

		/**
		 * カラーコードの RGB チャンネルを反転（255 − n）して返す。α チャンネルは維持する
		 * #rgb / #rgba / #rrggbb / #rrggbbaa の 4 形式に対応
		 * :hover / :active 時の反転色生成に使用する（機能設計書 §6.2）
		 * @param {string} hex - カラーコード文字列（4 形式いずれか）
		 * @returns {string} 反転後のカラーコード。α なし → #rrggbb、α あり → #rrggbbaa。不正時は入力値をそのまま返す
		 */
		InvertColor: function (hex) {
			// カラーコードを文字列にしたもの
			const S   = String(hex);
			// 16 進 2 桁の RGB チャンネルの配列を、反転した 16 進の文字列にする関数
			const INV = cs => cs.map(c => (255 - parseInt(c, 16)).toString(16).padStart(2, '0')).join('');

			// #rgb
			const M3 = S.match(/^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/);
			// #rgb に合ったときは、各桁を 2 桁に広げて反転する
			if (M3) {
				return '#' + INV([M3[1]+M3[1], M3[2]+M3[2], M3[3]+M3[3]]);
			}
			// #rgba
			const M4 = S.match(/^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/);
			// #rgba に合ったときは、RGB だけ反転し、α はそのまま付ける
			if (M4) {
				return '#' + INV([M4[1]+M4[1], M4[2]+M4[2], M4[3]+M4[3]]) + M4[4]+M4[4];
			}
			// #rrggbb
			const M6 = S.match(/^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/);
			// #rrggbb に合ったときは、そのまま反転する
			if (M6) {
				return '#' + INV([M6[1], M6[2], M6[3]]);
			}
			// #rrggbbaa
			const M8 = S.match(/^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/);
			// #rrggbbaa に合ったときは、RGB だけ反転し、α はそのまま付ける
			if (M8) {
				return '#' + INV([M8[1], M8[2], M8[3]]) + M8[4];
			}
			return hex;
		},

		/**
		 * カラーコードを RGBA 成分に分解する
		 * #rgb / #rgba / #rrggbb / #rrggbbaa の 4 形式に対応
		 * @param {string} hex - カラーコード文字列（4 形式いずれか）
		 * @returns {{ r: number, g: number, b: number, a: number }|null}
		 *          r/g/b は 0〜255、a は 0〜1。不正時は null
		 */
		ParseColor: function (hex) {
			// カラーコードを文字列にしたもの
			const S  = String(hex);
			// 16 進の文字列を数値（0〜255）にする関数
			const CH = (h) => parseInt(h, 16);

			// #rgb
			const M3 = S.match(/^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/);
			// #rgb に合ったときは、各桁を 2 桁に広げて読む。α は 1
			if (M3) {
				return { r: CH(M3[1]+M3[1]), g: CH(M3[2]+M3[2]), b: CH(M3[3]+M3[3]), a: 1 };
			}
			// #rgba
			const M4 = S.match(/^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/);
			// #rgba に合ったときは、α を 0〜1 にして読む
			if (M4) {
				return {
					r: CH(M4[1]+M4[1]),
					g: CH(M4[2]+M4[2]),
					b: CH(M4[3]+M4[3]),
					a: CH(M4[4]+M4[4]) / 255
				};
			}
			// #rrggbb
			const M6 = S.match(/^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/);
			// #rrggbb に合ったときは、そのまま読む。α は 1
			if (M6) {
				return { r: CH(M6[1]), g: CH(M6[2]), b: CH(M6[3]), a: 1 };
			}
			// #rrggbbaa
			const M8 = S.match(/^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/);
			// #rrggbbaa に合ったときは、α を 0〜1 にして読む
			if (M8) {
				return { r: CH(M8[1]), g: CH(M8[2]), b: CH(M8[3]), a: CH(M8[4]) / 255 };
			}
			return null;
		},

		/**
		 * カラーコードが半透明（α < 1）かどうかを返す。不正値は false
		 * @param {string} hex - カラーコード文字列（4 形式いずれか）
		 * @returns {boolean} 半透明なら true
		 */
		IsTranslucent: function (hex) {
			// 分解した RGBA。不正なカラーコードのときは null
			const C = TMS_TTC_COMMON.Funcs.ParseColor(hex);
			return !!(C && C.a < 1);
		},

		/**
		 * 文字列の前後から半角空白（\s）と全角空白（U+3000）を除去する
		 * 既存の String.prototype.trim() は半角空白系のみ除去するため、全角空白を残す不整合を解消する目的で追加した
		 * @param {string} s - 対象文字列（null/undefined は空文字扱い）
		 * @returns {string} trim 後の文字列
		 */
		TrimAll: function (s) {
			return String(s ?? '').replace(/^[\s\u3000]+|[\s\u3000]+$/g, '');
		},

		/**
		 * 文字列がパターンにマッチするか判定する
		 * @param {string} target - 評価対象文字列
		 * @param {string} pattern - パターン文字列
		 * @param {string} type - 種別（'prefix' | 'contains' | 'regexp'）
		 * @returns {boolean} マッチすれば true
		 */
		MatchString: function (target, pattern, type) {
			// 評価する文字列。target が無いときは空文字
			const T = target || '';
			// 前方一致
			if (type === 'prefix') {
				return T.startsWith(pattern);
			}
			// 部分一致
			if (type === 'contains') {
				return T.includes(pattern);
			}
			// 正規表現。パターンが正規表現として不正なときは、一致しないものとする
			if (type === 'regexp') {
				try {
					return new RegExp(pattern).test(T);
				} catch {
					return false;
				}
			}
			return false;
		},

		/**
		 * ルールオブジェクトを v1.4.0 形式（urlPattern / titlePattern 分離）に正規化する
		 * v1.3.0 の matchTarget + pattern、v1.2.0 以前の pattern のみも読み取り可能
		 * @param {object} rule - ストレージ上のルールオブジェクト
		 * @returns {object|null} 正規化後のルール（不正時は null）
		 */
		NormalizeRule: function (rule) {
			// ルールが無い、またはオブジェクトでないときは、正規化できない
			if (!rule || typeof rule !== 'object') {
				return null;
			}
			// v1.4.0 形式のルール。パターンは下で、元のルールの形式に合わせて入れる
			const NORMALIZED = {
				id:                    rule.id,
				name:                  rule.name || '',
				urlPattern:            '',
				urlPatternType:        'prefix',
				titlePattern:          '',
				titlePatternType:      'prefix',
				fontFamily:            rule.fontFamily            || '',
				fontColor:             rule.fontColor             || '',
				backgroundColor:       rule.backgroundColor       || '',
				activeFontColor:       rule.activeFontColor       || '',
				activeBackgroundColor: rule.activeBackgroundColor || ''
			};

			// v1.4.0 形式（urlPattern か titlePattern を持つ）のときは、そのまま写す
			if ('urlPattern' in rule || 'titlePattern' in rule) {
				NORMALIZED.urlPattern       = rule.urlPattern       || '';
				NORMALIZED.urlPatternType   = rule.urlPatternType   || 'prefix';
				NORMALIZED.titlePattern     = rule.titlePattern     || '';
				NORMALIZED.titlePatternType = rule.titlePatternType || 'prefix';
				return NORMALIZED;
			}

			// v1.3.0 形式でタブ名を対象にしていたときは、pattern をタブ名のパターンへ入れる。それ以外は URL のパターンへ入れる
			if (rule.matchTarget === 'title') {
				NORMALIZED.titlePattern     = rule.pattern     || '';
				NORMALIZED.titlePatternType = rule.patternType || 'prefix';
			} else {
				NORMALIZED.urlPattern     = rule.pattern     || '';
				NORMALIZED.urlPatternType = rule.patternType || 'prefix';
			}
			return NORMALIZED;
		},

		/**
		 * 正規化済みルールがタブにマッチするか判定する（URL とタブ名は AND 結合）
		 * @param {browser.tabs.Tab} tab - 評価対象タブ
		 * @param {object} rule - ルールオブジェクト（未正規化可）
		 * @returns {boolean} マッチすれば true
		 */
		RuleMatchesTab: function (tab, rule) {
			// 正規化したルール。不正なルールのときは null
			const R        = TMS_TTC_COMMON.Funcs.NormalizeRule(rule);
			// ルールが不正、またはタブが無いときは、一致しない
			if (!R || !tab) {
				return false;
			}
			// 前後の空白を除いた URL のパターン。空文字のときは URL を見ない
			const URL_PAT   = TMS_TTC_COMMON.Funcs.TrimAll(R.urlPattern);
			// 前後の空白を除いたタブ名のパターン。空文字のときはタブ名を見ない
			const TITLE_PAT = TMS_TTC_COMMON.Funcs.TrimAll(R.titlePattern);

			// パターンがどちらも空のルールは、どのタブにも一致させない
			if (!URL_PAT && !TITLE_PAT) {
				return false;
			}
			// URL のパターンがあり、URL が一致しない
			if (URL_PAT && !TMS_TTC_COMMON.Funcs.MatchString(tab.url || '', URL_PAT, R.urlPatternType)) {
				return false;
			}
			// タブ名のパターンがあり、タブ名が一致しない
			if (TITLE_PAT && !TMS_TTC_COMMON.Funcs.MatchString(tab.title || '', TITLE_PAT, R.titlePatternType)) {
				return false;
			}
			return true;
		}
	}
};

/**
 * オブジェクトを再帰的に（深く）凍結する関数 (ESLint no-prototype-builtins 対応版)
 * @param {object} object 凍結したいオブジェクト
 * @returns {object} 凍結されたオブジェクト
 */
function DeepFreeze(object) {
	// null、オブジェクト以外、凍結済みの値は、そのまま返す
	if (object === null || typeof object !== 'object' || Object.isFrozen(object)) {
		return object;
	}

	// for...in の代わりに、自身のプロパティのみを列挙する Object.keys を使うとより安全
	for (const KEY of Object.keys(object)) {
		// プロパティの値がオブジェクトなら再帰的に凍結
		DeepFreeze(object[KEY]);
	}

	return Object.freeze(object);
}

// 自作「DeepFreeze」関数をつかって、深い凍結を行う
// この場合、下記記載のオブジェクト含め、配下（最下層までのすべて）を「凍結」する（プロパティの追加・削除・値の変更がすべて禁止）
DeepFreeze(TMS_TTC_COMMON.Funcs);
DeepFreeze(TMS_TTC_COMMON.Const);

// (推奨)TMS_TTC_COMMONのトップレベル自体も保護する
// これにより、TMS_TTC_COMMON.NewNamespace = {} のような意図しない名前空間の追加や、
// プロパティの上書きを防ぐことが可能
// ここではfreezeを使い、トップレベルの構造を完全に固定する
// （いまの構造なら上記でfreezeしてるので大丈夫なはずだけど、保険の意味とあくまでコードサンプルとして記述しておく）
Object.freeze(TMS_TTC_COMMON);
