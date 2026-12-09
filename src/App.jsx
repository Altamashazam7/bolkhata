import { useEffect, useRef, useState } from 'react'
import { parseMessage, formatRupees } from './messageParser'
import { contactDetails, normalizeName } from './contactMatching'
import { createSpeechFriendlyText } from './speechText'
import { getCustomers } from './services/customerService.js'
import { getCustomerBalance } from './services/balanceService.js'
import { clearMessages, getMessages, saveMessages, updateMessage } from './services/messageService.js'
import { createTransaction, getTransactions } from './services/transactionService.js'
import './App.css'

const initialLedger = Object.fromEntries(contactDetails.map(({ name }) => [name, 0]))

async function loadLedger() {
  const customers = await getCustomers()
  const balances = await Promise.all(contactDetails.map(async ({ name }) => {
    const customer = customers.find((entry) => entry.name === name)
    if (!customer) throw new Error(`Customer not found in the database: ${name}`)
    return [name, await getCustomerBalance(customer.id)]
  }))

  return { ...initialLedger, ...Object.fromEntries(balances) }
}

const initialMessages = [
  {
    id: 1,
    role: 'assistant',
    text: 'Namaste! I’m your personal khata. Tell me about a udhaar or ask what someone owes.',
    time: '9:41 AM',
  },
  {
    id: 2,
    role: 'assistant',
    text: 'Try “Ramesh ne 500 udhaar liye” or “Ramesh ka kitna baaki hai?”',
    time: '9:41 AM',
  },
]

function Icon({ name, size = 20 }) {
  const paths = {
    search: <><circle cx="11" cy="11" r="7" /><path d="m16 16 4 4" /></>,
    more: <><circle cx="12" cy="5" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="12" cy="19" r="1" /></>,
    paperclip: <path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" />,
    mic: <><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8" /></>,
    send: <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    arrow: <><path d="M7 17 17 7M7 7h10v10" /></>,
    reset: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>,
  }

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}

function UnavailableButton({ label, className = '', wrapperClassName = '', tooltipBelow = false, children }) {
  const wrapperClasses = [
    'unavailable-control',
    wrapperClassName,
    tooltipBelow ? 'unavailable-control-below' : '',
  ].filter(Boolean).join(' ')

  return (
    <span className={wrapperClasses} data-tooltip="Demo feature not available">
      <button
        className={className}
        type="button"
        aria-label={`${label}. Demo feature not available`}
        title="Demo feature not available"
        disabled
      >
        {children}
      </button>
    </span>
  )
}

function Avatar({ initials, color, size = 'regular' }) {
  return <div className={`avatar avatar-${color} avatar-${size}`}>{initials}</div>
}

function ConfirmationCard({ message, onConfirm, onCancel }) {
  const { contact, amount, transactionType, status, ignoredAmount } = message
  const isPending = status === undefined
  const description =
    transactionType === 'repayment'
      ? `${contact} ne ${formatRupees(amount)} jama kiya`
      : `${contact} ${formatRupees(amount)} udhaar`

  return (
    <div className={`confirmation-card ${isPending ? '' : 'confirmation-complete'}`}>
      <div className="confirmation-heading">
        <span className="confirmation-icon"><Icon name="book" size={18} /></span>
        <span>{isPending ? 'New entry' : 'Khata entry'}</span>
      </div>
      <strong>{description}</strong>
      {isPending ? (
        <>
          <p>Sahi hai?</p>
          <div className="confirmation-actions">
            <button type="button" className="button-confirm" onClick={onConfirm}>Haan</button>
            <button type="button" className="button-cancel" onClick={onCancel}>Nahi</button>
          </div>
        </>
      ) : (
        <p className="confirmation-status">
          <Icon name="check" size={14} />
          <span>
            {status === 'confirmed' ? 'Added to khata' : 'Entry cancelled'}
            {status === 'confirmed' && ignoredAmount > 0 &&
              ` · ${formatRupees(ignoredAmount)} extra ignored`}
          </span>
        </p>
      )}
    </div>
  )
}

