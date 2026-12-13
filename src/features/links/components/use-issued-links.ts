import { useState } from "react";
import { issueLinks } from "../actions";
import {
  checkPersonalGuideText,
  DEFAULT_GUIDE_TEMPLATE,
  renderGuideText,
} from "../guide-text";

type LinkChild = { id: string; name: string; isExcluded: boolean };

type GuideContext = {
  eventId: string;
  eventTitle: string;
  answerDeadline: Date;
  /** 案件の案内文（null なら初期の案内文） */
  guideTemplate: string | null;
};

/** 1人分の、発行したURLと案内文。URLを表示していない園児は null。 */
export type IssuedGuide = {
  url: string;
  /** 共通の案内文に、この園児の値を差し込んだ文 */
  commonText: string;
  /** 保存した個別案内文（なければ共通の案内文を使う） */
  personalText: string | undefined;
  /** コピーする文（保存した個別案内文があれば、その文） */
  text: string;
  /** 編集欄の文（保存していない編集があれば、その文） */
  draft: string;
  /** 保存していない編集があるか */
  isDirty: boolean;
  /** 編集欄の文を保存できない理由（個別URLが欠けている・変わっているなど。なければ空） */
  draftErrors: string[];
};

type TextMap = ReadonlyMap<string, string>;

/** 園児IDごとの文を、変えた新しい Map にする（undefined なら消す）。 */
function updated(map: TextMap, childIds: string[], text?: string): TextMap {
  const next = new Map(map);
  for (const childId of childIds) {
    if (text === undefined) next.delete(childId);
    else next.set(childId, text);
  }
  return next;
}

/**
 * 発行したURLと、園児ごとの個別案内文（保存した文と、編集中の文）を、この画面の中だけで持つ。
 * どれもサーバーやDBには送らず、画面を離れると消える（URLは再表示できないため）。
 */
export function useIssuedLinks(context: GuideContext) {
  const [urls, setUrls] = useState<TextMap>(new Map());
  const [personalTexts, setPersonalTexts] = useState<TextMap>(new Map());
  const [drafts, setDrafts] = useState<TextMap>(new Map());

  function forget(childIds: string[]) {
    setPersonalTexts((previous) => updated(previous, childIds));
    setDrafts((previous) => updated(previous, childIds));
  }

  /** URLを発行する。再発行した園児の個別案内文は、古いURLを含むため取り消す。 */
  async function issue(childIds: string[]) {
    const result = await issueLinks(context.eventId, childIds);
    if ("error" in result) return result;
    setUrls((previous) => {
      const next = new Map(previous);
      for (const { childId, url } of result.links) next.set(childId, url);
      return next;
    });
    forget(childIds);
  }

  /** 対象外にした・削除した園児の、個別案内文を取り消す。 */
  function forgetPersonal(childId: string) {
    forget([childId]);
  }

  /** 対象外の園児のURLは使えないため、表示しない。 */
  function guideOf(child: LinkChild): IssuedGuide | null {
    const url = child.isExcluded ? undefined : urls.get(child.id);
    if (!url) return null;
    const commonText = renderGuideText(
      context.guideTemplate ?? DEFAULT_GUIDE_TEMPLATE,
      {
        childName: child.name,
        eventTitle: context.eventTitle,
        answerDeadline: context.answerDeadline,
        url,
      },
    );
    const personalText = personalTexts.get(child.id);
    const text = personalText ?? commonText;
    const draft = drafts.get(child.id) ?? text;
    return {
      url,
      commonText,
      personalText,
      text,
      draft,
      isDirty: draft !== text,
      draftErrors: checkPersonalGuideText(draft, url),
    };
  }

  /** 編集欄の文を変える（保存した文と同じに戻したら、編集なしとして扱う）。 */
  function setDraft(child: LinkChild, draft: string) {
    const guide = guideOf(child);
    if (!guide) return;
    setDrafts((previous) =>
      updated(previous, [child.id], draft === guide.text ? undefined : draft),
    );
  }

  /** 編集欄の文を保存する。共通の案内文と同じなら、個別案内文なしとして扱う。 */
  function saveDraft(child: LinkChild) {
    const guide = guideOf(child);
    if (!guide || guide.draftErrors.length > 0) return;
    setPersonalTexts((previous) =>
      updated(
        previous,
        [child.id],
        guide.draft === guide.commonText ? undefined : guide.draft,
      ),
    );
    setDrafts((previous) => updated(previous, [child.id]));
  }

  return { issue, guideOf, setDraft, saveDraft, forgetPersonal };
}
