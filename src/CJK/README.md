# Oracle

Oracle is a Chinese Character concise shape-based input method.

Oracle is designed to remove flow-interrupting character choice menus by ensuring that each character has just one fast way to type it.

Because oracle is shape-based, every chinese character has a unique way to type it, so you don't ever need to select from character menus ever again and break your typing flow.

## Compiling the dictionary

```
$ npx tsx index.ts gen-dict
$ cp ../../outputs/dicts/smol_dict.txt <path-to-your-ime-folder>
```

`gen-dict` writes three dictionaries to `outputs/dicts/` (at the project root), and reports any common chars
(every ranked char, GB2312 and Big5 level 1) missing from the last two:

| file              | input                                                |
|-------------------|------------------------------------------------------|
| `dict.txt`        | Full shape-based keys                                |
| `smol_dict.txt`   | The shortest unique prefix of each `dict.txt` key    |
| `stroke_dict.txt` | Every char's full stroke sequence, using the 5 stroke keys below; chars with the same strokes are candidates, commonest first |

The vertical stroke types as `i`, and `d` ends the radical abbreviations; `9` and `g`
have traded places, as have `5` and `s`, and `e` and `b`, and `-` is one horizontal (一). `2` means "two of" and `3` "three of":
二 (two horizontals) types as `2`, and three of anything (三, 彡 `/3`, 品 `o3`) as `3`
(so 众 and 仨 share `a3`). Last, a chain shift: 厶 types as `q`, 大 as `k`, 言/讠 as `1`,
㇉ and the skip key (below) as `s`, two bent strokes (`vv`) as `w`, 小/心/忄 as `y`, and 儿 as `l`. `"` is left unused. Inside `index.ts` the codes are still written the old way round
(丨 is `l`, abbreviations end in `i`, 月 is `g`, 勹 is `9`, 一 is `=`, 二 is `-`); `OUTPUT_KEY_SWAPS` swaps
them as the last step of `gen-dict`, and these docs show the keys as you type them.

Common Kangxi radicals have a two-key abbreviation in these dictionaries, always
ending in `d`, listed in `RADICAL_ABBREVIATIONS` (in `index.ts`): 金 `ad`, 糸 `yd`, 虫 `od`, 竹 `fd`, 魚 `gd`, 鳥 `/d`, 龍 `rd`, 鹿 `7d`, 鼠 `cd`, 隹 `jd`, 雨 `4d`, 舟 `9d`, 酉 `ld`, 髟 `3d`, 齒 `ud`, 食 `id`, 虍 `vd`, 豸 `\d`, 革 `hd`, 麻 `md`, 骨 `nd`, 臣 `xd`, and the component 是 `ed`.

Typed alone, a component's positional form is its plain form's key, then `_` if it sits
beside the rest or `|` if above or below it, then `T` if traditional (`SIDE_FORM`,
`VERTICAL_FORM`). So 金 is `ad`, 钅 `ad_`, 釒 `ad_T`; 言 `d1`, 讠 `d1_`, 訁 `d1_T`; 人 `a`,
亻 `a_`, 𠆢 `a|`; 艹 `dh|`; ⺮ `fd|`. Side forms are the `A`-marked tokens in
`data/char_db.csv` (at the project root), and vertical forms are `VERTICAL_FORMS`; either only counts when the
plain form is in `char_db` too (豸 is only ever `A`, so it's plain). Forms move to `d` with
their plain form. These keys never shorten and take no `=`. Inside longer keys nothing changes.
𧾷 (口 over 止, `off`) types as `dd`, but only when its tokens are adjacent, so 呲 and
啃 (口 beside 止) keep `off`. 𦥑 then `n` (`a2c-n`, as in 學/覺/礐/興) types as `yn`. These rules are in `MULTI_TOKEN_ABBREVIATIONS`.

Simplified is the default, so only traditional chars carry a marker, a final `T`.

A char whose whole key is two keys long ends it with `=` (`TERMINATOR` in `index.ts`), so
those two keys aren't reserved for it: 然 is `g\` and 夕 is `g\=`. If no commoner char
takes the two keys, the owner can still type just them.

Two bent strokes in a row (`vv`) type as `w`, and a horizontal then a bent stroke
(`-v`) types as `7`, `\n` (门, 宀-type tops) types as `u`, `v/` (刀) types as `p`, so 力 is `p'`, 女 types as `z`, 示/礻 (`2w`) types as `5` (so 衤 is `5\`), 言 (`4o`) types as `1`, and two verticals in a row (`ii`, as in 川) type as `2`. `2` also still repeats the unit before it (`2/2/` is `2/2`); the two never land on the same key.

`'` marks variants in `data/token_db.csv` and `data/char_db.csv`, but only the codes
in `OUTPUT_APOSTROPHES` (in `index.ts`) keep it in these dictionaries.

Each entry's fourth column is an IME comment showing both keys, so it appears beside
the candidate: the short key with the rest of the full key in brackets (`a7[\-ya]`), or
the full key in parentheses when the short one isn't a prefix of it, as for skip keys.

To install into Google Japanese Input without a manual import, close the Dictionary
Tool and run `npx tsx scripts/cjk/install_dict.ts` (`--dry-run` to preview). The
target dictionaries must already exist. Every install backs up the old file to
`~/Library/Application Support/Oneboard/dict_backups`, and `--rollback` restores the
latest one.

Add newly required chars to `data/char_db.csv` with `scripts/cjk/fill_db.ts`, then
run `update-encoding` and `gen-dict`.


## Learning Oracle

Oracle is at its core stroke-based character input. There are 5 basic strokes:

| input | output possibilities              |
|-------|-----------------------------------|
| -     | 一,㇀                             |
| /     | 丿                                |
| \     | 丶,乀                             |
| i     | 丨,亅                             |
| v     | Angular 7 shapes (乛,㇈,𠃌,㇇,⺄) |
| v     | Angular L shapes (𠄌,𠃊,乚,𠃋,㇂) |
| v     | Angular shapes (ㄣ,㇉)            |

## Edge cases
You'll sometimes find characters with the same stroke AND shape pattern

### How to use it?

The goal of this IME is as follows:
1. *Unique input*. Since sinographs are fundamentally strokes and shapes, this is a stroke & shape input method
1. *Fast input*. We create shortcuts for the most common character patterns. Each character takes at most 5 keyboard strokes to type.
1. *Easy to learn*. Everything you need to type Oracle accurately is below.

#### Rules
1. All characters have shortcuts of at most 5 keystrokes. If a character's key is longer than 5, type its first 3 keys, `s`, then its last key (`abcsz` for `abcdefz`). If another char would get the same skip key, use the first 2 keys, `s`, then the last 2 (`absfz`). A trailing `T` stays. Some chars have neither, because both shapes are taken. Their full key always works, and `smol_dict.txt` shows each char's key as a comment.
2. 
