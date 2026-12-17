export const contactDetails = [
  { name: 'Ramesh', initials: 'R', color: 'mint', note: 'Last active today' },
  { name: 'Sharma ji', initials: 'S', color: 'peach', note: 'Last active yesterday' },
  { name: 'Geeta didi', initials: 'G', color: 'lavender', note: 'Last active Monday' },
]

const AUTO_SELECT_CONFIDENCE = 95
export const CUSTOMER_CONFIRMATION_CONFIDENCE = 90
const AMBIGUITY_CONFIDENCE_GAP = 5

export function normalizeName(value) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
}

export function normalizeAlias(value) {
  return normalizeName(value)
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
    if (characters[index + 1] === '़' && devanagariConsonants[nuktaCharacter]) {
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
  ষ: 'sh', স: 's', হ: 'h', 'ড়': 'r', 'ঢ়': 'rh',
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

function transliterateScriptText(value) {
  return value
    .replace(/[\u0900-\u097F]+/gu, transliterateDevanagariWord)
    .replace(/[\u0980-\u09FF]+/gu, transliterateBengaliWord)
}

function normalizeLongVowels(value) {
  return value.replace(/aa|ee|ii|oo|uu/gu, (vowel) => ({
    aa: 'a',
    ee: 'i',
    ii: 'i',
    oo: 'u',
    uu: 'u',
  })[vowel])
}

function getNameVariants(value) {
  const normalized = normalizeName(value)
  const transliterated = normalizeName(transliterateScriptText(value))
  const romanizedKey = normalizeLongVowels(transliterated)
  return [...new Set([normalized, transliterated, romanizedKey].filter(Boolean))]
}

export function getNameMatchQuality(query, candidate) {
  const queryVariants = getNameVariants(String(query ?? ''))
  const candidateVariants = getNameVariants(String(candidate ?? ''))
  let bestQuality = null

  for (const queryVariant of queryVariants) {
    const queryTokens = queryVariant.split(' ').filter(Boolean)
    if (!queryTokens.length) continue

    for (const candidateVariant of candidateVariants) {
      if (queryVariant === candidateVariant) return 0
      const candidateTokens = candidateVariant.split(' ').filter(Boolean)
      const tokenQuality = queryTokens.every((queryToken) =>
        candidateTokens.some((candidateToken) => candidateToken === queryToken),
      )
      if (tokenQuality) {
        bestQuality = bestQuality === null ? 1 : Math.min(bestQuality, 1)
        continue
      }

      const partialQuality = queryTokens.every((queryToken) =>
        candidateTokens.some((candidateToken) => candidateToken.includes(queryToken)),
      )
      if (partialQuality) {
        bestQuality = bestQuality === null ? 2 : Math.min(bestQuality, 2)
      }
    }
  }

  return bestQuality
}

function scorePartialName(text, candidate) {
  for (const textVariant of getNameVariants(text)) {
    const textTokens = textVariant.split(' ').filter(Boolean)
    if (!textTokens.length) continue

    for (const candidateVariant of getNameVariants(candidate)) {
      const candidateTokens = candidateVariant.split(' ').filter(Boolean)
      if (textTokens.every((textToken) => candidateTokens.includes(textToken))) {
        return {
          confidence: 100,
          matchMethod: 'partial_name',
          matchedText: textVariant,
        }
      }
    }
  }

  return { confidence: 0, matchMethod: 'partial_name', matchedText: '' }
}

function normalizePhoneticName(value, vowelMode) {
  const normalized = normalizeName(transliterateScriptText(value))
  const vowelNormalized = vowelMode === 'repeated'
    ? normalized.replace(/([aeiou])\1+/gu, '$1')
    : normalizeLongVowels(normalized)
  return vowelNormalized
    .replace(/ph/gu, 'f')
    .replace(/kh|gh/gu, (value) => value[0])
    .replace(/chh?/gu, 'c')
    .replace(/sh/gu, 's')
    .replace(/[z]/gu, 'j')
    .replace(/[q]/gu, 'k')
    .replace(/[v]/gu, 'b')
    .replace(/([bcdfghjklmnpqrstvwxyz])a(?=[bcdfghjklmnpqrstvwxyz])/gu, '$1')
}

function getPhoneticVariants(value) {
  return [...new Set([
    normalizePhoneticName(value, 'long'),
    normalizePhoneticName(value, 'repeated'),
  ])]
}

function levenshteinDistance(left, right) {
  if (left === right) return 0
  if (!left.length) return right.length
  if (!right.length) return left.length

  const previous = Array.from({ length: right.length + 1 }, (_, index) => index)
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex]
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      )
    }
    previous.splice(0, previous.length, ...current)
  }

  return previous[right.length]
}

