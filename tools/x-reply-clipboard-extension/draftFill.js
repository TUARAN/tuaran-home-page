(function (root) {
  "use strict";

  const CHANNEL = "x-reply-clipboard-draft-v2";
  const HANDLER_KEY = "__xReplyClipboardDraftMessageHandlerV2";
  const PLACEHOLDER_RE = /^(Post your reply|发布你的回复|写回复|Tweet your reply|What’s happening\?|What's happening\?|有什么新鲜事？)$/i;
  const REPLY_EDITOR_SELECTOR = '[data-testid^="tweetTextarea_"][contenteditable="true"][role="textbox"]';
  const PANEL_SELECTOR = "#x-reply-clipboard-panel";

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function visibleEditor(editor) {
    if (!editor) return null;
    const rect = editor.getBoundingClientRect?.();
    if (rect && rect.width === 0 && rect.height === 0) return null;
    return editor;
  }

  function articleEditor() {
    const rootNode = document.querySelector("[data-testid='composer']");
    if (!rootNode) return null;
    if (rootNode.getAttribute("contenteditable") === "true") return visibleEditor(rootNode);
    return visibleEditor(rootNode.querySelector("[contenteditable='true']"));
  }

  function compactText(value) {
    return String(value || "").replace(/\s+/gu, "");
  }

  function articleFilled(rendered, phrase) {
    const left = compactText(rendered);
    const right = compactText(phrase);
    if (!right || right.length < 40) return false;
    return left === right || (left.includes(right.slice(0, 40)) && left.includes(right.slice(-24)));
  }

  function replyEditor(scope = "reply") {
    if (scope === "article") return articleEditor();
    if (scope === "post") {
      const legacy = Array.from(document.querySelectorAll(REPLY_EDITOR_SELECTOR))
        .find((editor) => !editor.closest('[role="dialog"]') && !editor.closest("article") && visibleEditor(editor));
      if (legacy) return legacy;
      const editors = Array.from(document.querySelectorAll("main textarea")).filter(editor =>
        !editor.closest('[role="dialog"], [role="article"], article, #x-reply-clipboard-panel')
        && visibleEditor(editor) && ["placeholder", "aria-label"].some(key =>
          /^(?:What['’]s happening\?|有什么新鲜事[?？])$/iu.test(editor.getAttribute(key)?.trim())));
      return editors.length === 1 ? editors[0] : null;
    }
    if (scope === "compose") {
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"]'));
      for (const dialog of dialogs) {
        const button = dialog.querySelector('[data-testid="tweetButton"], [data-testid="tweetButtonInline"]');
        const label = String(button?.innerText || button?.textContent || "").replace(/\s+/gu, " ").trim();
        const preview = String(dialog.innerText || dialog.textContent || "").slice(0, 240);
        if (/^(?:Reply|回复)$/iu.test(label)) continue;
        if (/Replying to|正在回复|Tweet your reply|发布你的回复/iu.test(preview)) continue;
        const editor = visibleEditor(dialog.querySelector(REPLY_EDITOR_SELECTOR));
        if (editor && !editor.closest("article")) return editor;
      }
      return null;
    }
    const dialogs = Array.from(document.querySelectorAll('[role="dialog"]'));
    for (const dialog of dialogs) {
      const editor = visibleEditor(dialog.querySelector(REPLY_EDITOR_SELECTOR) || dialog.querySelector('textarea[aria-label="Post your reply"], textarea[placeholder="Post your reply"], textarea'));
      if (editor) return editor;
    }
    const strict = visibleEditor(document.querySelector(REPLY_EDITOR_SELECTOR));
    if (strict) return strict;
    const textarea = Array.from(document.querySelectorAll('textarea[aria-label="Post your reply"], textarea[placeholder="Post your reply"]'))
      .find((editor) => visibleEditor(editor) && !editor.closest(PANEL_SELECTOR)) || null;
    if (textarea) return textarea;
    const candidates = document.querySelectorAll('[contenteditable="true"], [contenteditable="plaintext-only"], [role="textbox"]');
    for (const editor of candidates) {
      if (!visibleEditor(editor) || editor.closest?.(PANEL_SELECTOR)) continue;
      let current = editor;
      for (let depth = 0; current && depth < 8; depth += 1) {
        if (current === document.body || current === document.documentElement) break;
        const text = String(current.innerText || "");
        if (text.length < 2500 && /Replying to|正在回复|Post your reply|发布你的回复|Tweet your reply|写回复/iu.test(text)) {
          return editor;
        }
        current = current.parentElement;
      }
    }
    return null;
  }

  function fiberDraft(element) {
    if (!element) return null;
    const key = Object.keys(element).find((name) => name.startsWith("__reactFiber$") || name.startsWith("__reactInternalInstance$"));
    let fiber = key ? element[key] : null;
    for (let depth = 0; depth < 100 && fiber; depth += 1) {
      if (fiber.stateNode?.props?.editorState && typeof fiber.stateNode.props.onChange === "function") return fiber.stateNode;
      fiber = fiber.return;
    }
    return null;
  }

  function findDraftNode(editor) {
    let element = editor;
    for (let depth = 0; depth < 8 && element; depth += 1) {
      const node = fiberDraft(element);
      if (node) return node;
      element = element.parentElement;
    }
    return null;
  }

  function readDraftText(node) {
    const parts = [];
    node?.props?.editorState?.getCurrentContent?.()?.getBlockMap?.()?.forEach?.((block) => {
      parts.push(String(block.getText?.() || ""));
    });
    return parts.join("\n").replace(/\u200b/g, "").trim();
  }

  function visibleDraftText(editor) {
    const raw = typeof editor?.value === "string" ? editor.value : (editor?.innerText || editor?.textContent || "");
    const text = String(raw)
      .replace(/\u200b/g, "")
      .trim();
    return PLACEHOLDER_RE.test(text) ? "" : text;
  }

  function comparableDraftText(editor, scope) {
    const text = visibleDraftText(editor);
    if (scope !== "post" && scope !== "compose") return text;
    return text
      .replace(/\r/gu, "")
      .split(/\n+/u)
      .map((line) => line.trim())
      .filter((line) => line && !/^(?:What’s happening\?|What's happening\?|有什么新鲜事？)$/iu.test(line))
      .join("\n\n");
  }

  function isRecoverableDuplicateOrPlaceholderMix(value, phrase) {
    if (value === `${phrase}${phrase}`) return true;
    const normalizedValue = String(value || "").replace(/\s+/g, "").toLowerCase();
    const normalizedPhrase = String(phrase || "").replace(/\s+/g, "").toLowerCase();
    if (!normalizedValue.startsWith(normalizedPhrase)) return false;
    const remainder = normalizedValue.slice(normalizedPhrase.length);
    return Boolean(remainder) && ["postyourreply", "发布你的回复", "写回复", "tweetyourreply"]
      .some((placeholder) => placeholder.endsWith(remainder));
  }

  function characterSample(node) {
    let sample = null;
    node?.props?.editorState?.getCurrentContent?.()?.getBlockMap?.()?.forEach?.((block) => {
      if (sample) return;
      const list = block?.getCharacterList?.();
      const size = typeof list?.size === "number" ? list.size : 0;
      for (let index = 0; index < size; index += 1) {
        const character = list.get?.(index);
        if (character?.set && character.getStyle) {
          sample = { block, character };
          return;
        }
      }
      const first = list?.first?.();
      if (!sample && first?.set && first.getStyle) sample = { block, character: first };
    });
    return sample;
  }

  function writeReplyDraft(node, text) {
    const phrase = String(text ?? "");
    const editorState = node.props.editorState;
    const EditorState = editorState.constructor;
    const SelectionState = editorState.getSelection().constructor;
    const contentState = editorState.getCurrentContent();
    const sample = characterSample(node);
    if (!sample?.block || !sample?.character) {
      throw new Error("X_DRAFT_CHARACTER_SAMPLE_MISSING");
    }
    const BlockMap = contentState.getBlockMap().constructor;
    const CharacterList = sample.block.getCharacterList().constructor;
    const plainStyle = sample.character.getStyle().clear();
    let nextBlockMap = BlockMap();
    const lines = phrase.replace(/\r/gu, "").split("\n");
    let firstKey = "";
    let lastKey = "";
    lines.forEach((line) => {
      let characterList = CharacterList();
      for (let index = 0; index < line.length; index += 1) {
        characterList = characterList.push(sample.character.set("style", plainStyle).set("entity", null));
      }
      const key = `r${Math.random().toString(36).slice(2, 7)}`;
      if (!firstKey) firstKey = key;
      lastKey = key;
      nextBlockMap = nextBlockMap.set(key, sample.block.merge({
        key,
        type: "unstyled",
        text: line,
        characterList,
        depth: 0
      }));
    });
    const selectionBefore = SelectionState.createEmpty(firstKey);
    const selectionAfter = SelectionState.createEmpty(lastKey);
    const nextContent = contentState
      .set("blockMap", nextBlockMap)
      .set("selectionBefore", selectionBefore)
      .set("selectionAfter", selectionAfter);
    let nextEditorState = EditorState.push(editorState, nextContent, "insert-fragment");
    if (typeof EditorState.moveSelectionToEnd === "function") {
      nextEditorState = EditorState.moveSelectionToEnd(nextEditorState);
    }
    node.props.onChange(nextEditorState);
    return nextEditorState;
  }

  function focusEditor(editor) {
    editor.focus();
    const selection = window.getSelection?.();
    if (!selection || typeof document.createRange !== "function") return;
    const range = document.createRange();
    range.selectNodeContents(editor);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  // execCommand needs the X editor focused. When the user is typing in the
  // extension panel, borrow focus for one synchronous command and give it back
  // with the caret, so no keystroke lands in the X editor.
  function panelFocus() {
    const active = document.activeElement;
    if (!active || active === document.body || !active.closest?.(PANEL_SELECTOR)) return null;
    const caret = typeof active.selectionStart === "number"
      ? { start: active.selectionStart, end: active.selectionEnd, direction: active.selectionDirection }
      : null;
    return { active, caret };
  }

  function returnFocus(held) {
    if (!held?.active?.isConnected || document.activeElement === held.active) return;
    try {
      held.active.focus({ preventScroll: true });
      if (held.caret && typeof held.active.setSelectionRange === "function") {
        held.active.setSelectionRange(held.caret.start, held.caret.end, held.caret.direction || "none");
      }
    } catch (error) {
      // The field may have been removed or changed type; leave focus where it is.
    }
  }

  function withEditorFocus(editor, command) {
    const held = panelFocus();
    focusEditor(editor);
    try {
      return command();
    } catch (error) {
      return false;
    } finally {
      returnFocus(held);
    }
  }

  function insertWithCommand(editor, phrase) {
    if (editor?.tagName === "TEXTAREA" || editor?.tagName === "INPUT") {
      const prototype = editor.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
      if (setter) setter.call(editor, phrase);
      else editor.value = phrase;
      editor.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }
    return withEditorFocus(editor, () => document.execCommand("insertText", false, phrase));
  }

  async function clearReplyComposer(scope = "reply") {
    const editor = replyEditor(scope);
    if (!editor) return { ok: true, via: "absent" };
    if (editor.tagName === "TEXTAREA" || editor.tagName === "INPUT") {
      insertWithCommand(editor, "");
      await sleep(80);
      return comparableDraftText(editor, scope) === ""
        ? { ok: true, via: "value" }
        : { ok: false, reason: "compose-failed", seen: comparableDraftText(editor, scope) };
    }
    const node = findDraftNode(editor);
    if (node && characterSample(node)) {
      try {
        writeReplyDraft(node, "");
      } catch (error) {
        return { ok: false, reason: "compose-failed" };
      }
      await sleep(80);
      return { ok: comparableDraftText(editor, scope) === "", via: "draft" };
    }
    const deleted = Boolean(withEditorFocus(editor, () => document.execCommand("delete", false, null)));
    await sleep(80);
    return comparableDraftText(editor, scope) === ""
      ? { ok: true, via: deleted ? "delete" : "empty" }
      : { ok: false, reason: "compose-failed", seen: comparableDraftText(editor, scope) };
  }

  async function fillReplyComposer(text, options = {}) {
    const phrase = String(text || "").replace(/\u200b/g, "").trim();
    const forceDraft = Boolean(options.forceDraft);
    if (!phrase) return { ok: false, reason: "compose-failed" };
    const editor = replyEditor(options.scope);
    if (!editor) return { ok: false, reason: "no-editor" };

    if (editor.tagName === "TEXTAREA" || editor.tagName === "INPUT") {
      const existing = comparableDraftText(editor, options.scope);
      if (existing === phrase) return { ok: true, via: "existing" };
      if (existing && !forceDraft) return { ok: false, reason: "compose-mismatch", seen: existing };
      insertWithCommand(editor, phrase);
      await sleep(120);
      const liveEditor = replyEditor(options.scope) || editor;
      const seen = comparableDraftText(liveEditor, options.scope);
      return seen === phrase
        ? { ok: true, via: "value" }
        : { ok: false, reason: "compose-failed", seen };
    }

    if (options.scope === "article") {
      insertWithCommand(editor, " ");
      await sleep(80);
      const liveEditor = replyEditor("article") || editor;
      const node = findDraftNode(liveEditor);
      if (!node || !characterSample(node)) return { ok: false, reason: "compose-failed" };
      let nextState = null;
      try {
        nextState = writeReplyDraft(node, phrase);
      } catch (error) {
        return { ok: false, reason: "compose-failed" };
      }
      const seen = readDraftText({ props: { editorState: nextState } });
      await sleep(120);
      const rendered = visibleDraftText(replyEditor("article") || liveEditor);
      return articleFilled(seen, phrase) && articleFilled(rendered, phrase)
        ? { ok: true, via: "draft-blocks" }
        : { ok: false, reason: "compose-failed", seen: rendered || seen };
    }

    let visible = comparableDraftText(editor, options.scope);
    if (options.scope === "post" || options.scope === "compose") {
      if (visible === phrase) return { ok: true, via: "existing" };
      if (visible) return { ok: false, reason: "compose-mismatch", seen: visible };

      // A fresh DraftJS composer has no CharacterMetadata sample. Insert one
      // temporary character, then replace the complete Draft state with one
      // block per line. Passing a multi-line string to execCommand directly
      // makes X duplicate the final paragraph inside the first block.
      insertWithCommand(editor, " ");
      await sleep(80);
      let liveEditor = replyEditor(options.scope) || editor;
      const node = findDraftNode(liveEditor);
      if (node && characterSample(node)) {
        let nextState = null;
        try {
          nextState = writeReplyDraft(node, phrase);
        } catch (error) {
          return { ok: false, reason: "compose-failed", seen: readDraftText(node) };
        }
        const seen = readDraftText({ props: { editorState: nextState } });
        await sleep(120);
        liveEditor = replyEditor(options.scope) || liveEditor;
        const rendered = comparableDraftText(liveEditor, options.scope);
        return seen === phrase && rendered === phrase
          ? { ok: true, via: "draft-blocks" }
          : { ok: false, reason: "compose-failed", seen: rendered || seen };
      }

      // Plain contenteditable fixtures and non-Draft fallbacks still use the
      // browser command, with the temporary character selected and replaced.
      insertWithCommand(liveEditor, phrase);
      await sleep(100);
      liveEditor = replyEditor(options.scope) || liveEditor;
      visible = comparableDraftText(liveEditor, options.scope);
      return visible === phrase
        ? { ok: true, via: "command-fallback" }
        : { ok: false, reason: "compose-failed", seen: visible };
    }
    if (!forceDraft) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        insertWithCommand(editor, phrase);
        await sleep(80);
        visible = comparableDraftText(editor, options.scope);
        if (visible === phrase) return { ok: true, via: attempt === 0 ? "command" : "command-retry" };
        if (isRecoverableDuplicateOrPlaceholderMix(visible, phrase)) {
          insertWithCommand(editor, phrase);
          await sleep(80);
          visible = comparableDraftText(editor, options.scope);
          if (visible === phrase) return { ok: true, via: "command-repair" };
        }
        if (visible) break;
      }
    }
    if (visible === phrase) return { ok: true, via: "command" };
    if (isRecoverableDuplicateOrPlaceholderMix(visible, phrase)) {
      insertWithCommand(editor, phrase);
      await sleep(80);
      const repaired = comparableDraftText(editor, options.scope);
      if (repaired === phrase) return { ok: true, via: "command-repair" };
    }
    if (visible && !forceDraft) return { ok: false, reason: "compose-mismatch", seen: visible };

    let node = findDraftNode(editor);
    if (forceDraft && (!node || !characterSample(node)) && !visible) {
      // X may expand an @mention while execCommand inserts the full reply,
      // leaving the question twice. Seed one character, then replace DraftJS
      // state with the exact reply without triggering mention completion.
      insertWithCommand(editor, " ");
      await sleep(80);
      node = findDraftNode(replyEditor(options.scope) || editor);
    }
    if (!node || !characterSample(node)) {
      if (forceDraft) {
        insertWithCommand(editor, phrase);
        await sleep(100);
        const replaced = comparableDraftText(editor, options.scope);
        return replaced === phrase
          ? { ok: true, via: "command-replace" }
          : { ok: false, reason: "compose-failed", seen: replaced };
      }
      return { ok: false, reason: "compose-failed", seen: node ? readDraftText(node) : "" };
    }
    let nextState = null;
    try {
      nextState = writeReplyDraft(node, phrase);
    } catch (error) {
      return { ok: false, reason: "compose-failed", seen: readDraftText(node) };
    }
    const seen = readDraftText({ props: { editorState: nextState } });
    await sleep(80);
    const rendered = comparableDraftText(editor, options.scope);
    return seen === phrase && rendered === phrase
      ? { ok: true, via: "draft" }
      : { ok: false, reason: "compose-failed", seen: rendered || seen };
  }

  const api = {
    CHANNEL,
    findDraftNode,
    readDraftText,
    visibleDraftText,
    comparableDraftText,
    isRecoverableDuplicateOrPlaceholderMix,
    characterSample,
    writeReplyDraft,
    fillReplyComposer,
    clearReplyComposer,
    withEditorFocus
  };

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.XReplyClipboardDraft = api;

  if (typeof window !== "undefined" && root === window && typeof module === "undefined") {
    const previousHandler = window[HANDLER_KEY];
    if (typeof previousHandler === "function") {
      window.removeEventListener("message", previousHandler);
    }
    const onDraftMessage = (event) => {
      if (event.source !== window || event.data?.channel !== CHANNEL || event.data?.direction !== "request") return;
      const requestId = event.data.requestId;
      const write = event.data.clear
        ? clearReplyComposer(event.data.scope)
        : fillReplyComposer(event.data.text, { forceDraft: event.data.forceDraft, scope: event.data.scope });
      write.then((result) => {
        window.postMessage({ channel: CHANNEL, direction: "response", requestId, result }, "*");
      });
    };
    window[HANDLER_KEY] = onDraftMessage;
    window.addEventListener("message", onDraftMessage);
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
