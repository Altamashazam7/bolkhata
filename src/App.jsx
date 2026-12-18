import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { buildTodaySummary, parseMessage, formatRupees } from './messageParser'
import { formatBalance, getBalancePresentation } from './amounts.js'
import { contactDetails, detectSourceLanguage, normalizeName } from './contactMatching'
import { buildLedger } from './ledger.js'
import { restoreVerifiedAuthUser } from './authSession.js'
import {
  confirmConversationHistoryClear,
  applyConversationTransactionAction,
  getConversationCustomerId,
  getCustomerConversationMessages,
  getCustomerSwitchOptions,
  isConversationNearBottom,
  getPreservedScrollTop,
  saveCustomerScrollPosition,
  getUnassignedMessageFeedback,
} from './conversationHistory.js'
import { createSpeechFriendlyText } from './speechText'
import { tryStartRecognition } from './voiceInput.js'
import {
  archiveCustomer,
  createCustomer,
  getCustomers,
  restoreCustomer,
  updateCustomer,
} from './services/customerService.js'
import {
  clearMessages,
  getMessageContext,
  getMessages,
  getUnassignedMessages,
  MAX_MESSAGE_SEARCH_RESULTS,
  saveMessages,
  searchMessages,
  updateMessage,
} from './services/messageService.js'
import {
  createTransaction,
  deleteTransaction,
  editTransaction,
  getTransactions,
  reverseTransaction,
  undoTransaction,
} from './services/transactionService.js'
import {
  confirmCustomerAlias,
  recordCustomerMatch,
} from './services/customerIdentityService.js'
import {
  getAuditCustomerId,
  getCustomerMatchAuditDiagnostic,
} from './customerIdentity.js'
import {
  getAuthSession,
  getVerifiedAuthUser,
  logout,
  subscribeToAuthChanges,
} from './services/authService.js'
import { getShopProfile } from './services/shopProfileService.js'
import {
  AccountErrorScreen,
  AuthScreen,
  LoadingScreen,
  ShopProfileScreen,
} from './components/AccountScreens.jsx'
import { createWhatsAppReminderUrl } from './whatsappReminder.js'
import { canUndoTransaction, createUndoDeadline } from './transactionUndo.js'
import { buildUserMessage } from './conversationInput.js'
import {
  INVALID_INDIAN_MOBILE_MESSAGE,
  isValidIndianMobile,
  normalizeIndianMobile,
} from './validation.js'
import { getMaskedCustomerPhone, resolveCustomerSelection } from './customerSelection.js'
import { upsertCustomer } from './customerState.js'
import {
  DUPLICATE_CUSTOMER_NAME_MESSAGE,
  hasDuplicateCustomerName,
  hasDuplicateCustomerPhone,
} from './customerValidation.js'
import { filterCustomers } from './customerSearch.js'
import {
  applyTransactionMutation,
  getCollectionBreakdown,
  getOutstandingTotal,
  isTransactionActive,
} from './transactionManagement.js'
import { isPositiveAmount } from './amounts.js'
import { createAccountSyncChannel } from './accountSync.js'
import {
  clearInboxCache,
  createInboxCacheSnapshot,
  readBootInboxCache,
  readInboxCache,
  replaceInboxCache,
  writeInboxCache,
} from './inboxCache.js'
import {
  filterInboxCustomers,
  getCustomerLastActivity,
  getInboxBalancePresentation,
  sortInboxCustomers,
} from './inbox.js'
import {
  navigateToMobileCustomer,
  pushMobileDialog,
  readMobileDialogId,
  readMobileNavigationState,
  replaceMobileInbox,
} from './mobileNavigation.js'
import {
  getMessageSearchSnippet,
  mergeMessageContext,
  searchCustomersByPriority,
} from './unifiedSearch.js'
import {
  clearCustomerDraft,
  getCustomerDraft,
  getCustomerDraftKey,
  readCustomerDrafts,
  saveCustomerDraft,
  writeCustomerDrafts,
} from './customerDrafts.js'
import './App.css'

const OFFLINE_WRITE_TOOLTIP = 'Offline - reconnect to make changes.'

function isMobileViewport() {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 720px)').matches
}

function getCustomerPresentation(name) {
  return contactDetails.find((contact) => contact.name === name) ?? {
    initials: name?.trim().charAt(0).toUpperCase() || '?',
    color: 'mint',
    note: 'Customer',
  }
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
    text: 'Try a transaction like “500 udhaar” in a customer conversation, or ask for that customer’s balance.',
    time: '9:41 AM',
  },
]

function Icon({ name, size = 20 }) {
  const paths = {
    search: <><circle cx="11" cy="11" r="7" /><path d="m16 16 4 4" /></>,
    more: <><circle cx="12" cy="5" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="12" cy="19" r="1" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    paperclip: <path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" />,
    mic: <><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8" /></>,
    send: <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    book: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    arrow: <><path d="M7 17 17 7M7 7h10v10" /></>,
    reset: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>,
    download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5M12 15V3" /></>,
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
    <span className={wrapperClasses} data-tooltip="Coming soon">
      <button
        className={className}
        type="button"
        aria-label={`${label}. Coming soon`}
        title="Coming soon"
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

function getInboxActivity(customers, messages) {
  const lastMessages = new Map()
  for (const message of messages) {
    if (message.customerId) lastMessages.set(message.customerId, message)
  }

  return Object.fromEntries(customers.map((customer) => [
    customer.id,
    getCustomerLastActivity(
      lastMessages.has(customer.id) ? [lastMessages.get(customer.id)] : [],
      customer.id,
    ),
  ]))
}

function getInboxSummary(customers, balances, transactions) {
  const activeCustomers = customers.filter((customer) => !customer.archived)
  const archivedCustomers = customers.filter((customer) => customer.archived)
  return {
    ...getCollectionBreakdown(activeCustomers, archivedCustomers, balances),
    totalToCollect: getOutstandingTotal(customers, balances),
    todayCollection: buildTodaySummary(transactions).repaymentTotal,
  }
}

function getDisplayedBalanceLabel(presentation, stale) {
  return stale ? `Cached · ${presentation.label}` : presentation.label
}

function InboxConnectionStatus({ offline, notConnected, syncing, lastUpdated, stale }) {
  const statusLabel = notConnected
    ? 'Not connected · read-only'
    : offline
      ? 'Offline · read-only'
      : syncing
        ? 'Syncing…'
        : stale
          ? 'Cached data · not live'
          : 'Synced'

  return (
    <div className={`inbox-sync-status ${offline ? 'inbox-sync-offline' : ''}`} role="status">
      <span>{statusLabel}</span>
      <span>
        Last updated: {lastUpdated
          ? new Date(lastUpdated).toLocaleString()
          : 'Not yet synced'}
      </span>
    </div>
  )
}

function InboxSummary({
  totalToCollect,
  advances,
  todayCollection,
  syncing,
  offline,
  notConnected,
  lastUpdated,
  stale,
}) {
  return (
    <>
      <section className="inbox-summary" aria-label="Inbox summary">
        {[
          ['Total To Collect', totalToCollect],
          ['Advances', advances],
          ["Today's Collection", todayCollection],
        ].map(([label, amount]) => (
          <div key={label}>
            <span>{label}</span>
            <strong aria-live="polite">
              {stale ? `Cached · ${formatRupees(amount)}` : formatRupees(amount)}
            </strong>
          </div>
        ))}
      </section>
      <InboxConnectionStatus
        offline={offline}
        notConnected={notConnected}
        syncing={syncing}
        lastUpdated={lastUpdated}
        stale={stale}
      />
    </>
  )
}

function InboxFilters({ selectedFilter, onSelect }) {
  const filters = ['All', 'Due', 'Advance', 'Settled']
  return (
    <div className="inbox-filters" role="group" aria-label="Filter customers by balance">
      {filters.map((filter) => (
        <button
          key={filter}
          type="button"
          className={selectedFilter === filter ? 'inbox-filter-active' : ''}
          aria-pressed={selectedFilter === filter}
          onClick={() => onSelect(filter)}
        >
          {filter}
        </button>
      ))}
    </div>
  )
}

function UnifiedSearchInput({ query, onChange, inputRef, mobile = false }) {
  return (
    <label className={`customer-search unified-search-input ${mobile ? 'mobile-inbox-search' : ''}`}>
      <Icon name="search" size={16} />
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search customers and messages"
        aria-label="Search customers and messages"
        autoComplete="off"
      />
    </label>
  )
}

function UnifiedSearchResults({
  query,
  customerResults,
  messageResults,
  customers,
  balances,
  cachedActivity,
  stale,
  messages,
  messagesLoading,
  messageSearchQuery,
  messageSearchLoading,
  messageSearchDebouncing,
  messageSearchError,
  messageSearchHasMore,
  onLoadMore,
  onSelectCustomer,
  onSelectMessage,
}) {
  const activeCustomersById = new Map(customers.map((customer) => [customer.id, customer]))
  const matchingMessages = messageResults.filter((message) =>
    activeCustomersById.has(message.customerId),
  )
  const normalizedQuery = query.trim()

  if (!normalizedQuery) return null

  return (
    <section className="unified-search-results" aria-label="Search results" aria-live="polite">
      {customerResults.length > 0 && (
        <div className="unified-search-group">
          <h2>Customers</h2>
          {customerResults.map(({ customer }) => {
            const balance = getInboxBalancePresentation(balances[customer.id] ?? 0)
            const lastActivity = stale && cachedActivity[customer.id]
              ? cachedActivity[customer.id]
              : getCustomerLastActivity(messages, customer.id)
            return (
              <button
                key={customer.id}
                type="button"
                className="unified-search-customer-result"
                onClick={() => onSelectCustomer(customer)}
                aria-label={`${customer.name}, ${getDisplayedBalanceLabel(balance, stale)}, ${lastActivity.text}`}
              >
                <span className="unified-search-customer-main">
                  <strong>{customer.name}</strong>
                  <span className={`balance-badge balance-${balance.tone}`}>
                    {getDisplayedBalanceLabel(balance, stale)}
                  </span>
                </span>
                <span className="unified-search-activity">
                  <span>
                    {messagesLoading && !cachedActivity[customer.id]
                      ? 'Loading activity…'
                      : lastActivity.text}
                  </span>
                  <time>{lastActivity.time}</time>
                </span>
              </button>
            )
          })}
        </div>
      )}

      {matchingMessages.length > 0 && (
        <div className="unified-search-group">
          <h2>Messages</h2>
          {matchingMessages.map((message) => {
            const customer = activeCustomersById.get(message.customerId)
            const snippet = getMessageSearchSnippet(message.text)
            return (
              <button
                key={message.id}
                type="button"
                className="unified-search-message-result"
                onClick={() => onSelectMessage(message)}
                aria-label={`Message for ${customer.name}: ${snippet}`}
              >
                <strong>{customer.name}</strong>
                <span>{snippet}</span>
                <time>{message.time}</time>
              </button>
            )
          })}
        </div>
      )}

      {(messageSearchDebouncing || messageSearchLoading ||
        (normalizedQuery.length >= 2 && messageSearchQuery !== normalizedQuery)) && (
        <p className="unified-search-status" role="status">Searching messages…</p>
      )}
      {normalizedQuery.length < 2 && (
        <p className="unified-search-status">Enter at least 2 characters to search messages.</p>
      )}
      {messageSearchError && (
        <p className="unified-search-error" role="alert">{messageSearchError}</p>
      )}
      {!customerResults.length && !matchingMessages.length &&
        !messageSearchDebouncing && !messageSearchLoading &&
        normalizedQuery.length >= 2 && messageSearchQuery === normalizedQuery &&
        !messageSearchError && (
          <p className="unified-search-status">No matching customers or messages.</p>
        )}
      {messageSearchHasMore && (
        <button
          type="button"
          className="unified-search-more"
          onClick={onLoadMore}
          disabled={messageSearchLoading}
        >
          {messageSearchLoading ? 'Loading…' : 'Load more messages'}
        </button>
      )}
    </section>
  )
}

function ConfirmationCard({
  message,
  onConfirm,
  onCancel,
  onUndo,
  onEditInHistory,
  offline,
}) {
  const {
    contact,
    amount,
    transactionType,
    status,
    ignoredAmount,
    undoExpiresAt,
  } = message
  const isPending = status === undefined
  const canUndo = status === 'confirmed' && canUndoTransaction(undoExpiresAt)
  const undoExpired = status === 'confirmed' && !canUndo
  const statusLabel = {
    confirmed: 'Added to khata',
    undone: 'Entry undone',
    reversed: 'Entry reversed',
    deleted: 'Entry deleted',
    cancelled: 'Entry cancelled',
  }[status] ?? 'Entry status updated'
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
            <button
              type="button"
              className="button-confirm"
              disabled={offline}
              title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
              onMouseDown={(event) => event.preventDefault()}
              onClick={onConfirm}
            >
              Haan
            </button>
            <button
              type="button"
              className="button-cancel"
              disabled={offline}
              title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
              onClick={onCancel}
            >
              Nahi
            </button>
          </div>
        </>
      ) : (
        <p className="confirmation-status">
          {status === 'confirmed' && <Icon name="check" size={14} />}
          <span>
            {statusLabel}
            {status === 'confirmed' && ignoredAmount > 0 &&
              ` · ${formatRupees(ignoredAmount)} extra ignored`}
          </span>
        </p>
      )}
      {undoExpired && (
        <div className="undo-expired-actions">
          <span>Undo expired</span>
          <button
            type="button"
            disabled={!message.customerId}
            onClick={onEditInHistory}
          >
            Edit in History
          </button>
        </div>
      )}
      {canUndo && (
        <div className="confirmation-actions">
          <button
            type="button"
            className="button-cancel"
            disabled={offline}
            title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
            onClick={onUndo}
          >
            Undo
          </button>
        </div>
      )}
    </div>
  )
}