function similarity(left, right) {
  if (!left || !right) return 0
  if (left === right) return 1
  return 1 - levenshteinDistance(left, right) / Math.max(left.length, right.length)
}

function getTextWindows(textVariants, wordCount) {
  const windows = []
  for (const variant of textVariants) {
    const tokens = variant.split(' ').filter(Boolean)
    for (let size = Math.max(1, wordCount - 1); size <= wordCount + 1; size += 1) {
      for (let start = 0; start <= tokens.length - size; start += 1) {
        windows.push(tokens.slice(start, start + size).join(' '))
      }
    }
  }
  return [...new Set(windows)]
}

function getAliasValue(alias) {
  return typeof alias === 'string' ? alias : alias?.alias
}

function getAliasConfidence(alias) {
  if (typeof alias === 'string') return 100
  const usageCount = Number(alias?.usage_count ?? 0)
  return Math.min(100, 95 + usageCount)
}

function scoreCandidate(textVariants, candidate, method) {
  const candidateVariants = getNameVariants(candidate)
  const wordCount = candidateVariants[0].split(' ').length
  const comparisonVariants = method === 'exact_normalized'
    ? [textVariants[0]]
    : method === 'transliteration'
      ? [textVariants[1] ?? textVariants[0]]
      : textVariants
  const textWindows = getTextWindows(comparisonVariants, wordCount)
  let best = { confidence: 0, matchMethod: method, matchedText: '' }

  for (const candidateVariant of candidateVariants) {
    const candidatePhonetics = getPhoneticVariants(candidateVariant)
    for (const textWindow of textWindows) {
      if (candidateVariant === textWindow) {
        best = { confidence: 100, matchMethod: method, matchedText: textWindow }
        continue
      }

      if (method === 'exact_normalized' || method === 'transliteration') {
        continue
      }

      const textPhonetics = getPhoneticVariants(textWindow)
      const phoneticSimilarity = Math.max(...candidatePhonetics.flatMap((candidatePhonetic) =>
        textPhonetics.map((textPhonetic) =>
          similarity(candidatePhonetic, textPhonetic),
        ),
      ))
      const normalizedSimilarity = similarity(candidateVariant, textWindow)
      const confidence = Math.round(Math.max(
        phoneticSimilarity,
        normalizedSimilarity,
      ) * 100)
      if (confidence > best.confidence) {
        best = { confidence, matchMethod: method, matchedText: textWindow }
      }
    }
  }

  return best
}

function getPhoneCandidates(text) {
  return [...text.matchAll(/\d[\d\s-]{7,}\d/gu)]
    .map(([phone]) => normalizePhone(phone))
}

function normalizePhone(phone) {
  const digits = phone.replace(/\D/gu, '')
  return digits.length === 12 && digits.startsWith('91')
    ? digits.slice(2)
    : digits
}

