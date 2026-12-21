export type Language = "en" | "zh";

export const LANGUAGES: [language: Language, label: string][] = [
  ["en", "English"],
  ["zh", "中文"],
];

const en = {
  nav: {
    chinese: "Chinese",
    language: "Language",
  },
  oracleTabs: {
    label: "Oracle Pages",
    oracle: "Oracle",
    cheatsheet: "Cheatsheet",
  },
  home: {
    taglineBefore: "Type ",
    taglineHighlight: "anything",
    taglineAfter: ". Even π, ʃ, あ, العربية ᴀɴᴅ 😍 without switching keyboards.",
    features: [
      "Type by shape or sound",
      "One universal input system for all languages & scripts",
      "No more copying & pasting symbols",
    ],
    download: "Download",
    tryDemo: "Try It Out",
  },
  demo: {
    title: "Oracle Demo",
    subtitle: "Experience our universal keyboard layout",
    press: (sequence: string): string => `Press ${sequence}`,
    notFound: (query: string): string => `No key found for "${query}"`,
    searchPlaceholder: "Search for a char here",
  },
  keyboard: {
    typeHere: "Start typing on your keyboard",
    hoverHint: "Hover a coloured key to see what it unlocks",
    selectState: "Scripts and symbols",
    sections: {
      scripts: "Scripts",
      symbols: "Symbols",
      ipa: "IPA",
    },
    states: {
      arrows_basic_dvorak: "Arrows",
      cans: "Canadian Syllabics",
      latn_bar: "Barred Letters",
      latn_e: "Ligatures",
      latn_extensions: "Latin Extensions",
      latn_hook_palatal: "Palatal Hook",
      latn_hook_retroflex: "Retroflex Hook",
      latn_hook_top: "Top Hook",
      latn_rotated_lower: "Rotated Lowercase",
      latn_rotated_upper: "Rotated Uppercase",
      latn_slash: "Slashed Letters",
      latn_small_caps: "Small Caps",
      latn_tones: "Tone Letters",
      math: "Math",
    },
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
    heroTitle: ["A billion people stop to pick every word they type from a list.", "We fixed it."],
    features: [
      {
        icon: "快",
        title: "Fast",
        text: "Two keys a character.",
      },
      {
        icon: "准",
        title: "Unambiguous",
        text: "No character selection.",
      },
      {
        icon: "易",
        title: "Easy",
        text: "No practice or drills needed.",
      },
    ],
    proofTitle: (percent: number): string => `${percent}% Fewer Keys Than Pinyin`,
    detailTitle: "See for Yourself",
    demoTitle: "How It Works",
    singleKeyTitle: "Most Common Characters Are 1 Key",
    insteadOf: (keys: string): string => `not ${keys}`,
    ways: {
      skipLeft: {
        title: "Skip the Left Side",
        text: "d stands in for a left side of two or more keys.",
      },
      skipMiddle: {
        title: "Skip the Middle",
        text: "Over five keys: the first three, s, then the last.",
      },
    },
    demoExplanation: "Character → Strokes → Keys → Done",
    ctaTitle: "Ready to Transform Chinese Typing?",
    download: "Download App",
  },
  stats: {
    averageKeys: "Average Keys per Char",
    fewerIsBetter: "Fewer Is Better",
    shareTitle: "Share of Text by Key Length",
    keyLength: "Key Length",
    keyCount: (count: number): string => `${count} key${count === 1 ? "" : "s"}`,
    lengthDetail: (count: string): string => `· ${count} chars, most common first`,
    keyUsage: "Key Usage",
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
    title: "Key Tree",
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
      "Every Chinese speaker knows about strokes and shapes; we built Oracle so that " +
        "all Chinese speakers can type using just that same existing knowledge.",
      "Every character has a unique input, so character selection is needless.",
      "And to go fast? We optimize.",
      "Oracle averages below 2.0 keystrokes per character: the fastest in the world. " +
        "Chinese is the largest alphabet in the world: just like Russia, India, Japan, and all over Asia, " +
        "we should use the full keyboard: 43 keys, with 4 keys for common punctuation.",
      "With 43 keys to use, we designed the fastest keyboard.",
      "The first part of the design is to make the most common characters the fastest to type. " +
        "We place the 42 most common characters first, along with the 4 most common punctuation: 。，“”.",
      "Next, we add the 5 basic strokes, and the most common radicals and character components.",
    ],
    keys: {
      title: "1. Learn the Keys",
      strokeLegend: "Basic strokes",
    },
    radicals: {
      title: "2. Radicals: The Key, Then d",
    },
    build: {
      title: "3. Type the Parts in Writing Order",
      triple: "Three of the same part: the part, then 3.",
      end: "A key shorter than four ends in =.",
      layout: "Two chars with the same parts in a different layout: the rarer one starts with O.",
    },
    alone: {
      title: "Typing a Radical on Its Own",
      rule: "Its key, then _ if it sits beside the rest, | if above or below.",
    },
    traditional: {
      title: "Traditional Only",
      marker: "A traditional form that shares its key with a simplified one ends in T.",
      yn: "𦥑 with 冖 or 冂 under it; no d.",
    },
    shortcuts: {
      title: "4. Stop When the Key Is Unique",
    },
    advanced: {
      title: "Advanced Features",
    },
    skips: {
      title: "Optional Skips",
      left: "Skip a left side of two or more keys: d, then the right side.",
      middle: "Over five keys: the first three, s, the last. If that is taken: the first two, s, the last two.",
    },
  },
};

