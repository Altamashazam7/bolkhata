import {
  CUSTOMER_CONFIRMATION_CONFIDENCE,
  matchCustomer,
  normalizeName,
} from './contactMatching.js'
import { formatBalance, isPositiveAmount } from './amounts.js'

export { formatBalance }
import { isTransactionActive } from './transactionManagement.js'

export function formatRupees(amount) {
  return `₹${amount.toLocaleString('en-IN')}`
}

export function parseAmount(text) {
  if (typeof text !== 'string') return null

  const normalizedDigits = text.replace(/[০-৯०-९]/gu, (digit) => {
    const digitCode = digit.codePointAt(0)
    const zeroCode = digitCode >= 0x09e6 ? 0x09e6 : 0x0966
    return String(digitCode - zeroCode)
  })
  const amountMatch = normalizedDigits.match(
    /(?:^|[^\p{L}\p{N}.,-])(?:₹\s*|rs\.?\s*|inr\s*)?(-?(?:\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?![\d.,])/iu,
  )
  if (!amountMatch) return null

  const amount = Number(amountMatch[1].replace(/,/g, ''))
  if (!Number.isFinite(amount) || Math.abs(amount) > Number.MAX_SAFE_INTEGER) {
    return null
  }

  return amount
}

function getTodayTransactions(transactions) {
  const today = new Date()
  return transactions.filter(isTransactionActive).filter((transaction) => {
    const date = new Date(transaction.createdAt)
    return date.toDateString() === today.toDateString()
  })
}

export function buildTodaySummary(transactions) {
  const entries = getTodayTransactions(transactions)
  return {
    entries,
    loanTotal: entries.reduce(
      (total, transaction) => total + (transaction.transactionType === 'loan' ? transaction.amount : 0),
      0,
    ),
    repaymentTotal: entries.reduce(
      (total, transaction) => total + (transaction.transactionType === 'repayment' ? transaction.amount : 0),
      0,
    ),
  }
}

function containsPhrase(text, phrase) {
  const textTokens = text.split(' ').filter(Boolean)
  const phraseTokens = phrase.split(' ')

  return textTokens.some((_, start) =>
    phraseTokens.every((token, offset) => textTokens[start + offset] === token),
  )
}

const intentPhrases = {
  loan: [
    'liya', 'liye', 'lia', 'borrowed', 'udhaar', 'udhaar li', 'karz li', 'took',
    'udhar', 'उधार', 'saman diya',
    'udhaar karaya', 'udhaar karwaya', 'उधार लिए', 'उधार लिया', 'उधार ली',
    'उधार कराया', 'उधार करवाया', 'लिहलस', 'लिहले', 'लिहलें',
    'लेले', 'लेलस', 'लेलें', 'उधार लेले', 'उधार लेलस',
    'उधार लिहलस', 'उधार लिहले', 'उधार लिहलें', 'धार लिहलस',
    'कर्जा लिहलस', 'कर्जा लेले', 'धार', 'ধার নিল', 'ধার নিলে',
    'ধার', 'ধার নিয়েছে', 'ধার নিলেন', 'ধার করল',
    'उधार ले लियो', 'ले लियो', 'उधार ले लियौ', 'ले लियौ',
    'उधार ले ल्यो', 'ले ल्यो', 'उधार ले लिहो', 'ले लिहो',
  ],
  repayment: [
    'wapas', 'chuka', 'lota', 'paid', 'paid back', 'gave', 'repaid', 'returned',
    'wapas diya', 'wapas diye', 'wapas diya', 'wapas diye',
    'वापस दिया', 'वापस दिए', 'वापस की', 'वापस किया', 'लौटाया', 'लौटाए',
    'payment',
    'jama', 'जमा',
    'jama kiya', 'jama karaya', 'jama karwaya', 'jama kar diya',
    'jama hua', 'जमा किए', 'जमा किया', 'जमा कराया', 'जमा करवाया',
    'जमा कर दिया', 'जमा हुआ', 'জমা', 'জমা দিল', 'জমা দিলে',
    'জমা দিয়েছে', 'জমা দিলেন', 'জমা করল', 'জমা করেছে',
    'परिशोध कइलस', 'जमा कइलस', 'जमा कइले', 'जमा कइलें',
    'जमा कइल', 'जमा कइलन', 'जमा देलस', 'जमा देले',
    'जमा करलस', 'जमा करले', 'भरलस', 'लौटवलस', 'फेरत कइलस',
    'परिशोध करलस', 'परिशोध कइलस', 'परিশোধ করল', 'ফেরত দিল',
    'পরিশোধ করল',
    'जमा कर दियो', 'जमा दियो', 'जमा कर दिये', 'जमा करा दियो',
    'पैसा भर दियो', 'भर दियो', 'वापस कर दियो', 'लौटा दियो',
  ],
  balance: [
    'kitna', 'kitne', 'baaki', 'balance', 'due', 'owe', 'owed',
    'bacha', 'baki', 'कितना', 'कितने', 'बाकी', 'कितना बाकी बा',
    'बाकी कतना बा', 'कतना बाकी बा', 'बाकी बा', 'कितना बा',
    'बाकी बताव', 'कितना बाकी रह गइल', 'কত বাকি',
    'বাকি কত', 'কত টাকা বাকি', 'বাকি', 'কত',
    'कितनो बाकी', 'कित्तो बाकी', 'बाकी कित्तो', 'बाकी कितनो',
  ],
  summary: [
    'आज का हिसाब', 'aaj ka hisaab', 'aaj ka hisab', "today's summary",
    'आज के हिसाब', 'आज के लेन-देन', 'आज के लेन देन',
    'आज के हिसाब-किताब', 'आज के हिसाब बताव', 'आज के हिसाब देखाईं',
    'आज के खाता', 'आज के हिसाब किताब',
    'আজকের হিসাব', 'আজকের হিসাবটা', 'আজকের লেনদেন',
    'आज का हिसाब बता', 'आज का हिसाब बताओ', 'आज का हिसाब बताइयो',
    'आज का लेनदेन', 'आज का लेन-देन', 'आज का लेन देन',
    'sabka hisaab batao', 'total kitna baaki hai',
  ],
}

function matchesIntent(text, intent) {
  return intentPhrases[intent].some((phrase) =>
    containsPhrase(text, normalizeName(phrase)),
  )
}

function containsKnownCustomerName(text, contacts = []) {
  const textTokens = normalizeName(text).split(' ').filter(Boolean)
  const customerNames = contacts.flatMap((contact) => [
    contact.name,
    ...(contact.aliases ?? []).map((alias) =>
      typeof alias === 'string' ? alias : alias?.alias,
    ),
  ])
  return customerNames.some((name) => {
    const nameTokens = normalizeName(name ?? '').split(' ').filter(Boolean)
    return nameTokens.length > 0 && textTokens.some((_, start) =>
      nameTokens.every((token, offset) => textTokens[start + offset] === token),
    )
  })
}

function normalizeMessageTokens(text) {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
}

function getExplicitCustomerText(text) {
  const commandTokens = new Set(
    Object.values(intentPhrases)
      .flat()
      .flatMap((phrase) => normalizeMessageTokens(phrase).split(' ')),
  )
  const grammarTokens = new Set([
    'ne', 'ka', 'ki', 'ke', 'ko', 'se', 'hai', 'hain', 'tha', 'thi', 'ba',
    'ने', 'का', 'की', 'के', 'को', 'से', 'है', 'हैं', 'था', 'थी', 'बा',
    'दिया', 'दिए', 'दी',
    'আছে',
    'from', 'by', 'to',
  ])
  return normalizeMessageTokens(text)
    .split(' ')
    .filter(Boolean)
    .filter((token) => !/^\d+$/u.test(token))
    .filter((token) =>
      !commandTokens.has(token) &&
      !grammarTokens.has(token))
    .join(' ')
}

function addMatchAudit(result, match, originalInput, matchedCustomerId = match.contact?.id ?? null) {
  const audit = {
    originalInput,
    matchedCustomerId,
    confidence: match.confidence ?? 0,
    matchMethod: match.matchMethod ?? 'not_found',
    matchedText: match.matchedText ?? '',
  }
  Object.defineProperties(result, {
    matchAudit: { value: audit, enumerable: false },
    customerId: { value: audit.matchedCustomerId, enumerable: false },
  })
  return result
}

export function parseMessage(text, ledger, transactions, contacts, activeContact, activeCustomerId) {
  const normalized = text.toLocaleLowerCase()
  const normalizedCommand = normalizeName(text)
  const isDailySummary =
    matchesIntent(normalizedCommand, 'summary') ||
    /\baaj\b.*\bhisaab\b|\bhisaab\b.*\baaj\b/i.test(normalized)

  const isAllCustomerSummary =
    matchesIntent(normalizedCommand, 'summary') &&
    /(?:sabka|total)/u.test(normalizedCommand)

  if (isAllCustomerSummary) {
    const outstanding = Object.values(ledger)
      .reduce((total, balance) => total + (balance > 0 ? balance : 0), 0)
    return {
      kind: 'reply',
      text: `Sabka total baaki ${formatRupees(outstanding)} hai.`,
      allSummary: { outstanding },
    }
  }

  if (isDailySummary) {
    const todaySummary = buildTodaySummary(transactions)
    const todayTransactions = todaySummary.entries

    return {
      kind: 'reply',
      text: todayTransactions.length
        ? `Aaj ${todayTransactions.length} ${todayTransactions.length === 1 ? 'entry hui' : 'entries hui'}.`
        : 'Aaj abhi koi nayi entry nahi hui.',
      todaySummary,
    }
  }

  const isBalanceQuestion =
    matchesIntent(normalizedCommand, 'balance') && parseAmount(text) === null
  const amount = parseAmount(text)
  const isLending = matchesIntent(normalizedCommand, 'loan')
  const isRepayment = matchesIntent(normalizedCommand, 'repayment')
  const transactionType = isRepayment ? 'repayment' : isLending ? 'loan' : 'unknown'
  const explicitCustomerText = getExplicitCustomerText(text)
  const hasExplicitCustomer = Boolean(explicitCustomerText)
  const customerMatch = matchCustomer(text, contacts, explicitCustomerText)
  if (
    activeCustomerId &&
    hasExplicitCustomer &&
    customerMatch.status === 'matched' &&
    (
      (customerMatch.contact.id && customerMatch.contact.id !== activeCustomerId) ||
      (!customerMatch.contact.id &&
        normalizeName(customerMatch.contact.name ?? '') !== normalizeName(activeContact ?? ''))
    )
  ) {
    return {
      kind: 'reply',
      text: `This message names ${customerMatch.contact.name}, but this conversation is for ${activeContact}. Please choose the correct conversation or clarify which customer you mean.`,
      customerId: activeCustomerId,
      explicitCustomerMention: true,
      conflictingCustomerMention: customerMatch.contact.name,
    }
  }
  const hasActiveTransactionShorthand =
    Boolean(activeContact) &&
    amount !== null &&
    transactionType !== 'unknown' &&
    !hasExplicitCustomer &&
    !containsKnownCustomerName(text, contacts) &&
    !['matched', 'identity-confirmation'].includes(customerMatch.status) &&
    !(
      customerMatch.status === 'ambiguous' &&
      ['exact_normalized', 'learned_alias', 'phone', 'transliteration'].includes(
        customerMatch.matchMethod,
      )
    )
  if (
    customerMatch.status === 'ambiguous' &&
    !hasActiveTransactionShorthand &&
    customerMatch.confidence >= CUSTOMER_CONFIRMATION_CONFIDENCE &&
    !(isBalanceQuestion && customerMatch.confidence < CUSTOMER_CONFIRMATION_CONFIDENCE)
  ) {
    const names = customerMatch.candidates.map(({ contact }) => contact.name).join(' or ')
    return addMatchAudit({
      kind: 'customer-picker',
      text: `Which customer do you mean: ${names}?`,
      customerMatches: customerMatch.candidates,
      originalInput: text,
      matchedText: customerMatch.matchedText,
    }, customerMatch, text)
  }

  if (customerMatch.status === 'identity-confirmation') {
    return addMatchAudit({
      kind: 'identity-confirmation',
      text: `Did you mean ${customerMatch.contact.name}?`,
      contact: customerMatch.contact.name,
      customerId: customerMatch.contact.id,
      amount,
      transactionType,
      confidence: customerMatch.confidence,
      matchMethod: customerMatch.matchMethod,
      matchedText: customerMatch.matchedText,
      originalInput: text,
    }, customerMatch, text)
  }

  const contact = customerMatch.status === 'matched'
    ? customerMatch.contact.name
    : ((isBalanceQuestion && !hasExplicitCustomer) || hasActiveTransactionShorthand
      ? activeContact
      : undefined)

  if (customerMatch.status === 'create-suggested' && !isBalanceQuestion && !hasActiveTransactionShorthand) {
    return addMatchAudit({
      kind: 'reply',
      text: `I couldn't identify that customer with enough confidence. Create a new customer?`,
      createCustomerSuggestion: {
        suggestedName: explicitCustomerText || customerMatch.matchedText || '',
        confidence: customerMatch.confidence,
      },
      explicitCustomerMention: hasExplicitCustomer,
    }, customerMatch, text)
  }

  if (!contact) {
    return {
      kind: 'reply',
      text: 'I couldn’t identify this customer. Please provide or select a customer and try again.',
      explicitCustomerMention: hasExplicitCustomer,
    }
  }

  if (isBalanceQuestion) {
    const customerId = customerMatch.status === 'matched'
      ? customerMatch.contact.id
      : activeCustomerId
    const balance = customerId ? ledger[customerId] ?? 0 : 0
    return {
      kind: 'reply',
      text: `${contact} ka ${formatBalance(balance)}${balance < 0 ? ' hai.' : ' baaki hai.'}`,
      customerId,
      balance: { customerId, contact, amount: balance },
    }
  }

  if (amount !== null && !isPositiveAmount(amount)) {
    return {
      kind: 'reply',
      text: 'Enter an amount greater than zero to record a transaction.',
    }
  }

  if (amount === null || transactionType === 'unknown') {
    return {
      kind: 'reply',
      text: activeContact
        ? `Please say the amount and whether ${activeContact} took udhaar or returned payment.`
        : 'Please say the customer, amount, and whether it is udhaar or payment.',
    }
  }

  return addMatchAudit({
    kind: 'confirmation',
    contact,
    amount,
    transactionType,
  }, customerMatch, text, hasActiveTransactionShorthand ? activeCustomerId : undefined)
}