function getCustomerCandidates(text, partialNameText, contact) {
  const textVariants = getNameVariants(text)
  const learnedAliases = (contact.aliases ?? [])
    .map((alias) => ({
      value: getAliasValue(alias),
      confidence: getAliasConfidence(alias),
    }))
    .filter(({ value }) => value)
  const candidates = []

  for (const alias of learnedAliases) {
    const score = scoreCandidate(textVariants, alias.value, 'learned_alias')
    if (score.confidence > 0) {
      candidates.push({
        ...score,
        confidence: score.confidence === 100 ? alias.confidence : score.confidence,
      })
    }
    const partialAliasScore = scorePartialName(partialNameText, alias.value)
    if (partialAliasScore.confidence > 0) {
      candidates.push({
        ...partialAliasScore,
        matchMethod: 'learned_alias',
        confidence: alias.confidence,
      })
    }
  }

  const phones = getPhoneCandidates(text)
  const contactPhone = contact.phone ? normalizePhone(contact.phone) : ''
  if (contactPhone && phones.includes(contactPhone)) {
    candidates.push({ confidence: 100, matchMethod: 'phone' })
  }

  const exactScore = scoreCandidate(textVariants, contact.name, 'exact_normalized')
  candidates.push(exactScore)

  const transliteratedScore = scoreCandidate(
    textVariants,
    contact.name,
    'transliteration',
  )
  if (transliteratedScore.confidence > exactScore.confidence) {
    candidates.push(transliteratedScore)
  }

  const phoneticScore = scoreCandidate(textVariants, contact.name, 'phonetic')
  if (phoneticScore.confidence > transliteratedScore.confidence) {
    candidates.push(phoneticScore)
  }

  const partialScore = scorePartialName(partialNameText, contact.name)
  if (partialScore.confidence > 0) {
    candidates.push(partialScore)
  }

  const fuzzyScore = scoreCandidate(textVariants, contact.name, 'fuzzy')
  if (fuzzyScore.confidence > phoneticScore.confidence) {
    candidates.push(fuzzyScore)
  }

  return candidates
}

function getCustomerIdentityKey(contact) {
  return contact.id ?? contact.name
}

