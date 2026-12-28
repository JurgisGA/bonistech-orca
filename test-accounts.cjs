'use strict'
// Exercise Orca's own registry, login matching and environment builder
// against disposable, token-free account metadata. Never start a provider.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const execFile = require('node:util').promisify(require('node:child_process').execFile)
const patch = require('./patch-orca.cjs')
const file = process.argv[2]
const source = fs.readFileSync(file, 'utf8')
assert.throws(() => patch('unexpected version'))
const code = patch(source)
const root = fs.mkdtempSync(path.join(os.tmpdir(),'pilot-test-'))
async function run({pilotClaudeAccounts:bot,TVh,Xre,Gkf,slc,wKp,ua}) {
  const bots = ['bt1','bt2','bt3'].map(folder => ({
    name:folder.toUpperCase(),folder,id:'id-'+folder,folderWorkspaceId:'dir-'+folder
  }))
  bot.install(Xre(()=>bots).byHome)
  const aa = [1,2].map(n=>({id:'acct'+n,email:n+'@example.invalid',createdAt:n,
    authMethod:'subscription-oauth',managedAuthRuntime:'host'}))
  let accounts = [...aa].reverse()
  const home = id => path.join(root,id)
  const router = {
    savedAccounts:()=>accounts,savedAccount:id=>accounts.find(a=>a.id===id),
    accountHome:home, userHome:root,userConfigDir:()=>null,selectedProfile:()=>aa[0],
    prepareAccount: async id=>home(id)
  }
  wKp(router)
  for(const a of aa) {
    fs.mkdirSync(home(a.id))
    fs.writeFileSync(path.join(home(a.id),'.claude.json'), JSON.stringify({oauthAccount:{emailAddress:a.email}}))
  }
  const identity = name=>({workspaceId:'folder:dir-'+name})
  const target = (name,request)=>bot.target(identity(name),request,ua(),root)
  process.env.ORCA_USER_DATA_PATH=root
  const launch = async name=>{
    const result = await TVh({
      input:{identity:{...identity(name),sessionId:name}},
      sessions:new Map(),exits:new Map(),callbacks:{},acquisitions:{assertCurrent(){}},
      deps:{async resolveLaunch({targetAccount}) {
        const recipe=await Gkf(router,{targetAccount,record:{location:{wslDistro:null},provider:'claude'}},
          {overlay:{},inheritedEnv:{}},false,false)
        const env=slc({CLAUDE_CONFIG_DIR:home('acct1'),CLAUDE_CODE_OAUTH_TOKEN:'fake'},recipe)
        return {env,accountRecipe:recipe,claudeConfigDir:recipe.home,cliFlag:async()=>false}
      }}
    })
    await result.beforeSpawn(null,result.env)
    const env=result.env
    assert.equal(env.CLAUDE_CONFIG_DIR,home(target(name).accountId))

    assert.equal(env.CLAUDE_CODE_OAUTH_TOKEN,undefined)
    return (await execFile(process.execPath,['-p','process.env.CLAUDE_CONFIG_DIR'],{env,encoding:'utf8'})).stdout.trim()
  }
  assert.deepEqual(await Promise.all(['bt1','bt2'].map(launch)),aa.map(a=>home(a.id)))
  accounts.reverse()
  router.selectedProfile=()=>aa[1]
  assert.deepEqual(await Promise.all(['bt2','bt1'].map(launch)),[home('acct2'),home('acct1')])
  assert.equal(target('bt3'),undefined)
  assert.equal(bot.target({workspaceId:'worktree:x'},undefined,router,root),undefined)
  assert.throws(()=>target('bt2',{accountId:'acct1'}))
  assert.throws(()=>bot.verify(target('bt2'),{route:'system'},router))
  const old=target('bt2')
  accounts=[aa[0]]
  assert.equal(old.current(),false)
  assert.throws(()=>target('bt2'))
  accounts=[aa[0],{...aa[1],email:aa[0].email}]
  assert.throws(()=>target('bt2'))
  accounts=[aa[0],{...aa[1],signedOutAt:1}]
  assert.throws(()=>target('bt2'))
  accounts=aa
  fs.writeFileSync(path.join(home('acct2'),'.claude.json'),JSON.stringify({oauthAccount:{emailAddress:aa[0].email}}))
  await assert.rejects(launch('bt2'))
  console.log('Pilot account checks passed')
}
const marker=':ggO();async function fgO'
assert.ok(code.includes(marker))
const instrumented=code.replace(marker,':(dYt(),Aze(),_Vh(),module.exports={pilotClaudeAccounts,TVh,Xre,Gkf,slc,wKp,ua});async function fgO')
const mod = new (require('node:module').Module)(file)
mod.filename=file
mod.paths=require('node:module')._nodeModulePaths(path.dirname(file))
mod._compile(instrumented,file)
run(mod.exports).catch(err=>{console.error(err);process.exitCode=1}).finally(()=>fs.rmSync(root,{recursive:true,force:true}))
