'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const digest = value => createHash('sha256').update(value).digest('hex')
const refuse = why => { throw new Error('Pilot Claude routing: ' + why) }
let lookup
exports.install = (resolve, store) => {
  if (store && typeof store.getBots !== 'function') refuse('bot store unavailable')
  lookup = resolve
  process.stderr.write('Installed pilot resolver\n')
}

// Stable identifiers only. Never copy credentials, modify Orca's selected
// account or use the order returned by the UI (which changes on re-login).
function bindings(root, accounts) {
  const file = path.join(root, 'pilot-claude-bindings.json')
  let pins
  try {
    pins = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    const sorted = accounts.filter(a => a.managedAuthRuntime !== 'wsl')
      .sort((a,b) => a.createdAt - b.createdAt)
    if (sorted.length !== 2 || !sorted.every(a => Number.isSafeInteger(a.createdAt)) ||
        sorted[0].createdAt === sorted[1].createdAt) refuse('need two accounts with distinct creation times')
    pins = { bt1: sorted[0].id, bt2: sorted[1].id }
    validate(pins, accounts)
    fs.writeFileSync(file, JSON.stringify(pins) + '\n', {flag:'wx', mode:0o600})
  }
  validate(pins, accounts)
  return pins
}
function validate(pins, accounts) {
  const pair = [pins.bt1, pins.bt2].map(id => accounts.find(a => a.id === id))
  if (!pair.every(a => a && a.id && a.email?.trim() && a.managedAuthRuntime !== 'wsl' &&
      a.signedOutAt === undefined && a.authMethod === 'subscription-oauth') ||
      pair[0].email.trim().toLowerCase() === pair[1].email.trim().toLowerCase() ||
      (pair[0].claudeUser?.id && pair[0].claudeUser.id === pair[1].claudeUser?.id))
    refuse('missing, signed-out or duplicate account')
}
exports.target = (identity, requested, router, root) => {
  if (!identity.workspaceId?.startsWith('folder:')) return requested
  if (!lookup) refuse('bot registry unavailable')
  const bot = lookup(identity.workspaceId)
  if (!bot) return requested
  const key = bot.name.trim().toLowerCase()
  if (!['bt1','bt2'].includes(key) && !['bt1','bt2'].includes(bot.folder)) return requested
  if (key !== bot.folder || !router) refuse('unexpected bot folder or unavailable router')
  const pins = bindings(root, router.savedAccounts())
  const id = pins[key]
  if (requested && requested.accountId !== id) refuse('conflicting account selection')
  return {
    accountId: id,
    pilotBot: key,
    current() {
      const now = lookup(identity.workspaceId)
      const a = router.savedAccount(id)
      return now?.id === bot.id && now.folder === key && a?.id === id &&
        a.signedOutAt === undefined && (!requested || requested.current())
    }
  }
}
exports.verify = (target, recipe, router) => {
  if (!target?.pilotBot) return
  if (!target.current() || recipe?.route !== 'managed' || recipe.accountId !== target.accountId ||
      recipe.home !== router.accountHome(target.accountId)) refuse('Claude account mismatch')
  console.info('Pilot Claude launch', target.pilotBot, digest(target.accountId).slice(0,12))
}

// Orca checks the current account again after acquisition and before sending.
// Its global selection is only the default for unbound workspaces.
exports.home = (location, router, root) => {
  if (!location || location.wslDistro != null) return undefined
  const target = exports.target(location, undefined, router, root)
  if (!target) return undefined
  if (!target.current()) refuse('stale Claude account')
  const home = router.accountHome(target.accountId)
  if (!home) refuse('missing Claude home')
  return home
}