function IdentityConfirmationCard({ message, onConfirm, onCancel, offline }) {
  return (
    <div className="confirmation-card">
      <div className="confirmation-heading">
        <span className="confirmation-icon"><Icon name="book" size={18} /></span>
        <span>Confirm customer</span>
      </div>
      <strong>{message.text}</strong>
      <p>This spelling will be remembered for next time.</p>
      <div className="confirmation-actions">
        <button
          type="button"
          className="button-confirm"
          disabled={offline}
          title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
          onClick={onConfirm}
        >
          Yes
        </button>
        <button
          type="button"
          className="button-cancel"
          disabled={offline}
          title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
          onClick={onCancel}
        >
          No
        </button>
      </div>
    </div>
  )
}

function CustomerPickerCard({
  message,
  customers = [],
  customerBalances = {},
  onSelect,
  offline,
}) {
  const candidates = Array.isArray(message.customerMatches)
    ? message.customerMatches
      .filter((candidate) =>
        candidate?.contact?.id &&
        customers.some((customer) => customer.id === candidate.contact.id),
      )
      .map((candidate) => ({
        ...candidate,
        contact: customers.find((customer) => customer.id === candidate.contact.id),
      }))
    : []
  const options = candidates.length
    ? candidates
    : customers.map((contact) => ({ contact, confidence: 100 }))

  return (
    <div className="confirmation-card">
      <div className="confirmation-heading">
        <span className="confirmation-icon"><Icon name="book" size={18} /></span>
        <span>Choose customer</span>
      </div>
      <strong>Which customer did you mean?</strong>
      {options.length > 0 ? (
        <div className="customer-picker">
          {options.map(({ contact, confidence }) => {
            const phone = getMaskedCustomerPhone(contact.phone)
            const balance = getInboxBalancePresentation(customerBalances[contact.id] ?? 0)
            return (
              <button
                key={contact.id}
                type="button"
                disabled={offline}
                title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
                onClick={() => onSelect(contact)}
              >
                <span className="customer-picker-identity">
                  <span>{contact.name}</span>
                  <small>{[phone, balance.label].filter(Boolean).join(' · ')}</small>
                </span>
                <small>{confidence}% match</small>
              </button>
            )
          })}
        </div>
      ) : (
        <p role="status">Customer choices are still loading. Please retry after the customer list finishes loading.</p>
      )}
    </div>
  )
}

