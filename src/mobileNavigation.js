const navigationStateKey = 'bolkhataNavigation'

function withNavigationState(state, navigationState) {
  const preservedState = state && typeof state === 'object' && !Array.isArray(state)
    ? state
    : {}

  return {
    ...preservedState,
    [navigationStateKey]: navigationState,
  }
}

export function readMobileNavigationState(state, accountId, customerIds) {
  const navigationState = state?.[navigationStateKey]
  if (
    !accountId ||
    navigationState?.version !== 1 ||
    navigationState.accountId !== accountId
  ) return null

  if (navigationState.view === 'inbox') return { view: 'inbox' }
  if (
    navigationState.view === 'chat' &&
    typeof navigationState.customerId === 'string' &&
    customerIds.has(navigationState.customerId)
  ) {
    return { view: 'chat', customerId: navigationState.customerId }
  }
  return null
}

export function replaceMobileInbox(history, accountId) {
  const navigationState = accountId
    ? { version: 1, accountId, view: 'inbox' }
    : null
  const state = history.state && typeof history.state === 'object' &&
    !Array.isArray(history.state)
    ? { ...history.state }
    : {}

  if (navigationState) state[navigationStateKey] = navigationState
  else delete state[navigationStateKey]
  history.replaceState(state, '')
}

export function readMobileDialogId(state, accountId) {
  const navigationState = state?.[navigationStateKey]
  if (
    navigationState?.version !== 1 ||
    navigationState.accountId !== accountId ||
    typeof navigationState.dialogId !== 'string'
  ) return null
  return navigationState.dialogId
}

export function pushMobileDialog(history, accountId, dialogId) {
  const existing = history.state?.[navigationStateKey]
  const hasExistingDialog = existing?.version === 1 &&
    existing.accountId === accountId &&
    typeof existing.dialogId === 'string'
  if (existing?.version !== 1 || existing.accountId !== accountId) {
    replaceMobileInbox(history, accountId)
  }

  const navigationState = {
    ...history.state[navigationStateKey],
    dialogId,
  }
  const nextState = withNavigationState(history.state, navigationState)
  if (hasExistingDialog) history.replaceState(nextState, '')
  else history.pushState(nextState, '')
}

export function navigateToMobileCustomer(history, accountId, customerId) {
  const existing = history.state?.[navigationStateKey]
  if (
    existing?.version === 1 &&
    existing.accountId === accountId &&
    existing.view === 'chat' &&
    existing.customerId === customerId
  ) return
  if (
    existing?.version === 1 &&
    existing.accountId === accountId &&
    existing.view === 'chat'
  ) {
    history.replaceState(
      withNavigationState(history.state, {
        version: 1,
        accountId,
        view: 'chat',
        customerId,
      }),
      '',
    )
    return
  }

  if (
    existing?.version === 1 &&
    existing.accountId === accountId &&
    existing.view === 'inbox'
  ) {
    history.pushState(
      withNavigationState(history.state, {
        version: 1,
        accountId,
        view: 'chat',
        customerId,
      }),
      '',
    )
    return
  }

  replaceMobileInbox(history, accountId)
  history.pushState(
    withNavigationState(history.state, {
      version: 1,
      accountId,
      view: 'chat',
      customerId,
    }),
    '',
  )
}