export function matchCustomer(text, contacts = contactDetails, partialNameText = text) {
  if (typeof text !== 'string' || !text.trim()) {
    return { status: 'not-found', confidence: 0, matchMethod: null, candidates: [] }
  }

  const allCandidates = contacts
    .filter((contact) => !contact.archived)
    .flatMap((contact) =>
      getCustomerCandidates(text, partialNameText, contact).map((candidate) => ({
        contact,
        ...candidate,
      })),
    )
    .sort((left, right) =>
      methodPriority(left.matchMethod) - methodPriority(right.matchMethod) ||
      right.confidence - left.confidence,
    )
  const positiveCandidates = allCandidates.filter(({ confidence }) => confidence > 0)
  const candidatePool = positiveCandidates.length ? positiveCandidates : allCandidates
  const seenCustomers = new Set()
  const candidates = candidatePool
    .filter((candidate) => {
      const key = getCustomerIdentityKey(candidate.contact)
      if (seenCustomers.has(key)) return false
      seenCustomers.add(key)
      return true
    })
    .sort((left, right) =>
      right.confidence - left.confidence ||
      methodPriority(left.matchMethod) - methodPriority(right.matchMethod),
    )

  if (!candidates.length) {
    return { status: 'not-found', confidence: 0, matchMethod: null, candidates: [] }
  }

  const rankedCandidates = candidates
  const topConfidence = rankedCandidates[0].confidence
  const topMethod = rankedCandidates[0].matchMethod

  const canonicalExactMatches = rankedCandidates.filter(
    ({ matchMethod, confidence }) =>
      matchMethod === 'exact_normalized' && confidence === 100,
  )
  const exactAliasMatches = rankedCandidates.filter(
    ({ matchMethod, confidence }) =>
      matchMethod === 'learned_alias' && confidence === 100,
  )
  const exactMatches = canonicalExactMatches.length > 0
    ? canonicalExactMatches
    : exactAliasMatches
  const learnedAliasMatches = rankedCandidates.filter(
    ({ matchMethod, confidence }) =>
      matchMethod === 'learned_alias' && confidence >= AUTO_SELECT_CONFIDENCE,
  )
  const topAliasConfidence = learnedAliasMatches[0]?.confidence ?? 0
  const closeAliasMatches = learnedAliasMatches.filter(
    ({ confidence }) => topAliasConfidence - confidence <= AMBIGUITY_CONFIDENCE_GAP,
  )
  const phoneMatches = allCandidates.filter(
    ({ matchMethod, confidence }) => matchMethod === 'phone' && confidence === 100,
  )
  if (
    phoneMatches.length > 0 &&
    exactMatches.some((exactMatch) => phoneMatches.some(
      (phoneMatch) =>
        (phoneMatch.contact.id ?? phoneMatch.contact.name) !==
        (exactMatch.contact.id ?? exactMatch.contact.name),
    ))
  ) {
    const conflictingCandidates = [...exactMatches, ...phoneMatches]
      .filter((candidate, index, matches) =>
        matches.findIndex(({ contact }) =>
          getCustomerIdentityKey(contact) === getCustomerIdentityKey(candidate.contact),
        ) === index,
      )
    return {
      status: 'ambiguous',
      confidence: 100,
      matchMethod: 'phone',
      candidates: conflictingCandidates,
    }
  }
  if (canonicalExactMatches.length === 0 && closeAliasMatches.length > 1) {
    return {
      status: 'ambiguous',
      confidence: topAliasConfidence,
      matchMethod: 'learned_alias',
      candidates: closeAliasMatches,
    }
  }
  if (exactMatches.length > 0) {
    const longestLength = Math.max(...exactMatches.map(({ matchedText }) => matchedText?.length ?? 0))
    const longestCandidates = exactMatches.filter(
      ({ matchedText }) => (matchedText?.length ?? 0) === longestLength,
    )
    if (longestCandidates.length > 1) {
      return {
        status: 'ambiguous',
        confidence: 100,
        matchMethod: longestCandidates[0].matchMethod,
        candidates: longestCandidates,
      }
    }
    const longestExact = longestCandidates[0]
    return {
      status: 'matched',
      contact: longestExact.contact,
      confidence: 100,
      matchMethod: longestExact.matchMethod,
      matchedText: longestExact.matchedText,
      candidates: [longestExact],
    }
  }

  const closeCandidates = rankedCandidates.filter(
    ({ confidence }) => topConfidence - confidence <= AMBIGUITY_CONFIDENCE_GAP,
  )

  if (closeCandidates.length > 1) {
    return {
      status: 'ambiguous',
      confidence: topConfidence,
      matchMethod: candidates[0].matchMethod,
      candidates: closeCandidates,
    }
  }

  if (topConfidence >= AUTO_SELECT_CONFIDENCE) {
    return {
      status: 'matched',
      contact: rankedCandidates[0].contact,
      confidence: topConfidence,
      matchMethod: topMethod,
      matchedText: rankedCandidates[0].matchedText,
      candidates: rankedCandidates,
    }
  }

  if (topConfidence >= CUSTOMER_CONFIRMATION_CONFIDENCE) {
    return {
      status: 'identity-confirmation',
      contact: rankedCandidates[0].contact,
      confidence: topConfidence,
      matchMethod: topMethod,
      matchedText: rankedCandidates[0].matchedText,
      candidates: rankedCandidates,
    }
  }

  return {
    status: 'create-suggested',
    confidence: topConfidence,
    matchMethod: topMethod,
    matchedText: rankedCandidates[0].matchedText,
    candidates: rankedCandidates,
  }
}

function methodPriority(method) {
  return {
    learned_alias: 0,
    phone: 1,
    exact_normalized: 2,
    transliteration: 3,
    partial_name: 4,
    phonetic: 5,
    fuzzy: 6,
  }[method] ?? 6
}

export function getContactName(text, contacts = contactDetails) {
  const match = matchCustomer(text, contacts)
  return match.status === 'matched' ? match.contact.name : undefined
}

export function detectSourceLanguage(text) {
  if (/[\u0980-\u09FF]/u.test(text)) return 'bangla'
  if (/[\u0900-\u097F]/u.test(text)) return 'devanagari'
  return 'latin'
}