function MessageBubble({
  message,
  onConfirm,
  onCancel,
  onUndo,
  onIdentityConfirm,
  onIdentityCancel,
  onCustomerSelect,
  onCreateCustomer,
  onEditInHistory,
  availableCustomers,
  customerBalances,
  isSearchTarget = false,
  offline,
}) {
  const isAssistant = message.role === 'assistant'
  const balancePresentation = message.balance
    ? getBalancePresentation(message.balance.amount)
    : null

  return (
    <div
      id={`conversation-message-${message.id}`}
      className={`message-row ${isAssistant ? 'message-assistant' : 'message-user'} ${isSearchTarget ? 'message-search-target' : ''}`}
      aria-current={isSearchTarget ? 'location' : undefined}
    >
      {isAssistant && <Avatar initials="B" color="brand" size="tiny" />}
      <div className={`message-bubble ${isAssistant ? 'bubble-assistant' : 'bubble-user'}`}>
        {message.kind === 'confirmation' ? (
          <ConfirmationCard
            message={message}
            onConfirm={() => onConfirm(message.id)}
            onCancel={() => onCancel(message.id)}
            onUndo={() => onUndo(message.id)}
            onEditInHistory={() => onEditInHistory(message.customerId)}
            offline={offline}
          />
        ) : message.kind === 'identity-confirmation' ? (
          <IdentityConfirmationCard
            message={message}
            onConfirm={() => onIdentityConfirm(message.id)}
            onCancel={() => onIdentityCancel(message.id)}
            offline={offline}
          />
        ) : message.kind === 'customer-picker' ? (
          <CustomerPickerCard
            message={message}
            customers={availableCustomers}
            customerBalances={customerBalances}
            onSelect={(customer) => onCustomerSelect(message.id, customer)}
            offline={offline}
          />
        ) : (
          <p>{message.text}</p>
        )}
        {message.createCustomerSuggestion && (
          <button
            type="button"
            className="customer-primary customer-suggestion-button"
            disabled={offline}
            title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
            onClick={() => onCreateCustomer(message.createCustomerSuggestion.suggestedName)}
          >
            Create new customer
          </button>
        )}
        {message.balance && (
          <div className="balance-result">
            <span>{message.balance.contact} ka baaki</span>
            <strong className={`balance-badge balance-${balancePresentation.tone}`}>
              {balancePresentation.label}
            </strong>
          </div>
        )}
        {message.allSummary && (
          <div className="balance-result">
            <span>Sabka outstanding</span>
            <strong>{formatRupees(message.allSummary.outstanding)}</strong>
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

function Composer({
  draft,
  setDraft,
  onSend,
  onVoice,
  listening,
  voiceAvailable,
  disabled = false,
  offline = false,
}) {
  function submitMessage(event) {
    event.preventDefault()
    if (disabled || !draft.trim()) return
    onSend(draft)
  }

  return (
    <form className="composer" onSubmit={submitMessage}>
      <UnavailableButton label="Attach a file" className="icon-button attach-button">
        <Icon name="paperclip" size={21} />
      </UnavailableButton>
      <input
        aria-label="Message"
        disabled={disabled}
        title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder={offline
          ? OFFLINE_WRITE_TOOLTIP
          : disabled
            ? 'Add a customer to get started'
            : 'Message BolKhata...'}
      />
      {draft.trim() && (
        <button
          className="send-button"
          type="submit"
          aria-label="Send message"
          disabled={disabled}
          title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
        >
          <Icon name="send" size={19} />
        </button>
      )}
      {voiceAvailable && (
        <button
          className={`mic-button ${listening ? 'mic-listening' : ''}`}
          type="button"
          disabled={disabled}
          aria-label={listening ? 'Stop voice input' : 'Start voice input'}
          title={offline ? OFFLINE_WRITE_TOOLTIP : 'Speak your message'}
          onClick={onVoice}
        >
          <Icon name="mic" size={20} />
        </button>
      )}
    </form>
  )
}

function CustomerDialog({
  dialog,
  onClose,
  onSave,
  onArchive,
  ledgerSyncing,
  offline,
  existingCustomers = [],
}) {
  const { mode, customer } = dialog
  const [name, setName] = useState(customer?.name ?? '')
  const [phone, setPhone] = useState(customer?.phone ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const isArchive = mode === 'archive'
  const duplicateName = !isArchive &&
    hasDuplicateCustomerName(name, existingCustomers, customer?.id)

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (offline) {
      setError(OFFLINE_WRITE_TOOLTIP)
      return
    }
    if (!isArchive && !name.trim()) {
      setError('Please enter a customer name.')
      return
    }
    if (!isArchive && duplicateName) {
      setError(DUPLICATE_CUSTOMER_NAME_MESSAGE)
      return
    }
    if (!isArchive && phone.trim() && !isValidIndianMobile(phone)) {
      setError(INVALID_INDIAN_MOBILE_MESSAGE)
      return
    }
    setSaving(true)
    try {
      if (isArchive) {
        await onArchive(customer)
      } else {
        await onSave({
          id: customer?.id,
          name: name.trim(),
          phone: phone.trim() ? normalizeIndianMobile(phone) : null,
        })
      }
      onClose()
    } catch (saveError) {
      setError(saveError.message || 'Could not save this customer. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const title = isArchive ? 'Archive customer' : mode === 'edit' ? 'Edit customer' : 'Add customer'

  return (
    <div
      className="customer-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose()
      }}
    >
      <section
        className="customer-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-dialog-title"
      >
        <div className="customer-dialog-heading">
          <h2 id="customer-dialog-title">{title}</h2>
          <button
            type="button"
            className="customer-dialog-close"
            aria-label="Close"
            onClick={onClose}
            disabled={saving}
          >
            ×
          </button>
        </div>
        {isArchive ? (
          <form onSubmit={submit}>
            <p className="customer-dialog-copy">
              Archive {customer.name}? They will be removed from your active chats, but their transactions and outstanding balance will remain saved.
            </p>
            {offline && <p className="customer-dialog-copy" role="status">{OFFLINE_WRITE_TOOLTIP}</p>}
            {offline ? (
              <p className="customer-dialog-copy" role="status">
                Cached balance: {formatRupees(dialog.balance ?? 0)}. Reconnect to verify before archiving.
              </p>
            ) : ledgerSyncing ? (
              <p className="customer-dialog-copy" role="status">Updating the latest balance…</p>
            ) : (dialog.balance ?? 0) > 0 && (
              <p className="customer-dialog-warning">
                This customer still owes {formatRupees(dialog.balance)}.
              </p>
            )}
            {error && <p className="customer-dialog-error" role="alert">{error}</p>}
            <div className="customer-dialog-actions">
              <button type="button" className="customer-secondary" onClick={onClose} disabled={saving}>
                Cancel
              </button>
              <button
                type="submit"
                className="customer-danger"
                disabled={saving || ledgerSyncing || offline}
                title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
              >
                {saving ? 'Archiving…' : 'Archive customer'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={submit}>
            {offline && <p className="customer-dialog-copy" role="status">{OFFLINE_WRITE_TOOLTIP}</p>}
            <label className="customer-field">
              <span>Name <span aria-hidden="true">*</span></span>
              <input
                autoFocus
                aria-required="true"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Customer name"
                maxLength={100}
              />
            </label>
            <label className="customer-field">
              <span>Phone <span className="customer-optional">(optional)</span></span>
              <input
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="Phone number"
                maxLength={32}
              />
            </label>
            {duplicateName && (
              <p className="customer-dialog-warning" role="alert">
                {DUPLICATE_CUSTOMER_NAME_MESSAGE}
              </p>
            )}
            {error && <p className="customer-dialog-error" role="alert">{error}</p>}
            <div className="customer-dialog-actions">
              <button type="button" className="customer-secondary" onClick={onClose} disabled={saving}>
                Cancel
              </button>
              <button
                type="submit"
                className="customer-primary"
                disabled={saving || duplicateName || ledgerSyncing || offline}
                title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
              >
                {saving ? 'Saving…' : mode === 'edit' ? 'Save changes' : 'Add customer'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}

function TransactionActionConfirmDialog({
  customer,
  transaction,
  action,
  ledgerBalance,
  onCancel,
  onConfirm,
  saving,
  offline,
  stale,
}) {
  const resultingBalance = transaction.transactionType === 'loan'
    ? ledgerBalance - transaction.amount
    : ledgerBalance + transaction.amount
  const resultingPresentation = getBalancePresentation(resultingBalance)
  const actionLabel = action === 'reverse' ? 'Reverse' : 'Delete'

  return (
    <div className="customer-dialog-backdrop transaction-confirm-backdrop">
      <section className="customer-dialog transaction-action-confirm" role="alertdialog" aria-modal="true">
        <div className="customer-dialog-heading">
          <h2>{actionLabel} transaction?</h2>
        </div>
        <div className="transaction-confirm-details">
          <div><span>Customer</span><strong>{customer.name}</strong></div>
          <div><span>Amount</span><strong>{formatRupees(transaction.amount)}</strong></div>
          <div><span>Type</span><strong>{transaction.transactionType === 'loan' ? 'Udhaar' : 'Jama'}</strong></div>
          <div>
            <span>Resulting balance</span>
            <strong className={`balance-badge balance-${resultingPresentation.tone}`}>
              {stale ? 'Cached · ' : ''}{resultingPresentation.label}
            </strong>
          </div>
        </div>
        <div className="customer-dialog-actions">
          <button type="button" className="customer-secondary" onClick={onCancel}>Cancel</button>
          <button
            type="button"
            className="customer-primary"
            disabled={saving || offline}
            title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
            onClick={onConfirm}
          >
            {saving ? 'Saving…' : actionLabel}
          </button>
        </div>
      </section>
    </div>
  )
}

function TransactionHistoryDialog({
  customer,
  transactions,
  ledgerBalance,
  onClose,
  onAction,
  offline,
  stale,
}) {
  const [editingId, setEditingId] = useState(null)
  const [amount, setAmount] = useState('')
  const [transactionType, setTransactionType] = useState('loan')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [pendingAction, setPendingAction] = useState(null)
  const actionInProgressRef = useRef(false)

  function beginEdit(transaction) {
    setEditingId(transaction.id)
    setAmount(String(transaction.amount))
    setTransactionType(transaction.transactionType)
    setError('')
  }

  async function saveEdit(transaction) {
    const parsedAmount = Number(amount)
    if (!isPositiveAmount(parsedAmount)) {
      setError('Enter an amount greater than zero.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await onAction('edit', transaction, {
        customerId: transaction.customerId,
        amount: parsedAmount,
        transactionType,
      })
      setEditingId(null)
    } catch (actionError) {
      setError(actionError.message || 'Could not edit this transaction.')
    } finally {
      setSaving(false)
    }
  }

  async function performAction(action, transaction) {
    setPendingAction({ action, transaction })
  }

  async function confirmPendingAction() {
    if (!pendingAction || actionInProgressRef.current) return
    actionInProgressRef.current = true
    const { action, transaction } = pendingAction
    setSaving(true)
    setError('')
    try {
      await onAction(action, transaction)
      setPendingAction(null)
    } catch (actionError) {
      setError(actionError.message || 'Could not update this transaction.')
    } finally {
      actionInProgressRef.current = false
      setSaving(false)
    }
  }

  return (
    <div className="customer-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose()
    }}>
      <section className="customer-dialog transaction-history-dialog" role="dialog" aria-modal="true">
        <div className="customer-dialog-heading">
          <h2>{customer.name} transaction history</h2>
          <button type="button" className="customer-dialog-close" onClick={onClose} disabled={saving}>×</button>
        </div>
        {stale && (
          <p className="customer-dialog-copy" role="status">
            Cached history and balances; reconnect to sync before making changes.
          </p>
        )}
        <div className="transaction-history-list">
          {transactions.length === 0 ? (
            <p className="customer-dialog-copy">No transactions yet.</p>
          ) : transactions.map((transaction) => {
            const active = isTransactionActive(transaction)
            return (
              <div className="transaction-history-row" key={transaction.id}>
                <div>
                  <strong>{formatRupees(transaction.amount)}</strong>
                  <span>{transaction.transactionType === 'loan' ? 'Udhaar' : 'Jama'}</span>
                  <small>{new Date(transaction.createdAt).toLocaleString('en-IN')}</small>
                  {!active && <small>{transaction.deletedAt ? 'Deleted' : 'Reversed'}</small>}
                </div>
                {editingId === transaction.id ? (
                  <div className="transaction-edit-fields">
                    <select
                      disabled={offline || saving}
                      title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
                      value={transactionType}
                      onChange={(event) => setTransactionType(event.target.value)}
                    >
                      <option value="loan">Udhaar</option>
                      <option value="repayment">Jama</option>
                    </select>
                    <input
                      type="number"
                      disabled={offline || saving}
                      title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
                      min="0.01"
                      step="0.01"
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                    />
                    <button
                      type="button"
                      disabled={offline || saving}
                      title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
                      onClick={() => void saveEdit(transaction)}
                    >
                      Save
                    </button>
                    <button type="button" disabled={saving} onClick={() => setEditingId(null)}>Cancel</button>
                  </div>
                ) : (
                  <div className="transaction-history-actions">
                    <button
                      type="button"
                      disabled={!active || offline || saving}
                      title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
                      onClick={() => beginEdit(transaction)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={!active || offline || saving}
                      title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
                      onClick={() => void performAction('reverse', transaction)}
                    >
                      Reverse
                    </button>
                    <button
                      type="button"
                      disabled={!active || offline || saving}
                      title={offline ? OFFLINE_WRITE_TOOLTIP : undefined}
                      onClick={() => void performAction('delete', transaction)}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {error && <p className="customer-dialog-error" role="alert">{error}</p>}
      </section>
      {pendingAction && (
        <TransactionActionConfirmDialog
          customer={customer}
          transaction={pendingAction.transaction}
          action={pendingAction.action}
          ledgerBalance={ledgerBalance}
          saving={saving}
          onCancel={() => setPendingAction(null)}
          onConfirm={() => void confirmPendingAction()}
          offline={offline}
          stale={stale}
        />
      )}
    </div>
  )
}

function App() {
  const [bootInbox] = useState(() => readBootInboxCache())
  const [authUser, setAuthUser] = useState(null)
  const authenticatedUserId = authUser?.id
  const [authLoading, setAuthLoading] = useState(true)
  const [authLoadError, setAuthLoadError] = useState('')
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false)
  const [shopProfile, setShopProfile] = useState(null)
  const [shopProfileUserId, setShopProfileUserId] = useState(null)
  const [shopProfileError, setShopProfileError] = useState('')
  const [shopProfileReload, setShopProfileReload] = useState(0)
  const [dataOwnerUserId, setDataOwnerUserId] = useState(bootInbox?.userId ?? null)
  const [dataLoadError, setDataLoadError] = useState('')
  const [dataReload, setDataReload] = useState(0)
  const [ledgerSyncing, setLedgerSyncing] = useState(false)
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' || navigator.onLine,
  )
  const [hasCachedInbox, setHasCachedInbox] = useState(Boolean(bootInbox))
  const [ledgerDataStale, setLedgerDataStale] = useState(true)
  const [activityDataStale, setActivityDataStale] = useState(true)
  const [inboxUpdatedAt, setInboxUpdatedAt] = useState(bootInbox?.updatedAt ?? null)
  const [cachedActivity, setCachedActivity] = useState(bootInbox?.activity ?? {})
  const [cachedTodayCollection, setCachedTodayCollection] = useState(
    bootInbox?.summary?.todayCollection ?? 0,
  )
  const [ledger, setLedger] = useState(bootInbox?.balances ?? {})
  const [transactions, setTransactions] = useState([])
  const [customers, setCustomers] = useState(() =>
    bootInbox?.customers.filter((customer) => !customer.archived) ?? [],
  )
  const [allCustomers, setAllCustomers] = useState(bootInbox?.customers ?? [])
  const allCustomersRef = useRef(allCustomers)
  const [customerDrafts, setCustomerDrafts] = useState(readCustomerDrafts)
  const [activeCustomerId, setActiveCustomerId] = useState(() =>
    isMobileViewport()
      ? null
      : bootInbox?.customers.find((customer) => !customer.archived)?.id ?? null,
  )
  const [mobileInboxOpen, setMobileInboxOpen] = useState(true)
  const [inboxFilter, setInboxFilter] = useState('All')
  const [listening, setListening] = useState(false)
  const [notice, setNotice] = useState(null)
  const [customerDialog, setCustomerDialog] = useState(null)
  const [transactionHistoryCustomerId, setTransactionHistoryCustomerId] = useState(null)
  const mobileDialogSnapshotsRef = useRef(new Map())
  const [customerMenuId, setCustomerMenuId] = useState(null)
  const [customerSearch, setCustomerSearch] = useState('')
  const [debouncedCustomerSearch, setDebouncedCustomerSearch] = useState('')
  const [messageSearchState, setMessageSearchState] = useState({
    query: '',
    messages: [],
    nextOffset: 0,
    hasMore: false,
    loading: false,
    error: '',
  })
  const [searchHighlight, setSearchHighlight] = useState(null)
  const [mobileCustomerMenuOpen, setMobileCustomerMenuOpen] = useState(false)
  const [mobileActionMenuOpen, setMobileActionMenuOpen] = useState(false)
  const [messages, setMessages] = useState(initialMessages)
  const [messagesLoading, setMessagesLoading] = useState(true)
  const [pdfExporter, setPdfExporter] = useState(null)
  const [pdfExporting, setPdfExporting] = useState(false)
  const [undoNow, setUndoNow] = useState(() => Date.now())
  const messagesContainerRef = useRef(null)
  const mobileSearchInputRef = useRef(null)
  const sidebarSearchInputRef = useRef(null)
  const messageSearchRequestIdRef = useRef(0)
  const searchHighlightRequestRef = useRef(0)
  const customerScrollPositionsRef = useRef(new Map())
  const scrollCustomerIdRef = useRef(activeCustomerId)
  const previousConversationRef = useRef({
    customerId: activeCustomerId,
    lastMessageId: null,
  })
  const conversationScrollPinnedRef = useRef(true)
  const scrollIntentRef = useRef(null)
  const preservedScrollRef = useRef(null)
  const conversationInitializedRef = useRef(false)
  const resolvedTransactions = useRef(new Set())
  const accountSyncChannel = useRef(null)
  const recognitionRef = useRef(null)
  const parserContactsRef = useRef([])
  const noticeTimeoutRef = useRef(null)
  const messageWrites = useRef(Promise.resolve())
  const messagesRef = useRef(initialMessages)
  const authUserIdRef = useRef(null)
  useLayoutEffect(() => {
    allCustomersRef.current = allCustomers
  }, [allCustomers])

  useEffect(() => {
    if (!mobileCustomerMenuOpen) return undefined

    function closeDrawerOnEscape(event) {
      if (event.key === 'Escape') setMobileCustomerMenuOpen(false)
    }

    window.addEventListener('keydown', closeDrawerOnEscape)
    return () => window.removeEventListener('keydown', closeDrawerOnEscape)
  }, [mobileCustomerMenuOpen])

  const requestAccountRefresh = useCallback(() => {
    setLedgerSyncing(true)
    setDataReload((current) => current + 1)
  }, [])
  const announceAccountDataChange = useCallback(() => {
    requestAccountRefresh()
    accountSyncChannel.current?.announceUpdate()
  }, [requestAccountRefresh])

  function clearNotice() {
    window.clearTimeout(noticeTimeoutRef.current)
    noticeTimeoutRef.current = null
    setNotice(null)
  }

  function showNotice(message, type = 'error') {
    window.clearTimeout(noticeTimeoutRef.current)
    setNotice({ message, type })
    noticeTimeoutRef.current = window.setTimeout(() => {
      noticeTimeoutRef.current = null
      setNotice(null)
    }, 4000)
  }

  function requireOnlineForWrite() {
    if (
      isOnline &&
      navigator.onLine &&
      authenticatedUserId &&
      !authLoading &&
      !authLoadError
    ) return true
    showNotice(OFFLINE_WRITE_TOOLTIP, 'warning')
    return false
  }

  function openCustomerDialog(dialog) {
    if (!requireOnlineForWrite()) return
    setCustomerDialog(dialog)
  }

  useEffect(() => {
    const updateOnlineStatus = () => {
      const online = navigator.onLine
      setIsOnline(online)
      if (!online) {
        setCustomerDialog(null)
        setMobileCustomerMenuOpen(false)
      }
    }
    window.addEventListener('online', updateOnlineStatus)
    window.addEventListener('offline', updateOnlineStatus)
    return () => {
      window.removeEventListener('online', updateOnlineStatus)
      window.removeEventListener('offline', updateOnlineStatus)
    }
  }, [])

  useEffect(() => () => {
    window.clearTimeout(noticeTimeoutRef.current)
  }, [])

  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  useEffect(() => {
    writeCustomerDrafts(customerDrafts)
  }, [customerDrafts])

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedCustomerSearch(customerSearch.trim()),
      250,
    )
    return () => window.clearTimeout(timer)
  }, [customerSearch])

  useEffect(() => {
    const query = debouncedCustomerSearch.trim()
    const requestId = ++messageSearchRequestIdRef.current
    if (!authenticatedUserId || !isOnline || query.length < 2) {
      setMessageSearchState({
        query,
        messages: [],
        nextOffset: 0,
        hasMore: false,
        loading: false,
        error: '',
      })
      return undefined
    }

    let active = true
    setMessageSearchState({
      query,
      messages: [],
      nextOffset: 0,
      hasMore: false,
      loading: true,
      error: '',
    })
    searchMessages(query, { customerIds: customers.map(({ id }) => id) })
      .then((page) => {
        if (!active || requestId !== messageSearchRequestIdRef.current) return
        setMessageSearchState({
          query,
          messages: page.messages,
          nextOffset: page.nextOffset,
          hasMore: page.hasMore && page.nextOffset < MAX_MESSAGE_SEARCH_RESULTS,
          loading: false,
          error: '',
        })
      })
      .catch((error) => {
        if (!active || requestId !== messageSearchRequestIdRef.current) return
        console.error('Failed to search conversation messages:', error)
        setMessageSearchState({
          query,
          messages: [],
          nextOffset: 0,
          hasMore: false,
          loading: false,
          error: 'Could not search messages. Please retry.',
        })
      })

    return () => {
      active = false
    }
  }, [authenticatedUserId, debouncedCustomerSearch, customers, isOnline])

  useEffect(() => {
    if (ledgerDataStale) return
    setLedger(buildLedger(allCustomers, transactions))
  }, [allCustomers, transactions, ledgerDataStale])

  useEffect(() => {
    const now = Date.now()
    const nextExpiration = messages
      .filter((message) => message.status === 'confirmed')
      .map((message) => message.undoExpiresAt)
      .filter((deadline) => Number.isFinite(deadline) && deadline > now)
      .sort((first, second) => first - second)[0]

    if (nextExpiration === undefined) return undefined

    const timer = window.setTimeout(
      () => setUndoNow(Date.now()),
      Math.max(0, nextExpiration - now),
    )
    return () => window.clearTimeout(timer)
  }, [messages, undoNow])

  useEffect(() => {
    let active = true
    const applyAuthUser = (user) => {
      const userId = user?.id ?? null
      if (authUserIdRef.current !== userId) {
        authUserIdRef.current = userId
        replaceMobileInbox(window.history, userId)
        mobileDialogSnapshotsRef.current.clear()
        setShopProfile(null)
        setShopProfileUserId(null)
        setShopProfileError('')
        setTransactions([])
        setCustomers([])
        setAllCustomers([])
        setCustomerSearch('')
        setDebouncedCustomerSearch('')
        setMessageSearchState({
          query: '',
          messages: [],
          nextOffset: 0,
          hasMore: false,
          loading: false,
          error: '',
        })
        setSearchHighlight(null)
        setTransactionHistoryCustomerId(null)
        setCustomerDialog(null)
        setLedger({})
        setMessages(initialMessages)
        setMessagesLoading(true)
        setDataOwnerUserId(null)
        setDataLoadError('')
        setHasCachedInbox(false)
        setLedgerDataStale(true)
        setActivityDataStale(true)
        setInboxUpdatedAt(null)
        setCachedActivity({})
        setCachedTodayCollection(0)
        setActiveCustomerId(null)
        setMobileInboxOpen(true)
        if (userId) {
          const cachedInbox = readInboxCache(userId)
          if (cachedInbox) {
            const activeCustomers = cachedInbox.customers.filter((customer) => !customer.archived)
            setTransactions([])
            setAllCustomers(cachedInbox.customers)
            setCustomers(activeCustomers)
            setLedger(cachedInbox.balances)
            setCachedActivity(cachedInbox.activity)
            setCachedTodayCollection(cachedInbox.summary.todayCollection ?? 0)
            setInboxUpdatedAt(cachedInbox.updatedAt)
            setHasCachedInbox(true)
            setLedgerDataStale(true)
            setActivityDataStale(true)
            setDataOwnerUserId(userId)
            setMessagesLoading(navigator.onLine)
            setActiveCustomerId(
              isMobileViewport() ? null : activeCustomers[0]?.id ?? null,
            )
          }
        }
      }
      setAuthUser(user)
    }

    const subscription = subscribeToAuthChanges((event, session) => {
      if (event === 'INITIAL_SESSION') return
      applyAuthUser(session?.user ?? null)
      setAuthLoading(false)
      setAuthLoadError('')
      if (event === 'PASSWORD_RECOVERY') setIsPasswordRecovery(true)
      if (event === 'SIGNED_OUT') setIsPasswordRecovery(false)
    })

    getAuthSession()
      .then(async ({ data, error }) => {
        if (error) throw error
        if (!active) return
        const user = await restoreVerifiedAuthUser(data.session, {
          online: navigator.onLine,
          getVerifiedUser: getVerifiedAuthUser,
        })
        if (!active) return
        applyAuthUser(user)
        setAuthLoading(false)
      })
      .catch((error) => {
        if (!active) return
        console.error('Failed to restore authentication session:', error)
        setAuthLoadError('Could not check your sign-in status. Please retry.')
        setMessagesLoading(false)
        setAuthLoading(false)
      })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!authenticatedUserId) return undefined

    const handlePopState = (event) => {
      const availableCustomerIds = new Set(
        allCustomersRef.current
          .filter((customer) => !customer.archived)
          .map((customer) => customer.id),
      )
      const dialogId = readMobileDialogId(event.state, authenticatedUserId)
      const dialogSnapshot = dialogId
        ? mobileDialogSnapshotsRef.current.get(dialogId)
        : null
      if (dialogId && !dialogSnapshot) {
        setCustomerDialog(null)
        setTransactionHistoryCustomerId(null)
      }

      const navigation = readMobileNavigationState(
        event.state,
        authenticatedUserId,
        availableCustomerIds,
      )
      if (!navigation) {
        setCustomerDialog(null)
        setTransactionHistoryCustomerId(null)
        setActiveCustomerId(null)
        setMobileInboxOpen(true)
        return
      }

      if (dialogSnapshot?.type === 'customer') {
        setCustomerDialog(dialogSnapshot.dialog)
        setTransactionHistoryCustomerId(null)
      } else if (
        dialogSnapshot?.type === 'history' &&
        availableCustomerIds.has(dialogSnapshot.customerId)
      ) {
        setCustomerDialog(null)
        setTransactionHistoryCustomerId(dialogSnapshot.customerId)
      } else {
        setCustomerDialog(null)
        setTransactionHistoryCustomerId(null)
      }

      if (navigation.view === 'inbox') {
        setMobileInboxOpen(true)
        return
      }

      setActiveCustomerId(navigation.customerId)
      setMobileInboxOpen(false)
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [authenticatedUserId])

  useEffect(() => {
    if (!authenticatedUserId || !isMobileViewport()) return

    const snapshot = customerDialog
      ? { type: 'customer', dialog: customerDialog }
      : transactionHistoryCustomerId
        ? { type: 'history', customerId: transactionHistoryCustomerId }
        : null
    const currentDialogId = readMobileDialogId(
      window.history.state,
      authenticatedUserId,
    )

    if (!snapshot) {
      if (currentDialogId) window.history.back()
      return
    }

    if (currentDialogId) {
      mobileDialogSnapshotsRef.current.set(currentDialogId, snapshot)
      return
    }

    const dialogId = window.crypto.randomUUID()
    mobileDialogSnapshotsRef.current.set(dialogId, snapshot)
    pushMobileDialog(window.history, authenticatedUserId, dialogId)
  }, [authenticatedUserId, customerDialog, transactionHistoryCustomerId])

  const SpeechRecognition =
    typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
  const parserContacts = useMemo(
    () => customers.map((customer) => ({
      ...customer,
      aliases: customer.aliases ?? customer.customer_aliases ?? [],
    })),
    [customers],
  )

  useLayoutEffect(() => {
    parserContactsRef.current = parserContacts
  }, [parserContacts])

  const activeCustomer = customers.find((customer) => customer.id === activeCustomerId) ??
    null
  const currentDraftKey = getCustomerDraftKey(authenticatedUserId, activeCustomer?.id)
  const draft = getCustomerDraft(customerDrafts, currentDraftKey)
  function updateCurrentDraft(value) {
    if (!currentDraftKey) return
    setCustomerDrafts((current) =>
      saveCustomerDraft(current, currentDraftKey, value),
    )
  }
  function clearDraft(key) {
    if (!key) return
    setCustomerDrafts((current) => clearCustomerDraft(current, key))
  }
  function clearCurrentDraft() {
    clearDraft(currentDraftKey)
  }
  const archivedCustomers = allCustomers.filter((customer) => customer.archived)
  const collectionBreakdown = getCollectionBreakdown(customers, archivedCustomers, ledger)
  const todaySummary = buildTodaySummary(transactions)
  const inboxActivity = useMemo(
    () => getInboxActivity(allCustomers, messages),
    [allCustomers, messages],
  )
  const inboxDataStale = !isOnline || ledgerSyncing || messagesLoading ||
    ledgerDataStale || activityDataStale
  const offlineReadOnly = !isOnline || !authenticatedUserId || authLoading ||
    Boolean(authLoadError)
  const hasCachedCustomerData = hasCachedInbox && allCustomers.length > 0
  const notConnected = Boolean(authLoadError) || (authLoading && hasCachedInbox)
  const inboxTodayCollection = inboxDataStale && hasCachedInbox
    ? cachedTodayCollection
    : todaySummary.repaymentTotal
  const searchCustomerResults = searchCustomersByPriority(customers, customerSearch)
  const messageSearchQuery = messageSearchState.query
  const isMessageSearchFresh = messageSearchQuery === customerSearch.trim() &&
    debouncedCustomerSearch === customerSearch.trim()
  const visibleMessageSearchResults = isMessageSearchFresh
    ? messageSearchState.messages
    : []
  const visibleMessageSearchError = isMessageSearchFresh ? messageSearchState.error : ''
  const visibleMessageSearchHasMore = isMessageSearchFresh &&
    messageSearchState.hasMore &&
    messageSearchState.nextOffset < MAX_MESSAGE_SEARCH_RESULTS
  const messageSearchDebouncing = customerSearch.trim().length >= 2 &&
    debouncedCustomerSearch !== customerSearch.trim()
  const searchedCustomers = filterCustomers(customers, customerSearch)
  const visibleCustomers = sortInboxCustomers(
    filterInboxCustomers(searchedCustomers, ledger, inboxFilter),
    ledger,
  )
  const visibleArchivedCustomers = filterCustomers(archivedCustomers, customerSearch)
  const mobileVisibleCustomers = visibleCustomers
  const transactionHistoryCustomer = allCustomers.find(
    (customer) => customer.id === transactionHistoryCustomerId,
  )
  const displayedCustomerDialog = customerDialog?.mode === 'archive'
    ? {
      ...customerDialog,
      balance: ledger[customerDialog.customer.id] ?? 0,
    }
    : customerDialog
  const visibleMessages = getCustomerConversationMessages(
    messages,
    activeCustomerId,
  )
  const unifiedSearchResultsProps = {
    query: customerSearch,
    customerResults: searchCustomerResults,
    messageResults: visibleMessageSearchResults,
    customers,
    balances: ledger,
    cachedActivity,
    stale: inboxDataStale,
    messages,
    messagesLoading,
    messageSearchQuery,
    messageSearchLoading: isMessageSearchFresh && messageSearchState.loading,
    messageSearchDebouncing,
    messageSearchError: visibleMessageSearchError,
    messageSearchHasMore: visibleMessageSearchHasMore,
    onLoadMore: loadMoreUnifiedSearchMessages,
    onSelectCustomer: openCustomerSearchResult,
    onSelectMessage: openMessageSearchResult,
  }

  useEffect(() => {
    if (!authenticatedUserId) return

    const channel = createAccountSyncChannel(authenticatedUserId, requestAccountRefresh)
    accountSyncChannel.current = channel
    const refreshWhenVisible = () => {
      if (document.visibilityState !== 'visible') return
      requestAccountRefresh()
      setUndoNow(Date.now())
    }
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)

    return () => {
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      if (accountSyncChannel.current === channel) accountSyncChannel.current = null
      channel?.close()
    }
  }, [authenticatedUserId, requestAccountRefresh])

  useEffect(() => {
    if (!authenticatedUserId) return

    let active = true
    if (!isOnline) {
      setShopProfileUserId(authenticatedUserId)
      setShopProfileError('')
      return () => {
        active = false
      }
    }

    getShopProfile(authenticatedUserId)
      .then((profile) => {
        if (!active) return
        setShopProfile(profile)
        setShopProfileUserId(authenticatedUserId)
        setShopProfileError('')
      })
      .catch((error) => {
        if (!active) return
        console.error('Failed to load shop profile:', error)
        setShopProfileUserId(authenticatedUserId)
        setShopProfileError('Could not load your shop profile. Please retry.')
      })

    return () => {
      active = false
    }
  }, [authenticatedUserId, isOnline, shopProfileReload])

  useEffect(() => {
    if (!authenticatedUserId) return

    if (!isOnline) {
      setLedgerSyncing(false)
      setDataOwnerUserId(authenticatedUserId)
      if (hasCachedInbox) {
        setDataLoadError('')
      } else {
        setDataLoadError('You are offline and no cached customer inbox is available.')
      }
      return undefined
    }

    let active = true
    setLedgerSyncing(true)
    setDataLoadError('')
    Promise.all([getTransactions(), getCustomers(authenticatedUserId)])
      .then(async ([storedTransactions, storedCustomers]) => {
        if (!active) return
        const activeCustomers = storedCustomers.filter((customer) => !customer.archived)
        const storedLedger = buildLedger(storedCustomers, storedTransactions)
        const activity = hasCachedInbox
          ? cachedActivity
          : getInboxActivity(storedCustomers, messagesRef.current)
        const snapshot = createInboxCacheSnapshot({
          userId: authenticatedUserId,
          customers: storedCustomers,
          balances: storedLedger,
          activity,
          summary: getInboxSummary(storedCustomers, storedLedger, storedTransactions),
        })
        const cacheWritten = replaceInboxCache(snapshot)
        setTransactions(storedTransactions)
        setAllCustomers(storedCustomers)
        setCustomers(activeCustomers)
        setLedger(storedLedger)
        setActiveCustomerId((current) =>
          activeCustomers.some((customer) => customer.id === current)
            ? current
            : isMobileViewport()
              ? null
              : activeCustomers[0]?.id ?? null,
        )
        setDataOwnerUserId(authenticatedUserId)
        setDataLoadError('')
        setLedgerSyncing(false)
        setCachedActivity(activity)
        setCachedTodayCollection(snapshot.summary.todayCollection)
        setInboxUpdatedAt(snapshot.updatedAt)
        setHasCachedInbox(cacheWritten)
        setLedgerDataStale(false)
        if (activeCustomers.length === 0) {
          setMessagesLoading(false)
          setActivityDataStale(false)
        }
      })
      .catch((error) => {
        if (!active) return
        console.error('Failed to load transactions:', error)
        setDataOwnerUserId(authenticatedUserId)
        if (hasCachedInbox) {
          setDataLoadError('')
          setLedgerDataStale(true)
          setMessagesLoading(false)
          showNotice('Could not verify complete server data. Keeping your cached customers and balances.', 'warning')
        } else {
          setDataLoadError('Could not load your customer ledger. Please retry.')
        }
        setLedgerSyncing(false)
      })

    return () => {
      active = false
    }
  }, [authenticatedUserId, dataReload, isOnline])

  useEffect(() => {
    if (!authenticatedUserId) return
    if (!customers.length) return
    if (!isOnline || ledgerDataStale || ledgerSyncing) {
      setMessagesLoading(false)
      return undefined
    }

    let active = true
    setMessagesLoading(true)
    Promise.all([
      Promise.all(customers.map((customer) => getMessages(customer.id))),
      getUnassignedMessages(),
    ])
      .then(([messageGroups, pendingMessages]) => {
        if (!active) return
        const storedMessages = [...messageGroups.flat(), ...pendingMessages]
          .sort((first, second) => first.sequence - second.sequence)
        const initialIds = new Set(initialMessages.map(({ id }) => id))
        const storedIds = new Set(storedMessages.map(({ id }) => id))
        setMessages((current) => [
          ...initialMessages,
          ...storedMessages,
          ...current.filter((message) =>
            !initialIds.has(message.id) && !storedIds.has(message.id),
          ),
        ])
        setMessagesLoading(false)
        const activity = getInboxActivity(allCustomers, storedMessages)
        setCachedActivity(activity)
        const updatedAt = new Date().toISOString()
        setInboxUpdatedAt(updatedAt)
        setActivityDataStale(false)
        const snapshot = createInboxCacheSnapshot({
          userId: authenticatedUserId,
          customers: allCustomers,
          balances: ledger,
          activity,
          summary: getInboxSummary(allCustomers, ledger, transactions),
          updatedAt,
        })
        writeInboxCache(snapshot)
      })
      .catch((error) => {
        if (!active) return
        console.error('Failed to load conversation history:', error)
        setActivityDataStale(true)
        if (isOnline) showNotice('Could not load conversation history from the database.', 'error')
        setMessagesLoading(false)
      })

    return () => {
      active = false
    }
  }, [authenticatedUserId, dataReload, customers, isOnline, ledgerDataStale, ledgerSyncing])

  useEffect(() => {
    let active = true
    import('./pdf/exportLedgerPdf.js')
      .then(({ exportLedgerPdf }) => {
        if (active) setPdfExporter(() => exportLedgerPdf)
      })
      .catch((error) => {
        if (!active) return
        console.error('Failed to load PDF export:', error)
        showNotice('Could not prepare the ledger PDF. Please try again later.', 'error')
      })

    return () => {
      active = false
    }
  }, [])

  function queueMessageWrite(write, failureMessage) {
    const queuedWrite = messageWrites.current
      .then(async () => {
        if (!requireOnlineForWrite()) return false
        await write()
        return true
      })
      .catch((error) => {
        console.error('Failed to persist conversation:', error)
        showNotice(failureMessage, 'error')
        return false
      })
    messageWrites.current = queuedWrite
    return queuedWrite
  }

  async function updateTransactionMessages(transactionId, action, changes, context) {
    const updatedMessages = applyConversationTransactionAction(
      messagesRef.current,
      transactionId,
      action,
      changes,
      context,
    )
    const changedMessages = updatedMessages.filter(
      (message, index) => message !== messagesRef.current[index],
    )
    if (!changedMessages.length) return true

    messagesRef.current = updatedMessages
    setMessages(updatedMessages)
    const writeResults = await Promise.all(changedMessages.map((message) =>
      queueMessageWrite(
        () => updateMessage(message, authenticatedUserId),
        'Could not update the saved conversation.',
      ),
    ))
    return writeResults.every(Boolean)
  }

  async function handleLogout() {
    const recognition = recognitionRef.current
    recognitionRef.current = null
    if (recognition) {
      recognition.onresult = null
      recognition.onerror = null
      recognition.onend = null
      recognition.abort()
    }
    setListening(false)
    window.speechSynthesis?.cancel()

    const { error } = await logout()
    if (error) {
      console.error('Failed to log out:', error)
      showNotice('Could not log out. Please try again.', 'error')
      return error
    }
    if (authenticatedUserId ?? dataOwnerUserId) {
      clearInboxCache(authenticatedUserId ?? dataOwnerUserId)
    }
    clearNotice()
    return null
  }

  async function retryAuthSession() {
    setCustomerDialog(null)
    setMobileCustomerMenuOpen(false)
    setAuthLoading(true)
    setAuthLoadError('')
    try {
      const { data, error } = await getAuthSession()
      if (error) throw error
      const user = await restoreVerifiedAuthUser(data.session, {
        online: navigator.onLine,
        getVerifiedUser: getVerifiedAuthUser,
      })
      setAuthUser(user)
    } catch (error) {
      console.error('Failed to restore authentication session:', error)
      setAuthLoadError('Could not check your sign-in status. Please retry.')
    } finally {
      setAuthLoading(false)
    }
  }

  useLayoutEffect(() => {
    const messagesContainer = messagesContainerRef.current
    if (!messagesContainer || messagesLoading) return

    const lastMessageId = visibleMessages[visibleMessages.length - 1]?.id ?? null
    const previousConversation = previousConversationRef.current
    const customerChanged = previousConversation.customerId !== activeCustomerId
    const isInitialRender = !conversationInitializedRef.current

    if (scrollIntentRef.current === 'preserve' && preservedScrollRef.current) {
      messagesContainer.scrollTop = getPreservedScrollTop(
        preservedScrollRef.current.top,
        preservedScrollRef.current.height,
        messagesContainer.scrollHeight,
      )
    } else if (
      scrollIntentRef.current === 'bottom' ||
      customerChanged ||
      isInitialRender ||
      (lastMessageId !== previousConversation.lastMessageId &&
        conversationScrollPinnedRef.current)
    ) {
      messagesContainer.scrollTop = Math.max(
        0,
        messagesContainer.scrollHeight - messagesContainer.clientHeight,
      )
      conversationScrollPinnedRef.current = true
    }

    scrollIntentRef.current = null
    preservedScrollRef.current = null
    conversationInitializedRef.current = true
    scrollCustomerIdRef.current = activeCustomerId
    saveCustomerScrollPosition(
      customerScrollPositionsRef.current,
      activeCustomerId,
      activeCustomerId,
      messagesContainer.scrollTop,
    )
    previousConversationRef.current = { customerId: activeCustomerId, lastMessageId }
  }, [activeCustomerId, messages, messagesLoading])

  useEffect(() => {
    if (!searchHighlight || messagesLoading) return
    const target = document.getElementById(`conversation-message-${searchHighlight.id}`)
    if (!target || !messagesContainerRef.current?.contains(target)) return
    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const requestId = searchHighlight.requestId
    const timer = window.setTimeout(() => {
      setSearchHighlight((current) =>
        current?.requestId === requestId ? null : current,
      )
    }, 4000)
    return () => window.clearTimeout(timer)
  }, [searchHighlight, messagesLoading])

  function rememberCustomerScrollPosition() {
    if (messagesLoading || !activeCustomerId || !messagesContainerRef.current) return
    saveCustomerScrollPosition(
      customerScrollPositionsRef.current,
      scrollCustomerIdRef.current,
      activeCustomerId,
      messagesContainerRef.current.scrollTop,
    )
  }

  function requestConversationBottomScroll() {
    scrollIntentRef.current = 'bottom'
    conversationScrollPinnedRef.current = true
  }

  function openCustomerConversation(customerId) {
    if (!customers.some((customer) => customer.id === customerId)) {
      showNotice('This customer is no longer available in the inbox.', 'error')
      return
    }

    if (customerId !== activeCustomerId) rememberCustomerScrollPosition()
    if (customerId !== activeCustomerId) requestConversationBottomScroll()
    if (isMobileViewport()) {
      navigateToMobileCustomer(window.history, authenticatedUserId, customerId)
    }
    setActiveCustomerId(customerId)
    setMobileInboxOpen(false)
  }

  function navigateBackToCustomerInbox() {
    const customerIds = new Set(
      allCustomersRef.current
        .filter((customer) => !customer.archived)
        .map((customer) => customer.id),
    )
    const navigation = readMobileNavigationState(
      window.history.state,
      authenticatedUserId,
      customerIds,
    )
    if (navigation?.view === 'chat') {
      window.history.back()
      return
    }

    if (navigation?.view !== 'inbox') {
      replaceMobileInbox(window.history, authenticatedUserId)
    }
    setMobileInboxOpen(true)
  }

  async function loadMoreUnifiedSearchMessages() {
    const query = customerSearch.trim()
    if (
      query.length < 2 ||
      query !== debouncedCustomerSearch ||
      messageSearchState.loading ||
      !messageSearchState.hasMore ||
      messageSearchState.nextOffset >= MAX_MESSAGE_SEARCH_RESULTS
    ) {
      return
    }

    const requestId = ++messageSearchRequestIdRef.current
    const offset = messageSearchState.nextOffset
    setMessageSearchState((current) => ({ ...current, loading: true, error: '' }))
    try {
      const page = await searchMessages(query, {
        offset,
        customerIds: customers.map(({ id }) => id),
      })
      if (
        requestId !== messageSearchRequestIdRef.current ||
        customerSearch.trim() !== query
      ) {
        return
      }
      setMessageSearchState((current) => {
        if (current.query !== query) return current
        const byId = new Map(current.messages.map((message) => [message.id, message]))
        for (const message of page.messages) byId.set(message.id, message)
        const nextOffset = offset + page.messages.length
        return {
          ...current,
          messages: [...byId.values()],
          nextOffset,
          hasMore: page.hasMore && nextOffset < MAX_MESSAGE_SEARCH_RESULTS,
          loading: false,
          error: '',
        }
      })
    } catch (error) {
      if (requestId !== messageSearchRequestIdRef.current) return
      console.error('Failed to load more conversation search results:', error)
      setMessageSearchState((current) => ({
        ...current,
        loading: false,
        error: 'Could not load more messages. Please retry.',
      }))
    }
  }

  function openCustomerSearchResult(customer) {
    openCustomerConversation(customer.id)
    setMobileCustomerMenuOpen(false)
    if (!isMobileViewport()) setCustomerSearch('')
  }

  async function openMessageSearchResult(message) {
    const requestId = ++searchHighlightRequestRef.current
    const customer = customers.find((entry) => entry.id === message.customerId)
    if (!customer) {
      showNotice('This customer is no longer available in the inbox.', 'error')
      return
    }

    openCustomerConversation(customer.id)
    setMobileCustomerMenuOpen(false)
    if (!isMobileViewport()) setCustomerSearch('')

    if (messagesRef.current.some((entry) => entry.id === message.id)) {
      setSearchHighlight({ id: message.id, requestId })
      return
    }

    try {
      const contextMessages = await getMessageContext(customer.id, message.sequence)
      if (requestId !== searchHighlightRequestRef.current) return
      if (!contextMessages.some((entry) => entry.id === message.id)) {
        throw new Error('The matching message was not present in the loaded context.')
      }
      const mergedMessages = mergeMessageContext(messagesRef.current, contextMessages)
      const container = messagesContainerRef.current
      if (container) {
        scrollIntentRef.current = 'preserve'
        preservedScrollRef.current = {
          top: container.scrollTop,
          height: container.scrollHeight,
        }
      }
      messagesRef.current = mergedMessages
      setMessages(mergedMessages)
      setSearchHighlight({ id: message.id, requestId })
    } catch (error) {
      if (requestId !== searchHighlightRequestRef.current) return
      console.error('Failed to open the matching conversation message:', error)
      showNotice('Could not open the matching message. Please retry.', 'error')
    }
  }

  function addAssistantMessage(message, customerId = activeCustomerId, forceBottom = false) {
    if (
      customerId === activeCustomerId &&
      (forceBottom || conversationScrollPinnedRef.current)
    ) {
      requestConversationBottomScroll()
    }
    const assistantMessage = {
      id: window.crypto.randomUUID(),
      role: 'assistant',
      time: new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }),
      customerId,
      ...message,
    }
    setMessages((current) => [...current, assistantMessage])
    queueMessageWrite(
      () => saveMessages([assistantMessage], authenticatedUserId),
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

  async function saveCustomer({ id, name, phone }) {
    if (!requireOnlineForWrite()) throw new Error('Reconnect before saving customer changes.')
    const trimmedName = name.trim()
    if (!trimmedName) throw new Error('Name is required.')

    if (hasDuplicateCustomerName(trimmedName, allCustomers, id)) {
      throw new Error(DUPLICATE_CUSTOMER_NAME_MESSAGE)
    }
    if (hasDuplicateCustomerPhone(phone ?? '', allCustomers, id)) {
      throw new Error('A customer with this phone number already exists.')
    }

    let savedCustomer
    const previousCustomer = id
      ? allCustomers.find((customer) => customer.id === id)
      : null
    try {
      savedCustomer = id
        ? await updateCustomer(id, { name: trimmedName, phone }, authenticatedUserId)
        : await createCustomer({ name: trimmedName, phone }, authenticatedUserId)
    } catch (error) {
      if (error?.code === '23505' || /duplicate key/i.test(error?.message ?? '')) {
        if (/phone/i.test(error?.message ?? '') || /customers_user_phone_key/i.test(error?.message ?? '')) {
          throw new Error('A customer with this phone number already exists.')
        }
        throw new Error(DUPLICATE_CUSTOMER_NAME_MESSAGE)
      }
      console.error('Failed to save customer:', error)
      throw new Error('Could not save this customer. Please try again.')
    }
    clearNotice()
    if (previousCustomer) {
      savedCustomer = {
        ...savedCustomer,
        aliases: previousCustomer.aliases ?? previousCustomer.customer_aliases ?? [],
      }
    }

    setAllCustomers((current) => id
      ? current.map((customer) => customer.id === id ? savedCustomer : customer)
      : [...current, savedCustomer])

    if (!id) {
      rememberCustomerScrollPosition()
      setMessagesLoading(true)
      setCustomers((current) => [...current, savedCustomer])
      setLedger((current) => ({ ...current, [savedCustomer.id]: 0 }))
      setActiveCustomerId(savedCustomer.id)
      announceAccountDataChange()
      return
    }

    if (!previousCustomer) {
      announceAccountDataChange()
      return
    }

    const previousName = previousCustomer.name
    setMessagesLoading(true)
    setCustomers((current) => current.map((customer) =>
      customer.id === id ? savedCustomer : customer,
    ))
    if (previousName !== savedCustomer.name) {
      setTransactions((current) => current.map((transaction) =>
        transaction.customerId === id
          ? { ...transaction, contact: savedCustomer.name }
          : transaction,
      ))
      if (activeCustomerId === id) setActiveCustomerId(id)
      const renamedMessages = messagesRef.current.map((message) => {
        let updatedMessage = message
        if (message.customerId === id) {
          updatedMessage = {
            ...updatedMessage,
            ...(message.contact ? { contact: savedCustomer.name } : {}),
            ...(message.balance?.customerId === id
              ? { balance: { ...message.balance, contact: savedCustomer.name } }
              : {}),
          }
        }
        if (message.todaySummary?.entries) {
          const entries = message.todaySummary.entries.map((entry) =>
            entry.customerId === id ? { ...entry, contact: savedCustomer.name } : entry,
          )
          if (entries.some((entry, index) => entry !== message.todaySummary.entries[index])) {
            updatedMessage = {
              ...updatedMessage,
              todaySummary: { ...message.todaySummary, entries },
            }
          }
        }
        return updatedMessage
      })
      const changedMessages = renamedMessages.filter(
        (message, index) => message !== messagesRef.current[index],
      )
      if (changedMessages.length) {
        messagesRef.current = renamedMessages
        setMessages(renamedMessages)
      }
      changedMessages.forEach((message) => {
        queueMessageWrite(
          () => updateMessage(message, authenticatedUserId),
          'Could not update the saved conversation.',
        )
      })
    }
    announceAccountDataChange()
  }

  async function archiveSelectedCustomer(customer) {
    if (!requireOnlineForWrite()) return
    let archivedCustomer
    try {
      archivedCustomer = await archiveCustomer(customer.id, authenticatedUserId)
    } catch (error) {
      console.error('Failed to archive customer:', error)
      throw new Error('Could not archive this customer. Please try again.')
    }

    clearNotice()
    setAllCustomers((current) => current.map((entry) =>
      entry.id === customer.id ? archivedCustomer : entry,
    ))
    const remainingCustomers = customers.filter((entry) => entry.id !== customer.id)
    if (activeCustomerId === customer.id) rememberCustomerScrollPosition()
    setMessagesLoading(true)
    setCustomers(remainingCustomers)
    setCustomerMenuId(null)
    setTransactionHistoryCustomerId(null)
    if (activeCustomerId === customer.id) {
      setActiveCustomerId(remainingCustomers[0]?.id ?? null)
    }
    announceAccountDataChange()
  }

  async function restoreSelectedCustomer(customer) {
    if (!requireOnlineForWrite()) return
    let restoredCustomer
    try {
      restoredCustomer = await restoreCustomer(customer.id, authenticatedUserId)
      if (!restoredCustomer || restoredCustomer.id !== customer.id) {
        throw new Error('The restored customer details were unavailable.')
      }
    } catch (error) {
      console.error('Failed to restore customer:', error)
      throw new Error('Could not restore this customer. Please try again.')
    }

    clearNotice()
    const customerWithAliases = {
      ...customer,
      ...restoredCustomer,
      archived: false,
      aliases: customer.aliases ?? customer.customer_aliases ?? [],
    }
    setAllCustomers((current) => upsertCustomer(current, customerWithAliases))
    setCustomers((current) => upsertCustomer(current, customerWithAliases))
    if (customerWithAliases.id !== activeCustomerId) rememberCustomerScrollPosition()
    setActiveCustomerId(customerWithAliases.id)
    announceAccountDataChange()
  }

  async function handleRestoreCustomer(customer) {
    if (!requireOnlineForWrite()) return
    try {
      await restoreSelectedCustomer(customer)
      setCustomerSearch('')
      setMobileCustomerMenuOpen(false)
    } catch (error) {
      showNotice(error.message || 'Could not restore this customer. Please try again.', 'error')
    }
  }

  function sendMessage(text) {
    const draftKeyToClear = currentDraftKey
    if (!requireOnlineForWrite()) return
    if (ledgerSyncing) {
      showNotice('Syncing your latest ledger. Please try again in a moment.', 'warning')
      return
    }
    requestConversationBottomScroll()
    clearNotice()
    const time = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
    const parsed = parseMessage(
      text,
      ledger,
      transactions,
      parserContactsRef.current,
      activeCustomer?.name ?? '',
      activeCustomerId,
    )
    const matchAudit = parsed.matchAudit
    const matchedCustomerId = getAuditCustomerId(matchAudit)
    void recordCustomerMatch({
      originalInput: matchAudit?.originalInput ?? text,
      matchedCustomerId,
      confidence: matchAudit?.confidence ??
        parsed.customerMatches?.[0]?.confidence ??
        0,
      matchMethod: matchAudit?.matchMethod ??
        parsed.customerMatches?.[0]?.matchMethod ??
        'not_found',
    }, authenticatedUserId).catch((error) => {
      console.error(
        'Customer match audit persistence failed.',
        getCustomerMatchAuditDiagnostic(error),
      )
      showNotice(
        'Customer match audit could not be saved. This did not affect your entry or cancellation.',
        'warning',
      )
    })
    const customerId = getConversationCustomerId(parsed, customers, activeCustomerId)
    const unassignedFeedback = getUnassignedMessageFeedback(parsed, customerId)
    const userMessage = buildUserMessage({
      id: window.crypto.randomUUID(),
      text,
      time,
      customerId,
    })
    const conversationMessages = [
      {
        id: window.crypto.randomUUID(),
        role: 'assistant',
        time,
        customerId,
        sourceMessageId: userMessage.id,
        ...parsed,
        kind: parsed.kind,
      },
    ]
    conversationMessages.unshift(userMessage)
    clearDraft(draftKeyToClear)
    if (customerId) {
      const selectedCustomer = customers.find((customer) => customer.id === customerId)
      if (customerId !== activeCustomerId) rememberCustomerScrollPosition()
      setActiveCustomerId(customerId)
    }
    setMessages((current) => {
      const updatedMessages = [...current, ...conversationMessages]
      messagesRef.current = updatedMessages
      return updatedMessages
    })
    queueMessageWrite(
      () => saveMessages(conversationMessages, authenticatedUserId),
      'Could not save this message to conversation history.',
    )
    if (unassignedFeedback) showNotice(unassignedFeedback, 'error')
    speakResponse(parsed)
  }

  function updateCustomersWithAlias(alias) {
    const updateCustomerAliases = (customer) =>
      customer.id === alias.customer_id
        ? {
          ...customer,
          aliases: [
            ...(customer.aliases ?? customer.customer_aliases ?? [])
              .filter((entry) => entry.normalized_alias !== alias.normalized_alias),
            alias,
          ],
        }
        : customer

    setCustomers((current) => current.map(updateCustomerAliases))
    setAllCustomers((current) => current.map(updateCustomerAliases))
  }

  async function confirmCustomerIdentity(id, selectedCustomer) {
    if (!requireOnlineForWrite()) return
    const identityMessage = messagesRef.current.find((message) => message.id === id)
    if (!identityMessage || identityMessage.status !== undefined) return

    const customer = selectedCustomer
      ? resolveCustomerSelection(identityMessage, selectedCustomer, allCustomers)
      : allCustomers.find((entry) => entry.id === identityMessage.customerId) ?? null
    const alias = identityMessage.matchedText?.trim() ||
      (selectedCustomer && typeof selectedCustomer === 'object'
        ? selectedCustomer.name?.trim()
        : '') ||
      identityMessage.contact?.trim() ||
      identityMessage.originalInput?.trim()
    if (!customer) {
      const recoverableMessage = {
        ...identityMessage,
        kind: 'customer-picker',
        customerId: null,
        customerMatches: customers.map((contact) => ({ contact, confidence: 100 })),
      }
      messagesRef.current = messagesRef.current.map((message) =>
        message.id === id ? recoverableMessage : message,
      )
      setMessages(messagesRef.current)
      queueMessageWrite(
        () => updateMessage(recoverableMessage, authenticatedUserId),
        'Could not save the customer recovery prompt.',
      )
      showNotice('Choose a customer to continue. No transaction was recorded.', 'warning')
      return
    }
    const confirmedAlias = alias || customer.name

    let identityWarning = ''
    if (selectedCustomer) {
      try {
        await recordCustomerMatch({
          originalInput: identityMessage.originalInput ?? '',
          matchedCustomerId: customer.id,
          confidence: 100,
          matchMethod: 'user_selection',
        }, authenticatedUserId)
      } catch (error) {
        console.error(
          'Selected customer match audit persistence failed.',
          getCustomerMatchAuditDiagnostic(error),
        )
        identityWarning = 'Customer selected, but match history could not be saved.'
      }
    }

    const conflictsWithCustomerName = allCustomers.some((entry) =>
      entry.id !== customer.id && normalizeName(entry.name) === normalizeName(confirmedAlias),
    )
    if (!conflictsWithCustomerName) {
      try {
        const savedAlias = await confirmCustomerAlias({
          customerId: customer.id,
          alias: confirmedAlias,
          sourceLanguage: detectSourceLanguage(identityMessage.originalInput ?? confirmedAlias),
        }, authenticatedUserId)
        updateCustomersWithAlias(savedAlias)
      } catch (error) {
        console.error('Failed to learn customer alias:', error)
        identityWarning ||= 'Customer selected, but the spelling could not be remembered.'
      }
    }

    clearNotice()
    let resolvedMessage
    if (
      isPositiveAmount(identityMessage.amount) &&
      ['loan', 'repayment'].includes(identityMessage.transactionType)
    ) {
      resolvedMessage = {
        ...identityMessage,
        kind: 'confirmation',
        text: undefined,
        customerId: customer.id,
        contact: customer.name,
        status: undefined,
      }
    } else if (identityMessage.transactionType === 'unknown') {
      const balance = ledger[customer.id] ?? 0
      resolvedMessage = {
        ...identityMessage,
        kind: 'reply',
        text: `${customer.name} ka ${formatBalance(balance)}${balance < 0 ? ' hai.' : ' baaki hai.'}`,
        customerId: customer.id,
        contact: customer.name,
        balance: { customerId: customer.id, contact: customer.name, amount: balance },
      }
    } else {
      resolvedMessage = {
        ...identityMessage,
        kind: 'reply',
        text: 'Please say the customer, amount, and whether it is udhaar or payment.',
        customerId: customer.id,
        contact: customer.name,
      }
    }

    const updatedMessages = messagesRef.current.map((message) =>
      message.id === id
        ? resolvedMessage
        : message.id === identityMessage.sourceMessageId
          ? { ...message, customerId: customer.id }
          : message,
    )
    messagesRef.current = updatedMessages
    setMessages(updatedMessages)
    const userMessage = updatedMessages.find(
      (message) => message.id === identityMessage.sourceMessageId,
    )
    queueMessageWrite(async () => {
      await updateMessage(resolvedMessage, authenticatedUserId)
      if (userMessage) await updateMessage(userMessage, authenticatedUserId)
    }, 'Could not save the customer confirmation.')
    rememberCustomerScrollPosition()
    setActiveCustomerId(customer.id)
    if (identityWarning) showNotice(identityWarning, 'warning')
  }

  function cancelCustomerIdentity(id) {
    if (!requireOnlineForWrite()) return
    const identityMessage = messages.find((message) => message.id === id)
    if (!identityMessage || identityMessage.status !== undefined) return
    const cancelledMessage = {
      ...identityMessage,
      kind: 'reply',
      text: 'Theek hai, customer change nahi kiya.',
      status: 'cancelled',
    }
    setMessages((current) => current.map((message) =>
      message.id === id ? cancelledMessage : message,
    ))
    queueMessageWrite(
      () => updateMessage(cancelledMessage, authenticatedUserId),
      'Could not save the customer cancellation.',
    )
  }

  function openCreateCustomerSuggestion(name) {
    openCustomerDialog({
      mode: 'create',
      customer: name ? { name } : null,
    })
  }

  async function confirmEntry(id) {
    if (!requireOnlineForWrite()) return
    const transaction = messages.find((message) => message.id === id)
    if (!transaction || transaction.status !== undefined || resolvedTransactions.current.has(id)) return
    resolvedTransactions.current.add(id)
    const appliedAmount = transaction.amount
    const ignoredAmount = 0
    const customer = allCustomers.find((entry) => entry.id === transaction.customerId)
    if (!customer) {
      resolvedTransactions.current.delete(id)
      const availableCandidates = customers.map((contact) => ({
        contact,
        confidence: 100,
      }))
      const recoverableMessage = {
        ...transaction,
        kind: 'customer-picker',
        customerId: null,
        customerMatches: availableCandidates,
        originalInput: transaction.originalInput ?? transaction.text ?? '',
      }
      messagesRef.current = messagesRef.current.map((message) =>
        message.id === id ? recoverableMessage : message,
      )
      setMessages(messagesRef.current)
      queueMessageWrite(
        () => updateMessage(recoverableMessage, authenticatedUserId),
        'Could not save the customer recovery prompt.',
      )
      showNotice('Customer details changed. Choose the customer again to continue.', 'warning')
      return
    }

    let savedTransaction
    try {
      savedTransaction = await createTransaction({
        customerId: customer.id,
        amount: appliedAmount,
        transactionType: transaction.transactionType,
        idempotencyKey: transaction.id,
      }, authenticatedUserId)
    } catch (error) {
      resolvedTransactions.current.delete(id)
      console.error('Failed to save transaction:', error)
      showNotice('Could not save the transaction. Please try again.', 'error')
      return
    }
    clearNotice()
    announceAccountDataChange()
    const undoExpiresAt = createUndoDeadline()
    setMessages((current) => current.map((message) =>
      message.id === id
        ? {
          ...message,
          amount: appliedAmount,
          ignoredAmount,
          status: 'confirmed',
          transactionId: savedTransaction.id,
          undoExpiresAt,
        }
        : message,
    ))
    setUndoNow(new Date().getTime())
    queueMessageWrite(
      () => updateMessage({
        ...transaction,
        amount: appliedAmount,
        ignoredAmount,
        status: 'confirmed',
        transactionId: savedTransaction.id,
        undoExpiresAt,
      }, authenticatedUserId),
      'Could not update the saved conversation.',
    )

    addAssistantMessage({
      text: 'Ho gaya! Entry save ho gayi.',
      kind: 'reply',
    }, transaction.customerId, true)
  }

  async function undoEntry(id) {
    if (!requireOnlineForWrite()) return
    const transactionMessage = messages.find((message) => message.id === id)
    if (
      !transactionMessage ||
      transactionMessage.status !== 'confirmed' ||
      !transactionMessage.transactionId ||
      !canUndoTransaction(transactionMessage.undoExpiresAt)
    ) {
      showNotice('Undo expired. Edit this entry in History.', 'warning')
      return
    }

    try {
      await undoTransaction(transactionMessage.transactionId, authenticatedUserId)
    } catch (error) {
      console.error('Failed to undo transaction:', error)
      showNotice('Could not undo this transaction. Please try again.', 'error')
      return
    }
    setTransactions((current) => applyTransactionMutation(current, {
      id: transactionMessage.transactionId,
      action: 'delete',
    }))
    setUndoNow(Date.now())
    const nextTransactions = applyTransactionMutation(transactions, {
      id: transactionMessage.transactionId,
      action: 'delete',
    })
    const nextLedger = buildLedger(allCustomers, nextTransactions)
    const conversationUpdated = await updateTransactionMessages(
      transactionMessage.transactionId,
      'undo',
      undefined,
      { ledger: nextLedger, customers: allCustomers },
    )
    announceAccountDataChange()
    if (conversationUpdated) {
      clearNotice()
    } else {
      showNotice('The ledger was updated, but its chat entry could not be saved.', 'error')
    }

    addAssistantMessage({
      text: `${transactionMessage.contact} ka entry undo kar diya.`,
      kind: 'reply',
    }, transactionMessage.customerId, true)
  }

  async function handleTransactionAction(action, transaction, changes) {
    if (!requireOnlineForWrite()) return
    try {
      if (action === 'edit') {
        await editTransaction(transaction.id, changes, authenticatedUserId)
      } else if (action === 'reverse') {
        await reverseTransaction(transaction.id, authenticatedUserId)
      } else if (action === 'delete') {
        await deleteTransaction(transaction.id, authenticatedUserId)
      } else {
        throw new Error(`Unsupported transaction action: ${action}`)
      }
    } catch (error) {
      console.error(`Failed to ${action} transaction:`, error)
      showNotice(`Could not ${action} this transaction. Please try again.`, 'error')
      throw error
    }
    setTransactions((current) => applyTransactionMutation(current, {
      id: transaction.id,
      action,
      changes,
    }))
    const nextTransactions = applyTransactionMutation(transactions, {
      id: transaction.id,
      action,
      changes,
    })
    const nextLedger = buildLedger(allCustomers, nextTransactions)
    const conversationUpdated = await updateTransactionMessages(
      transaction.id,
      action,
      changes,
      { ledger: nextLedger, customers: allCustomers },
    )
    announceAccountDataChange()
    if (conversationUpdated) {
      clearNotice()
      showNotice(
        `Transaction ${action === 'edit' ? 'edited' : action === 'reverse' ? 'reversed' : 'deleted'} successfully.`,
        'success',
      )
    } else {
      showNotice('The ledger was updated, but its chat entry could not be saved.', 'error')
    }
  }

  function cancelEntry(id) {
    if (!requireOnlineForWrite()) return
    if (resolvedTransactions.current.has(id)) return
    const transaction = messages.find((message) => message.id === id)
    if (!transaction || transaction.status !== undefined) return
    resolvedTransactions.current.add(id)
    setMessages((current) => current.map((message) =>
      message.id === id ? { ...message, status: 'cancelled' } : message,
    ))
    if (transaction) {
      queueMessageWrite(
        () => updateMessage({ ...transaction, status: 'cancelled' }, authenticatedUserId),
        'Could not update the saved conversation.',
      )
    }
    addAssistantMessage(
      { text: 'Theek hai, entry nahi ki.', kind: 'reply' },
      transaction.customerId,
      true,
    )
  }

  function clearConversationHistory() {
    if (!requireOnlineForWrite()) return
    if (!confirmConversationHistoryClear((message) => window.confirm(message))) return

    const recognition = recognitionRef.current
    recognitionRef.current = null
    if (recognition) {
      recognition.onresult = null
      recognition.onerror = null
      recognition.onend = null
      recognition.abort()
    }

    window.speechSynthesis?.cancel()
    resolvedTransactions.current.clear()
    queueMessageWrite(
      () => clearMessages(authenticatedUserId),
      'Could not clear the saved conversation.',
    )
    setMessages(initialMessages)
    messagesRef.current = initialMessages
    clearCurrentDraft()
    setListening(false)
    clearNotice()
  }

  async function downloadCurrentLedger() {
    if (!activeCustomer || !pdfExporter || pdfExporting) return

    setPdfExporting(true)
    try {
      await pdfExporter({
        customerName: activeCustomer.name,
        currentBalance: ledger[activeCustomer.id] ?? 0,
        transactions: transactions.filter(
          (transaction) => transaction.customerId === activeCustomer.id,
        ),
      })
      clearNotice()
    } catch (error) {
      console.error('Failed to export ledger PDF:', error)
      showNotice('Could not download the ledger PDF. Please try again.', 'error')
    } finally {
      setPdfExporting(false)
    }
  }

  function startVoiceInput() {
    if (listening) {
      recognitionRef.current?.stop()
      return
    }
    if (recognitionRef.current) return

    if (!SpeechRecognition) {
      showNotice('Voice input isn’t available in this browser. You can type your message instead.', 'warning')
      return
    }

    const recognition = new SpeechRecognition()
    recognitionRef.current = recognition
    recognition.lang = 'hi-IN'
    recognition.interimResults = false
    recognition.onresult = (event) => {
      clearNotice()
      const transcript = event.results[0][0].transcript
      const normalizedTranscript = normalizeName(transcript)
      const pendingConfirmation = [...visibleMessages].reverse().find(
        (message) => message.kind === 'confirmation' && message.status === undefined,
      )
      const pendingIdentity = [...visibleMessages].reverse().find(
        (message) => message.kind === 'identity-confirmation',
      )

      clearCurrentDraft()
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
      } else if (
        pendingIdentity &&
        ['haan', 'हाँ', 'हां', 'yes', 'sahi hai', 'सही है'].includes(normalizedTranscript)
      ) {
        void confirmCustomerIdentity(pendingIdentity.id)
      } else if (
        pendingIdentity &&
        ['nahi', 'नहीं', 'नही', 'no'].includes(normalizedTranscript)
      ) {
        cancelCustomerIdentity(pendingIdentity.id)
      } else {
        sendMessage(transcript)
      }
      setListening(false)
    }
    recognition.onerror = () => {
      setListening(false)
      showNotice('Could not hear that. Please try again or type your message.', 'error')
    }
    recognition.onend = () => {
      setListening(false)
      if (recognitionRef.current === recognition) recognitionRef.current = null
    }
    setListening(true)
    const startError = tryStartRecognition(recognition)
    if (startError) {
      recognitionRef.current = null
      setListening(false)
      console.error('Failed to start voice recognition:', startError)
      showNotice('Could not start voice input. Check microphone permissions or type your message.', 'error')
    }
  }

  const activePresentation = getCustomerPresentation(activeCustomer?.name ?? '')
  const activeBalancePresentation = getBalancePresentation(
    activeCustomer ? ledger[activeCustomer.id] ?? 0 : 0,
  )
  const reminderUrl = activeCustomer?.phone?.trim() && !ledgerSyncing
    ? createWhatsAppReminderUrl(
      activeCustomer.phone,
      activeCustomer.name,
      ledger[activeCustomer.id] ?? 0,
      shopProfile,
      activeCustomer.id,
    )
    : null

  if (authLoading) return <LoadingScreen message="Verifying your account…" />
  if (authLoadError) {
    return (
      <AccountErrorScreen
        title="Account check failed"
        message={authLoadError}
        onRetry={retryAuthSession}
      />
    )
  }
  if (isPasswordRecovery && authUser) {
    return (
      <AuthScreen
        key="password-recovery"
        initialMode="recovery"
        onRecoveryComplete={() => setIsPasswordRecovery(false)}
      />
    )
  }
  if (!authUser) return <AuthScreen />
  if (authUser && shopProfileUserId !== authUser.id && !hasCachedCustomerData) {
    return <LoadingScreen message="Loading your shop profile…" />
  }
  if (shopProfileError && !hasCachedCustomerData) {
    return (
      <AccountErrorScreen
        title="Shop profile unavailable"
        message={shopProfileError}
        onRetry={() => {
          setShopProfileUserId(null)
          setShopProfileError('')
          setShopProfileReload((current) => current + 1)
        }}
        onLogout={handleLogout}
      />
    )
  }
  if (!shopProfile && !hasCachedCustomerData) {
    return (
      <ShopProfileScreen
        user={authUser}
        onSaved={(profile) => {
          setShopProfile(profile)
          setShopProfileUserId(authUser.id)
          setShopProfileError('')
        }}
        onLogout={handleLogout}
      />
    )
  }
  if (authUser && dataOwnerUserId !== authUser.id) {
    return <LoadingScreen message="Loading your shop ledger…" />
  }
  if (dataLoadError) {
    return (
      <AccountErrorScreen
        title="Ledger unavailable"
        message={dataLoadError}
        onRetry={() => {
          setDataOwnerUserId(null)
          setDataLoadError('')
          setMessagesLoading(true)
          setDataReload((current) => current + 1)
        }}
        onLogout={handleLogout}
      />
    )
  }

  return (
    <main className={`app-shell whatsapp-v2-navigation ${mobileInboxOpen ? 'whatsapp-v2-inbox-open' : ''}`}>
      <aside className="sidebar">
        <header className="brand-header">
          <div className="brand-mark"><Icon name="book" size={21} /></div>
          <span>bol<span>khata</span></span>
        </header>

        <InboxSummary
          totalToCollect={getOutstandingTotal(allCustomers, ledger)}
          advances={collectionBreakdown.advanceTotal}
          todayCollection={inboxTodayCollection}
          syncing={ledgerSyncing || messagesLoading}
          offline={offlineReadOnly}
          notConnected={notConnected}
          lastUpdated={inboxUpdatedAt}
          stale={inboxDataStale}
        />
        <InboxFilters selectedFilter={inboxFilter} onSelect={setInboxFilter} />

        <UnifiedSearchInput
          query={customerSearch}
          onChange={setCustomerSearch}
          inputRef={sidebarSearchInputRef}
        />

        <div className="contact-heading">
          <span>CUSTOMER INBOX</span>
          <button
            type="button"
            className="add-contact"
            aria-label="Add customer"
            title={offlineReadOnly ? OFFLINE_WRITE_TOOLTIP : 'Add customer'}
            disabled={offlineReadOnly || ledgerSyncing}
            onClick={() => {
              setCustomerMenuId(null)
              setMobileCustomerMenuOpen(false)
              openCustomerDialog({ mode: 'create', customer: null })
            }}
          >
            <Icon name="plus" size={17} />
          </button>
        </div>
        <nav className="contact-list" aria-label="Chats">
          {customerSearch.trim() && (
            <UnifiedSearchResults {...unifiedSearchResultsProps} />
          )}
          {!customerSearch.trim() && visibleCustomers.map((customer) => {
            const presentation = getCustomerPresentation(customer.name)
            const balancePresentation = getInboxBalancePresentation(ledger[customer.id] ?? 0)
            const lastActivity = inboxDataStale
              ? cachedActivity[customer.id] ?? inboxActivity[customer.id]
              : inboxActivity[customer.id]
            return (
              <div className="customer-entry" key={customer.id}>
                <button
                  type="button"
                  className={`contact-item ${activeCustomerId === customer.id ? 'contact-active' : ''}`}
                  onClick={() => {
                    rememberCustomerScrollPosition()
                    openCustomerConversation(customer.id)
                    setCustomerMenuId(null)
                  }}
                >
                  <Avatar initials={presentation.initials} color={presentation.color} />
                  <span className="contact-copy">
                    <span className="contact-name">{customer.name}</span>
                    <span className="contact-activity">
                      <span>
                        {messagesLoading && !cachedActivity[customer.id]
                          ? 'Loading activity…'
                          : lastActivity.text}
                      </span>
                      <time>{lastActivity.time}</time>
                    </span>
                  </span>
                  <span
                    className={`contact-amount balance-badge balance-${balancePresentation.tone}`}
                    aria-live="polite"
                  >
                    {getDisplayedBalanceLabel(balancePresentation, inboxDataStale)}
                  </span>
                </button>
                <button
                  type="button"
                  className="customer-menu-toggle"
                  aria-label={`Manage ${customer.name}`}
                  aria-expanded={customerMenuId === customer.id}
                  onClick={() => setCustomerMenuId((current) =>
                    current === customer.id ? null : customer.id,
                  )}
                >
                  <Icon name="more" size={17} />
                </button>
                {customerMenuId === customer.id && (
                  <div className="customer-menu" role="menu">
                    <button
                      type="button"
                      role="menuitem"
                      disabled={ledgerSyncing || offlineReadOnly}
                      title={offlineReadOnly ? OFFLINE_WRITE_TOOLTIP : undefined}
                      onClick={() => {
                        setCustomerMenuId(null)
                        openCustomerDialog({ mode: 'edit', customer })
                      }}
                    >
                      Edit customer
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={ledgerSyncing || offlineReadOnly}
                      title={offlineReadOnly ? OFFLINE_WRITE_TOOLTIP : undefined}
                      onClick={() => {
                        setCustomerMenuId(null)
                        openCustomerDialog({
                          mode: 'archive',
                          customer,
                          balance: ledger[customer.id] ?? 0,
                        })
                      }}
                    >
                      Archive customer
                    </button>
                  </div>
                )}
              </div>
            )
          })}
          {!customerSearch.trim() && visibleCustomers.length === 0 && (
            <p className="customer-list-empty">
              {allCustomers.length === 0 ? 'No customers yet.' : 'No matching customers.'}
            </p>
          )}
        </nav>
        {visibleArchivedCustomers.length > 0 && (
          <section className="archived-customers">
            <strong>Archived Customers</strong>
            {visibleArchivedCustomers.map((customer) => {
              const balance = ledger[customer.id] ?? 0
              const balancePresentation = getBalancePresentation(balance)
              return (
                <div key={customer.id}>
                  <span className="archived-customer-name">{customer.name}</span>
                  {!inboxDataStale && balance !== 0 && (
                    <span className={`balance-badge balance-${balancePresentation.tone}`}>
                      {balancePresentation.label}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={offlineReadOnly}
                    title={offlineReadOnly ? OFFLINE_WRITE_TOOLTIP : undefined}
                    onClick={() => void handleRestoreCustomer(customer)}
                  >
                    Restore / Unarchive
                  </button>
                </div>
              )
            })}
          </section>
        )}

        <footer className="sidebar-footer">
          <Avatar initials={shopProfile?.owner_name?.trim()?.charAt(0).toUpperCase() || 'A'} color="brand" />
          <span className="account-footer-copy">
            <strong>{shopProfile?.shop_name ?? 'Your shop'}</strong>
            <small>{authUser?.email ?? (notConnected ? 'Not connected' : 'Offline account')}</small>
          </span>
          <button type="button" className="sidebar-logout" onClick={() => void handleLogout()}>
            Logout
          </button>
        </footer>
      </aside>

      <section
          className="mobile-inbox"
          aria-label="Customer Inbox"
          aria-hidden={!mobileInboxOpen}
        >
          <header className="mobile-inbox-header">
            <div className="brand-mark"><Icon name="book" size={19} /></div>
            <div className="mobile-inbox-heading">
              <strong>BolKhata</strong>
              <h1>Customer Inbox</h1>
            </div>
            <button
              type="button"
              className="add-contact"
              aria-label="Add customer"
              title={offlineReadOnly ? OFFLINE_WRITE_TOOLTIP : 'Add customer'}
              disabled={offlineReadOnly || ledgerSyncing}
              onClick={() => openCustomerDialog({ mode: 'create', customer: null })}
            >
              <Icon name="plus" size={18} />
            </button>
          </header>
          <InboxSummary
            totalToCollect={getOutstandingTotal(allCustomers, ledger)}
            advances={collectionBreakdown.advanceTotal}
            todayCollection={inboxTodayCollection}
            syncing={ledgerSyncing || messagesLoading}
            offline={offlineReadOnly}
            notConnected={notConnected}
            lastUpdated={inboxUpdatedAt}
            stale={inboxDataStale}
          />
          <UnifiedSearchInput
            query={customerSearch}
            onChange={setCustomerSearch}
            inputRef={mobileSearchInputRef}
            mobile
          />
          <InboxFilters selectedFilter={inboxFilter} onSelect={setInboxFilter} />
          <nav className="mobile-inbox-list" aria-label="Customers">
            {customerSearch.trim() && (
              <UnifiedSearchResults {...unifiedSearchResultsProps} />
            )}
            {!customerSearch.trim() && mobileVisibleCustomers.map((customer) => {
              const presentation = getCustomerPresentation(customer.name)
              const balancePresentation = getInboxBalancePresentation(ledger[customer.id] ?? 0)
              const lastActivity = inboxDataStale
                ? cachedActivity[customer.id] ?? inboxActivity[customer.id]
                : inboxActivity[customer.id]
              return (
                <button
                  type="button"
                  className="mobile-inbox-row"
                  key={customer.id}
                  onClick={() => openCustomerConversation(customer.id)}
                  aria-label={`${customer.name}, ${getDisplayedBalanceLabel(balancePresentation, inboxDataStale)}`}
                >
                  <Avatar initials={presentation.initials} color={presentation.color} />
                  <span className="mobile-inbox-copy">
                    <span className="mobile-inbox-name">{customer.name}</span>
                    <strong className={`balance-badge balance-${balancePresentation.tone}`}>
                      {getDisplayedBalanceLabel(balancePresentation, inboxDataStale)}
                    </strong>
                    <span className="mobile-inbox-activity">
                      {messagesLoading && !cachedActivity[customer.id]
                        ? 'Loading activity…'
                        : lastActivity.text}
                    </span>
                  </span>
                  <time className="mobile-inbox-time">{lastActivity.time}</time>
                </button>
              )
            })}
            {!customerSearch.trim() && mobileVisibleCustomers.length === 0 && (
              <div className="mobile-inbox-empty">
                <strong>
                  {customers.length
                    ? 'No matching customers'
                    : allCustomers.length
                      ? 'No active customers'
                      : 'No customers yet'}
                </strong>
                {!customers.length && (
                  <button
                    type="button"
                    className="customer-primary"
                    disabled={offlineReadOnly}
                    title={offlineReadOnly ? OFFLINE_WRITE_TOOLTIP : undefined}
                    onClick={() => openCustomerDialog({ mode: 'create', customer: null })}
                  >
                    Add your first customer
                  </button>
                )}
              </div>
            )}
          </nav>
      </section>

      <section className="chat-panel" aria-label="BolKhata conversation">
        <header className="chat-header">
          <button
            type="button"
            className="mobile-inbox-back"
            aria-label="Back to Customer Inbox"
            onClick={navigateBackToCustomerInbox}
          >
            ←
          </button>
          <Avatar initials={activePresentation.initials} color={activePresentation.color} />
          <div className="chat-contact">
            <strong>
              {activeCustomer?.name ?? (allCustomers.length ? 'No active customer' : 'No customers yet')}
            </strong>
            <span className={`chat-header-balance balance-${activeBalancePresentation.tone}`}>
              {getDisplayedBalanceLabel(activeBalancePresentation, inboxDataStale)}
            </span>
          </div>
          <button
            className="reset-button"
            type="button"
            aria-label="Clear chat history"
            disabled={offlineReadOnly || ledgerSyncing}
            title={offlineReadOnly ? OFFLINE_WRITE_TOOLTIP : undefined}
            onClick={clearConversationHistory}
          >
            <Icon name="reset" size={16} />
            <span>Clear history</span>
          </button>
          {activeCustomer && (
            <button
              className="reset-button download-pdf-button"
              type="button"
              aria-label="Download PDF"
              title="Download PDF"
              disabled={!pdfExporter || pdfExporting || ledgerSyncing}
              onClick={downloadCurrentLedger}
            >
              <Icon name="download" size={16} />
              <span>{pdfExporting ? 'Preparing PDF…' : 'Download PDF'}</span>
            </button>
          )}
          {activeCustomer && (
            <button
              className="reset-button"
              type="button"
              aria-label="Transaction history"
              disabled={ledgerSyncing}
              onClick={() => setTransactionHistoryCustomerId(activeCustomer.id)}
            >
              <Icon name="book" size={16} />
              <span>History</span>
            </button>
          )}
          {reminderUrl && (
            <a
              className="reminder-button"
              href={reminderUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Send Reminder
            </a>
          )}
          <UnavailableButton
            label="Search conversation"
            className="icon-button chat-search"
            wrapperClassName="chat-search-control"
            tooltipBelow
          >
            <Icon name="search" size={20} />
          </UnavailableButton>
          <div className="mobile-action-control">
            <button
              type="button"
              className="icon-button mobile-action-toggle"
              aria-label="Open actions"
              aria-haspopup="menu"
              aria-expanded={mobileActionMenuOpen}
              aria-controls={mobileActionMenuOpen ? 'mobile-action-menu' : undefined}
              onClick={() => setMobileActionMenuOpen((current) => !current)}
            >
              <Icon name="more" size={20} />
            </button>
            {mobileActionMenuOpen && (
              <div className="mobile-action-menu" id="mobile-action-menu" role="menu" aria-label="Customer actions">
                {activeCustomer && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={ledgerSyncing}
                    onClick={() => {
                      setMobileActionMenuOpen(false)
                      setTransactionHistoryCustomerId(activeCustomer.id)
                    }}
                  >
                    Transaction History
                  </button>
                )}
                {activeCustomer && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!pdfExporter || pdfExporting || ledgerSyncing}
                    onClick={() => {
                      setMobileActionMenuOpen(false)
                      void downloadCurrentLedger()
                    }}
                  >
                    {pdfExporting ? 'Preparing PDF…' : 'Download PDF'}
                  </button>
                )}
                {reminderUrl && (
                  <a
                    role="menuitem"
                    href={reminderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMobileActionMenuOpen(false)}
                  >
                    Send Reminder
                  </a>
                )}
                {activeCustomer && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={offlineReadOnly || ledgerSyncing}
                    title={offlineReadOnly ? OFFLINE_WRITE_TOOLTIP : undefined}
                    onClick={() => {
                      setMobileActionMenuOpen(false)
                      clearConversationHistory()
                    }}
                  >
                    Clear Chat History
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMobileActionMenuOpen(false)
                    if (window.matchMedia('(max-width: 720px)').matches) {
                      navigateBackToCustomerInbox()
                      window.requestAnimationFrame(() => mobileSearchInputRef.current?.focus())
                    } else {
                      sidebarSearchInputRef.current?.focus()
                    }
                  }}
                >
                  Customer Search
                </button>
              </div>
            )}
          </div>
          <div className="chat-date">TODAY</div>
        </header>

        <div className="chat-wallpaper">
          {mobileCustomerMenuOpen && (
            <div className="mobile-drawer-overlay">
                <button
                  type="button"
                  className="mobile-drawer-scrim"
                  aria-label="Close customer list"
                  onClick={() => setMobileCustomerMenuOpen(false)}
                />
                <section
                  className="customer-menu mobile-customer-menu"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Customer list"
                  id="mobile-customer-drawer"
                >
                  <header className="mobile-drawer-header">
                    <strong>Your chats</strong>
                    <button
                      type="button"
                      className="mobile-drawer-close"
                      aria-label="Close customer list"
                      onClick={() => setMobileCustomerMenuOpen(false)}
                    >
                      <Icon name="close" size={20} />
                    </button>
                  </header>
                  <label className="mobile-customer-search">
                    <Icon name="search" size={16} />
                    <input
                      type="search"
                      value={customerSearch}
                      onChange={(event) => setCustomerSearch(event.target.value)}
                      placeholder="Search customers"
                      aria-label="Search customers"
                      autoFocus
                    />
                  </label>
                  {getCustomerSwitchOptions(mobileVisibleCustomers, activeCustomerId).map((customer) => (
                    <button
                      key={customer.id}
                      type="button"
                      className="mobile-customer-option"
                      aria-current={customer.isActive ? 'page' : undefined}
                      onClick={() => {
                        openCustomerConversation(customer.id)
                        setMobileCustomerMenuOpen(false)
                      }}
                    >
                      <span>{customer.name}</span>
                      {customer.isActive && <span className="mobile-current-label">Current</span>}
                    </button>
                  ))}
                  {mobileVisibleCustomers.length === 0 && (
                    <p className="mobile-customer-empty">No matching customers.</p>
                  )}
                  {visibleArchivedCustomers.length > 0 && (
                    <>
                      <div className="customer-menu-divider" />
                      <strong className="mobile-archived-heading">Archived customers</strong>
                      {visibleArchivedCustomers.map((customer) => (
                        <div className="mobile-archived-customer" key={customer.id}>
                          <span>{customer.name}</span>
                          <button
                            type="button"
                            disabled={ledgerSyncing || offlineReadOnly}
                            title={offlineReadOnly ? OFFLINE_WRITE_TOOLTIP : undefined}
                            onClick={() => {
                              void handleRestoreCustomer(customer)
                            }}
                          >
                            Restore
                          </button>
                        </div>
                      ))}
                    </>
                  )}
                  <div className="customer-menu-divider" />
                  {reminderUrl && (
                    <a
                      className="mobile-menu-link"
                      href={reminderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Send Reminder
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={offlineReadOnly || ledgerSyncing}
                    title={offlineReadOnly ? OFFLINE_WRITE_TOOLTIP : undefined}
                    onClick={() => {
                      setMobileCustomerMenuOpen(false)
                      openCustomerDialog({ mode: 'create', customer: null })
                    }}
                  >
                    Add customer
                  </button>
                  <button
                    type="button"
                    disabled={!activeCustomer || ledgerSyncing || offlineReadOnly}
                    title={offlineReadOnly ? OFFLINE_WRITE_TOOLTIP : undefined}
                    onClick={() => {
                      setMobileCustomerMenuOpen(false)
                      openCustomerDialog({ mode: 'edit', customer: activeCustomer })
                    }}
                  >
                    Edit customer
                  </button>
                  <button
                    type="button"
                    disabled={!activeCustomer || ledgerSyncing || offlineReadOnly}
                    title={offlineReadOnly ? OFFLINE_WRITE_TOOLTIP : undefined}
                    onClick={() => {
                      setMobileCustomerMenuOpen(false)
                      openCustomerDialog({
                        mode: 'archive',
                        customer: activeCustomer,
                        balance: ledger[activeCustomer.id] ?? 0,
                      })
                    }}
                  >
                    Archive customer
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!activeCustomer || ledgerSyncing}
                    onClick={() => {
                      setMobileCustomerMenuOpen(false)
                      setTransactionHistoryCustomerId(activeCustomer.id)
                    }}
                  >
                    Transaction history
                  </button>
                  <button
                    type="button"
                    disabled={offlineReadOnly || ledgerSyncing}
                    title={offlineReadOnly ? OFFLINE_WRITE_TOOLTIP : undefined}
                    onClick={() => {
                      setMobileCustomerMenuOpen(false)
                      void clearConversationHistory()
                    }}
                  >
                    Clear chat history
                  </button>
                  {activeCustomer && (
                    <button
                      type="button"
                      disabled={!pdfExporter || pdfExporting || ledgerSyncing}
                      onClick={() => {
                        setMobileCustomerMenuOpen(false)
                        void downloadCurrentLedger()
                      }}
                    >
                      {pdfExporting ? 'Preparing PDF…' : 'Download PDF'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileCustomerMenuOpen(false)
                      void handleLogout()
                    }}
                  >
                    Logout
                  </button>
                </section>
            </div>
          )}
          {activeCustomer && <div className="date-divider"><span>Today</span></div>}
          <div
            className="messages"
            ref={messagesContainerRef}
            onScroll={() => {
              if (messagesLoading) return
              const container = messagesContainerRef.current
              if (container) {
                conversationScrollPinnedRef.current = isConversationNearBottom(
                  container.scrollTop,
                  container.scrollHeight,
                  container.clientHeight,
                )
              }
              saveCustomerScrollPosition(
                customerScrollPositionsRef.current,
                scrollCustomerIdRef.current,
                activeCustomerId,
                messagesContainerRef.current?.scrollTop ?? 0,
              )
            }}
          >
            {!activeCustomer ? (
              <div className="empty-chat-state">
                <strong>Your customer conversations start here</strong>
                <span>Add a customer to record transactions and keep a separate history.</span>
                <button
                  type="button"
                  className="customer-primary"
                  disabled={offlineReadOnly}
                  title={offlineReadOnly ? OFFLINE_WRITE_TOOLTIP : undefined}
                  onClick={() => openCustomerDialog({ mode: 'create', customer: null })}
                >
                  Add your first customer
                </button>
              </div>
            ) : messagesLoading ? (
              <div className="empty-chat-state" role="status">Loading conversation history…</div>
            ) : visibleMessages.length === 0 ? (
              <div className="empty-chat-state">
                <strong>No messages yet</strong>
                <span>Type or speak a transaction, balance question, or daily summary.</span>
              </div>
            ) : visibleMessages.map((message) => (
              <MessageBubble
                key={message.id === searchHighlight?.id
                  ? `${message.id}-${searchHighlight.requestId}`
                  : message.id}
                message={message}
                isSearchTarget={message.id === searchHighlight?.id}
                availableCustomers={customers}
                customerBalances={ledger}
                onConfirm={confirmEntry}
                onCancel={cancelEntry}
                onUndo={undoEntry}
                onIdentityConfirm={confirmCustomerIdentity}
                onIdentityCancel={cancelCustomerIdentity}
                onCustomerSelect={confirmCustomerIdentity}
                onCreateCustomer={openCreateCustomerSuggestion}
                onEditInHistory={(customerId) => setTransactionHistoryCustomerId(customerId)}
                offline={offlineReadOnly}
              />
            ))}
          </div>
          <div className="chat-tip"><span>🔒</span> Your messages and ledger are private to your account.</div>
        </div>

        {notice && (
          <div
            className={`notice notice-${notice.type}`}
            role={notice.type === 'error' ? 'alert' : 'status'}
            aria-live={notice.type === 'error' ? 'assertive' : 'polite'}
          >
            {notice.message}
          </div>
        )}
        <Composer
          draft={draft}
          setDraft={updateCurrentDraft}
          onSend={sendMessage}
          onVoice={startVoiceInput}
          listening={listening}
          voiceAvailable={Boolean(SpeechRecognition)}
          disabled={!activeCustomer || offlineReadOnly}
          offline={offlineReadOnly}
        />
        <div className="bottom-caption">A little clarity for every udhaar.</div>
      </section>
      {customerDialog && !offlineReadOnly && (
        <CustomerDialog
          key={`${customerDialog.mode}-${customerDialog.customer?.id ?? 'new'}`}
          dialog={displayedCustomerDialog}
          onClose={() => setCustomerDialog(null)}
          onSave={saveCustomer}
          onArchive={archiveSelectedCustomer}
          ledgerSyncing={ledgerSyncing}
          offline={offlineReadOnly}
          existingCustomers={allCustomers}
        />
      )}
      {transactionHistoryCustomer && (
        <TransactionHistoryDialog
          customer={transactionHistoryCustomer}
          transactions={transactions.filter(
            (transaction) => transaction.customerId === transactionHistoryCustomer.id,
          )}
          ledgerBalance={ledger[transactionHistoryCustomer.id] ?? 0}
          onClose={() => setTransactionHistoryCustomerId(null)}
          onAction={handleTransactionAction}
          offline={offlineReadOnly}
          stale={inboxDataStale}
        />
      )}
    </main>
  )
}

export default App
