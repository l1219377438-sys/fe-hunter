# Vue 模板与 JSON 双向转换

对应 [前端赏金猎人第 42 题](https://github.com/BetaSu/fe-hunter/issues/42)。用 Node.js 22.12+ 运行 `npm ci` 和 `npm run dev`。页面启动时会在浏览器中跑 9 项检查。点击页头的检查结果可以展开明细。`npm test` 单独检查 TypeScript 类型并构建生产版。

在原题示例中，点击预览里的 18，把它改为 23。反向 JSON 会显示数字 23，输入框里仍是 18。重新运行转换可恢复输入值。另一个示例包含嵌套组、空数组、非连续 ID、中文键和特殊符号。

## 调用方式

```ts
import { createTemplate, renderInto, parserFor } from './codec'
import { sample as data, expected as templateString } from './examples'

const host = document.createElement('section')
renderInto(host, data)
const parseTemplate = parserFor(host)

console.assert(createTemplate(data) === templateString)
console.assert(JSON.stringify(parseTemplate(templateString)) === JSON.stringify(data))
```

`{{ age.value }}` 对所有年龄都相同。渲染得到的 `18` 也无法区分数字和字符串，Vue 的列表 key 还会从 HTML 中消失。所以在挂载时给根元素添加 `data-layout`，保留字段顺序、值类型、列表 ID、样式键和未显示的样式。它不存姓名、年龄等 `value` 内容。模板字符串本身不变。

解析时，Vue 编译器只解析传入字符串的语法树。字段名和循环从模板解析，文本、标签、粗体和斜体从渲染后的元素读取。最后重新生成模板并检查是否一致。测试还把渲染结果序列化后放进新容器，验证解析不依赖原对象。

## 支持范围

- 输入是由字段、同标签字段列表和嵌套分组组成的 JSON 对象。列表项需要互不重复的字符串或数字 ID。
- 字段有 `value`、`style`、`tag` 和可选 `id`。值支持字符串、有限数字、布尔值。样式是布尔键值对，显示粗体和斜体，其余标志原样保留。
- 标签限于 `codec.ts` 列出的文本展示标签。特殊键名会转成可逆的变量名。插值文本交给 Vue 转义。预览只编译生成器自己的模板。
- 逆向转换需要配套的渲染结果，且只接受生成器输出的模板格式。不要单独丢掉渲染结果或其中的 `data-layout`。