function MessageBubble({ message, onConfirm, onCancel }) {
  const isAssistant = message.role === 'assistant'

  return (
    <div className={`message-row ${isAssistant ? 'message-assistant' : 'message-user'}`}>
      {isAssistant && <Avatar initials="B" color="brand" size="tiny" />}
      <div className={`message-bubble ${isAssistant ? 'bubble-assistant' : 'bubble-user'}`}>
        {message.kind === 'confirmation' ? (
          <ConfirmationCard
            message={message}
            onConfirm={() => onConfirm(message.id)}
            onCancel={() => onCancel(message.id)}
          />
        ) : (
          <p>{message.text}</p>
        )}
        {message.balance && (
          <div className="balance-result">
            <span>{message.balance.contact} ka baaki</span>
            <strong>{formatRupees(message.balance.amount)}</strong>
          </div>
        )}
        {message.todaySummary && (
          <div className="today-summary">
            <div className="today-summary-title">Aaj ka hisaab</div>
            <div className="today-summary-totals">
              <div><span>Udhaar</span><strong>{formatRupees(message.todaySummary.loanTotal)}</strong></div>
              <div><span>Jama</span><strong>{formatRupees(message.todaySummary.repaymentTotal)}</strong></div>
            </div>
            {message.todaySummary.entries.length > 0 && (
              <ul>
                {message.todaySummary.entries.map((transaction) => (
                  <li key={transaction.id}>
                    <span>{transaction.contact}</span>
                    <span>{transaction.transactionType === 'loan' ? 'Udhaar' : 'Jama'}</span>
                    <strong>{formatRupees(transaction.amount)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <span className="message-time">
          {message.time}
          {!isAssistant && <Icon name="check" size={13} />}
        </span>
      </div>
    </div>
  )
}

function Composer({ draft, setDraft, onSend, onVoice, listening, voiceAvailable }) {
  function submitMessage(event) {
    event.preventDefault()
    if (!draft.trim()) return
    onSend(draft.trim())
    setDraft('')
  }

  return (
    <form className="composer" onSubmit={submitMessage}>
      <UnavailableButton label="Attach a file" className="icon-button attach-button">
        <Icon name="paperclip" size={21} />
      </UnavailableButton>
      <input
        aria-label="Message"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="Message BolKhata..."
      />
      {draft.trim() && (
        <button className="send-button" type="submit" aria-label="Send message">
          <Icon name="send" size={19} />
        </button>
      )}
      <button
        className={`mic-button ${listening ? 'mic-listening' : ''}`}
        type="button"
        aria-label={listening ? 'Stop voice input' : 'Start voice input'}
        title={voiceAvailable ? 'Speak your message' : 'Voice input is not supported in this browser'}
        onClick={onVoice}
      >
        <Icon name="mic" size={20} />
      </button>
    </form>
  )
}

function App() {
  const [ledger, setLedger] = useState(initialLedger)
  const [transactions, setTransactions] = useState([])
  const [draft, setDraft] = useState('')
  const [activeContact, setActiveContact] = useState('Ramesh')
  const [listening, setListening] = useState(false)
  const [notice, setNotice] = useState('')
  const [messages, setMessages] = useState(initialMessages)
  const messagesContainerRef = useRef(null)
  const resolvedTransactions = useRef(new Set())
  const recognitionRef = useRef(null)
  const noticeTimeoutRef = useRef(null)
  const messageWrites = useRef(Promise.resolve())

  const SpeechRecognition =
    typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)

  useEffect(() => {
    let active = true
    Promise.all([getTransactions(), loadLedger()])
      .then(([storedTransactions, storedLedger]) => {
        if (!active) return
        setTransactions(storedTransactions)
        setLedger(storedLedger)
      })
      .catch((error) => {
        if (!active) return
        console.error('Failed to load transactions:', error)
        setNotice('Could not load transactions from the database.')
      })

    getMessages()
      .then((storedMessages) => {
        if (!active || !storedMessages.length) return
        const initialIds = new Set(initialMessages.map(({ id }) => id))
        setMessages((current) => {
          const currentMessages = current.filter((message) => !initialIds.has(message.id))
          const knownIds = new Set(storedMessages.map(({ id }) => id))
          return [
            ...storedMessages,
            ...currentMessages.filter((message) => !knownIds.has(message.id)),
          ]
        })
      })
      .catch((error) => {
        if (!active) return
        console.error('Failed to load conversation history:', error)
        setNotice('Could not load conversation history from the database.')
      })

    return () => {
      active = false
    }
  }, [])

  function queueMessageWrite(write, failureMessage) {
    messageWrites.current = messageWrites.current
      .then(write)
      .catch((error) => {
        console.error('Failed to persist conversation:', error)
        setNotice(failureMessage)
        window.clearTimeout(noticeTimeoutRef.current)
        noticeTimeoutRef.current = window.setTimeout(() => setNotice(''), 4000)
      })
  }

  useEffect(() => {
    const messagesContainer = messagesContainerRef.current
    if (messagesContainer) messagesContainer.scrollTop = messagesContainer.scrollHeight
  }, [messages])

  function addAssistantMessage(message) {
    const assistantMessage = {
      id: window.crypto.randomUUID(),
      role: 'assistant',
      time: new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }),
      ...message,
    }
    setMessages((current) => [...current, assistantMessage])
    queueMessageWrite(
      () => saveMessages([assistantMessage]),
      'Could not save this message to conversation history.',
    )
    speakResponse(assistantMessage)
  }

  function speakResponse(message) {
    if (
      typeof window === 'undefined' ||
      !window.speechSynthesis ||
      !window.SpeechSynthesisUtterance
    ) {
      return
    }

    let text = message.text
    if (message.kind === 'confirmation') {
      const description = message.transactionType === 'repayment'
        ? `${message.contact} ne ${formatRupees(message.amount)} jama kiya`
        : `${message.contact} ${formatRupees(message.amount)} udhaar`
      text = `${description}. Sahi hai? Haan ya Nahi?`
    } else if (message.todaySummary) {
      const details = message.todaySummary.entries
        .map((transaction) =>
          `${transaction.contact} ${transaction.transactionType === 'loan' ? 'udhaar' : 'jama'} ${formatRupees(transaction.amount)}`,
        )
        .join('. ')
      text = `${text} Udhaar ${formatRupees(message.todaySummary.loanTotal)}. Jama ${formatRupees(message.todaySummary.repaymentTotal)}. ${details}`
    }

    if (!text) return
    const utterance = new window.SpeechSynthesisUtterance(createSpeechFriendlyText(text))
    utterance.lang = 'hi-IN'
    window.speechSynthesis.speak(utterance)
  }

  function sendMessage(text) {
    const time = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
    const parsed = parseMessage(text, ledger, transactions)
    const conversationMessages = [
      { id: window.crypto.randomUUID(), role: 'user', text, time },
      {
        id: window.crypto.randomUUID(),
        role: 'assistant',
        time,
        ...parsed,
        kind: parsed.kind,
      },
    ]
    if (parsed.contact) setActiveContact(parsed.contact)
    setMessages((current) => [...current, ...conversationMessages])
    queueMessageWrite(
      () => saveMessages(conversationMessages),
      'Could not save this message to conversation history.',
    )
    speakResponse(parsed)
  }

  async function confirmEntry(id) {
    const transaction = messages.find((message) => message.id === id)
    if (!transaction || transaction.status !== undefined || resolvedTransactions.current.has(id)) return
    resolvedTransactions.current.add(id)
    const currentBalance = ledger[transaction.contact]
    const appliedAmount = transaction.transactionType === 'repayment'
      ? Math.min(transaction.amount, currentBalance)
      : transaction.amount
    const ignoredAmount = transaction.amount - appliedAmount

    let savedTransaction
    try {
      savedTransaction = await createTransaction({
        contact: transaction.contact,
        amount: appliedAmount,
        transactionType: transaction.transactionType,
      })
    } catch (error) {
      resolvedTransactions.current.delete(id)
      console.error('Failed to save transaction:', error)
      setNotice('Could not save the transaction. Please try again.')
      window.clearTimeout(noticeTimeoutRef.current)
      noticeTimeoutRef.current = window.setTimeout(() => setNotice(''), 4000)
      return
    }

    setTransactions((current) => [...current, savedTransaction])
    setMessages((current) => current.map((message) =>
      message.id === id
        ? { ...message, amount: appliedAmount, ignoredAmount, status: 'confirmed' }
        : message,
    ))
    queueMessageWrite(
      () => updateMessage({
        ...transaction,
        amount: appliedAmount,
        ignoredAmount,
        status: 'confirmed',
      }),
      'Could not update the saved conversation.',
    )

    let updatedBalance
    try {
      updatedBalance = await getCustomerBalance(savedTransaction.customerId)
      setLedger((current) => ({
        ...current,
        [transaction.contact]: updatedBalance,
      }))
    } catch (error) {
      console.error('Failed to refresh customer balance:', error)
      setNotice('The transaction was saved, but the balance could not be refreshed.')
      window.clearTimeout(noticeTimeoutRef.current)
      noticeTimeoutRef.current = window.setTimeout(() => setNotice(''), 4000)
    }

    addAssistantMessage({
      text: updatedBalance === undefined
        ? 'Entry save ho gayi, lekin balance refresh nahi ho saka.'
        : ignoredAmount > 0
          ? `${transaction.contact} ka baaki ${formatRupees(currentBalance)} tha. ${formatRupees(appliedAmount)} jama apply kiya; extra ${formatRupees(ignoredAmount)} ignore kiya. Balance ab ${formatRupees(updatedBalance)} hai.`
          : `Ho gaya! ${transaction.contact} ka khata update kar diya.`,
      kind: 'reply',
    })
  }

  function cancelEntry(id) {
    if (resolvedTransactions.current.has(id)) return
    resolvedTransactions.current.add(id)
    const transaction = messages.find((message) => message.id === id)
    setMessages((current) => current.map((message) =>
      message.id === id ? { ...message, status: 'cancelled' } : message,
    ))
    if (transaction) {
      queueMessageWrite(
        () => updateMessage({ ...transaction, status: 'cancelled' }),
        'Could not update the saved conversation.',
      )
    }
    addAssistantMessage({ text: 'Theek hai, entry nahi ki.', kind: 'reply' })
  }

  function resetDemo() {
    const recognition = recognitionRef.current
    recognitionRef.current = null
    if (recognition) {
      recognition.onresult = null
      recognition.onerror = null
      recognition.onend = null
      recognition.abort()
    }

    window.clearTimeout(noticeTimeoutRef.current)
    window.speechSynthesis?.cancel()
    resolvedTransactions.current.clear()
    queueMessageWrite(
      () => clearMessages(),
      'Could not clear the saved conversation.',
    )
    Promise.all([getTransactions(), loadLedger()])
      .then(([storedTransactions, storedLedger]) => {
        setTransactions(storedTransactions)
        setLedger(storedLedger)
      })
      .catch((error) => {
        console.error('Failed to reload transactions:', error)
        setNotice('Could not load transactions from the database.')
      })
    setMessages(initialMessages)
    setDraft('')
    setActiveContact('Ramesh')
    setListening(false)
    setNotice('')
  }

  function startVoiceInput() {
    if (listening) {
      recognitionRef.current?.stop()
      return
    }

    if (!SpeechRecognition) {
      setNotice('Voice input isn’t available in this browser. You can type your message instead.')
      window.clearTimeout(noticeTimeoutRef.current)
      noticeTimeoutRef.current = window.setTimeout(() => setNotice(''), 4000)
      return
    }

    const recognition = new SpeechRecognition()
    recognitionRef.current = recognition
    recognition.lang = 'hi-IN'
    recognition.interimResults = false
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript
      const normalizedTranscript = normalizeName(transcript)
      const pendingConfirmation = [...messages].reverse().find(
        (message) => message.kind === 'confirmation' && message.status === undefined,
      )

      setDraft('')
      if (
        pendingConfirmation &&
        ['haan', 'हाँ', 'हां', 'yes', 'sahi hai', 'सही है'].includes(normalizedTranscript)
      ) {
        void confirmEntry(pendingConfirmation.id)
      } else if (
        pendingConfirmation &&
        ['nahi', 'नहीं', 'नही', 'no'].includes(normalizedTranscript)
      ) {
        cancelEntry(pendingConfirmation.id)
      } else {
        sendMessage(transcript)
      }
      setListening(false)
    }
    recognition.onerror = () => {
      setListening(false)
      setNotice('Could not hear that. Please try again or type your message.')
      window.clearTimeout(noticeTimeoutRef.current)
      noticeTimeoutRef.current = window.setTimeout(() => setNotice(''), 4000)
    }
    recognition.onend = () => {
      setListening(false)
      if (recognitionRef.current === recognition) recognitionRef.current = null
    }
    setListening(true)
    recognition.start()
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <header className="brand-header">
          <div className="brand-mark"><Icon name="book" size={21} /></div>
          <span>bol<span>khata</span></span>
          <UnavailableButton
            label="Search chats"
            className="icon-button sidebar-search"
            wrapperClassName="sidebar-search-control"
            tooltipBelow
          >
            <Icon name="search" size={19} />
          </UnavailableButton>
        </header>

        <section className="ledger-overview">
          <div className="overview-copy">
            <span className="eyebrow">TOTAL TO COLLECT</span>
            <strong>{formatRupees(Object.values(ledger).reduce((sum, amount) => sum + amount, 0))}</strong>
            <span className="overview-caption"><span className="status-dot" /> Across 3 people</span>
          </div>
          <div className="overview-icon"><Icon name="book" size={21} /></div>
        </section>

        <div className="contact-heading">
          <span>YOUR CHATS</span>
          <UnavailableButton label="Add contact" className="add-contact" tooltipBelow>
            <Icon name="plus" size={17} />
          </UnavailableButton>
        </div>
        <nav className="contact-list" aria-label="Chats">
          {contactDetails.map(({ name, initials, color, note }) => (
            <button
              type="button"
              className={`contact-item ${activeContact === name ? 'contact-active' : ''}`}
              key={name}
              onClick={() => setActiveContact(name)}
            >
              <Avatar initials={initials} color={color} />
              <span className="contact-copy">
                <span className="contact-name">{name}</span>
                <span className="contact-note">{note}</span>
              </span>
              <span className="contact-amount">{formatRupees(ledger[name])}</span>
            </button>
          ))}
        </nav>

        <footer className="sidebar-footer">
          <Avatar initials="A" color="brand" />
          <span><strong>Your khata</strong><small>Private & secure</small></span>
          <UnavailableButton label="More options" className="icon-button">
            <Icon name="more" size={19} />
          </UnavailableButton>
        </footer>
      </aside>

      <section className="chat-panel" aria-label="BolKhata conversation">
        <header className="chat-header">
          <div className="mobile-brand"><div className="brand-mark"><Icon name="book" size={18} /></div>bol<span>khata</span></div>
          <Avatar
            initials={contactDetails.find((contact) => contact.name === activeContact).initials}
            color={contactDetails.find((contact) => contact.name === activeContact).color}
          />
          <div className="chat-contact">
            <strong>{activeContact}</strong>
            <span><span className="status-dot" /> Your khata conversation</span>
          </div>
          <button className="reset-button" type="button" aria-label="Demo Reset" onClick={resetDemo}>
            <Icon name="reset" size={16} />
            <span>Demo Reset</span>
          </button>
          <UnavailableButton
            label="Search conversation"
            className="icon-button chat-search"
            wrapperClassName="chat-search-control"
            tooltipBelow
          >
            <Icon name="search" size={20} />
          </UnavailableButton>
          <UnavailableButton
            label="More options"
            className="icon-button mobile-menu"
            wrapperClassName="mobile-menu-control"
            tooltipBelow
          >
            <Icon name="more" size={20} />
          </UnavailableButton>
          <div className="chat-date">TODAY</div>
        </header>

        <div className="chat-wallpaper">
          <div className="date-divider"><span>Today</span></div>
          <div className="messages" ref={messagesContainerRef}>
            {messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                onConfirm={confirmEntry}
                onCancel={cancelEntry}
              />
            ))}
          </div>
          <div className="chat-tip"><span>🔒</span> Your messages and ledger stay on this device.</div>
        </div>

        {notice && <div className="notice" role="status">{notice}</div>}
        <Composer
          draft={draft}
          setDraft={setDraft}
          onSend={sendMessage}
          onVoice={startVoiceInput}
          listening={listening}
          voiceAvailable={Boolean(SpeechRecognition)}
        />
        <div className="bottom-caption">A little clarity for every udhaar.</div>
      </section>
    </main>
  )
}

export default App
