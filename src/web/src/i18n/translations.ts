export type Language = "en" | "zh";

export const LANGUAGES: [language: Language, label: string][] = [
  ["en", "A"],
  ["zh", "汉"],
];

const en = {
  nav: {
    demo: "Demo",
    chinese: "Chinese",
    language: "Language",
  },
  oracleTabs: {
    label: "Oracle pages",
    oracle: "Oracle",
    stats: "Stats",
    cheatsheet: "Cheatsheet",
  },
  home: {
    taglineBefore: "Type ",
    taglineHighlight: "anything",
    taglineAfter: ". Even π, ʃ, あ, العربية ᴀɴᴅ 😍 without switching keyboards.",
    features: [
      "Type by shape or sound - intuitive & fast",
      "Universal across 50+ languages & scripts",
      "No more copying & pasting symbols",
    ],
    download: "Download",
  },
  demo: {
    title: "Oneboard Demo",
    subtitle: "Experience our universal keyboard layout",
    press: (sequence: string): string => `Press ${sequence}`,
    notFound: (query: string): string => `No key found for "${query}"`,
    searchPlaceholder: "Search for a char here",
  },
  keyboard: {
    seeEverything: "See everything",
    normal: "Normal",
    shift: "Shift",
    alt: "Alt",
    altShift: "Alt+Shift",
    selectState: "Select a state...",
    stateKey: "State key",
    stateKeyHelp: [
      "A state key lets you enter a new state of the keyboard to type special characters.",
      "Press the state key followed by target key to type a modified character.",
      "For example, enter the \"math\" state and type ~ to produce ≈",
    ],
    diacritic: "Diacritic",
    diacriticHelp: [
      "A diacritic is a mark added to a letter, such as accents (é) or umlauts (ü).",
      "Press the diacritic key followed by target key to type a modified character.",
    ],
  },
  chinese: {
    heroTitle: ["Type Chinese Characters", "at the Speed of Thought"],
    painTitle: "You know the feeling...",
    painText:
      "Thinking in Chinese but typing at 15 WPM. Scrolling through endless character suggestions. " +
      "Breaking your flow every few seconds. Your thoughts move faster than your fingers can follow.",
    features: [
      {
        icon: "⚡",
        title: "FAST",
        text: "50% faster than pinyin, shuangpin, and wubi",
      },
      {
        icon: "🎯",
        title: "UNAMBIGUOUS",
        text: "No character selection",
      },
      {
        icon: "🚀",
        title: "EASY",
        text: "No practice or drills needed",
      },
    ],
    demoTitle: "See How It Works",
    demoExplanation: "Character → Strokes → Keys → Done",
    ctaTitle: "Ready to Transform Your Chinese Typing?",
    download: "Download App",
  },
  stats: {
    title: "Oracle stats",
    keystrokes: "Keystrokes",
    averageKeys: "Average keys per char",
    shareTitle: "Share of text by key length",
    keyLength: "Key length",
    keyCount: (count: number): string => `${count} key${count === 1 ? "" : "s"}`,
    lengthDetail: (count: string): string => `· ${count} chars, most common first`,
    keyUsage: "Key usage",
    methods: {
      pinyin: "Pinyin",
      wubi: "Wubi 86",
      huma: "Huma",
      oracle: "Oracle",
    },
    measures: {
      perSyllable: "letters per syllable, weighted by real text",
      perChar: "keys per char, weighted by real text",
    },
  },
  keyTree: {
    title: "Key tree",
    detail: "odvorak: each key's letter, the shape it types, and the char it gives after the prefix",
    hint:
      "Click a key or type to go one keystroke deeper; Backspace goes back, Escape to the start. " +
      "Hold or click Shift for shifted keys. Solid chars are typed by that prefix; " +
      "faded ones are the most common char further down. Colour shows how many chars lie below each key.",
    colourMeasure: "Colour measure",
    weighted: "Weighted by frequency",
    equal: "Every char equal",
    queryPlaceholder: "Type or paste chars to get their keys",
    queryLabel: "Chars to look up",
    decompositions: "Decompositions",
    intermediate: "(intermediate)",
    start: "start",
    charsBelow: (count: string, sample: string): string => `${count} chars from here: ${sample}`,
    chars: (count: string): string => `${count} chars`,
    back: "Back",
    restart: "Start",
    notOnKeyboard: "Not on the keyboard: ",
  },
  cheatsheet: {
    title: "Cheatsheet",
    blurb: [
      "Oracle is optimized for speed, precision, and simplicity.",
      "How is it simple? We force the user to memorize as little as possible. " +
        "Every Chinese speaker knows about strokes. Unlike Wubi-style input methods, " +
        "which use only shapes for typing, Oracle starts with strokes first, and shapes second.",
      "How is it precise? Nearly every character has a unique input, which makes character selection needless.",
      "How do we go fast? We optimize.",
      "Oracle averages 2.0 keystrokes per character: the fastest in the world. " +
        "Chinese is the largest alphabet in the world: just like Russia, India, Japan, and all over Asia, " +
        "we should use the full keyboard: 43 keys, with 4 keys for common punctuation.",
      "With 43 keys available, we can design the fastest keyboard.",
      "The most important part of the design is to make the most common characters the fastest to type. " +
        "The 42 most common characters are placed across the keyboard, " +
        "along with the 4 most common punctuation: 。，“”.",
      "Next, we add the 5 basic strokes, and the most common radicals and character components.",
    ],
    singleKeys: "Single-key chars",
    strokes: "Strokes and components on one key",
    strokesNote: "Top right: the radical typed as that key then d.",
    collapse: "Stroke pairs that collapse",
    collapseNote: "These merge wherever they appear inside a key.",
    multiples: "Two of, three of",
    multiplesNote: "2 means two of something, 3 means three of something.",
    positional: "Positional forms",
    positionalNote:
      "Typed alone, a component's form is its plain form's key, " +
      "then _ if it sits beside the rest or | if above or below, then T if traditional. " +
      "Inside longer keys nothing changes.",
    radicals: "Radical shortcuts",
    radicalsNote: "A radical is its key, then d. The top-right shape is the component the key stands for.",
    markers: "Markers",
    typing: "Typing a char",
    prefix: "prefix",
    skip: "skip",
    legend: {
      first: "the first key of its full key",
      inside: "a key inside its full key",
      heart: "learnt by heart",
      stroke: "Basic strokes",
    },
    meanings: {
      twoBends: "two bends",
      horizontalBend: "a horizontal, then a bend",
      knife: "刀",
      two: "two horizontals (二), two verticals, or the unit before it again",
      three: "three of anything: 三, three strokes, three parts",
      beside: "beside, e.g.: 亻 a_, 讠 i_ (訁 i_T), 扌 j_, ...",
      aboveBelow: "above or below, e.g.: 𠆢 a|, 艹 h|, 冖 n|, 亠 2|, 丷 8|, 罒 nh|, ...",
      yn: "𦥑 with 冖 or 冂 under it; no d",
      traditional: "traditional form, always last; simplified is unmarked",
      end: "Marks the end of a character, if fewer than 5 strokes.",
      layout: "a leading layout key, only when two chars would otherwise meet",
      skipLhs: "skips a left side of 2+ keys: d, then the right side; only for chars of 3+ keys",
      prefix: "type only as much of the key as is unique; the candidate's comment shows the rest in [brackets]",
      skip: "over 5 keys: the first 3 keys, s, the last key; if that's taken, the first 2, s, the last 2",
    },
  },
};

