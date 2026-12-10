export const contactDetails = [
  { name: 'Ramesh', aliases: ['रमेश', 'रमेस'], initials: 'R', color: 'mint', note: 'Last active today' },
  { name: 'Sharma ji', aliases: ['शर्मा जी'], initials: 'S', color: 'peach', note: 'Last active yesterday' },
  { name: 'Geeta didi', aliases: ['गीता दीदी'], initials: 'G', color: 'lavender', note: 'Last active Monday' },
]

export function normalizeName(value) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

const devanagariConsonants = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'ng',
  च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'ny',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh',
  ष: 'sh', स: 's', ह: 'h',
  'क़': 'q', 'ख़': 'kh', 'ग़': 'gh', 'ज़': 'z',
  'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f',
}

const devanagariVowels = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ii', उ: 'u', ऊ: 'uu',
  ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au',
}

const devanagariVowelSigns = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ii', 'ु': 'u', 'ू': 'uu',
  'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
}

function transliterateDevanagariWord(word) {
  const characters = [...word]
  let transliterated = ''

  for (let index = 0; index < characters.length; index += 1) {
    let character = characters[index]
    const nuktaCharacter = `${character}़`
    if (devanagariConsonants[nuktaCharacter]) {
      character = nuktaCharacter
      index += 1
    }

    if (devanagariConsonants[character]) {
      transliterated += devanagariConsonants[character]
      if (characters[index + 1] === '्') {
        index += 1
      } else if (devanagariVowelSigns[characters[index + 1]]) {
        transliterated += devanagariVowelSigns[characters[index + 1]]
        index += 1
      } else {
        transliterated += 'a'
      }
    } else if (devanagariVowels[character]) {
      transliterated += devanagariVowels[character]
    } else if (character === 'ं' || character === 'ँ') {
      transliterated += 'n'
    } else if (character === 'ः') {
      transliterated += 'h'
    } else {
      transliterated += character
    }
  }

  const lastCharacter = characters.at(-1)
  const endsWithConsonant =
    devanagariConsonants[lastCharacter] ||
    (lastCharacter === '़' && devanagariConsonants[`${characters.at(-2)}़`])

  return endsWithConsonant ? transliterated.replace(/a$/u, '') : transliterated
}

const bengaliConsonants = {
  ক: 'k', খ: 'kh', গ: 'g', ঘ: 'gh', ঙ: 'ng',
  চ: 'ch', ছ: 'chh', জ: 'j', ঝ: 'jh', ঞ: 'ny',
  ট: 't', ঠ: 'th', ড: 'd', ঢ: 'dh', ণ: 'n',
  ত: 't', থ: 'th', দ: 'd', ধ: 'dh', ন: 'n',
  প: 'p', ফ: 'ph', ব: 'b', ভ: 'bh', ম: 'm',
  য: 'j', য়: 'y', র: 'r', ল: 'l', শ: 'sh',
  ষ: 'sh', স: 's', হ: 'h', ড়: 'r', ঢ়: 'rh',
}

const bengaliVowels = {
  অ: 'a', আ: 'aa', ই: 'i', ঈ: 'ii', উ: 'u', ঊ: 'uu',
  ঋ: 'ri', এ: 'e', ঐ: 'oi', ও: 'o', ঔ: 'ou',
}

const bengaliVowelSigns = {
  'া': 'aa', 'ি': 'i', 'ী': 'ii', 'ু': 'u', 'ূ': 'uu',
  'ৃ': 'ri', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou',
}

function transliterateBengaliWord(word) {
  const characters = [...word]
  let transliterated = ''

  for (let index = 0; index < characters.length; index += 1) {
    const character = characters[index]

    if (bengaliConsonants[character]) {
      transliterated += bengaliConsonants[character]
      if (characters[index + 1] === '্') {
        index += 1
      } else if (bengaliVowelSigns[characters[index + 1]]) {
        transliterated += bengaliVowelSigns[characters[index + 1]]
        index += 1
      } else {
        transliterated += 'a'
      }
    } else if (bengaliVowels[character]) {
      transliterated += bengaliVowels[character]
    } else if (character === 'ং' || character === 'ঁ') {
      transliterated += 'n'
    } else if (character === 'ঃ') {
      transliterated += 'h'
    } else {
      transliterated += character
    }
  }

  return bengaliConsonants[characters.at(-1)]
    ? transliterated.replace(/a$/u, '')
    : transliterated
}

function normalizePhoneticName(value) {
  return normalizeName(value)
    .replace(/aa/gu, 'a')
    .replace(/ii|ee/gu, 'i')
    .replace(/uu|oo/gu, 'u')
}

function containsName(textTokens, name) {
  const nameTokens = normalizePhoneticName(name).split(' ')
  return textTokens.some((_, start) =>
    nameTokens.every((token, offset) => textTokens[start + offset] === token),
  )
}

export function getContactName(text, contacts = contactDetails) {
  const textVariants = [normalizeName(text)]
  if (/[\u0900-\u097F]/u.test(text)) {
    textVariants.push(
      normalizeName(text.replace(/[\u0900-\u097F]+/gu, transliterateDevanagariWord)),
    )
  }
  if (/[\u0980-\u09FF]/u.test(text)) {
    textVariants.push(
      normalizeName(text.replace(/[\u0980-\u09FF]+/gu, transliterateBengaliWord)),
    )
  }
  const tokenVariants = textVariants
    .map((variant) => variant.split(' ').filter(Boolean).map(normalizePhoneticName))

  return contacts.find(({ name, aliases = [] }) =>
    [name, ...aliases].some((alias) =>
      tokenVariants.some((textTokens) => containsName(textTokens, alias)),
    ),
  )?.name
}
