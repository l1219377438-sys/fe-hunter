import './style.css'
import { createTemplate, parserFor, renderInto } from './codec'
import { runChecks } from './checks'
import { expected, nested, sample } from './examples'

const get = (id: string) => document.getElementById(id)!
const input = get('input') as HTMLTextAreaElement
const view = get('view')
const parseTemplate = parserFor(view)
const outputs = { source: '', reverse: '', html: '' }
type Tab = keyof typeof outputs
let current: Tab = 'source'
let baseline = ''

function select(tab: Tab) {
  if (tab !== current) get('code').scrollTop = 0
  current = tab
  for (const key of Object.keys(outputs)) get(key).setAttribute('aria-pressed', String(key === tab))
  get('code').textContent = outputs[tab]
}

function showError(error?: unknown) {
  get('error').hidden = !error
  get('error').textContent = error instanceof Error ? error.message : String(error ?? '')
}

function read() {
  const saved = view.cloneNode(true) as HTMLElement
  saved.querySelectorAll('[contenteditable]').forEach(el => el.removeAttribute('contenteditable'))
  outputs.html = saved.innerHTML
  try {
    const back = parseTemplate(outputs.source)
    outputs.reverse = JSON.stringify(back, null, 2)
    const match = JSON.stringify(back) === baseline
    get('match').textContent = match ? '往返一致' : '视图已修改'
    get('match').className = match ? 'ok' : 'changed'
    showError()
  } catch (error) {
    outputs.reverse = ''
    get('match').textContent = '请检查预览'
    get('match').className = 'changed'
    showError(error)
  }
  select(current)
}

function run() {
  try {
    const data = JSON.parse(input.value)
    const source = createTemplate(data)
    renderInto(view, data)
    baseline = JSON.stringify(data)
    outputs.source = source
    for (const el of view.querySelectorAll<HTMLElement>('div > :only-child')) {
      if (!el.childElementCount && !el.hasAttribute('data-group') && !el.hasAttribute('data-layout')) {
        el.contentEditable = 'plaintext-only'
      }
    }
    get('inputState').textContent = source === expected ? '匹配原题模板' : '已转换'
    read()
  } catch (error) {
    view.replaceChildren()
    outputs.source = outputs.reverse = outputs.html = ''
    select(current)
    get('match').textContent = ''
    get('inputState').textContent = '输入有误'
    showError(error)
  }
}

function loadExample(name: 'basic' | 'deep') {
  input.value = JSON.stringify(name === 'basic' ? sample : nested, null, 2)
  input.setSelectionRange(0, 0)
  input.scrollTop = input.scrollLeft = get('code').scrollTop = 0
  for (const key of ['basic', 'deep']) get(key).setAttribute('aria-pressed', String(name === key))
  select('source')
  run()
}

for (const id of ['basic', 'deep'] as const) get(id).onclick = () => loadExample(id)
for (const id of ['source', 'reverse', 'html'] as const) get(id).onclick = () => select(id)
get('run').onclick = run
input.oninput = () => {
  get('inputState').textContent = '待运行'
  for (const key of ['basic', 'deep']) get(key).setAttribute('aria-pressed', 'false')
}
input.onkeydown = e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault()
    run()
  }
}
view.oninput = () => {
  if (current !== 'reverse') get('code').scrollTop = 0
  current = 'reverse'
  read()
}
const checks = runChecks()
const passed = checks.filter(c => c.pass).length
get('summary').textContent = passed + '/' + checks.length + ' 通过'
get('summary').onclick = () => get('checks').setAttribute('open', '')
for (const result of checks) {
  const li = document.createElement('li')
  li.textContent = result.pass ? '✓  ' + result.name : '×  ' + result.name + '　' + result.reason
  li.className = result.pass ? 'ok' : 'changed'
  get('results').append(li)
}
loadExample('basic')
