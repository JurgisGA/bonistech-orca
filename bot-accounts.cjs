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
// A worktree can host several bots. Pin only the originating bot identity
// before Orca creates a conversation, never account credentials or homes.
let history
exports.installHistory = resolve => { history = resolve }
function fileFor(root, sid) {
  return path.join(root,'pilot-worker-owners',digest(sid)+'.json')
}
function readOwner(root, sid) {
  try {
    const pin = JSON.parse(fs.readFileSync(fileFor(root,sid),'utf8'))
    const bot = lookup?.(pin.workspaceId)
    if (!bot || !pin.id || pin.id !== bot.id || pin.folder !== bot.folder ||
        !['bt1','bt2'].includes(pin.folder)) refuse('stale worker owner')
    return pin
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}
function owner(db, dispatch, records, root) {
  const seen = new Set()
  while (dispatch) {
    if (seen.has(dispatch)) refuse('worker ancestry cycle')
    seen.add(dispatch)
    const row = db.dispatches.getDispatchContextById(dispatch)
    if (!row) refuse('missing worker dispatch')
    const parent = row.creator_dispatch_id
    const retry = row.retry_of_dispatch_id
    const sid = row.creator_orca_session_id ||
      (!parent && !retry && row.run_id && db.runs.getRun(row.run_id)?.coordinator_orca_session_id)
    if (sid) {
      const pin = readOwner(root,sid)
      if (pin) return pin
      const workspaceId = records?.getRecord(sid)?.location?.workspaceId
      if (workspaceId?.startsWith('folder:')) {
        if (!lookup) refuse('bot registry unavailable')
        const bot = lookup(workspaceId)
        if (bot) {
          if (!['bt1','bt2'].includes(bot.folder) && !['bt1','bt2'].includes(bot.name.trim().toLowerCase())) return
          if (!bot.id || bot.folder !== bot.name.trim().toLowerCase()) refuse('unexpected worker owner')
          return {workspaceId,id:bot.id,folder:bot.folder}
        }
      }
      if (!workspaceId && !parent && !retry) refuse('missing creator record')
    }
    if (!sid && !parent && !retry && !row.creator_handle) refuse('unknown worker creator')
    dispatch = parent || retry
  }
}
exports.worker = (sid, db, dispatch, records, root) => {
  const pin = owner(db,dispatch,records,root)
  if (!pin) return
  const file = fileFor(root,sid)
  fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700})
  fs.writeFileSync(file,JSON.stringify(pin),{flag:'wx',mode:0o600})
  return pin
}
exports.managed = (db,dispatch,records,root) => !!owner(db,dispatch,records,root)
exports.checkReuse = (db,dispatch,records,root,sid) => {
  const expected = owner(db,dispatch,records,root)
  if (!expected || expected.id !== workerOwner(root,sid)?.id)
    refuse('use a new structured worker for this bot')
}
function workerOwner(root,sid) {
  if (!sid) return
  const pin = readOwner(root,sid)
  if (pin || !history) return pin
  // Recover pre-upgrade workers and cleared conversations from native records.
  const prior = history(sid)
  if (prior.sid !== sid) {
    const original = readOwner(root,prior.sid)
    if (original) return original
  }
  const dispatch = prior.db?.db.prepare(
    'SELECT id FROM dispatch_contexts WHERE assignee_orca_session_id = ? AND process_incarnation = ? ORDER BY rowid ASC LIMIT 1'
  ).get(prior.sid,'structured:'+prior.sid)
  if (dispatch) return exports.worker(sid,prior.db,dispatch.id,prior.records,root)
}

exports.target = (identity, requested, router, root) => {
  const workspaceId = workerOwner(root,identity.sessionId)?.workspaceId ?? identity.workspaceId
  if (!workspaceId?.startsWith('folder:')) return requested
  if (!lookup) refuse('bot registry unavailable')
  const bot = lookup(workspaceId)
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
      const now = lookup(workspaceId)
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