export type Strings = typeof en;

const zh: Strings = {
  nav: {
    demo: "演示",
    chinese: "中文",
    language: "语言",
  },
  oracleTabs: {
    label: "Oracle 页面",
    oracle: "Oracle",
    stats: "统计",
    cheatsheet: "速查表",
  },
  home: {
    taglineBefore: "输入",
    taglineHighlight: "任何内容",
    taglineAfter: "。无需切换键盘，π、ʃ、あ、العربية ᴀɴᴅ 😍 都能直接打出。",
    features: [
      "按字形或读音输入——直观又快速",
      "通用于 50 多种语言和文字",
      "不再需要复制粘贴符号",
    ],
    download: "下载",
  },
  demo: {
    title: "Oneboard 演示",
    subtitle: "体验我们的通用键盘布局",
    press: (sequence: string): string => `按 ${sequence}`,
    notFound: (query: string): string => `未找到“${query}”对应的键`,
    searchPlaceholder: "在此搜索字符",
  },
  keyboard: {
    seeEverything: "显示全部",
    normal: "常规",
    shift: "Shift",
    alt: "Alt",
    altShift: "Alt+Shift",
    selectState: "选择状态……",
    stateKey: "状态键",
    stateKeyHelp: [
      "状态键可让键盘进入新的状态，以输入特殊字符。",
      "先按状态键，再按目标键，即可输入变体字符。",
      "例如，进入“math”状态后输入 ~，即得 ≈",
    ],
    diacritic: "变音符号",
    diacriticHelp: [
      "变音符号是加在字母上的标记，例如重音符（é）或分音符（ü）。",
      "先按变音符号键，再按目标键，即可输入变体字符。",
    ],
  },
  chinese: {
    heroTitle: ["以思维的速度", "输入汉字"],
    painTitle: "你一定有过这种感觉……",
    painText:
      "用中文思考，打字却只有每分钟 15 字。在无尽的候选字中翻找。每隔几秒就被打断思路。" +
      "你的思绪远比手指快。",
    features: [
      {
        icon: "⚡",
        title: "快",
        text: "比拼音、双拼和五笔快 50%",
      },
      {
        icon: "🎯",
        title: "无歧义",
        text: "无需选字",
      },
      {
        icon: "🚀",
        title: "易学",
        text: "无需练习或训练",
      },
    ],
    demoTitle: "看看它如何运作",
    demoExplanation: "汉字 → 笔画 → 按键 → 完成",
    ctaTitle: "准备好改变你的中文输入了吗？",
    download: "下载应用",
  },
  stats: {
    title: "Oracle 统计",
    keystrokes: "击键",
    averageKeys: "每字平均键数",
    shareTitle: "按键长划分的文本占比",
    keyLength: "键长",
    keyCount: (count: number): string => `${count} 键`,
    lengthDetail: (count: string): string => `· ${count} 字，按常用度排序`,
    keyUsage: "按键使用",
    methods: {
      pinyin: "拼音",
      wubi: "五笔 86",
      huma: "虎码",
      oracle: "Oracle",
    },
    measures: {
      perSyllable: "每音节字母数，按真实文本加权",
      perChar: "每字键数，按真实文本加权",
    },
  },
  keyTree: {
    title: "键树",
    detail: "odvorak 布局：每个键的字母、它输入的字形，以及在当前前缀后给出的字",
    hint:
      "点击按键或直接打字可深入一层；Backspace 返回上一层，Escape 回到起点。" +
      "按住或点击 Shift 查看上档键。实色字由该前缀直接输入；淡色字是更深层中最常用的字。" +
      "颜色表示每个键下方有多少字。",
    colourMeasure: "着色度量",
    weighted: "按字频加权",
    equal: "每字等权",
    queryPlaceholder: "输入或粘贴汉字以查看其键码",
    queryLabel: "要查询的字",
    decompositions: "拆分",
    intermediate: "（中间）",
    start: "起点",
    charsBelow: (count: string, sample: string): string => `此处往下共 ${count} 字：${sample}`,
    chars: (count: string): string => `${count} 字`,
    back: "后退",
    restart: "回到起点",
    notOnKeyboard: "不在键盘上：",
  },
  cheatsheet: {
    title: "速查表",
    blurb: [
      "Oracle 以速度、精确和简洁为优化目标。",
      "为什么简洁？我们尽量减少用户需要记忆的内容。每个中文使用者都了解笔画。" +
        "五笔等输入法只用字形输入，而 Oracle 先用笔画，再用字形。",
      "为什么精确？几乎每个字都有唯一的编码，因此无需选字。",
      "为什么快？我们做了优化。",
      "Oracle 平均每字 2.0 次击键：世界最快。汉字是世界上最大的字母表：" +
        "就像俄罗斯、印度、日本以及整个亚洲一样，我们应该使用整个键盘：43 个键，其中 4 个键用于常用标点。",
      "有了 43 个键，我们就能设计出最快的键盘。",
      "设计中最重要的是让最常用的字打得最快。最常用的 42 个字分布在整个键盘上，" +
        "另有 4 个最常用的标点：。，“”。",
      "接着，我们加入 5 种基本笔画，以及最常用的部首和部件。",
    ],
    singleKeys: "单键字",
    strokes: "单键笔画与部件",
    strokesNote: "右上角：按该键再按 d 输入的部首。",
    collapse: "合并的笔画对",
    collapseNote: "无论出现在键码中的哪个位置，都会合并。",
    multiples: "两个、三个",
    multiplesNote: "2 表示两个，3 表示三个。",
    positional: "位置变体",
    positionalNote:
      "单独输入时，部件变体的键码为其原形的键，若在旁边则加 _，若在上方或下方则加 |，繁体再加 T。" +
      "在更长的键码中则不变。",
    radicals: "部首快捷键",
    radicalsNote: "部首为其键再加 d。右上角的字形是该键代表的部件。",
    markers: "标记",
    typing: "输入一个字",
    prefix: "前缀",
    skip: "跳过",
    legend: {
      first: "其全码的首键",
      inside: "其全码中的某个键",
      heart: "需要记忆",
      stroke: "基本笔画",
    },
    meanings: {
      twoBends: "两个折",
      horizontalBend: "一横接一折",
      knife: "刀",
      two: "两横（二）、两竖，或重复前一个单元",
      three: "任意三个：三、三笔、三个部分",
      beside: "在旁边，例如：亻 a_、讠 i_（訁 i_T）、扌 j_……",
      aboveBelow: "在上方或下方，例如：𠆢 a|、艹 h|、冖 n|、亠 2|、丷 8|、罒 nh|……",
      yn: "𦥑 下接 冖 或 冂；不加 d",
      traditional: "繁体，总在最后；简体不标记",
      end: "若少于 5 笔，标记一个字的结束。",
      layout: "前置的结构键，仅在两个字否则会重码时使用",
      skipLhs: "跳过 2 键以上的左侧：d 加右侧；仅限 3 键以上的字",
      prefix: "只需输入足以唯一确定的部分键码；候选项的注释会在 [方括号] 中显示其余部分",
      skip: "超过 5 键：取前 3 键、s、最后一键；若已被占用，则取前 2 键、s、最后 2 键",
    },
  },
};

export const TRANSLATIONS: Record<Language, Strings> = {
  en,
  zh,
};
