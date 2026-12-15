import { describe, expect, test } from "vitest";
import { fromJst } from "@/domain/datetime/jst";
import {
  checkGuideTemplate,
  checkPersonalGuideText,
  DEFAULT_GUIDE_TEMPLATE,
  joinGuideTexts,
  renderGuideText,
} from "./guide-text";

const VALUES = {
  childName: "山田 花子",
  eventTitle: "個人面談",
  answerDeadline: fromJst("2027-01-12", "17:00"),
  url: "https://example.com/s#abc",
};

describe("案内文の差し替え", () => {
  test("初期の案内文は、園児名・回答期限（日本時間）・URL・共有しないお願いを含む", () => {
    expect(renderGuideText(DEFAULT_GUIDE_TEMPLATE, VALUES)).toBe(
      [
        "山田 花子さんの個人面談の日程調整を行います。",
        "以下の専用URLより、回答期限までに面談を希望する時間帯をご回答ください。",
        "",
        "回答期限：2027年1月12日(火) 17:00",
        "回答用URL：https://example.com/s#abc",
        "",
        "こちらのURLは山田 花子さん専用です。",
        "第三者への共有はお控えください。",
      ].join("\n"),
    );
  });

  test("同じ項目を何度使っても、すべて差し替える", () => {
    expect(renderGuideText("{URL}\n{URL}", VALUES)).toBe(
      "https://example.com/s#abc\nhttps://example.com/s#abc",
    );
  });

  test("差し替えた値の中の「{URL}」や「$&」は、そのまま残す", () => {
    expect(
      renderGuideText("{園児名}：{URL}", {
        ...VALUES,
        childName: "{URL}$&",
      }),
    ).toBe("{URL}$&：https://example.com/s#abc");
  });

  test("まとめてコピーするときは、区切り線でつなぐ", () => {
    expect(joinGuideTexts(["A", "B"])).toBe("A\n\n――――――――――\n\nB");
  });
});

describe("案内文の検査", () => {
  test("初期の案内文は、誤りも注意もない", () => {
    expect(checkGuideTemplate(DEFAULT_GUIDE_TEMPLATE)).toEqual({
      errors: [],
      warnings: [],
    });
  });

  test("{URL} がなければ保存できない", () => {
    expect(checkGuideTemplate("{園児名}さんへ").errors).toEqual([
      "{URL} がありません。個別URLが入らないため、保存できません。",
    ]);
    // 一部を消した場合も同じ
    expect(checkGuideTemplate("{UR} {園児名}").errors).toHaveLength(2);
  });

  test("使えない差し込み項目は保存できない", () => {
    expect(checkGuideTemplate("{名前} {URL} {名前} {園児名}").errors).toEqual([
      "使えない差し込み項目があります：{名前}",
    ]);
  });

  test("空や空白だけは保存できない", () => {
    expect(checkGuideTemplate(" \n").errors).toContain(
      "案内文を入力してください。",
    );
  });

  test("1000文字まで保存でき、「𠮷」も1文字と数える", () => {
    const base = "{URL}{園児名}"; // 10文字
    expect(checkGuideTemplate(base + "𠮷".repeat(990)).errors).toEqual([]);
    expect(checkGuideTemplate(base + "𠮷".repeat(991)).errors).toEqual([
      "案内文は1000文字までです（今は1001文字）。",
    ]);
  });

  test("{園児名} がなければ、保存はできるが注意する", () => {
    expect(checkGuideTemplate("{URL}")).toEqual({
      errors: [],
      warnings: [
        "{園児名} がありません。兄弟姉妹がいる家庭では、どの子のURLか分かりにくくなります。",
      ],
    });
  });
});

describe("個別に編集した案内文の検査", () => {
  const url = "http://localhost:3000/s#AbC_-123";

  test("個別URLがそのまま残っていれば、ほかを自由に変えてよい", () => {
    expect(checkPersonalGuideText(`お知らせ\n${url}\nよろしく`, url)).toEqual(
      [],
    );
    expect(checkPersonalGuideText(`${url}\n再掲：${url}`, url)).toEqual([]);
  });

  test("個別URLが消えている・1文字でも変わっていると誤り", () => {
    expect(checkPersonalGuideText("お知らせ", url)).toHaveLength(1);
    expect(
      checkPersonalGuideText("http://localhost:3000/s#AbC_-12", url),
    ).toHaveLength(1);
    expect(
      checkPersonalGuideText("http://localhost:3000/s#AbC_-1234", url)[0],
    ).toContain("別の個別URL");
  });

  test("別の個別URLが混ざっていると誤り", () => {
    expect(
      checkPersonalGuideText(`${url}\nhttp://localhost:3000/s#Other`, url),
    ).toEqual([
      "別の個別URLが含まれています。この園児のURLだけにしてください。",
    ]);
  });
});
