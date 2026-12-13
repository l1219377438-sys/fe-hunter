import { createApp } from 'vue'
import { parse, findDir, findProp, NodeTypes, type ElementNode } from '@vue/compiler-dom'

type Dict = Record<string, unknown>
type Flags = Record<string, boolean>
type Field = { value: string | number | boolean; style: Flags; tag: string; id?: string | number }

// 只补齐渲染时会丢失的信息。文字、标签、粗体和斜体均从视图中读取。
type Hint = {
  type: string
  keys: string[]
  flags: Record<string, boolean | null>
  id?: string | number
}
type Layout = { group: Array<Hint | Hint[] | Layout> }

function check(ok: unknown, message = '模板和视图不匹配'): asserts ok {
  if (!ok) throw new Error(message)
}

function record(v: unknown): v is Dict {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

function field(v: unknown, row: boolean): asserts v is Field {
  check(record(v) && typeof v.tag === 'string' &&
    /^(?:p|h[1-6]|span|strong|em|div|small|code|pre|b|i|mark|label)$/.test(v.tag), '请使用文本展示标签')
  check(Object.keys(v).every(k => ['value', 'tag', 'style', 'id'].includes(k)), '字段包含未定义的属性')
  check(typeof v.value === 'string' || typeof v.value === 'boolean' || Number.isFinite(v.value), 'value 须为字符串、数字或布尔值')
  check(record(v.style) && Object.values(v.style).every(f => typeof f === 'boolean'), 'style 须为布尔键值对')
  if (row || Object.hasOwn(v, 'id')) {
    check(typeof v.id === 'string' || Number.isFinite(v.id), '列表项需要字符串或数字 id')
  }
}

const reserved = new Set(('as async await break case catch class const continue debugger default delete do else enum export extends false finally for function if implements import in instanceof interface let new null of package private protected public return static super switch this throw true try typeof var void while with yield arguments eval undefined globalThis window document styleHelper constructor prototype toString valueOf hasOwnProperty').split(' '))

// 不把任意 JSON 键拼成表达式。下划线也编码，避免普通键和别名重名。
function symbol(key: string): string {
  if (/^[a-z][a-zA-Z0-9]*$/.test(key) && !reserved.has(key)) return key
  return 'k_' + Array.from(key, c => c.codePointAt(0)!.toString(16)).join('_')
}

function decode(ref: string) {
  const name = ref.split('.').at(-1)!
  if (!name.startsWith('k_')) return name
  if (name === 'k_') return ''
  return name.slice(2).split('_').map(h => String.fromCodePoint(parseInt(h, 16))).join('')
}

function describe(f: Field): Hint {
  const flags = Object.fromEntries(Object.entries(f.style).map(([k, v]) =>
    [k, k === 'bold' || k === 'italic' ? null : v]))
  return { type: typeof f.value, keys: Object.keys(f), flags, id: f.id }
}

function plan(input: unknown) {
  const lines = ['<template>', '  <div>']
  function visit(obj: unknown, prefix: string, pad: string) {
    check(record(obj), '每层都需要一个对象')
    const bindings: Dict = {}
    const layout: Layout = { group: [] }
    for (const [key, item] of Object.entries(obj)) {
      const name = symbol(key), path = prefix + name
      if (record(item) && typeof item.tag !== 'string') {
        lines.push(pad + '<div data-group="' + name + '">')
        const inner = visit(item, path + '.', pad + '  ')
        bindings[name] = inner.bindings
        layout.group.push(inner.layout)
      } else {
        const list = Array.isArray(item)
        const rows: Field[] = []
        for (const f of list ? item : [item]) {
          field(f, list)
          rows.push(f)
        }
        const tag = rows[0]?.tag ?? 'span'
        check(rows.every(f => f.tag === tag), '同一列表内的标签须一致')
        check(new Set(rows.map(f => f.id)).size === rows.length, '同一列表内 id 不能重复')
        const ref = list ? (key.endsWith('s') && key.length > 1 ? symbol(key.slice(0, -1)) : 'row') : path
        const loop = list ? ' v-for="' + ref + ' in ' + path + '" :key="' + ref + '.id"' : ''
        lines.push(pad + '<div' + loop + '>',
          pad + '  <' + tag + ' :style="styleHelper(' + ref + '.style)">{{ ' + ref + '.value }}</' + tag + '>')
        bindings[name] = item
        layout.group.push(list ? rows.map(describe) : describe(rows[0]))
      }
      lines.push(pad + '</div>')
    }
    return { bindings, layout }
  }
  const { bindings, layout } = visit(input, '', '    ')
  lines.push('  </div>', '</template>', '')
  return { source: lines.join('\n'), bindings, layout }
}

export const createTemplate = (data: unknown) => plan(data).source

export function renderInto(host: HTMLElement, data: unknown) {
  const { source, bindings, layout } = plan(data)
  const styleHelper = (s: Flags) => ({
    fontWeight: s.bold ? 'bold' : undefined,
    fontStyle: s.italic ? 'italic' : undefined,
  })
  // Vue 只编译上面生成的模板。输入 JSON 的值通过插值渲染。
  const scratch = document.createElement('div')
  const app = createApp({
    template: source.slice('<template>'.length, source.lastIndexOf('</template>')),
    data: () => bindings,
    methods: { styleHelper },
  })
  app.mount(scratch)
  const snapshot = scratch.firstElementChild!.cloneNode(true) as HTMLElement
  app.unmount()
  // HTML 解析器会吃掉紧跟 <pre> 的第一个换行。注释不参与 textContent。
  for (const pre of snapshot.querySelectorAll('pre')) {
    if (pre.textContent?.startsWith('\n')) pre.prepend(document.createComment(''))
  }
  snapshot.dataset.layout = JSON.stringify(layout)
  host.replaceChildren(snapshot)
}

function readField(wrapper: Element, hint: Hint) {
  const el = wrapper.firstElementChild
  check(wrapper.childElementCount === 1 && el instanceof HTMLElement && !el.childElementCount)
  const text = el.textContent ?? ''
  let value: string | number | boolean = text
  if (hint.type === 'number') {
    check(text.trim() && Number.isFinite(Number(text)), '视图中的数字无效')
    value = Number(text)
  } else if (hint.type === 'boolean') {
    check(text === 'true' || text === 'false', '视图中的布尔值无效')
    value = text === 'true'
  } else check(hint.type === 'string')
  const style = Object.fromEntries(Object.entries(hint.flags).map(([k, v]) =>
    [k, k === 'bold' ? el.style.fontWeight === 'bold' : k === 'italic' ? el.style.fontStyle === 'italic' : v]))
  const parts: Dict = { id: hint.id, value, style, tag: el.localName }
  return Object.fromEntries(hint.keys.map(k => [k, parts[k]]))
}

function elements(node: ElementNode) {
  return node.children.filter((n): n is ElementNode => n.type === NodeTypes.ELEMENT)
}

// 从模板 AST 取得字段名和循环边界，按顺序消费实际渲染的元素，跳过 Vue 的注释锚点。
function readGroup(ast: ElementNode, view: Element, layout: Layout): Dict {
  const blocks = elements(ast)
  check(blocks.length === layout.group.length)
  let i = 0
  const next = () => {
    const el = view.children[i++]
    check(el?.localName === 'div')
    return el
  }
  const pairs = blocks.map((block, index) => {
    const hint = layout.group[index]
    const group = findProp(block, 'data-group')
    if (group?.type === NodeTypes.ATTRIBUTE && group.value) {
      check('group' in hint)
      return [decode(group.value.content), readGroup(block, next(), hint)]
    }
    const loop = findDir(block, 'for')
    if (loop?.exp) {
      check(Array.isArray(hint))
      const ref = loop.exp.loc.source.split(' in ')[1]
      check(ref)
      return [decode(ref), hint.map(item => readField(next(), item))]
    }
    const text = elements(block)[0]?.children[0]
    check(text?.type === NodeTypes.INTERPOLATION && !Array.isArray(hint) && !('group' in hint))
    const ref = text.content.loc.source.trim()
    check(ref.endsWith('.value'))
    return [decode(ref.slice(0, -6)), readField(next(), hint)]
  })
  check(i === view.childElementCount)
  return Object.fromEntries(pairs)
}

export function parserFor(host: HTMLElement) {
  return function parseTemplate(templateString: string) {
    const root = host.firstElementChild
    check(root instanceof HTMLElement && root.dataset.layout && host.childElementCount === 1, '缺少带类型信息的渲染结果')
    // 解析时只读语法树，绝不执行传入的模板表达式。
    const sfc = parse(templateString).children[0]
    check(sfc?.type === NodeTypes.ELEMENT && sfc.tag === 'template')
    const data = readGroup(elements(sfc)[0], root, JSON.parse(root.dataset.layout))
    check(createTemplate(data) === templateString)
    return data
  }
}
