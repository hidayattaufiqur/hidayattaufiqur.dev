const text = '#c6cac8'
const quiet = '#8b9190'
const bright = '#ffffff'
const string = '#a5c4b1'

const rule = (foreground, ...scope) => ({ scope, settings: { foreground } })

export default {
  name: 'ledger',
  type: 'dark',
  colors: { 'editor.background': '#131515', 'editor.foreground': text },
  tokenColors: [
    rule(quiet, 'comment', 'punctuation', 'keyword.operator', 'meta.brace'),
    rule(bright, 'keyword', 'storage', 'entity.name.function', 'support.function', 'entity.other.attribute-name.multipart'),
    rule(string, 'string', 'constant', 'punctuation.definition.string'),
    rule(text, 'variable', 'entity.name', 'string.unquoted.argument'),
  ],
}
