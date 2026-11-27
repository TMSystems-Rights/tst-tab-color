/**
 * @file tst-tab-color - options.js
 * @description
 * オプションページ（ルール設定画面）のロジック
 * ルールの登録・更新・削除・D&D 並び替え・カラーピッカー連動を担う
 * Phase 7 仕様：登録／更新／削除／並び替えは即時 storage.sync へ反映する
 * （従来の独立「保存」ボタンは廃止）。バックグラウンド側が onChanged を検知して再適用する
 */

const TMS_TTC_OPTIONS = {

	// ==============================================
	// グローバルな状態管理
	// ==============================================
	State: {
		/** @type {Array} 編集中のルール一覧（TcRule[]）。更新時に即 storage.sync へ反映 */
		rules:           [],
		/** @type {number} D&D 中のドラッグ元行インデックス。未ドラッグ時は -1 */
		dragSrcIndex:    -1,
		/** @type {'add'|'edit'} フォームの現在モード。'add'=新規登録、'edit'=既存ルール更新 */
		mode:            'add',
		/**
		 * @type {number} 更新モード時の対象ルールのインデックス。add モード時は -1
		 * 削除・D&D で対象ルールの位置が変わった場合は追従して更新する
		 */
		editingIndex:    -1,
		/**
		 * @type {object|null} 更新モード開始時のルール値のコピー
		 * キャンセル時に入力欄を「変更前の値」へ復元するために使用する
		 * 更新モード中に対象ルール自体が削除された場合は null に戻す
		 */
		editingSnapshot: null,
		/**
		 * @type {'dark'|'light'} 現在のテーマ設定。既定は 'dark'（初回読込時の
		 * 描画フラッシュ抑止のため）。storage.local の 'theme' キーで永続化する
		 */
		theme:           'dark',
		/**
		 * @type {boolean} フォームがユーザー操作によって変更されているか否か
		 * ユーザー入力があると true、ClearForm / PopulateFormFromRule / OnAddRule 成功 / OnCancel で false にリセット
		 * 複写ボタン押下時に true の場合のみ確認ダイアログを表示する
		 */
		formDirty:       false
	},

	// ==============================================
	// DOM要素の参照（Init 実行時に一括取得）
	// ==============================================
	Elements: {
		/** @type {HTMLInputElement|null} パターン名のテキストボックス */
		txtName:           null,
		/** @type {HTMLInputElement|null} URLパターンのテキストボックス */
		txtUrlPattern:     null,
		/** @type {HTMLInputElement|null} URLパターン: 前方一致ラジオ */
		radUrlPrefix:      null,
		/** @type {HTMLInputElement|null} URLパターン: 部分一致ラジオ */
		radUrlContains:    null,
		/** @type {HTMLInputElement|null} URLパターン: 正規表現ラジオ */
		radUrlRegexp:      null,
		/** @type {HTMLInputElement|null} タブ名キーワードのテキストボックス */
		txtTitlePattern:   null,
		/** @type {HTMLInputElement|null} タブ名: 前方一致ラジオ */
		radTitlePrefix:    null,
		/** @type {HTMLInputElement|null} タブ名: 部分一致ラジオ */
		radTitleContains:  null,
		/** @type {HTMLInputElement|null} タブ名: 正規表現ラジオ */
		radTitleRegexp:    null,
		/** @type {HTMLInputElement|null} フォント名テキストボックス */
		txtFont:           null,
		/** @type {HTMLInputElement|null} フォント色テキストボックス */
		txtFontColor:           null,
		/** @type {HTMLInputElement|null} フォント色カラーピッカー */
		colorFont:              null,
		/** @type {HTMLInputElement|null} フォント色αスライダー */
		rangeFont:              null,
		/** @type {HTMLElement|null} フォント色α数値ラベル */
		alphaFontLabel:         null,
		/** @type {HTMLInputElement|null} 背景色テキストボックス */
		txtBgColor:             null,
		/** @type {HTMLInputElement|null} 背景色カラーピッカー */
		colorBg:                null,
		/** @type {HTMLInputElement|null} 背景色αスライダー */
		rangeBg:                null,
		/** @type {HTMLElement|null} 背景色α数値ラベル */
		alphaBgLabel:           null,
		/** @type {HTMLInputElement|null} アクティブ時フォント色テキストボックス */
		txtActiveFontColor:     null,
		/** @type {HTMLInputElement|null} アクティブ時フォント色カラーピッカー */
		colorActiveFont:        null,
		/** @type {HTMLInputElement|null} アクティブ時フォント色αスライダー */
		rangeActiveFont:        null,
		/** @type {HTMLElement|null} アクティブ時フォント色α数値ラベル */
		alphaActiveFontLabel:   null,
		/** @type {HTMLInputElement|null} アクティブ時背景色テキストボックス */
		txtActiveBgColor:       null,
		/** @type {HTMLInputElement|null} アクティブ時背景色カラーピッカー */
		colorActiveBg:          null,
		/** @type {HTMLInputElement|null} アクティブ時背景色αスライダー */
		rangeActiveBg:          null,
		/** @type {HTMLElement|null} アクティブ時背景色α数値ラベル */
		alphaActiveBgLabel:     null,
		/** @type {HTMLElement|null} フォントプレビューエリア */
		fontPreview:            null,
		/** @type {HTMLElement|null} フォントプレビューテキスト */
		fontPreviewText:        null,
		/** @type {HTMLButtonElement|null} 主ボタン（追加モード=「新規登録」／更新モード=「更新」） */
		btnAdd:            null,
		/** @type {HTMLButtonElement|null} キャンセルボタン */
		btnCancel:         null,
		/** @type {HTMLElement|null} エラー・成功メッセージ表示エリア */
		msgError:          null,
		/** @type {HTMLElement|null} ルール一覧 tbody */
		ruleList:          null,
		/** @type {HTMLElement|null} フォームセクションの <h2>（モードに応じて「ルール追加／更新」表示を切替） */
		sectionFormHeader: null,
		/** @type {HTMLInputElement|null} テーマ切替スイッチ（checked=ダーク、unchecked=ライト） */
		chkTheme:          null,
		/** @type {HTMLElement|null} 進捗表示エリア（全タブ適用中のみ表示、stage=idle 時は非表示） */
		progressContainer: null,
		/** @type {HTMLElement|null} 進捗テキスト（ステージ別の説明文） */
		progressText:      null,
		/** @type {HTMLElement|null} 進捗バー（width を % で制御） */
		progressBar:       null,

		/**
		 * DOM要素の参照を一括取得して各プロパティに格納する
		 * @returns {void}
		 */
		Init: function () {
			this.txtName              = document.getElementById('tmsTtcTxtName');
			this.txtUrlPattern        = document.getElementById('tmsTtcTxtUrlPattern');
			this.radUrlPrefix         = document.getElementById('tmsTtcRadUrlPrefix');
			this.radUrlContains       = document.getElementById('tmsTtcRadUrlContains');
			this.radUrlRegexp         = document.getElementById('tmsTtcRadUrlRegexp');
			this.txtTitlePattern      = document.getElementById('tmsTtcTxtTitlePattern');
			this.radTitlePrefix       = document.getElementById('tmsTtcRadTitlePrefix');
			this.radTitleContains     = document.getElementById('tmsTtcRadTitleContains');
			this.radTitleRegexp       = document.getElementById('tmsTtcRadTitleRegexp');
			this.txtFont              = document.getElementById('tmsTtcTxtFont');
			this.txtFontColor         = document.getElementById('tmsTtcTxtFontColor');
			this.colorFont            = document.getElementById('tmsTtcColorFont');
			this.rangeFont            = document.getElementById('tmsTtcRangeFont');
			this.alphaFontLabel       = document.getElementById('tmsTtcAlphaFontLabel');
			this.txtBgColor           = document.getElementById('tmsTtcTxtBgColor');
			this.colorBg              = document.getElementById('tmsTtcColorBg');
			this.rangeBg              = document.getElementById('tmsTtcRangeBg');
			this.alphaBgLabel         = document.getElementById('tmsTtcAlphaBgLabel');
			this.txtActiveFontColor   = document.getElementById('tmsTtcTxtActiveFontColor');
			this.colorActiveFont      = document.getElementById('tmsTtcColorActiveFont');
			this.rangeActiveFont      = document.getElementById('tmsTtcRangeActiveFont');
			this.alphaActiveFontLabel = document.getElementById('tmsTtcAlphaActiveFontLabel');
			this.txtActiveBgColor     = document.getElementById('tmsTtcTxtActiveBgColor');
			this.colorActiveBg        = document.getElementById('tmsTtcColorActiveBg');
			this.rangeActiveBg        = document.getElementById('tmsTtcRangeActiveBg');
			this.alphaActiveBgLabel   = document.getElementById('tmsTtcAlphaActiveBgLabel');
			this.fontPreview          = document.getElementById('tmsTtcFontPreview');
			this.fontPreviewText      = document.getElementById('tmsTtcFontPreviewText');
			this.btnAdd               = document.getElementById('tmsTtcBtnAdd');
			this.btnCancel            = document.getElementById('tmsTtcBtnCancel');
			this.msgError             = document.getElementById('tmsTtcMsgError');
			this.ruleList             = document.getElementById('tmsTtcRuleList');
			this.sectionFormHeader    = document.getElementById('tmsTtcSectionFormHeader');
			this.chkTheme             = document.getElementById('tmsTtcChkTheme');
			this.progressContainer    = document.getElementById('tmsTtcProgressContainer');
			this.progressText         = document.getElementById('tmsTtcProgressText');
			this.progressBar          = document.getElementById('tmsTtcProgressBar');
		}
	},

	// ==============================================
	// バリデーション
	// ==============================================
	Validation: {
		/**
		 * パターン名のバリデーション。必須・50文字以下・重複チェックを行う
		 * @param {string} name - パターン名文字列（trim 前）
		 * @param {number} editingIndex - 更新モード時の対象インデックス（追加モード時は -1）
		 * @returns {{valid: boolean, message: string}} 検証結果（invalid 時はエラーメッセージ付き）
		 */
		ValidateName: function (name, editingIndex) {
			// 前後の半角・全角の空白を除く関数
			const TRIM_ALL = TMS_TTC_COMMON.Funcs.TrimAll;
			// 前後の空白を除いたパターン名
			const TRIMMED  = TRIM_ALL(name);
			// パターン名が空
			if (TRIMMED.length === 0) {
				return { valid: false, message: TMS_TTC_COMMON.Funcs.GetMsg('errorNameEmpty') };
			}
			// パターン名が 50 文字を超える
			if (TRIMMED.length > 50) {
				return { valid: false, message: TMS_TTC_COMMON.Funcs.GetMsg('errorNameTooLong') };
			}
			// 重なりを調べるための、小文字にしたパターン名
			const LOWER_TRIMMED = TRIMMED.toLowerCase();
			// 登録済みのルールの一覧
			const RULES         = TMS_TTC_OPTIONS.State.rules;
			for (let i = 0; i < RULES.length; i++) {
				// 更新中のルール自身とは比べない
				if (i === editingIndex) {
					continue;
				}
				// ほかのルールに、大文字と小文字を区別せずに同じ名前がある
				if (TRIM_ALL(RULES[i].name || '').toLowerCase() === LOWER_TRIMMED) {
					return { valid: false, message: TMS_TTC_COMMON.Funcs.GetMsg('errorNameDuplicate') };
				}
			}
			return { valid: true, message: '' };
		},

		/**
		 * URLパターンのバリデーション。必須チェックと正規表現構文チェックを行う
		 * @param {string} pattern - URLパターン文字列
		 * @param {string} type - パターン種別（'prefix' | 'contains' | 'regexp'）
		 * @returns {{valid: boolean, message: string}} 検証結果（invalid 時はエラーメッセージ付き）
		 */
		ValidatePattern: function (pattern, type) {
			// パターンが無い、または空白だけ
			if (!pattern || TMS_TTC_COMMON.Funcs.TrimAll(pattern).length === 0) {
				return { valid: false, message: TMS_TTC_COMMON.Funcs.GetMsg('errorPatternEmpty') };
			}
			// 正規表現のときは、正規表現として読めるかを確かめる
			if (type === 'regexp') {
				try {
					// 正規表現として構文解釈できるか検証（結果自体は破棄）
					void new RegExp(pattern);
				} catch {
					return { valid: false, message: TMS_TTC_COMMON.Funcs.GetMsg('errorInvalidRegexp') };
				}
			}
			return { valid: true, message: '' };
		},

		/**
		 * URL パターンとタブ名パターンをまとめてバリデーションする
		 * 少なくとも一方は必須。入力がある側のみ構文チェックを行う
		 * @param {string} urlPattern - URLパターン
		 * @param {string} urlType - URL種別
		 * @param {string} titlePattern - タブ名パターン
		 * @param {string} titleType - タブ名種別
		 * @returns {{valid: boolean, message: string, field: 'both'|'url'|'title'|''}} 検証結果
		 */
		ValidateRulePatterns: function (urlPattern, urlType, titlePattern, titleType) {
			// 前後の空白を除いた URL のパターン
			const URL_TRIM   = TMS_TTC_COMMON.Funcs.TrimAll(urlPattern);
			// 前後の空白を除いたタブ名のパターン
			const TITLE_TRIM = TMS_TTC_COMMON.Funcs.TrimAll(titlePattern);

			// URL とタブ名のパターンが、どちらも空
			if (!URL_TRIM && !TITLE_TRIM) {
				return {
					valid:   false,
					message: TMS_TTC_COMMON.Funcs.GetMsg('errorPatternBothEmpty'),
					field:   'both'
				};
			}
			// URL のパターンがあるときだけ、URL のパターンを確かめる
			if (URL_TRIM) {
				// URL のパターンを確かめた結果
				const URL_RESULT = TMS_TTC_OPTIONS.Validation.ValidatePattern(URL_TRIM, urlType);
				// URL のパターンが正しくない
				if (!URL_RESULT.valid) {
					return { valid: false, message: URL_RESULT.message, field: 'url' };
				}
			}
			// タブ名のパターンがあるときだけ、タブ名のパターンを確かめる
			if (TITLE_TRIM) {
				// タブ名のパターンを確かめた結果
				const TITLE_RESULT = TMS_TTC_OPTIONS.Validation.ValidatePattern(TITLE_TRIM, titleType);
				// タブ名のパターンが正しくない
				if (!TITLE_RESULT.valid) {
					return { valid: false, message: TITLE_RESULT.message, field: 'title' };
				}
			}
			return { valid: true, message: '', field: '' };
		},

		/**
		 * カラーコードの形式チェック。#rgb / #rgba / #rrggbb / #rrggbbaa の 4 形式を許容。ブランクは有効
		 * @param {string} value - カラーコード文字列（空文字可）
		 * @returns {boolean} true: 有効 / false: 不正
		 */
		ValidateColor: function (value) {
			// 未入力（空文字、null、undefined）は、正しい値とみなす
			if (value === '' || value === null || value === undefined) {
				return true;
			}
			return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value);
		},

		/**
		 * カラーコードの RGB 部分のみを #rrggbb 形式で返す（カラーピッカー設定用）
		 * #rgb / #rgba → #rrggbb、#rrggbb / #rrggbbaa → #rrggbb（上位6桁）。不正値はそのまま返す
		 * @param {string} value - カラーコード文字列（4 形式いずれか）
		 * @returns {string} #rrggbb 形式の RGB 部分
		 */
		NormalizeColorToHex6: function (value) {
			// カラーコードを文字列にしたもの
			const S  = String(value);
			// #rgb / #rgba → #rrggbb
			const M3 = S.match(/^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])/);
			// #rgb か #rgba のときは、RGB の各桁を 2 桁に広げる
			if (M3 && (S.length === 4 || S.length === 5)) {
				return '#' + M3[1]+M3[1] + M3[2]+M3[2] + M3[3]+M3[3];
			}
			// #rrggbb / #rrggbbaa → 上位6桁
			const M6 = S.match(/^#([0-9a-fA-F]{6})/);
			return M6 ? ('#' + M6[1]) : value;
		},

		/**
		 * カラーコードを #rrggbbaa 形式へ正規化する（内部処理用）
		 * α 未指定（3/6 桁）の場合は ff（不透明）を補完する。不正値はそのまま返す
		 * @param {string} value - カラーコード文字列（4 形式いずれか）
		 * @returns {string} #rrggbbaa 形式
		 */
		NormalizeColorToHex8: function (value) {
			// カラーコードを文字列にしたもの
			const S  = String(value);
			// #rgb → #rrggbbff
			const M3 = S.match(/^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/);
			// #rgb のときは、各桁を 2 桁に広げ、α を ff にする
			if (M3) {
				return '#' + M3[1]+M3[1] + M3[2]+M3[2] + M3[3]+M3[3] + 'ff';
			}
			// #rgba → #rrggbbaa
			const M4 = S.match(/^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/);
			// #rgba のときは、各桁を 2 桁に広げる
			if (M4) {
				return '#' + M4[1]+M4[1] + M4[2]+M4[2] + M4[3]+M4[3] + M4[4]+M4[4];
			}
			// #rrggbb → #rrggbbff
			const M6 = S.match(/^#([0-9a-fA-F]{6})$/);
			// #rrggbb のときは、α を ff にする
			if (M6) {
				return '#' + M6[1] + 'ff';
			}
			// #rrggbbaa → そのまま
			if (/^#[0-9a-fA-F]{8}$/.test(S)) {
				return S;
			}
			return value;
		},

		/**
		 * カラーコードからアルファ値（0〜100 の整数 %）を取り出す
		 * α なし（#rgb / #rrggbb）は 100 を返す
		 * @param {string} value - カラーコード文字列（4 形式いずれか）
		 * @returns {number} 0〜100 の整数
		 */
		ExtractAlpha: function (value) {
			// カラーコードを文字列にしたもの
			const S  = String(value);
			// #rgba
			const M4 = S.match(/^#[0-9a-fA-F]{3}([0-9a-fA-F])$/);
			// #rgba のときは、α の桁を 2 桁に広げて % にする
			if (M4) {
				return Math.round(parseInt(M4[1]+M4[1], 16) / 255 * 100);
			}
			// #rrggbbaa
			const M8 = S.match(/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})$/);
			// #rrggbbaa のときは、α を % にする
			if (M8) {
				return Math.round(parseInt(M8[1], 16) / 255 * 100);
			}
			return 100;
		},

		/**
		 * RGB（#rrggbb）とアルファ（0〜100 の整数 %）からカラーコードを組み立てる
		 * α=100 の場合は #rrggbb（6桁）、未満は #rrggbbaa（8桁）を返す
		 * @param {string} rgb6 - #rrggbb 形式の 6 桁カラーコード
		 * @param {number} alphaPct - 0〜100 の整数
		 * @returns {string} #rrggbb または #rrggbbaa
		 */
		BuildColorWithAlpha: function (rgb6, alphaPct) {
			// 透過度（%）。0〜100 の整数に丸める
			const PCT = Math.max(0, Math.min(100, Math.round(alphaPct)));
			// 100% のときは、α を付けずに返す
			if (PCT >= 100) {
				return rgb6;
			}
			// α の 16 進 2 桁
			const AA = Math.round(PCT / 100 * 255).toString(16).padStart(2, '0');
			return rgb6 + AA;
		}
	},

	// ==============================================
	// UI 描画
	// ==============================================
	UI: {
		/**
		 * State.rules の内容から #tmsTtcRuleList のルール行を再描画する
		 * @returns {void}
		 */
		RenderRuleList: function () {
			// ルール一覧の tbody
			const $LIST = $(TMS_TTC_OPTIONS.Elements.ruleList);
			$LIST.empty();
			// 登録済みのルールの一覧
			const RULES = TMS_TTC_OPTIONS.State.rules;
			for (let i = 0; i < RULES.length; i++) {
				$LIST.append(TMS_TTC_OPTIONS.UI.BuildRuleRow(RULES[i], i));
			}
		},

		/**
		 * ルール1件分の <tr> を jQuery で構築して返す
		 * draggable 属性・data-index 属性を付与し、D&D のターゲットとする
		 * ユーザー入力テキストは .text() を経由して XSS 対策する
		 * 更新モード中の対象行には tms-ttc-rule-row-editing クラスを付与してハイライトする
		 * @param {object} rule - ルールオブジェクト（TcRule）
		 * @param {number} index - ルールのインデックス（配列順）
		 * @returns {JQuery} 構築した <tr> の jQuery オブジェクト
		 */
		BuildRuleRow: function (rule, index) {
			// ルール 1 件分の行。ドラッグで並べ替えられる
			const $TR = $('<tr>')
				.addClass('tms-ttc-rule-row')
				.attr('draggable', 'true')
				.attr('data-index', index);

			// 編集中の行をハイライト
			if (TMS_TTC_OPTIONS.State.mode === 'edit' && TMS_TTC_OPTIONS.State.editingIndex === index) {
				$TR.addClass('tms-ttc-rule-row-editing');
			}

			// ドラッグハンドル列
			$TR.append($('<td>').addClass('tms-ttc-drag-handle').text('≡'));

			// v1.4.0 形式に正規化したルール。不正なルールのときは null
			const NORM         = TMS_TTC_COMMON.Funcs.NormalizeRule(rule);
			// URL のパターン。無いときは空文字
			const URL_PAT      = NORM ? NORM.urlPattern : '';
			// タブ名のパターン。無いときは空文字
			const TITLE_PAT    = NORM ? NORM.titlePattern : '';
			// 一覧で URL のパターンの前に付ける文言
			const URL_PREFIX   = TMS_TTC_COMMON.Funcs.GetMsg('optionsListUrlPrefix');
			// 一覧でタブ名のパターンの前に付ける文言
			const TITLE_PREFIX = TMS_TTC_COMMON.Funcs.GetMsg('optionsListTitlePrefix');

			// パターン列（1段目: パターン名, 2段目以降: URL／タブ名）
			const NAME        = NORM ? NORM.name : '';
			// パターン列のセル
			const $TD_PATTERN = $('<td>');
			// パターン名の行
			const $NAME_LINE  = $('<span>').addClass('tms-ttc-rule-name').text(NAME);
			$TD_PATTERN.append($NAME_LINE);
			// パターン列のツールチップに出す行。最初はパターン名
			const TOOLTIP_LINES = [NAME];
			// URL のパターンがあるときだけ、URL の行を足す
			if (URL_PAT) {
				// URL のパターンの行
				const LINE = URL_PREFIX + URL_PAT;
				$TD_PATTERN.append($('<span>').addClass('tms-ttc-rule-pattern').text(LINE));
				TOOLTIP_LINES.push(LINE);
			}
			// タブ名のパターンがあるときだけ、タブ名の行を足す
			if (TITLE_PAT) {
				// タブ名のパターンの行
				const LINE = TITLE_PREFIX + TITLE_PAT;
				$TD_PATTERN.append($('<span>').addClass('tms-ttc-rule-pattern').text(LINE));
				TOOLTIP_LINES.push(LINE);
			}
			// パターンの行が 1 つ以上あるときだけ、ツールチップを付ける
			if (TOOLTIP_LINES.length > 1) {
				$TD_PATTERN.attr('title', TOOLTIP_LINES.join('\n'));
			}
			$TR.append($TD_PATTERN);

			// 種別列（URL種別 / タブ名種別 の2段表示）
			const $TYPE_CELL = $('<td>').addClass('tms-ttc-rule-type-cell');
			// URL のパターンがあるときだけ、URL の種別を出す
			if (URL_PAT) {
				$TYPE_CELL.append(
					$('<div>').addClass('tms-ttc-rule-type-row')
						.text(TMS_TTC_OPTIONS.UI.GetPatternTypeLabel(NORM.urlPatternType))
				);
			}
			// タブ名のパターンがあるときだけ、タブ名の種別を出す
			if (TITLE_PAT) {
				$TYPE_CELL.append(
					$('<div>').addClass('tms-ttc-rule-type-row')
						.text(TMS_TTC_OPTIONS.UI.GetPatternTypeLabel(NORM.titlePatternType))
				);
			}
			$TR.append($TYPE_CELL);

			// フォント列（URLパターン列と同じくホバーで全体を確認できるよう title 属性を付与）
			const FONT_FAMILY = rule.fontFamily || '';
			// フォント列のセル
			const $TD_FONT    = $('<td>').text(FONT_FAMILY);
			// フォントがあるときだけ、ツールチップを付ける
			if (FONT_FAMILY) {
				$TD_FONT.attr('title', FONT_FAMILY);
			}
			$TR.append($TD_FONT);

			// スウォッチを生成するヘルパー。CSS 変数 --tm-swatch-color に色を注入することで、
			// CSS 側の multi-layer background（色レイヤー + チェッカーレイヤー）の色部分を切り替える
			// jQuery .css() は CSS カスタムプロパティに対応していないため setProperty を使用する
			const MAKE_SWATCH = (color) => {
				// 色見本の要素
				const $SPAN = $('<span>').addClass('tms-ttc-rule-color-swatch');
				$SPAN[0].style.setProperty('--tm-swatch-color', color);
				return $SPAN;
			};

			// フォント色列（通常色 / アクティブ色 の2段表示）
			const $FONT_COLOR_CELL = $('<td>').addClass('tms-ttc-rule-color-cell');
			// 通常時のフォント色の段
			const $FC_NORMAL       = $('<div>').addClass('tms-ttc-rule-color-row');
			// ホバー・アクティブ時のフォント色の段
			const $FC_ACTIVE       = $('<div>').addClass('tms-ttc-rule-color-row tms-ttc-rule-color-active');
			// 通常時のフォント色があるときだけ、色見本と値を出す
			if (rule.fontColor) {
				$FC_NORMAL.append(MAKE_SWATCH(rule.fontColor));
				$FC_NORMAL.append(document.createTextNode(rule.fontColor));
			}
			// ホバー・アクティブ時のフォント色があるときだけ、色見本と値を出す
			if (rule.activeFontColor) {
				$FC_ACTIVE.append(MAKE_SWATCH(rule.activeFontColor));
				$FC_ACTIVE.append(document.createTextNode(rule.activeFontColor));
			}
			$FONT_COLOR_CELL.append($FC_NORMAL, $FC_ACTIVE);
			$TR.append($FONT_COLOR_CELL);

			// 背景色列（通常色 / アクティブ色 の2段表示）
			const $BG_COLOR_CELL = $('<td>').addClass('tms-ttc-rule-color-cell');
			// 通常時の背景色の段
			const $BG_NORMAL     = $('<div>').addClass('tms-ttc-rule-color-row');
			// ホバー・アクティブ時の背景色の段
			const $BG_ACTIVE     = $('<div>').addClass('tms-ttc-rule-color-row tms-ttc-rule-color-active');
			// 通常時の背景色があるときだけ、色見本と値を出す
			if (rule.backgroundColor) {
				$BG_NORMAL.append(MAKE_SWATCH(rule.backgroundColor));
				$BG_NORMAL.append(document.createTextNode(rule.backgroundColor));
			}
			// ホバー・アクティブ時の背景色があるときだけ、色見本と値を出す
			if (rule.activeBackgroundColor) {
				$BG_ACTIVE.append(MAKE_SWATCH(rule.activeBackgroundColor));
				$BG_ACTIVE.append(document.createTextNode(rule.activeBackgroundColor));
			}
			$BG_COLOR_CELL.append($BG_NORMAL, $BG_ACTIVE);
			$TR.append($BG_COLOR_CELL);

			// 編集ボタン列
			$TR.append(
				$('<td>').append(
					$('<button>')
						.attr('type', 'button')
						.attr('data-index', index)
						.addClass('tms-ttc-btn-edit')
						.text(TMS_TTC_COMMON.Funcs.GetMsg('optionsButtonEdit'))
				)
			);

			// 複写ボタン列（件数上限到達時は disabled。モード問わず常時表示）
			const $DUPLICATE_BTN = $('<button>')
				.attr('type', 'button')
				.attr('data-index', index)
				.addClass('tms-ttc-btn-duplicate')
				.text(TMS_TTC_COMMON.Funcs.GetMsg('optionsButtonDuplicate'));
			// ルールが上限の 50 件に達したときは、複写させない
			if (TMS_TTC_OPTIONS.State.rules.length >= 50) {
				$DUPLICATE_BTN.prop('disabled', true);
			}
			$TR.append($('<td>').append($DUPLICATE_BTN));

			// 削除ボタン列
			$TR.append(
				$('<td>').append(
					$('<button>')
						.attr('type', 'button')
						.attr('data-index', index)
						.addClass('tms-ttc-btn-delete')
						.text(TMS_TTC_COMMON.Funcs.GetMsg('optionsButtonDelete'))
				)
			);

			return $TR;
		},

		/**
		 * パターン種別コードから表示ラベルを取得する
		 * @param {string} type - 'prefix' | 'contains' | 'regexp'
		 * @returns {string} i18n 済みラベル
		 */
		GetPatternTypeLabel: function (type) {
			// 部分一致
			if (type === 'contains') {
				return TMS_TTC_COMMON.Funcs.GetMsg('optionsLabelContains');
			}
			// 正規表現
			if (type === 'regexp') {
				return TMS_TTC_COMMON.Funcs.GetMsg('optionsLabelRegexp');
			}
			return TMS_TTC_COMMON.Funcs.GetMsg('optionsLabelPrefix');
		},

		/**
		 * 種別ラジオ3つの選択状態から patternType 文字列を取得する
		 * @param {HTMLInputElement} radPrefix - 前方一致ラジオ
		 * @param {HTMLInputElement} radContains - 部分一致ラジオ
		 * @param {HTMLInputElement} radRegexp - 正規表現ラジオ
		 * @returns {'prefix'|'contains'|'regexp'} 選択中の種別
		 */
		GetSelectedPatternType: function (radPrefix, radContains, radRegexp) {
			// 正規表現が選ばれている
			if (radRegexp.checked) {
				return 'regexp';
			}
			// 部分一致が選ばれている
			if (radContains.checked) {
				return 'contains';
			}
			return 'prefix';
		},

		/**
		 * 種別ラジオ3つへ patternType を反映する
		 * @param {HTMLInputElement} radPrefix - 前方一致ラジオ
		 * @param {HTMLInputElement} radContains - 部分一致ラジオ
		 * @param {HTMLInputElement} radRegexp - 正規表現ラジオ
		 * @param {string} type - 'prefix' | 'contains' | 'regexp'
		 * @returns {void}
		 */
		SetPatternTypeRadios: function (radPrefix, radContains, radRegexp, type) {
			radPrefix.checked   = (type === 'prefix');
			radContains.checked = (type === 'contains');
			radRegexp.checked   = (type === 'regexp');
		},

		/**
		 * フォームからルール保存用のパターン関連フィールドを取得する
		 * @returns {{urlPattern: string, urlPatternType: string, titlePattern: string, titlePatternType: string}}
		 */
		GetPatternFieldsFromForm: function () {
			// 画面の要素の参照
			const ELEMS = TMS_TTC_OPTIONS.Elements;
			// 描画と操作の関数
			const UI    = TMS_TTC_OPTIONS.UI;
			return {
				urlPattern:       TMS_TTC_COMMON.Funcs.TrimAll(ELEMS.txtUrlPattern.value),
				urlPatternType:   UI.GetSelectedPatternType(ELEMS.radUrlPrefix, ELEMS.radUrlContains, ELEMS.radUrlRegexp),
				titlePattern:     TMS_TTC_COMMON.Funcs.TrimAll(ELEMS.txtTitlePattern.value),
				titlePatternType: UI.GetSelectedPatternType(ELEMS.radTitlePrefix, ELEMS.radTitleContains, ELEMS.radTitleRegexp)
			};
		},

		/**
		 * フォントプレビューを更新する。フォント欄に値がある場合のみ表示する
		 * @returns {void}
		 */
		UpdateFontPreview: function () {
			// 画面の要素の参照
			const E           = TMS_TTC_OPTIONS.Elements;
			// 前後の空白を除いたフォント。空文字のときはプレビューを隠す
			const FONT_FAMILY = TMS_TTC_COMMON.Funcs.TrimAll(E.txtFont.value || '');

			// フォントが空のときは、プレビューを隠す
			if (!FONT_FAMILY) {
				E.fontPreview.style.display = 'none';
				return;
			}

			E.fontPreviewText.style.fontFamily = FONT_FAMILY;
			E.fontPreviewText.textContent      = TMS_TTC_COMMON.Funcs.GetMsg('optionsFontPreviewSample');
			E.fontPreview.style.display        = 'block';
		},

		/**
		 * エラーメッセージを表示する（メッセージ領域を赤色で表示）
		 * @param {string} message - 表示メッセージ
		 * @returns {void}
		 */
		ShowError: function (message) {
			// メッセージを出す要素
			const $MSG = $(TMS_TTC_OPTIONS.Elements.msgError);
			$MSG.removeClass('tms-ttc-msg-success').text(message);
		},

		/**
		 * 成功メッセージを表示する（メッセージ領域を緑色で表示）
		 * @param {string} message - 表示メッセージ
		 * @returns {void}
		 */
		ShowSuccess: function (message) {
			// メッセージを出す要素
			const $MSG = $(TMS_TTC_OPTIONS.Elements.msgError);
			$MSG.addClass('tms-ttc-msg-success').text(message);
		},

		/**
		 * メッセージ領域をクリアする
		 * @returns {void}
		 */
		ClearError: function () {
			// メッセージを出す要素
			const $MSG = $(TMS_TTC_OPTIONS.Elements.msgError);
			$MSG.removeClass('tms-ttc-msg-success').text('');
		},

		/**
		 * フォーム入力欄を初期状態（追加モードの既定値）に戻す
		 * @returns {void}
		 */
		ClearForm: function () {
			// 画面の要素の参照
			const ELEMS = TMS_TTC_OPTIONS.Elements;

			ELEMS.txtName.value         = '';
			ELEMS.txtUrlPattern.value   = '';
			ELEMS.txtTitlePattern.value = '';
			TMS_TTC_OPTIONS.UI.SetPatternTypeRadios(ELEMS.radUrlPrefix, ELEMS.radUrlContains, ELEMS.radUrlRegexp, 'prefix');
			TMS_TTC_OPTIONS.UI.SetPatternTypeRadios(ELEMS.radTitlePrefix, ELEMS.radTitleContains, ELEMS.radTitleRegexp, 'prefix');
			ELEMS.txtFont.value                    = '';
			ELEMS.txtFontColor.value               = '';
			ELEMS.colorFont.value                  = '#ffffff';
			ELEMS.rangeFont.value                  = '100';
			ELEMS.alphaFontLabel.textContent       = '100%';
			ELEMS.txtBgColor.value                 = '';
			ELEMS.colorBg.value                    = '#ffffff';
			ELEMS.rangeBg.value                    = '100';
			ELEMS.alphaBgLabel.textContent         = '100%';
			ELEMS.txtActiveFontColor.value         = '';
			ELEMS.colorActiveFont.value            = '#ffffff';
			ELEMS.rangeActiveFont.value            = '100';
			ELEMS.alphaActiveFontLabel.textContent = '100%';
			ELEMS.txtActiveBgColor.value           = '';
			ELEMS.colorActiveBg.value              = '#ffffff';
			ELEMS.rangeActiveBg.value              = '100';
			ELEMS.alphaActiveBgLabel.textContent   = '100%';

			// プレビュー非表示
			ELEMS.fontPreview.style.display = 'none';

			// 赤枠解除
			$(ELEMS.txtName).removeClass('tms-ttc-invalid');
			$(ELEMS.txtUrlPattern).removeClass('tms-ttc-invalid');
			$(ELEMS.txtTitlePattern).removeClass('tms-ttc-invalid');
			$(ELEMS.txtFontColor).removeClass('tms-ttc-invalid');
			$(ELEMS.txtBgColor).removeClass('tms-ttc-invalid');
			$(ELEMS.txtActiveFontColor).removeClass('tms-ttc-invalid');
			$(ELEMS.txtActiveBgColor).removeClass('tms-ttc-invalid');

			// dirty フラグリセット（プログラムによる初期化のため）
			TMS_TTC_OPTIONS.State.formDirty = false;
		},

		/**
		 * 指定ルール（または編集スナップショット）の値をフォームへ反映する
		 * カラーピッカーは #rgb 記法を受理しないため #rrggbb に正規化した値を設定する
		 * @param {object} rule - フォームに反映するルールオブジェクト（TcRule 相当）
		 * @returns {void}
		 */
		PopulateFormFromRule: function (rule) {
			// 画面の要素の参照
			const ELEMS         = TMS_TTC_OPTIONS.Elements;
			// カラーコードを #rrggbb にする関数。カラーピッカーへ入れるのに使う
			const TO_HEX6       = TMS_TTC_OPTIONS.Validation.NormalizeColorToHex6;
			// カラーコードから透過度（%）を取り出す関数
			const EXTRACT_ALPHA = TMS_TTC_OPTIONS.Validation.ExtractAlpha;

			// v1.4.0 形式に正規化したルール。不正なルールのときは null
			const NORM = TMS_TTC_COMMON.Funcs.NormalizeRule(rule);
			// ルールが不正なときは、フォームへ入れない
			if (!NORM) {
				return;
			}
			// 描画と操作の関数
			const UI                    = TMS_TTC_OPTIONS.UI;
			ELEMS.txtName.value         = NORM.name;
			ELEMS.txtUrlPattern.value   = NORM.urlPattern;
			ELEMS.txtTitlePattern.value = NORM.titlePattern;
			UI.SetPatternTypeRadios(ELEMS.radUrlPrefix, ELEMS.radUrlContains, ELEMS.radUrlRegexp, NORM.urlPatternType);
			UI.SetPatternTypeRadios(ELEMS.radTitlePrefix, ELEMS.radTitleContains, ELEMS.radTitleRegexp, NORM.titlePatternType);
			ELEMS.txtFont.value        = NORM.fontFamily;

			// フォント色
			const FC                         = NORM.fontColor || '';
			ELEMS.txtFontColor.value         = FC;
			ELEMS.colorFont.value            = FC ? TO_HEX6(FC) : '#ffffff';
			// フォント色の透過度（%）。フォント色が無いときは 100
			const FC_A                       = FC ? EXTRACT_ALPHA(FC) : 100;
			ELEMS.rangeFont.value            = String(FC_A);
			ELEMS.alphaFontLabel.textContent = FC_A + '%';

			// 背景色
			const BC                       = NORM.backgroundColor || '';
			ELEMS.txtBgColor.value         = BC;
			ELEMS.colorBg.value            = BC ? TO_HEX6(BC) : '#ffffff';
			// 背景色の透過度（%）。背景色が無いときは 100
			const BC_A                     = BC ? EXTRACT_ALPHA(BC) : 100;
			ELEMS.rangeBg.value            = String(BC_A);
			ELEMS.alphaBgLabel.textContent = BC_A + '%';

			// アクティブ時フォント色
			const AFC                              = NORM.activeFontColor || '';
			ELEMS.txtActiveFontColor.value         = AFC;
			ELEMS.colorActiveFont.value            = AFC ? TO_HEX6(AFC) : '#ffffff';
			// ホバー・アクティブ時のフォント色の透過度（%）。指定が無いときは 100
			const AFC_A                            = AFC ? EXTRACT_ALPHA(AFC) : 100;
			ELEMS.rangeActiveFont.value            = String(AFC_A);
			ELEMS.alphaActiveFontLabel.textContent = AFC_A + '%';

			// アクティブ時背景色
			const ABC                            = NORM.activeBackgroundColor || '';
			ELEMS.txtActiveBgColor.value         = ABC;
			ELEMS.colorActiveBg.value            = ABC ? TO_HEX6(ABC) : '#ffffff';
			// ホバー・アクティブ時の背景色の透過度（%）。指定が無いときは 100
			const ABC_A                          = ABC ? EXTRACT_ALPHA(ABC) : 100;
			ELEMS.rangeActiveBg.value            = String(ABC_A);
			ELEMS.alphaActiveBgLabel.textContent = ABC_A + '%';

			// フォントプレビュー更新
			TMS_TTC_OPTIONS.UI.UpdateFontPreview();

			// 赤枠を解除（過去の不正入力履歴を持ち越さない）
			$(ELEMS.txtName).removeClass('tms-ttc-invalid');
			$(ELEMS.txtUrlPattern).removeClass('tms-ttc-invalid');
			$(ELEMS.txtTitlePattern).removeClass('tms-ttc-invalid');
			$(ELEMS.txtFontColor).removeClass('tms-ttc-invalid');
			$(ELEMS.txtBgColor).removeClass('tms-ttc-invalid');
			$(ELEMS.txtActiveFontColor).removeClass('tms-ttc-invalid');
			$(ELEMS.txtActiveBgColor).removeClass('tms-ttc-invalid');

			// dirty フラグリセット（プログラムによる値セットのため）
			TMS_TTC_OPTIONS.State.formDirty = false;
		},

		/**
		 * 現在の State.mode に合わせてフォームセクション見出しと主ボタンの表示名を更新する
		 * 追加モード：「ルール追加」「新規登録」／更新モード：「ルール更新」「更新」
		 * @returns {void}
		 */
		ApplyModeLabels: function () {
			// 画面の要素の参照
			const ELEMS = TMS_TTC_OPTIONS.Elements;
			// 更新モードのときは、見出しとボタンを更新の文言にする。それ以外は追加の文言
			if (TMS_TTC_OPTIONS.State.mode === 'edit') {
				ELEMS.sectionFormHeader.textContent = TMS_TTC_COMMON.Funcs.GetMsg('optionsEditRuleHeader');
				ELEMS.btnAdd.textContent            = TMS_TTC_COMMON.Funcs.GetMsg('optionsButtonUpdate');
			} else {
				ELEMS.sectionFormHeader.textContent = TMS_TTC_COMMON.Funcs.GetMsg('optionsAddRuleHeader');
				ELEMS.btnAdd.textContent            = TMS_TTC_COMMON.Funcs.GetMsg('optionsButtonRegister');
			}
		},

		/**
		 * バックグラウンドから受け取った進捗情報を進捗バー／テキストへ反映する
		 * stage に応じてバー全体に対する割合（%）を以下のように割り当てる：
		 *   classifying   …  0〜 10%（タブ分類：同期処理で瞬時）
		 *   clearing      … 10〜 20%（全タブ remove-tab-state 1 回）
		 *   applying      … 20〜100%（ルール数に比例）
		 *   completed     … 100% 固定
		 *   idle          … エリアを非表示
		 * @param {object} progress - { stage, current, total, elapsedMs }
		 * @returns {void}
		 */
		UpdateProgress: function (progress) {
			// 画面の要素の参照
			const E       = TMS_TTC_OPTIONS.Elements;
			// 翻訳したメッセージを返す関数
			const GET_MSG = TMS_TTC_COMMON.Funcs.GetMsg;

			// 進捗が無い、またはアイドルのときは、進捗を隠す
			if (!progress || progress.stage === 'idle') {
				E.progressContainer.style.display = 'none';
				E.progressBar.style.width         = '0%';
				return;
			}

			E.progressContainer.style.display = 'block';

			// 今の段階で済んだ数。数値でないときは 0
			const CURRENT = typeof progress.current === 'number' ? progress.current : 0;
			// 今の段階の総数。数値でないときは 0
			const TOTAL   = typeof progress.total   === 'number' ? progress.total   : 0;
			// 進捗バーの割合（%）
			let   ratio   = 0;
			// 進捗の文言
			let   text    = '';

			// タブの評価中。0〜10% に当てる
			if (progress.stage === 'classifying') {
				ratio = TOTAL > 0 ? (CURRENT / TOTAL) * 10 : 0;
				text  = GET_MSG('progressClassifying', [String(CURRENT), String(TOTAL)]);
				// 古いクラスの一括削除中。10〜20% に当てる
			} else if (progress.stage === 'clearing') {
				ratio = 10 + (TOTAL > 0 ? (CURRENT / TOTAL) * 10 : 0);
				text  = GET_MSG('progressClearing');
				// ルールごとのクラスの付与中。20〜100% に当てる
			} else if (progress.stage === 'applying') {
				ratio = 20 + (TOTAL > 0 ? (CURRENT / TOTAL) * 80 : 0);
				text  = GET_MSG('progressApplying', [String(CURRENT), String(TOTAL)]);
				// 完了。タブの総数と所要時間を出す
			} else if (progress.stage === 'completed') {
				ratio            = 100;
				// 所要時間（ミリ秒）。数値でないときは 0
				const ELAPSED_MS = typeof progress.elapsedMs === 'number' ? progress.elapsedMs : 0;
				text             = GET_MSG('progressCompleted', [String(TOTAL), String(ELAPSED_MS)]);
			}

			E.progressBar.style.width  = ratio + '%';
			E.progressText.textContent = text;
		},

		/**
		 * 現在の State.theme を body クラスおよびトグルスイッチに反映する
		 * ライトテーマの時のみ body に tms-ttc-theme-light を付与し、ダークテーマは
		 * :root のデフォルト値を使用する（既定＝ダークなので body クラス不要）
		 * @returns {void}
		 */
		ApplyTheme: function () {
			// 今のテーマ。light か dark
			const THEME     = TMS_TTC_OPTIONS.State.theme;
			// テーマ切り替えのチェックボックス。見つからないときは null
			const CHK_THEME = TMS_TTC_OPTIONS.Elements.chkTheme;
			// ライトテーマのときは、body にライトテーマの class を付ける
			if (THEME === 'light') {
				document.body.classList.add('tms-ttc-theme-light');
			} else {
				document.body.classList.remove('tms-ttc-theme-light');
			}
			// トグルスイッチの状態を同期（チェック ON = ダーク）
			if (CHK_THEME) {
				CHK_THEME.checked = (THEME === 'dark');
			}
		}
	},

	// ==============================================
	// イベントハンドラ
	// ==============================================
	Handlers: {
		/**
		 * State.rules を storage.sync に即時書き込みするヘルパー
		 * 登録・更新・削除・並び替えの各ハンドラから呼び出され、
		 * バックグラウンドが onChanged を契機に再適用を行う
		 * @returns {Promise<void>}
		 */
		PersistRules: async function () {
			try {
				await browser.storage.sync.set({ rules: TMS_TTC_OPTIONS.State.rules });
				TMS_TTC_OPTIONS.UI.ShowSuccess(TMS_TTC_COMMON.Funcs.GetMsg('optionsSaveSuccess'));
			} catch (e) {
				console.error('ルール保存に失敗しました:', e);
				TMS_TTC_OPTIONS.UI.ShowError(TMS_TTC_COMMON.Funcs.GetMsg('errorSaveFailed'));
			}
		},

		/**
		 * 主ボタン（追加モード：新規登録／更新モード：更新）のクリックハンドラ
		 * バリデーション通過後、モードに応じて追加または既存ルールの差し替えを行い、
		 * 即時 storage.sync へ反映する
		 * @returns {Promise<void>}
		 */
		OnAddRule: async function () {
			TMS_TTC_OPTIONS.UI.ClearError();

			// 画面の要素の参照
			const ELEMS          = TMS_TTC_OPTIONS.Elements;
			// 前後の半角・全角の空白を除く関数
			const TRIM_ALL       = TMS_TTC_COMMON.Funcs.TrimAll;
			// フォームの URL とタブ名のパターンと、その種別
			const PATTERN_FIELDS = TMS_TTC_OPTIONS.UI.GetPatternFieldsFromForm();

			// パターン名のバリデーション（必須・最大長・重複）
			const EDITING_INDEX = TMS_TTC_OPTIONS.State.mode === 'edit' ? TMS_TTC_OPTIONS.State.editingIndex : -1;
			// パターン名を確かめた結果
			const NAME_RESULT   = TMS_TTC_OPTIONS.Validation.ValidateName(ELEMS.txtName.value, EDITING_INDEX);
			// パターン名が正しくないときは、赤枠を付けて止める
			if (!NAME_RESULT.valid) {
				$(ELEMS.txtName).addClass('tms-ttc-invalid');
				TMS_TTC_OPTIONS.UI.ShowError(NAME_RESULT.message);
				return;
			}
			$(ELEMS.txtName).removeClass('tms-ttc-invalid');

			// URL／タブ名パターンのバリデーション（少なくとも一方必須）
			const PATTERNS_RESULT = TMS_TTC_OPTIONS.Validation.ValidateRulePatterns(
				PATTERN_FIELDS.urlPattern,
				PATTERN_FIELDS.urlPatternType,
				PATTERN_FIELDS.titlePattern,
				PATTERN_FIELDS.titlePatternType
			);
			$(ELEMS.txtUrlPattern).removeClass('tms-ttc-invalid');
			$(ELEMS.txtTitlePattern).removeClass('tms-ttc-invalid');
			// パターンが正しくないときは、問題のある欄に赤枠を付けて止める
			if (!PATTERNS_RESULT.valid) {
				// どちらも空、または URL のパターンが正しくない
				if (PATTERNS_RESULT.field === 'both' || PATTERNS_RESULT.field === 'url') {
					$(ELEMS.txtUrlPattern).addClass('tms-ttc-invalid');
				}
				// どちらも空、またはタブ名のパターンが正しくない
				if (PATTERNS_RESULT.field === 'both' || PATTERNS_RESULT.field === 'title') {
					$(ELEMS.txtTitlePattern).addClass('tms-ttc-invalid');
				}
				TMS_TTC_OPTIONS.UI.ShowError(PATTERNS_RESULT.message);
				return;
			}

			// フォント色・背景色・アクティブ色のバリデーション（ブランクは有効）
			const FONT_COLOR        = TRIM_ALL(ELEMS.txtFontColor.value);
			// 前後の空白を除いた背景色
			const BG_COLOR          = TRIM_ALL(ELEMS.txtBgColor.value);
			// 前後の空白を除いた、ホバー・アクティブ時のフォント色
			const ACTIVE_FONT_COLOR = TRIM_ALL(ELEMS.txtActiveFontColor.value);
			// 前後の空白を除いた、ホバー・アクティブ時の背景色
			const ACTIVE_BG_COLOR   = TRIM_ALL(ELEMS.txtActiveBgColor.value);
			// フォント色が正しくない
			if (!TMS_TTC_OPTIONS.Validation.ValidateColor(FONT_COLOR)) {
				$(ELEMS.txtFontColor).addClass('tms-ttc-invalid');
				TMS_TTC_OPTIONS.UI.ShowError(TMS_TTC_COMMON.Funcs.GetMsg('errorInvalidColor'));
				return;
			}
			// 背景色が正しくない
			if (!TMS_TTC_OPTIONS.Validation.ValidateColor(BG_COLOR)) {
				$(ELEMS.txtBgColor).addClass('tms-ttc-invalid');
				TMS_TTC_OPTIONS.UI.ShowError(TMS_TTC_COMMON.Funcs.GetMsg('errorInvalidColor'));
				return;
			}
			// ホバー・アクティブ時のフォント色が正しくない
			if (!TMS_TTC_OPTIONS.Validation.ValidateColor(ACTIVE_FONT_COLOR)) {
				$(ELEMS.txtActiveFontColor).addClass('tms-ttc-invalid');
				TMS_TTC_OPTIONS.UI.ShowError(TMS_TTC_COMMON.Funcs.GetMsg('errorInvalidColor'));
				return;
			}
			// ホバー・アクティブ時の背景色が正しくない
			if (!TMS_TTC_OPTIONS.Validation.ValidateColor(ACTIVE_BG_COLOR)) {
				$(ELEMS.txtActiveBgColor).addClass('tms-ttc-invalid');
				TMS_TTC_OPTIONS.UI.ShowError(TMS_TTC_COMMON.Funcs.GetMsg('errorInvalidColor'));
				return;
			}

			// 前後の空白を除いたフォント
			const FONT_FAMILY = TRIM_ALL(ELEMS.txtFont.value);
			// 全スタイル項目が空の場合はブロック（アクティブ色のみ指定も可）
			if (FONT_FAMILY === '' && FONT_COLOR === '' && BG_COLOR === '' && ACTIVE_FONT_COLOR === '' && ACTIVE_BG_COLOR === '') {
				TMS_TTC_OPTIONS.UI.ShowError(TMS_TTC_COMMON.Funcs.GetMsg('errorNoStyle'));
				return;
			}

			// 更新モードのときは、更新中のルールを差し替える。それ以外は新しいルールを足す
			if (TMS_TTC_OPTIONS.State.mode === 'edit') {
				// 更新モード：対象ルールを差し替え（id は保持）
				const IDX   = TMS_TTC_OPTIONS.State.editingIndex;
				// 登録済みのルールの一覧
				const RULES = TMS_TTC_OPTIONS.State.rules;
				// 更新中のルールが、もう一覧に無い
				if (IDX < 0 || IDX >= RULES.length) {
					// 対象が既に削除済み等で不整合：追加モードへフォールバック
					TMS_TTC_OPTIONS.State.mode            = 'add';
					TMS_TTC_OPTIONS.State.editingIndex    = -1;
					TMS_TTC_OPTIONS.State.editingSnapshot = null;
					TMS_TTC_OPTIONS.UI.ApplyModeLabels();
					TMS_TTC_OPTIONS.UI.ClearForm();
					return;
				}
				RULES[IDX]                            = {
					id:                    RULES[IDX].id,
					name:                  TMS_TTC_COMMON.Funcs.TrimAll(ELEMS.txtName.value),
					urlPattern:            PATTERN_FIELDS.urlPattern,
					urlPatternType:        PATTERN_FIELDS.urlPatternType,
					titlePattern:          PATTERN_FIELDS.titlePattern,
					titlePatternType:      PATTERN_FIELDS.titlePatternType,
					fontFamily:            FONT_FAMILY,
					fontColor:             FONT_COLOR,
					backgroundColor:       BG_COLOR,
					activeFontColor:       ACTIVE_FONT_COLOR,
					activeBackgroundColor: ACTIVE_BG_COLOR
				};
				// 更新完了で追加モードへ戻す
				TMS_TTC_OPTIONS.State.mode            = 'add';
				TMS_TTC_OPTIONS.State.editingIndex    = -1;
				TMS_TTC_OPTIONS.State.editingSnapshot = null;
				TMS_TTC_OPTIONS.State.formDirty       = false;
				TMS_TTC_OPTIONS.UI.ApplyModeLabels();
				TMS_TTC_OPTIONS.UI.ClearForm();
			} else {
				// 追加モード：件数上限チェック（50件以上は追加不可）
				if (TMS_TTC_OPTIONS.State.rules.length >= 50) {
					TMS_TTC_OPTIONS.UI.ShowError(TMS_TTC_COMMON.Funcs.GetMsg('errorMaxRulesExceeded'));
					return;
				}

				// 追加モード：新規ルールを末尾に追加（id は UUID を採番）
				const NEW_RULE = {
					id:                    TMS_TTC_COMMON.Funcs.GenerateUUID(),
					name:                  TMS_TTC_COMMON.Funcs.TrimAll(ELEMS.txtName.value),
					urlPattern:            PATTERN_FIELDS.urlPattern,
					urlPatternType:        PATTERN_FIELDS.urlPatternType,
					titlePattern:          PATTERN_FIELDS.titlePattern,
					titlePatternType:      PATTERN_FIELDS.titlePatternType,
					fontFamily:            FONT_FAMILY,
					fontColor:             FONT_COLOR,
					backgroundColor:       BG_COLOR,
					activeFontColor:       ACTIVE_FONT_COLOR,
					activeBackgroundColor: ACTIVE_BG_COLOR
				};
				TMS_TTC_OPTIONS.State.rules.push(NEW_RULE);
				TMS_TTC_OPTIONS.State.formDirty = false;
				TMS_TTC_OPTIONS.UI.ClearForm();
			}

			TMS_TTC_OPTIONS.UI.RenderRuleList();
			await TMS_TTC_OPTIONS.Handlers.PersistRules();
		},

		/**
		 * 編集ボタンのクリックハンドラ
		 * 対象ルールを更新モードで編集開始する（値をフォームへ反映、行をハイライト、ラベル切替）
		 * @param {number} index - 編集対象のインデックス
		 * @returns {void}
		 */
		OnEditRule: function (index) {
			// 登録済みのルールの一覧
			const RULES = TMS_TTC_OPTIONS.State.rules;
			// 位置が一覧の範囲外のときは、何もしない
			if (index < 0 || index >= RULES.length) {
				return;
			}

			// 入力中チェック（formDirty の場合のみ confirm。複写ボタンと同じ仕様）
			if (TMS_TTC_OPTIONS.State.formDirty) {
				// 入力中の内容を捨てることに同意しなかった
				if (!window.confirm(TMS_TTC_COMMON.Funcs.GetMsg('confirmDiscardChanges'))) {
					return;
				}
			}

			// 更新するルール
			const RULE = RULES[index];

			TMS_TTC_OPTIONS.State.mode            = 'edit';
			TMS_TTC_OPTIONS.State.editingIndex    = index;
			// 変更前の値を深さ 1 のコピーとして保持（プリミティブのみのため shallow で十分）
			const NORM                            = TMS_TTC_COMMON.Funcs.NormalizeRule(RULE);
			TMS_TTC_OPTIONS.State.editingSnapshot = NORM ? {
				id:                    NORM.id,
				name:                  NORM.name,
				urlPattern:            NORM.urlPattern,
				urlPatternType:        NORM.urlPatternType,
				titlePattern:          NORM.titlePattern,
				titlePatternType:      NORM.titlePatternType,
				fontFamily:            NORM.fontFamily,
				fontColor:             NORM.fontColor,
				backgroundColor:       NORM.backgroundColor,
				activeFontColor:       NORM.activeFontColor,
				activeBackgroundColor: NORM.activeBackgroundColor
			} : null;

			TMS_TTC_OPTIONS.UI.PopulateFormFromRule(RULE);
			TMS_TTC_OPTIONS.UI.ApplyModeLabels();
			TMS_TTC_OPTIONS.UI.RenderRuleList();
			TMS_TTC_OPTIONS.UI.ClearError();
		},

		/**
		 * キャンセルボタンのクリックハンドラ
		 * 追加モード：フォームをクリアする
		 * 更新モード：入力値を「変更前の値」（editingSnapshot）へ復元する（モードは維持）
		 * @returns {void}
		 */
		OnCancel: function () {
			TMS_TTC_OPTIONS.UI.ClearError();
			// 更新モードで変更前の値を持っているときは、変更前の値へ戻す。それ以外はフォームを空にする
			if (TMS_TTC_OPTIONS.State.mode === 'edit' && TMS_TTC_OPTIONS.State.editingSnapshot) {
				TMS_TTC_OPTIONS.UI.PopulateFormFromRule(TMS_TTC_OPTIONS.State.editingSnapshot);
				// PopulateFormFromRule が formDirty = false をセットする
				return;
			}
			TMS_TTC_OPTIONS.UI.ClearForm();
			// ClearForm が formDirty = false をセットする
		},

		/**
		 * 削除ボタンのクリックハンドラ
		 * 対象ルールを State.rules から除去して即時 storage.sync へ反映する
		 * 更新モード中に対象ルール自体が削除された場合は追加モードへ戻す
		 * 更新中ルールより前の行を削除した場合は editingIndex をシフトする
		 * @param {number} index - 削除対象のインデックス
		 * @returns {Promise<void>}
		 */
		OnDeleteRule: async function (index) {
			// 位置が一覧の範囲外のときは、何もしない
			if (index < 0 || index >= TMS_TTC_OPTIONS.State.rules.length) {
				return;
			}

			// 削除確認ダイアログ（誤クリック防止のため formDirty に関わらず常に表示）
			// formDirty===true の場合は「入力中の内容も破棄される」旨を併記する
			// ルール名が未入力（v1.1.0 以前の既存ルール）の場合は URL パターンを fallback として表示
			const RULE        = TMS_TTC_OPTIONS.State.rules[index];
			// v1.4.0 形式に正規化した、削除するルール
			const NORM        = TMS_TTC_COMMON.Funcs.NormalizeRule(RULE);
			// 確認ダイアログに出すルールの名前。名前が無いときは URL かタブ名のパターン
			const LABEL       = NORM
				? (NORM.name || NORM.urlPattern || NORM.titlePattern || '')
				: '';
			// 確認ダイアログの文言のキー。入力中のときは、入力も捨てることを書いた文言
			const MESSAGE_KEY = TMS_TTC_OPTIONS.State.formDirty
				? 'confirmDeleteRuleAndDiscard'
				: 'confirmDeleteRule';
			// 削除に同意しなかった
			if (!window.confirm(TMS_TTC_COMMON.Funcs.GetMsg(MESSAGE_KEY, [LABEL]))) {
				return;
			}

			TMS_TTC_OPTIONS.State.rules.splice(index, 1);
			TMS_TTC_OPTIONS.UI.ClearError();

			// 更新モード中の場合は editingIndex の位置を調整
			if (TMS_TTC_OPTIONS.State.mode === 'edit') {
				// 更新中のルールの位置
				const E_IDX = TMS_TTC_OPTIONS.State.editingIndex;
				// 更新中のルールそのものを削除した
				if (index === E_IDX) {
					// 更新対象行そのものを削除 → 追加モードへ戻す
					TMS_TTC_OPTIONS.State.mode            = 'add';
					TMS_TTC_OPTIONS.State.editingIndex    = -1;
					TMS_TTC_OPTIONS.State.editingSnapshot = null;
					TMS_TTC_OPTIONS.UI.ApplyModeLabels();
					TMS_TTC_OPTIONS.UI.ClearForm();
					// 更新中のルールより前のルールを削除した
				} else if (index < E_IDX) {
					// 更新対象より前の行を削除 → 更新対象のインデックスを 1 つ前にシフト
					TMS_TTC_OPTIONS.State.editingIndex = E_IDX - 1;
				}
			}

			TMS_TTC_OPTIONS.UI.RenderRuleList();
			await TMS_TTC_OPTIONS.Handlers.PersistRules();
		},

		/**
		 * 複写ボタンのクリックハンドラ（仕様書 §5.3）
		 * 対象ルールの全項目をフォームへ複写し、追加モード（新規作成）として準備する
		 * 更新モード中に押下された場合も追加モードへ切り替える
		 * @param {number} index - 複写元のインデックス
		 * @returns {void}
		 */
		OnDuplicateRule: function (index) {
			// 登録済みのルールの一覧
			const RULES = TMS_TTC_OPTIONS.State.rules;
			// 位置が一覧の範囲外のときは、何もしない
			if (index < 0 || index >= RULES.length) {
				return;
			}

			// 防御的二重チェック（disabled を外して押下された場合の保険）
			if (RULES.length >= 50) {
				TMS_TTC_OPTIONS.UI.ShowError(TMS_TTC_COMMON.Funcs.GetMsg('errorMaxRulesExceeded'));
				return;
			}

			// 入力中チェック（formDirty の場合のみ confirm）
			if (TMS_TTC_OPTIONS.State.formDirty) {
				// 入力中の内容を捨てることに同意しなかった
				if (!window.confirm(TMS_TTC_COMMON.Funcs.GetMsg('confirmDiscardChanges'))) {
					return;
				}
			}

			// 複写元のルール
			const SOURCE_RULE = RULES[index];

			// モード遷移（追加モードへ）
			TMS_TTC_OPTIONS.State.mode            = 'add';
			TMS_TTC_OPTIONS.State.editingIndex    = -1;
			TMS_TTC_OPTIONS.State.editingSnapshot = null;
			TMS_TTC_OPTIONS.UI.ApplyModeLabels();

			// フォームへ複写元の値を反映（formDirty は PopulateFormFromRule が false にリセット）
			TMS_TTC_OPTIONS.UI.ClearForm();
			TMS_TTC_OPTIONS.UI.PopulateFormFromRule(SOURCE_RULE);

			// PopulateFormFromRule が formDirty = false をセット済みのため追加不要
			TMS_TTC_OPTIONS.UI.ClearError();
		},

		/**
		 * D&D 開始ハンドラ。ドラッグ元のインデックスを保持する
		 * @param {JQuery.TriggeredEvent} e - jQuery ドラッグイベント
		 * @param {number} index - ドラッグ対象行のインデックス
		 * @returns {void}
		 */
		OnDragStart: function (e, index) {
			TMS_TTC_OPTIONS.State.dragSrcIndex = index;
			// jQuery が包む前のドラッグのイベント
			const NATIVE                       = e.originalEvent;
			// dataTransfer を持つときだけ、移動として設定する
			if (NATIVE && NATIVE.dataTransfer) {
				NATIVE.dataTransfer.effectAllowed = 'move';
				// Firefox は setData を呼ばないと dragstart が成立しないため形式的に設定
				NATIVE.dataTransfer.setData('text/plain', String(index));
			}
			$(e.currentTarget).addClass('tms-ttc-dragging');
		},

		/**
		 * D&D 通過中ハンドラ。デフォルト動作を抑止してドロップを許可しつつ、
		 * 通過行のハイライト表示を切り替える
		 * @param {JQuery.TriggeredEvent} e - jQuery ドラッグイベント
		 * @returns {void}
		 */
		OnDragOver: function (e) {
			e.preventDefault();
			// jQuery が包む前のドラッグのイベント
			const NATIVE = e.originalEvent;
			// dataTransfer を持つときだけ、移動として設定する
			if (NATIVE && NATIVE.dataTransfer) {
				NATIVE.dataTransfer.dropEffect = 'move';
			}
			$('.tms-ttc-rule-row').removeClass('tms-ttc-drag-over');
			$(e.currentTarget).addClass('tms-ttc-drag-over');
		},

		/**
		 * D&D ドロップハンドラ
		 * 機能設計書 §8.5「インデックスを交換」に従い、ドラッグ元とドロップ先の位置を swap し、
		 * Phase 7 仕様に従って即時 storage.sync へ反映する
		 * 更新モード中に編集対象行が swap に関与した場合は editingIndex を追従する
		 * @param {JQuery.TriggeredEvent} e - jQuery ドラッグイベント
		 * @param {number} index - ドロップ先行のインデックス
		 * @returns {Promise<void>}
		 */
		OnDrop: async function (e, index) {
			e.preventDefault();
			// ドラッグ元のルールの位置。ドラッグしていないときは -1
			const SRC                          = TMS_TTC_OPTIONS.State.dragSrcIndex;
			TMS_TTC_OPTIONS.State.dragSrcIndex = -1;
			$('.tms-ttc-rule-row').removeClass('tms-ttc-dragging tms-ttc-drag-over');

			// 登録済みのルールの一覧
			const RULES = TMS_TTC_OPTIONS.State.rules;
			// ドラッグ元が無い、同じ位置、または範囲外のときは、入れ替えない
			if (SRC < 0 || SRC === index || SRC >= RULES.length || index >= RULES.length) {
				return;
			}

			// ドラッグ元とドロップ先のルールを入れ替え
			const TMP    = RULES[SRC];
			RULES[SRC]   = RULES[index];
			RULES[index] = TMP;

			// 編集中インデックスの追従（swap に関与した場合のみ入れ替え）
			if (TMS_TTC_OPTIONS.State.mode === 'edit') {
				// 更新中のルールの位置
				const E_IDX = TMS_TTC_OPTIONS.State.editingIndex;
				// 更新中のルールをドラッグした
				if (E_IDX === SRC) {
					TMS_TTC_OPTIONS.State.editingIndex = index;
					// 更新中のルールの位置へドロップした
				} else if (E_IDX === index) {
					TMS_TTC_OPTIONS.State.editingIndex = SRC;
				}
			}

			TMS_TTC_OPTIONS.UI.RenderRuleList();
			await TMS_TTC_OPTIONS.Handlers.PersistRules();
		},

		/**
		 * D&D 終了ハンドラ。ドロップ未成立時のクリーンアップに使用する
		 * @returns {void}
		 */
		OnDragEnd: function () {
			TMS_TTC_OPTIONS.State.dragSrcIndex = -1;
			$('.tms-ttc-rule-row').removeClass('tms-ttc-dragging tms-ttc-drag-over');
		},

		/**
		 * カラーピッカーの変更ハンドラ（機能設計書 §8.2）
		 * ピッカーで選ばれた RGB をテキストボックスに反映する。既存のαは維持する
		 * @param {JQuery.TriggeredEvent} e - input イベント
		 * @returns {void}
		 */
		OnColorPickerChange: function (e) {
			// ピッカー id → 対応するテキストボックス id のマッピング
			const PAIR_MAP  = {
				'tmsTtcColorFont':       'tmsTtcTxtFontColor',
				'tmsTtcColorBg':         'tmsTtcTxtBgColor',
				'tmsTtcColorActiveFont': 'tmsTtcTxtActiveFontColor',
				'tmsTtcColorActiveBg':   'tmsTtcTxtActiveBgColor'
			};
			// 変わったカラーピッカーの id
			const PICKER_ID = e.target.id;
			// カラーピッカーに対応するテキストボックスの id。対応表に無いときは undefined
			const TXT_ID    = PAIR_MAP[PICKER_ID];
			// 対応するテキストボックスが無いピッカーでは、何もしない
			if (!TXT_ID) {
				return;
			}
			// 対応するテキストボックス
			const $TXT      = $('#' + TXT_ID);
			// ピッカーで選んだ色
			const RGB6      = e.target.value;   // #rrggbb
			// テキストボックスの今の値（前後の空白を除く）
			const CUR_VAL   = TMS_TTC_COMMON.Funcs.TrimAll(String($TXT.val()));
			// 現在のテキスト値からαを取得して引き継ぐ
			const ALPHA_PCT = TMS_TTC_OPTIONS.Validation.ValidateColor(CUR_VAL)
				? TMS_TTC_OPTIONS.Validation.ExtractAlpha(CUR_VAL)
				: 100;
			$TXT.val(TMS_TTC_OPTIONS.Validation.BuildColorWithAlpha(RGB6, ALPHA_PCT));
			$TXT.removeClass('tms-ttc-invalid');
		},

		/**
		 * バックグラウンドから送られてくる runtime メッセージのハンドラ
		 * type='tm-progress' のみ処理し、UI.UpdateProgress へ委譲する
		 * @param {object} message - { type, payload }
		 * @returns {void}
		 */
		OnRuntimeMessage: function (message) {
			// 進捗の通知でないメッセージは無視する
			if (!message || message.type !== 'tm-progress') {
				return;
			}
			TMS_TTC_OPTIONS.UI.UpdateProgress(message.payload);
		},

		/**
		 * テーマ切替スイッチの change ハンドラ
		 * チェック状態に応じて State.theme を更新し、body クラスへ反映、
		 * 最後に storage.local へ永続化する
		 * @param {JQuery.TriggeredEvent} e - change イベント
		 * @returns {Promise<void>}
		 */
		OnThemeChange: async function (e) {
			// 切り替えた後のテーマ。チェックが付いているときはダーク
			const NEW_THEME             = e.target.checked ? 'dark' : 'light';
			TMS_TTC_OPTIONS.State.theme = NEW_THEME;
			TMS_TTC_OPTIONS.UI.ApplyTheme();
			try {
				await browser.storage.local.set({ theme: NEW_THEME });
			} catch (err) {
				console.error('テーマ設定の保存に失敗しました:', err);
			}
		},

		/**
		 * カラーコードテキストの入力ハンドラ（機能設計書 §8.2）
		 * - ブランク：ピッカー・スライダーを初期値にリセット
		 * - 妥当値：ピッカー（RGB部分）とスライダー（α部分）に反映
		 * - 不正値：テキストに赤枠を付与しピッカー・スライダーは更新しない
		 * @param {JQuery.TriggeredEvent} e - input イベント
		 * @returns {void}
		 */
		OnTextColorInput: function (e) {
			// テキスト id → { ピッカー id, スライダー id, αラベル id } のマッピング
			const PAIR_MAP = {
				'tmsTtcTxtFontColor':       { picker: 'tmsTtcColorFont',       range: 'tmsTtcRangeFont',       label: 'tmsTtcAlphaFontLabel' },
				'tmsTtcTxtBgColor':         { picker: 'tmsTtcColorBg',         range: 'tmsTtcRangeBg',         label: 'tmsTtcAlphaBgLabel' },
				'tmsTtcTxtActiveFontColor': { picker: 'tmsTtcColorActiveFont', range: 'tmsTtcRangeActiveFont', label: 'tmsTtcAlphaActiveFontLabel' },
				'tmsTtcTxtActiveBgColor':   { picker: 'tmsTtcColorActiveBg',   range: 'tmsTtcRangeActiveBg',   label: 'tmsTtcAlphaActiveBgLabel' }
			};
			// 入力したテキストボックスの id
			const TXT_ID   = e.target.id;
			// テキストボックスに対応するピッカー・スライダー・透過度のラベルの id。対応表に無いときは undefined
			const IDS      = PAIR_MAP[TXT_ID];
			// 対応する部品が無いテキストボックスでは、何もしない
			if (!IDS) {
				return;
			}
			// 入力したテキストボックス
			const $TXT    = $(e.target);
			// 対応するカラーピッカー
			const $PICKER = $('#' + IDS.picker);
			// 対応する透過度のスライダー
			const $RANGE  = $('#' + IDS.range);
			// 対応する透過度のラベル
			const $LABEL  = $('#' + IDS.label);
			// テキストボックスの値（前後の空白を除く）
			const VAL     = TMS_TTC_COMMON.Funcs.TrimAll(String($TXT.val()));

			// 空にしたときは、ピッカーとスライダーを既定に戻す
			if (VAL === '') {
				$PICKER.val('#ffffff');
				$RANGE.val('100');
				$LABEL.text('100%');
				$TXT.removeClass('tms-ttc-invalid');
				return;
			}
			// 正しいカラーコードのときは、ピッカーとスライダーへ写す。正しくないときは赤枠を付ける
			if (TMS_TTC_OPTIONS.Validation.ValidateColor(VAL)) {
				$PICKER.val(TMS_TTC_OPTIONS.Validation.NormalizeColorToHex6(VAL));
				// 入力した色の透過度（%）
				const ALPHA_PCT = TMS_TTC_OPTIONS.Validation.ExtractAlpha(VAL);
				$RANGE.val(String(ALPHA_PCT));
				$LABEL.text(ALPHA_PCT + '%');
				$TXT.removeClass('tms-ttc-invalid');
			} else {
				$TXT.addClass('tms-ttc-invalid');
			}
		},

		/**
		 * αスライダーの変更ハンドラ。スライダー値をテキスト欄の α 部分に反映する
		 * ピッカーの RGB 値と組み合わせて #rrggbb または #rrggbbaa を生成する
		 * @param {JQuery.TriggeredEvent} e - input イベント
		 * @returns {void}
		 */
		OnAlphaSliderChange: function (e) {
			// スライダーの id から、対応するテキストボックス・ピッカー・ラベルの id への対応表
			const PAIR_MAP = {
				'tmsTtcRangeFont':       { txt: 'tmsTtcTxtFontColor',       picker: 'tmsTtcColorFont',       label: 'tmsTtcAlphaFontLabel' },
				'tmsTtcRangeBg':         { txt: 'tmsTtcTxtBgColor',         picker: 'tmsTtcColorBg',         label: 'tmsTtcAlphaBgLabel' },
				'tmsTtcRangeActiveFont': { txt: 'tmsTtcTxtActiveFontColor', picker: 'tmsTtcColorActiveFont', label: 'tmsTtcAlphaActiveFontLabel' },
				'tmsTtcRangeActiveBg':   { txt: 'tmsTtcTxtActiveBgColor',   picker: 'tmsTtcColorActiveBg',   label: 'tmsTtcAlphaActiveBgLabel' }
			};
			// 動かしたスライダーの id
			const RANGE_ID = e.target.id;
			// スライダーに対応するテキストボックス・ピッカー・ラベルの id。対応表に無いときは undefined
			const IDS      = PAIR_MAP[RANGE_ID];
			// 対応する部品が無いスライダーでは、何もしない
			if (!IDS) {
				return;
			}
			// スライダーの透過度（%）
			const ALPHA_PCT = parseInt(e.target.value, 10);
			// 対応するテキストボックス
			const $TXT      = $('#' + IDS.txt);
			// 対応するカラーピッカー
			const $PICKER   = $('#' + IDS.picker);
			// 対応する透過度のラベル
			const $LABEL    = $('#' + IDS.label);

			$LABEL.text(ALPHA_PCT + '%');

			// テキスト欄が有効な色ならピッカーの RGB + 新 α でテキストを更新
			const CUR_VAL = TMS_TTC_COMMON.Funcs.TrimAll(String($TXT.val()));
			// テキストボックスが空のときは、色を作らない
			if (CUR_VAL === '') {
				return;
			}
			// 正しいカラーコードのときだけ、新しい透過度で色を作り直す
			if (TMS_TTC_OPTIONS.Validation.ValidateColor(CUR_VAL)) {
				// テキストボックスの色の RGB（#rrggbb）
				const RGB6 = TMS_TTC_OPTIONS.Validation.NormalizeColorToHex6(CUR_VAL);
				$PICKER.val(RGB6);
				$TXT.val(TMS_TTC_OPTIONS.Validation.BuildColorWithAlpha(RGB6, ALPHA_PCT));
				$TXT.removeClass('tms-ttc-invalid');
			}
		},

		/**
		 * フォーム入力要素のdirtyフラグ更新ハンドラ
		 * パターン名・URL パターン・各カラー系入力欄の input/change イベントに登録する
		 * @returns {void}
		 */
		OnFormInputDirty: function () {
			TMS_TTC_OPTIONS.State.formDirty = true;
		}
	},

	/**
	 * オプションページのエントリーポイント
	 * DOM 参照取得 → i18n 適用 → storage からルール読込 → 一覧描画 → 各イベントバインドの順で実行する
	 * @returns {Promise<void>}
	 */
	Init: async function () {
		// DOM 参照の一括取得
		TMS_TTC_OPTIONS.Elements.Init();

		// テーマ設定を storage.local から先行読込し、他の UI 構築前に反映する
		// （既定はダーク。ライト設定時のみ body にクラスを付与する）
		try {
			// storage.local から読んだテーマの設定。保存されていないときは theme を持たない
			const THEME_RESULT = await browser.storage.local.get('theme');
			// 保存されたテーマが light か dark のときだけ使う
			if (THEME_RESULT.theme === 'light' || THEME_RESULT.theme === 'dark') {
				TMS_TTC_OPTIONS.State.theme = THEME_RESULT.theme;
			}
		} catch (e) {
			console.error('テーマ設定の読込に失敗しました:', e);
		}
		TMS_TTC_OPTIONS.UI.ApplyTheme();

		// HTML の data-i18n 属性にブラウザ言語のメッセージを適用
		TMS_TTC_COMMON.Funcs.SetDocumentLocale();

		// 初期状態（追加モード）のラベルを明示的に適用（data-i18n と同値になるが冪等化のため実行）
		TMS_TTC_OPTIONS.UI.ApplyModeLabels();

		// storage.sync からルール読込（未保存なら空配列）
		try {
			// storage.sync から読んだ結果。ルールが保存されていないときは rules を持たない
			const RESULT = await browser.storage.sync.get('rules');
			// 読み込んだルールの一覧。保存されていないときは空配列
			let rules    = Array.isArray(RESULT.rules) ? RESULT.rules : [];

			// v1.2.0: 件数上限チェック（50件超過時は強制切詰 → 永続化）
			if (rules.length > 50) {
				// 上限の 50 件を超えた件数
				const EXCESS = rules.length - 50;
				alert(TMS_TTC_COMMON.Funcs.GetMsg('errorMaxRulesExceededOnLoad',
					[String(rules.length), String(EXCESS)]));
				rules = rules.slice(0, 50);
				await browser.storage.sync.set({ rules });
			}

			TMS_TTC_OPTIONS.State.rules = rules.map(function (r) {
				return TMS_TTC_COMMON.Funcs.NormalizeRule(r);
			}).filter(Boolean);
		} catch (e) {
			console.error('ルール読み込みに失敗しました:', e);
			TMS_TTC_OPTIONS.State.rules = [];
		}

		// formDirty の初期化（起動直後はユーザー入力なし）
		TMS_TTC_OPTIONS.State.formDirty = false;

		// 初期描画
		TMS_TTC_OPTIONS.UI.RenderRuleList();

		// バックグラウンドから現在の進捗状態を取得し初期表示に反映する
		// ページを後から開いた場合も、処理中なら進捗バーを続きから表示できる
		try {
			// background.js が持っている今の進捗
			const CURRENT_PROGRESS = await browser.runtime.sendMessage({ type: 'tm-get-progress' });
			TMS_TTC_OPTIONS.UI.UpdateProgress(CURRENT_PROGRESS);
		} catch {
			// バックグラウンド未応答時は idle 扱い（HTML 既定で container は非表示）
		}

		// バックグラウンドからの継続進捗通知を購読
		browser.runtime.onMessage.addListener(TMS_TTC_OPTIONS.Handlers.OnRuntimeMessage);

		// ----- イベントバインド -----
		const H     = TMS_TTC_OPTIONS.Handlers;
		// 画面の要素の参照
		const ELEMS = TMS_TTC_OPTIONS.Elements;

		// フォーム操作（主ボタン・キャンセル）
		$(ELEMS.btnAdd).on('click', H.OnAddRule);
		$(ELEMS.btnCancel).on('click', H.OnCancel);

		// テーマ切替トグル（change で即永続化＋反映）
		$(ELEMS.chkTheme).on('change', H.OnThemeChange);

		// dirty フラグ管理（仕様書 §8.3 の全入力要素）
		$(ELEMS.txtName).on('input', H.OnFormInputDirty);
		$(ELEMS.txtUrlPattern).on('input', H.OnFormInputDirty);
		$(ELEMS.radUrlPrefix).on('change', H.OnFormInputDirty);
		$(ELEMS.radUrlContains).on('change', H.OnFormInputDirty);
		$(ELEMS.radUrlRegexp).on('change', H.OnFormInputDirty);
		$(ELEMS.txtTitlePattern).on('input', H.OnFormInputDirty);
		$(ELEMS.radTitlePrefix).on('change', H.OnFormInputDirty);
		$(ELEMS.radTitleContains).on('change', H.OnFormInputDirty);
		$(ELEMS.radTitleRegexp).on('change', H.OnFormInputDirty);
		$(ELEMS.txtFont).on('input', H.OnFormInputDirty);
		$(ELEMS.txtFontColor).on('input', H.OnFormInputDirty);
		$(ELEMS.colorFont).on('change', H.OnFormInputDirty);
		$(ELEMS.rangeFont).on('input', H.OnFormInputDirty);
		$(ELEMS.txtBgColor).on('input', H.OnFormInputDirty);
		$(ELEMS.colorBg).on('change', H.OnFormInputDirty);
		$(ELEMS.rangeBg).on('input', H.OnFormInputDirty);
		$(ELEMS.txtActiveFontColor).on('input', H.OnFormInputDirty);
		$(ELEMS.colorActiveFont).on('change', H.OnFormInputDirty);
		$(ELEMS.rangeActiveFont).on('input', H.OnFormInputDirty);
		$(ELEMS.txtActiveBgColor).on('input', H.OnFormInputDirty);
		$(ELEMS.colorActiveBg).on('change', H.OnFormInputDirty);
		$(ELEMS.rangeActiveBg).on('input', H.OnFormInputDirty);

		// フォントプレビュー（フォント欄の入力でリアルタイム更新）
		$(ELEMS.txtFont).on('input', TMS_TTC_OPTIONS.UI.UpdateFontPreview);

		// カラーピッカー・テキスト・αスライダーの双方向連動（input イベントでリアルタイム同期）
		$(ELEMS.txtFontColor).on('input', H.OnTextColorInput);
		$(ELEMS.colorFont).on('input', H.OnColorPickerChange);
		$(ELEMS.rangeFont).on('input', H.OnAlphaSliderChange);
		$(ELEMS.txtBgColor).on('input', H.OnTextColorInput);
		$(ELEMS.colorBg).on('input', H.OnColorPickerChange);
		$(ELEMS.rangeBg).on('input', H.OnAlphaSliderChange);
		$(ELEMS.txtActiveFontColor).on('input', H.OnTextColorInput);
		$(ELEMS.colorActiveFont).on('input', H.OnColorPickerChange);
		$(ELEMS.rangeActiveFont).on('input', H.OnAlphaSliderChange);
		$(ELEMS.txtActiveBgColor).on('input', H.OnTextColorInput);
		$(ELEMS.colorActiveBg).on('input', H.OnColorPickerChange);
		$(ELEMS.rangeActiveBg).on('input', H.OnAlphaSliderChange);

		// ルール一覧（動的行）: jQuery イベント委譲で編集・削除ボタン・D&D をハンドル
		const $LIST = $(ELEMS.ruleList);

		$LIST.on('click', '.tms-ttc-btn-edit', function () {
			// 編集ボタンの行のルールの位置
			const IDX = parseInt($(this).attr('data-index'), 10);
			H.OnEditRule(IDX);
		});

		$LIST.on('click', '.tms-ttc-btn-delete', function () {
			// 削除ボタンの行のルールの位置
			const IDX = parseInt($(this).attr('data-index'), 10);
			H.OnDeleteRule(IDX);
		});

		$LIST.on('click', '.tms-ttc-btn-duplicate', function () {
			// 複写ボタンの行のルールの位置
			const IDX = parseInt($(this).attr('data-index'), 10);
			H.OnDuplicateRule(IDX);
		});

		$LIST.on('dragstart', '.tms-ttc-rule-row', function (e) {
			// ドラッグを始めた行のルールの位置
			const IDX = parseInt($(this).attr('data-index'), 10);
			H.OnDragStart(e, IDX);
		});

		$LIST.on('dragover', '.tms-ttc-rule-row', function (e) {
			H.OnDragOver(e);
		});

		$LIST.on('drop', '.tms-ttc-rule-row', function (e) {
			// ドロップした行のルールの位置
			const IDX = parseInt($(this).attr('data-index'), 10);
			H.OnDrop(e, IDX);
		});

		$LIST.on('dragend', '.tms-ttc-rule-row', H.OnDragEnd);
	}
};

// メソッド群を凍結（意図しない変更防止）
DeepFreeze(TMS_TTC_OPTIONS.Validation);
DeepFreeze(TMS_TTC_OPTIONS.UI);
DeepFreeze(TMS_TTC_OPTIONS.Handlers);

// State / Elements は値の変更を許可する必要があるためシール（プロパティ追加は禁止）
Object.seal(TMS_TTC_OPTIONS.State);
Object.seal(TMS_TTC_OPTIONS.Elements);

// トップレベル名前空間を凍結
Object.freeze(TMS_TTC_OPTIONS);

// DOMContentLoaded 後にエントリーポイント実行
document.addEventListener('DOMContentLoaded', TMS_TTC_OPTIONS.Init);
