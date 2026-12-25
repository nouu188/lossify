/**
 * Finds texts that people can read and that are written in the code instead of in src/texts/.
 * It looks at how a string is used first (attribute, className, comparison) and at how it is written second,
 * so it needs no list of words. What it cannot see: one lower-case word outside of an attribute ("late").
 * src/test/marks.ts finds those.
 */

/** Attributes that never hold words. Everything else is looked at. */
const NOT_TEXT = new Set(
  (
    "className class id to href src type variant size role name key htmlFor autoComplete inputMode enterKeyHint side " +
    "align rel target d points viewBox transform fill stroke strokeLinecap strokeLinejoin preserveAspectRatio " +
    "crossOrigin referrerPolicy allow sandbox loading decoding kind value defaultValue orientation spacing lang dir " +
    "autoCapitalize autoCorrect spellCheck translate accept pattern method action aria-live aria-controls " +
    "aria-labelledby aria-describedby aria-current aria-haspopup aria-sort aria-orientation aria-relevant state " +
    "markClassName contentClassName clipPath mask x y cx cy r width height offset gradientUnits dateTime slot"
  ).split(" ")
)
/** Here also one lower-case word is text: <CopyButton what="reminder" />. */
const ALWAYS_TEXT =
  /^(aria-label|aria-description|aria-roledescription|aria-valuetext|title|alt|placeholder|label|what|hint|lead|intro|tab|message|description|pendingLabel|text|heading|question|detail|caption|note|confirm|cancel|confirmLabel|actionLabel|fallback|reason|unit)$/
/** Calls whose strings are never shown. */
const NOT_SHOWN =
  /^(cn|cva|clsx|twMerge|require|import|matchMedia|querySelector|querySelectorAll|closest|getItem|setItem|removeItem|getPropertyValue|setProperty|addEventListener|removeEventListener|getElementById|createElement|createElementNS|setAttribute|getAttribute|useMediaQuery|useStoredOptions|matchPath|startsWith|endsWith|includes|split|join|replace|replaceAll|test|exec|RegExp|DateTimeFormat|RelativeTimeFormat|NumberFormat|ListFormat|Collator|supportedValuesOf|getEntriesByType|CustomEvent|readDraft|writeDraft|discardDraft|useDraft|invalidateTags|observe|wordList)$/

