/** 再発行の前の警告（docs/design.md 6章「配布の管理」）。一括再発行：送ったのに記録し忘れた人がいないかを確かめてもらう。 */
export const REISSUE_WARNING =
  "以前のURLは使えなくなります。送ったのに「配布済み」にしていない園児がいないか、確認してください。";

/** 1人の再発行（未配布）。 */
export const REISSUE_WARNING_UNDISTRIBUTED =
  "以前のURLは使えなくなります。すでに送っている場合は、新しいURLを送り直してください。";

/** 1人の再発行（配布済み）。保護者の手元のURLが使えなくなることを、はっきり伝える。 */
export const REISSUE_WARNING_DISTRIBUTED =
  "配布済みです。保護者に送ったURLは使えなくなるため、新しいURLを送り直してください。";

/** 1人の再発行の結果（一括再発行は、未配布かつ未回答の園児だけが対象のため使わない）。 */
export const REISSUE_RESULT_NOTE =
  "再発行すると「未配布」に戻ります。回答した内容は残ります。";

/** 発行したURLを表示したまま、画面を離れようとしたときの確認。 */
export const LEAVE_WITH_URLS_MESSAGE =
  "発行したURLは、この画面を離れると再表示できません。まだ送っていないURLがある場合は、移動せずに送ってください。移動しますか？";

/** 保存した個別案内文があるまま、画面を離れようとしたときの確認。 */
export const LEAVE_WITH_PERSONAL_EDITS_MESSAGE =
  "発行したURLと、個別案内文は、この画面を離れると消えます。まだ送っていない場合は、移動せずに送ってください。移動しますか？";

/** 保存していない個別案内文があるまま、画面を離れようとしたときの確認。 */
export const LEAVE_WITH_UNSAVED_PERSONAL_MESSAGE =
  "保存していない個別案内文があります。発行したURLと個別案内文は、この画面を離れると消えます。移動しますか？";
