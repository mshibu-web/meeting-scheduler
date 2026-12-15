import { formatDateTime } from "@/lib/format";

/**
 * 案内文の差し込み項目。保存するのは差し込み項目を含む文だけで、
 * 実際の値（とくに個別URL）は、コピーする直前に画面の中だけで差し替える。
 */
export const GUIDE_PLACEHOLDERS = [
  "園児名",
  "回答期限",
  "面談名",
  "URL",
] as const;
export type GuidePlaceholder = (typeof GUIDE_PLACEHOLDERS)[number];

/** 案内文の上限（DBの制約と同じ値。「𠮷」のような字も1文字と数える）。 */
export const MAX_GUIDE_TEMPLATE_LENGTH = 1000;

/** 初期の案内文（requirements.md 3.7 の例）。兄弟姉妹で取り違えないよう、園児名を入れる。 */
export const DEFAULT_GUIDE_TEMPLATE = [
  "{園児名}さんの{面談名}の日程調整を行います。",
  "以下の専用URLより、回答期限までに面談を希望する時間帯をご回答ください。",
  "",
  "回答期限：{回答期限}",
  "回答用URL：{URL}",
  "",
  "こちらのURLは{園児名}さん専用です。",
  "第三者への共有はお控えください。",
].join("\n");

export type GuideTemplateCheck = {
  /** 保存できない理由（なければ空） */
  errors: string[];
  /** 保存はできるが、確かめてほしいこと */
  warnings: string[];
};

const KNOWN_PLACEHOLDER = new RegExp(
  `\\{(${GUIDE_PLACEHOLDERS.join("|")})\\}`,
  "g",
);
const ANY_PLACEHOLDER = /\{[^{}\n]*\}/g;

/** 案内文を保存できるか調べる（条件はDB関数 set_guide_template と同じ）。 */
export function checkGuideTemplate(template: string): GuideTemplateCheck {
  const errors: string[] = [];
  const length = [...template].length;
  if (template.trim() === "") errors.push("案内文を入力してください。");
  if (length > MAX_GUIDE_TEMPLATE_LENGTH) {
    errors.push(
      `案内文は${MAX_GUIDE_TEMPLATE_LENGTH}文字までです（今は${length}文字）。`,
    );
  }
  if (!template.includes("{URL}")) {
    errors.push("{URL} がありません。個別URLが入らないため、保存できません。");
  }
  const unknown = template
    .replace(KNOWN_PLACEHOLDER, "")
    .match(ANY_PLACEHOLDER);
  if (unknown) {
    errors.push(
      `使えない差し込み項目があります：${[...new Set(unknown)].join("、")}`,
    );
  }

  const warnings = template.includes("{園児名}")
    ? []
    : [
        "{園児名} がありません。兄弟姉妹がいる家庭では、どの子のURLか分かりにくくなります。",
      ];
  return { errors, warnings };
}

type GuideValues = {
  childName: string;
  eventTitle: string;
  answerDeadline: Date;
  url: string;
};

/**
 * 差し込み項目を実際の値に差し替える。1回だけ置き換えるため、
 * 園児名などに「{URL}」のような文字が含まれていても、さらに置き換わることはない。
 */
export function renderGuideText(
  template: string,
  { childName, eventTitle, answerDeadline, url }: GuideValues,
): string {
  const values: Record<GuidePlaceholder, string> = {
    園児名: childName,
    回答期限: formatDateTime(answerDeadline),
    面談名: eventTitle,
    URL: url,
  };
  return template.replace(
    KNOWN_PLACEHOLDER,
    (_, key: GuidePlaceholder) => values[key],
  );
}

/**
 * 1人分の案内文を個別に編集したとき、その園児の個別URLがそのまま残っているか調べる。
 * 1文字でも変えると無効なURLになるため、完全に一致するものが必要。
 * 別の個別URL（ほかの園児の分や、書き換えたもの）が混ざっていても、誤りにする。
 */
export function checkPersonalGuideText(text: string, url: string): string[] {
  if (!text.includes(url)) {
    return [
      "個別URLが消えているか、変わっています。「共通の案内文に戻す」で元に戻せます。",
    ];
  }
  const fragment = url.slice(url.indexOf("/s#"));
  const others = (text.match(/\/s#[A-Za-z0-9_-]*/g) ?? []).filter(
    (found) => found !== fragment,
  );
  return others.length > 0
    ? ["別の個別URLが含まれています。この園児のURLだけにしてください。"]
    : [];
}

/** まとめてコピーするときは、園児ごとの案内文を区切り線でつなぐ。 */
export function joinGuideTexts(texts: readonly string[]): string {
  return texts.join("\n\n――――――――――\n\n");
}