export type Strings = typeof en;

const zh: Strings = {
  nav: {
    chinese: "中文",
    language: "语言",
  },
  oracleTabs: {
    label: "Oracle 页面",
    oracle: "Oracle",
    cheatsheet: "速查表",
  },
  home: {
    taglineBefore: "输入",
    taglineHighlight: "任何内容",
    taglineAfter: "。无需切换键盘，π、ʃ、あ、العربية ᴀɴᴅ 😍 都能直接打出。",
    features: [
      "按字形或读音输入",
      "通用于所有语言和文字",
      "不再需要复制粘贴符号",
    ],
    download: "下载",
    tryDemo: "试一试",
  },
  demo: {
    title: "Oracle 演示",
    subtitle: "体验我们的通用键盘布局",
    press: (sequence: string): string => `按 ${sequence}`,
    notFound: (query: string): string => `未找到“${query}”对应的键`,
    searchPlaceholder: "在此搜索字符",
  },
  keyboard: {
    typeHere: "在键盘上开始输入",
    hoverHint: "将鼠标悬停在彩色按键上，查看它能输入什么",
    selectState: "文字与符号",
    sections: {
      scripts: "文字",
      symbols: "符号",
      ipa: "国际音标",
    },
    states: {
      arrows_basic_dvorak: "箭头",
      cans: "加拿大音节文字",
      latn_bar: "带横线字母",
      latn_e: "连字",
      latn_extensions: "拉丁扩展",
      latn_hook_palatal: "腭化钩",
      latn_hook_retroflex: "卷舌钩",
      latn_hook_top: "上钩",
      latn_rotated_lower: "倒写小写",
      latn_rotated_upper: "倒写大写",
      latn_slash: "带斜线字母",
      latn_small_caps: "小型大写",
      latn_tones: "声调字母",
      math: "数学",
    },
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
    heroTitle: ["十亿人打字，字字都要停下来从候选里挑。", "我们解决了。"],
    features: [
      {
        icon: "快",
        title: "快",
        text: "每字两键。",
      },
      {
        icon: "准",
        title: "无歧义",
        text: "无需选字。",
      },
      {
        icon: "易",
        title: "易学",
        text: "无需练习或训练。",
      },
    ],
    proofTitle: (percent: number): string => `比拼音少按 ${percent}% 的键`,
    detailTitle: "亲自看看",
    demoTitle: "看看它如何运作",
    singleKeyTitle: "最常用的字只需一键",
    insteadOf: (keys: string): string => `而非 ${keys}`,
    ways: {
      skipLeft: {
        title: "跳过左边",
        text: "d 代替两键及以上的左边部分。",
      },
      skipMiddle: {
        title: "跳过中间",
        text: "超过五键：前三键、s，再加最后一键。",
      },
    },
    demoExplanation: "汉字 → 笔画 → 按键 → 完成",
    ctaTitle: "准备好改变你的中文输入了吗？",
    download: "下载应用",
  },
  stats: {
    averageKeys: "每字平均键数",
    fewerIsBetter: "越少越好",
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
      "每个中文使用者都了解笔画和字形；我们打造 Oracle，" +
        "就是为了让所有中文使用者只凭这些已有的知识就能打字。",
      "每个字都有唯一的编码，因此无需选字。",
      "那怎么做到快？我们做了优化。",
      "Oracle 平均每字不到 2.0 次击键：世界最快。汉字是世界上最大的字母表：" +
        "就像俄罗斯、印度、日本以及整个亚洲一样，我们应该使用整个键盘：43 个键，其中 4 个键用于常用标点。",
      "有了 43 个键可用，我们设计出了最快的键盘。",
      "设计的第一步是让最常用的字打得最快。我们先放置最常用的 42 个字，" +
        "以及 4 个最常用的标点：。，“”。",
      "接着，我们加入 5 种基本笔画，以及最常用的部首和部件。",
    ],
    keys: {
      title: "1. 记住按键",
      strokeLegend: "基本笔画",
    },
    radicals: {
      title: "2. 部首：其键再加 d",
    },
    build: {
      title: "3. 按书写顺序输入部件",
      triple: "三个相同的部件：先输入该部件，再按 3。",
      end: "不足四键的键码以 = 结尾。",
      layout: "部件相同而结构不同的两个字：较少用的那个以 O 开头。",
    },
    alone: {
      title: "单独输入部首",
      rule: "其键，在旁边加 _，在上方或下方加 |。",
    },
    traditional: {
      title: "仅限繁体",
      marker: "与简体共用键码的繁体字以 T 结尾。",
      yn: "𦥑 下接 冖 或 冂；不加 d。",
    },
    shortcuts: {
      title: "4. 键码唯一即可停止",
    },
    advanced: {
      title: "进阶功能",
    },
    skips: {
      title: "可选的跳键",
      left: "跳过两键及以上的左边：d，再输入右边。",
      middle: "超过五键：前三键、s、最后一键。若已被占用：前两键、s、最后两键。",
    },
  },
};

export const TRANSLATIONS: Record<Language, Strings> = {
  en,
  zh,
};
