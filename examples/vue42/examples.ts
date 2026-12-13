// 基准来自 https://github.com/BetaSu/fe-hunter/issues/42
export const sample = {
  name: {
    value: 'byoungd',
    style: {
      bold: true,
      italic: true,
      inline: false,
    },
    tag: 'p',
  },
  age: {
    value: 18,
    style: {
      bold: false,
      italic: true,
    },
    tag: 'h2',
  },
  skills: [
    {
      id: '0',
      value: 'Vue',
      style: {
        bold: true,
        italic: false,
      },
      tag: 'span',
    },
    {
      id: '1',
      value: 'React',
      style: {
        bold: true,
        italic: false,
      },
      tag: 'span',
    },
    {
      id: '2',
      value: 'Rust',
      style: {
        bold: false,
        italic: true,
      },
      tag: 'span',
    },
  ],
}

export const expected = `<template>
  <div>
    <div>
      <p :style="styleHelper(name.style)">{{ name.value }}</p>
    </div>
    <div>
      <h2 :style="styleHelper(age.style)">{{ age.value }}</h2>
    </div>
    <div v-for="skill in skills" :key="skill.id">
      <span :style="styleHelper(skill.style)">{{ skill.value }}</span>
    </div>
  </div>
</template>
`

export const nested = {
  '个人资料': {
    '标题 / Title': { tag: 'h3', value: '鱼 & 薯条 <限时> "{{ price }}"', style: { bold: true } },
    '编号': { value: '0018', tag: 'code', style: {} },
    notes: [
      { id: 70, tag: 'p', value: '首行\n次行', style: { italic: true, inline: false } },
      { id: '71', tag: 'p', value: 0, style: { bold: false } },
    ],
  },
  empty: [],
  visible: { tag: 'strong', style: {}, value: false },
}
