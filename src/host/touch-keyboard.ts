// The keyboard of a phone for a page of Solder, which draws the text being typed itself and listens to keys: with no
// field in the page, the phone never shows its keyboard, and what it types comes as text and not as keys. A field out of
// sight takes the focus while something is being typed, and each change of its text becomes the keys that make it.

/** How Solder draws a text being typed: its caret, or the text chosen whole. */
export const TYPING = ".caret, .caret-selector, .texto-elegido";
/** Kept at the start of the field: with nothing to erase, a phone does not tell that Backspace was pressed. */
const FILLER = "\u00a0\u00a0";

/** The keys that turn `before` into `after`, typed at its end. */
export function keysBetween(before: string, after: string): string[] {
  let common = 0;
  while (common < before.length && before[common] === after[common]) common += 1;
  const typed = [...after.slice(common)].map((character) => (character === "\n" ? "Enter" : character));
  return [...Array<string>(before.length - common).fill("Backspace"), ...typed];
}

/** Gives a function to call after each touch: it shows or takes away the keyboard, as the page is typing or not. */
export function createTouchKeyboard(): () => void {
  const field = Object.assign(document.createElement("textarea"), { autocomplete: "off", autocapitalize: "off", spellcheck: false, tabIndex: -1 });
  field.setAttribute("aria-label", "Text being typed");
  // 16 px: under it, iOS zooms the page in when the field takes the focus.
  field.style.cssText = "position:fixed;left:0;top:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;pointer-events:none";
  let text = FILLER;
  const reset = () => (field.value = text = FILLER);
  const follow = () => {
    const typing = document.querySelector(TYPING) !== null;
    if (typing === (document.activeElement === field)) return;
    if (!typing) return field.blur();
    reset();
    // Beside the page's body, which Solder draws whole again at every change.
    document.documentElement.append(field);
    field.focus({ preventScroll: true });
    field.setSelectionRange(text.length, text.length);
  };
  // A key a phone does not name is told by the text it leaves.
  field.addEventListener("keydown", (event) => (event.isComposing || event.key === "Unidentified" || event.key === "Process") && event.stopPropagation());
  field.addEventListener("input", () => {
    const keys = keysBetween(text, field.value);
    text = field.value;
    for (const key of keys) document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    if (!field.value.startsWith(FILLER)) reset();
    follow();
  });
  field.addEventListener("keyup", follow);
  return follow;
}
