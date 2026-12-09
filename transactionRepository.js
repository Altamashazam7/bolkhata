[1mdiff --git a/src/App.jsx b/src/App.jsx[m
[1mindex 4bc0188..9b8e380 100644[m
[1m--- a/src/App.jsx[m
[1m+++ b/src/App.jsx[m
[36m@@ -2,22 +2,22 @@[m [mimport { useEffect, useRef, useState } from 'react'[m
 import { parseMessage, formatRupees } from './messageParser'[m
 import { contactDetails } from './contactMatching'[m
 import { createSpeechFriendlyText } from './speechText'[m
[32m+[m[32mimport { getCustomers } from './services/customerService.js'[m[41m[m
[32m+[m[32mimport { getCustomerBalance } from './services/balanceService.js'[m[41m[m
 import { createTransaction, getTransactions } from './services/transactionService.js'[m
 import './App.css'[m
 [m
 const initialLedger = Object.fromEntries(contactDetails.map(({ name }) => [name, 0]))[m
 [m
[31m-function calculateLedger(transactions) {[m
[31m-  const ledger = { ...initialLedger }[m
[32m+[m[32masync function loadLedger() {[m[41m[m
[32m+[m[32m  const customers = await getCustomers()[m[41m[m
[32m+[m[32m  const balances = await Promise.all(contactDetails.map(async ({ name }) => {[m[41m[m
[32m+[m[32m    const customer = customers.find((entry) => entry.name === name)[m[41m[m
[32m+[m[32m    if (!customer) throw new Error(`Customer not found in the database: ${name}`)[m[41m[m
[32m+[m[32m    return [name, await getCustomerBalance(customer.id)][m[41m[m
[32m+[m[32m  }))[m[41m[m
 [m
[31m-  for (const transaction of transactions) {[m
[31m-    const amount = transaction.transactionType === 'repayment'[m
[31m-      ? -transaction.amount[m
[31m-      : transaction.amount[m
[31m-    ledger[transaction.contact] = (ledger[transaction.contact] ?? 0) + amount[m
[31m-  }[m
[31m-[m
[31m-  return ledger[m
[32m+[m[32m  return { ...initialLedger, ...Object.fromEntries(balances) }[m[41m[m
 }[m
 [m
 const initialMessages = [[m
[36m@@ -236,11 +236,11 @@[m [mfunction App() {[m
 [m
   useEffect(() => {[m
     let active = true[m
[31m-    getTransactions()[m
[31m-      .then((storedTransactions) => {[m
[32m+[m[32m    Promise.all([getTransactions(), loadLedger()])[m[41m[m
[32m+[m[32m      .then(([storedTransactions, storedLedger]) => {[m[41m[m
         if (!active) return[m
         setTransactions(storedTransactions)[m
[31m-        setLedger(calculateLedger(storedTransactions))[m
[32m+[m[32m        setLedger(storedLedger)[m[41m[m
       })[m
       .catch((error) => {[m
         if (!active) return[m
[36m@@ -343,23 +343,33 @@[m [mfunction App() {[m
       return[m
     }[m
 [m
[31m-    setLedger((current) => ({[m
[31m-      ...current,[m
[31m-      [transaction.contact]:[m
[31m-        transaction.transactionType === 'repayment'[m
[31m-          ? current[transaction.contact] - appliedAmount[m
[31m-          : current[transaction.contact] + appliedAmount,[m
[31m-    }))[m
     setTransactions((current) => [...current, savedTransaction])[m
     setMessages((current) => current.map((message) =>[m
       message.id === id[m
         ? { ...message, amount: appliedAmount, ignoredAmount, status: 'confirmed' }[m
         : message,[m
     ))[m
[32m+[m[41m[m
[32m+[m[32m    let updatedBalance[m[41m[m
[32m+[m[32m    try {[m[41m[m
[32m+[m[32m      updatedBalance = await getCustomerBalance(savedTransaction.customerId)[m[41m[m
[32m+[m[32m      setLedger((current) => ({[m[41m[m
[32m+[m[32m        ...current,[m[41m[m
[32m+[m[32m        [transaction.contact]: updatedBalance,[m[41m[m
[32m+[m[32m      }))[m[41m[m
[32m+[m[32m    } catch (error) {[m[41m[m
[32m+[m[32m      console.error('Failed to refresh customer balance:', error)[m[41m[m
[32m+[m[32m      setNotice('The transaction was saved, but the balance could not be refreshed.')[m[41m[m
[32m+[m[32m      window.clearTimeout(noticeTimeoutRef.current)[m[41m[m
[32m+[m[32m      noticeTimeoutRef.current = window.setTimeout(() => setNotice(''), 4000)[m[41m[m
[32m+[m[32m    }[m[41m[m
[32m+[m[41m[m
     addAssistantMessage({[m
[31m-      text: ignoredAmount > 0[m
[31m-        ? `${transaction.contact} ka baaki ${formatRupees(currentBalance)} tha. ${formatRupees(appliedAmount)} jama apply kiya; extra ${formatRupees(ignoredAmount)} ignore kiya. Balance ab ${formatRupees(currentBalance - appliedAmount)} hai.`[m
[31m-        : `Ho gaya! ${transaction.contact} ka khata update kar diya.`,[m
[32m+[m[32m      text: updatedBalance === undefined[m[41m[m
[32m+[m[32m        ? 'Entry save ho gayi, lekin balance refresh nahi ho saka.'[m[41m[m
[32m+[m[32m        : ignoredAmount > 0[m[41m[m
[32m+[m[32m          ? `${transaction.contact} ka baaki ${formatRupees(currentBalance)} tha. ${formatRupees(appliedAmount)} jama apply kiya; extra ${formatRupees(ignoredAmount)} ignore kiya. Balance ab ${formatRupees(updatedBalance)} hai.`[m[41m[m
[32m+[m[32m          : `Ho gaya! ${transaction.contact} ka khata update kar diya.`,[m[41m[m
       kind: 'reply',[m
     })[m
   }[m
[36m@@ -387,10 +397,10 @@[m [mfunction App() {[m
     window.speechSynthesis?.cancel()[m
     resolvedTransactions.current.clear()[m
     nextId.current = 3[m
[31m-    getTransactions()[m
[31m-      .then((storedTransactions) => {[m
[32m+[m[32m    Promise.all([getTransactions(), loadLedger()])[m[41m[m
[32m+[m[32m      .then(([storedTransactions, storedLedger]) => {[m[41m[m
         setTransactions(storedTransactions)[m
[31m-        setLedger(calculateLedger(storedTransactions))[m
[32m+[m[32m        setLedger(storedLedger)[m[41m[m
       })[m
       .catch((error) => {[m
         console.error('Failed to reload transactions:', error)[m
[1mdiff --git a/src/repositories/transactionRepository.js b/src/repositories/transactionRepository.js[m
[1mindex 29ec5a1..353f106 100644[m
[1m--- a/src/repositories/transactionRepository.js[m
[1m+++ b/src/repositories/transactionRepository.js[m
[36m@@ -14,6 +14,7 @@[m [mfunction mapTransaction(row) {[m
 [m
   return {[m
     id: row.id,[m
[32m+[m[32m    customerId: row.customer_id,[m[41m[m
     contact: row.customers.name,[m
     amount: row.amount,[m
     transactionType,[m
[36m@@ -33,6 +34,21 @@[m [mexport const transactionRepository = {[m
     return data.map(mapTransaction)[m
   },[m
 [m
[32m+[m[32m  async getCustomerBalance(customerId) {[m[41m[m
[32m+[m[32m    const { data, error } = await supabase[m[41m[m
[32m+[m[32m      .from('transactions')[m[41m[m
[32m+[m[32m      .select('type, amount')[m[41m[m
[32m+[m[32m      .eq('customer_id', customerId)[m[41m[m
[32m+[m[41m[m
[32m+[m[32m    if (error) throw error[m[41m[m
[32m+[m[41m[m
[32m+[m[32m    return data.reduce((balance, transaction) => {[m[41m[m
[32m+[m[32m      if (transaction.type === 'udhaar') return balance + transaction.amount[m[41m[m
[32m+[m[32m      if (transaction.type === 'jama') return balance - transaction.amount[m[41m[m
[32m+[m[32m      throw new Error(`Unsupported transaction type: ${transaction.type}`)[m[41m[m
[32m+[m[32m    }, 0)[m[41m[m
[32m+[m[32m  },[m[41m[m
[32m+[m[41m[m
   async create({ contact, amount, transactionType }) {[m
     const type =[m
       transactionType === 'loan' ? 'udhaar' :[m