const WORD = /\p{L}{2,}/u
/** Most of the words hold a sign that prose never has inside a word: class names, CSS, keys, addresses. */
const isTechnical = (text) => {
  if (
    /^[\w-]*[/:#@._](?=\S)|^[a-z]+[A-Z]|\(--|\[&|^\d*[a-z]+-[a-z-]+$|^[Mm][\d\s.,-]/.test(
      text
    )
  )
    return true
  const words = text.split(/\s+/)
  const odd = words.filter((w) =>
    /[a-z\d]-[a-z\d[(]|[a-z]:[a-z[]|[[\]{}=<>_/;]|^(flex|grid|block|hidden|relative|absolute|fixed|sticky|truncate|underline|border|rounded|shadow|transition|uppercase|contents|isolate|invisible|size|solid|auto|none|inline)$/.test(
      w
    )
  )
  return odd.length * 2 >= words.length
}
/** "Add song", "Saved", "Stopped.", " joined the club", "can't". Not "flex gap-2", "/app/me", "aria-label" or "scale(0.9)". */
const looksReadable = (raw) => {
  const text = raw.trim()
  if (!WORD.test(text) || isTechnical(text)) return false
  return (
    /^["'“‘(]?\p{Lu}\p{Ll}/u.test(text) || // a capital at the start
    /\p{L}{2,}[,.:;!?…]?\s+["'“‘(]?\p{L}/u.test(text) || // two words
    /\p{Ll}{2,}[….:!?]$|\p{L}['’]\p{L}/u.test(text) || // the end of a sentence, or "can't"
    /^\s+\p{L}|\p{L}[,:]?\s+$/u.test(raw) // a space at one end: a piece of a sentence
  )
}
/** `${n} of ${m} ready`: any word between the values. Not `${width}px`, `draft.${id}` or `key-${n}`. */
const isSentence = (parts) =>
  !parts.some((part) =>
    /[\w)][._/#=-]$|^[._/#=-]\w|^(\/|https?:|#|\?)|^[a-z-]+\(/.test(part.trim())
  ) &&
  parts.some(
    (part) =>
      WORD.test(part.replace(/\b(px|deg|ms|rem|em|vh|vw)\b/g, "")) &&
      !isTechnical(part.trim())
  )

const nameOf = (callee) =>
  callee.type === "Identifier"
    ? callee.name
    : callee.type === "MemberExpression" &&
        callee.property.type === "Identifier"
      ? callee.property.name
      : ""

/** "text": report when it has a word. "maybe": report when it reads like prose. "no": never shown. */
function useOf(node) {
  let from = node
  for (let at = node.parent; at; from = at, at = at.parent) {
    switch (at.type) {
      case "JSXAttribute": {
        const name = at.name.type === "JSXIdentifier" ? at.name.name : ""
        if (ALWAYS_TEXT.test(name)) return "text"
        return NOT_TEXT.has(name) ||
          name.startsWith("data-") ||
          /ClassName$|^on[A-Z]/.test(name)
          ? "no"
          : "maybe"
      }
      case "JSXExpressionContainer":
        // A string as a child is on the page, whatever it looks like.
        if (at.parent.type !== "JSXAttribute") return "text"
        break
      case "CallExpression":
      case "NewExpression": {
        const name = nameOf(at.callee)
        if (from !== at.callee && (NOT_SHOWN.test(name) || /Error$/.test(name)))
          return "no"
        if (
          at.callee.type === "MemberExpression" &&
          at.callee.object.type === "Identifier" &&
          at.callee.object.name === "console"
        )
          return "no"
        // An argument: what the call does with it is not known here.
        if (from !== at.callee) return "maybe"
        break
      }
      case "BinaryExpression":
        if (/^(===|!==|==|!=|in)$/.test(at.operator)) return "no"
        break
      case "SwitchCase":
        if (at.test === from) return "no"
        return "maybe"
      case "Property":
        if (at.key === from && !at.computed) return "no"
        if (at.key.type === "Identifier" && ALWAYS_TEXT.test(at.key.name))
          return "text"
        if (at.key.type === "Identifier" && NOT_TEXT.has(at.key.name))
          return "no"
        return "maybe"
      case "MemberExpression":
        if (at.property === from) return "no"
        break
      case "ImportDeclaration":
      case "ExportNamedDeclaration":
      case "ExportAllDeclaration":
      case "ImportExpression":
      case "TSLiteralType":
      case "TSEnumMember":
      case "TSImportType":
      case "Directive":
        return "no"
      case "ExpressionStatement":
        return at.directive ? "no" : "maybe"
      case "ConditionalExpression":
        if (at.test === from) return "no"
        break
      case "FunctionDeclaration":
      case "FunctionExpression":
      case "BlockStatement":
      case "Program":
        return "maybe"
    }
  }
  return "maybe"
}

/** @type {import("eslint").Rule.RuleModule} */
export default {
  meta: {
    type: "problem",
    docs: { description: "Texts live in src/texts/, in both languages" },
    schema: [
      {
        type: "object",
        properties: { allow: { type: "array", items: { type: "string" } } },
        additionalProperties: false,
      },
    ],
    messages: {
      text: "“{{text}}” can be read by people. Put it into src/texts/ in both languages.",
    },
  },
  create(context) {
    const allow = (context.options[0]?.allow ?? []).map(
      (source) => new RegExp(`^(?:${source})$`, "u")
    )
    const report = (node, text) => {
      const short = text.replace(/\s+/g, " ").trim()
      if (allow.some((ok) => ok.test(short))) return
      context.report({
        node,
        messageId: "text",
        data: { text: short.length > 60 ? `${short.slice(0, 59)}…` : short },
      })
    }
    const check = (node, text, readable) => {
      if (!WORD.test(text)) return
      const use = useOf(node)
      if (
        use === "maybe"
          ? readable(text)
          : use === "text" &&
            !/^[a-z]+(-[a-z]+)+$|^\/|^https?:/.test(text.trim())
      )
        report(node, text)
    }
    return {
      JSXText(node) {
        if (WORD.test(node.value)) report(node, node.value)
      },
      Literal(node) {
        if (typeof node.value === "string")
          check(node, node.value, looksReadable)
      },
      TemplateLiteral(node) {
        if (node.parent.type === "TaggedTemplateExpression") return
        const parts = node.quasis.map((q) => q.value.cooked ?? "")
        check(node, parts.join(" … "), () =>
          parts.length === 1 ? looksReadable(parts[0]) : isSentence(parts)
        )
      },
    }
  },
}
