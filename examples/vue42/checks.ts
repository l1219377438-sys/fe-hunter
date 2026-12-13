import { createTemplate, renderInto, parserFor } from './codec'
import { expected, sample, nested } from './examples'

function same(a: unknown, b: unknown) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw Error('结果不一致')
}

function mustFail(run: () => unknown) {
  try { run() } catch { return }
  throw Error('应拒绝该输入')
}

// 每次只保留已序列化的渲染结果，确保逆向转换没引用输入对象。
function roundTrip(input: unknown) {
  const live = document.createElement('section')
  const host = document.createElement('section')
  const template = createTemplate(input)
  renderInto(live, input)
  host.innerHTML = live.innerHTML
  const parseTemplate = parserFor(host)
  same(parseTemplate(template), input)
  return { host, template, parseTemplate }
}

export function runChecks() {
  const tests: Array<[string, () => void]> = [
    ['模板逐字符一致，含末尾换行', () => same(createTemplate(sample), expected)],
    ['重读 HTML，保留数字、id 和样式键顺序', () => roundTrip(sample)],
    ['同一模板配不同视图，结果不同', () => {
      const second = structuredClone(sample)
      second.name.value = '另一个人'
      second.age.value = 31
      second.skills.pop()
      const a = roundTrip(sample), b = roundTrip(second)
      same(a.template, b.template)
      same(a.parseTemplate(expected), sample)
      same(b.parseTemplate(expected), second)
    }],
    ['修改视图中的文字和粗体，逆向结果跟着变化', () => {
      const { host, parseTemplate } = roundTrip(sample)
      const title = host.querySelector('p')!
      title.textContent = 'A & B'
      title.style.fontWeight = 'normal'
      const changed = structuredClone(sample)
      changed.name.value = 'A & B'
      changed.name.style.bold = false
      same(parseTemplate(expected), changed)
    }],
    ['嵌套组、空列表、数字字符串、换行和布尔值', () => {
      roundTrip(nested)
      roundTrip({ text: { value: '\n第一行\n第二行', tag: 'pre', style: {} } })
    }],
    ['特殊键名和插值文本按字面显示', () => {
      const value = '<em> & " {{ 2 + 2 }} ' + "'"
      const { host } = roundTrip({ ['a. " & <> {{ x }}']: { tag: 'p', style: {}, value } })
      same(host.querySelector('p')!.textContent, value)
      same(host.querySelector('em'), null)
    }],
    ['相邻列表、非连续 id、空字符串、保留字', () => {
      const item = { id: 'x&2', value: '', style: { inline: true }, tag: 'span' }
      roundTrip({ items: [item], others: [{ ...item, id: 97 }], default: {}, '': [] })
    }],
    ['缺少渲染结果或模板不匹配时拒绝猜测', () => {
      mustFail(() => parserFor(document.createElement('div'))(expected))
      const { parseTemplate } = roundTrip(sample)
      mustFail(() => parseTemplate(expected.replace('age.value', 'age.other')))
    }],
    ['拒绝非展示标签、重复 id 和丢失字段', () => {
      const row = sample.skills[0]
      mustFail(() => createTemplate({ bad: { ...row, tag: 'input' } }))
      mustFail(() => createTemplate({ rows: [row, row] }))
      mustFail(() => createTemplate({ bad: { value: 1, tag: 'p' } }))
      mustFail(() => createTemplate({ bad: { ...row, unknown: true } }))
    }],
  ]
  return tests.map(([name, run]) => {
    try { run(); return { name, pass: true } }
    catch (err) { return { name, pass: false, reason: String(err) } }
  })
}
