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
async function run({AKw,wmS,pilotClaudeAccounts:bot,Odp,Qa,Mno,Esh,_ka,TVh,Xre,Gkf,slc,wKp,ua}) {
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
    accountHome:home, userHome:root,userConfigDir:()=>null,selectedProfile:()=>({accountId:'acct1',home:home('acct1')}),
    prepareAccount: async id=>home(id)
  }
  wKp(router)
  Odp({getPath:()=>root})
  for(const a of aa) {
    fs.mkdirSync(home(a.id))
    fs.writeFileSync(path.join(home(a.id),'.claude.json'), JSON.stringify({oauthAccount:{emailAddress:a.email}}))
  }
  const identity = name=>name.startsWith('w-')?{sessionId:name,workspaceId:'worktree:shared'}:({workspaceId:'folder:dir-'+name})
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
    const location={...identity(name),wslDistro:null}
    const resolve=()=>Qa('claude').resolveAccountHome({location,launchEnv:{},purpose:'identity'}, {})
    const child={phase:'ready',accountHome:{variable:'CLAUDE_CONFIG_DIR',path:result.claudeConfigDir}}
    assert.equal(await Mno(child,resolve),false,name+' wrongly marked for restart')
    assert.deepEqual(await resolve(),child.accountHome)
    const homes=new _ka({
      launchEnv:()=>({}),requireStore:()=>({getSettings:()=>({})}),
      getCodexLaunchPreparer:()=>null,getCodexLaunchHomeReader:()=>null
    })
    const record={sessionId:name,location:{workspaceId:location.workspaceId,wslDistro:null},provider:'claude',providerHandleChain:[]}
    const deps={store:{getRecord:()=>record},adapter:{},launchAccountHome:homes.resolveForRecord.bind(homes)}
    assert.deepEqual(await deps.launchAccountHome(record,'identity'),child.accountHome)
    assert.equal(await Esh(deps,new Map([[name,{child}]]),name),false)
    assert.equal(await Mno({...child,accountHome:{...child.accountHome,path:home('other')}},resolve),true)
    assert.equal(env.CLAUDE_CONFIG_DIR,home(target(name).accountId))

    assert.equal(env.CLAUDE_CODE_OAUTH_TOKEN,undefined)
    return (await execFile(process.execPath,['-p','process.env.CLAUDE_CONFIG_DIR'],{env,encoding:'utf8'})).stdout.trim()
  }
  assert.deepEqual(await Promise.all(['bt1','bt2'].map(launch)),aa.map(a=>home(a.id)))
  accounts.reverse()
  router.selectedProfile=()=>({accountId:'acct2',home:home('acct2')})
  assert.deepEqual(await Promise.all(['bt2','bt1'].map(launch)),[home('acct2'),home('acct1')])
  assert.equal(target('bt3'),undefined)
  assert.equal(bot.home(null,router,root),undefined)
  assert.equal(bot.home({...identity('bt1'),wslDistro:'test'},router,root),undefined)
  assert.equal((await Qa('claude').resolveAccountHome({location:identity('bt3'),launchEnv:{},purpose:'identity'}, {})).path,home('acct2'))
  assert.equal(bot.target({workspaceId:'worktree:x'},undefined,router,root),undefined)
  assert.throws(()=>target('bt2',{accountId:'acct1'}))
  assert.throws(()=>bot.verify(target('bt2'),{route:'system'},router))
  // Execute the patched launch hooks with fake dispatch storage. Stop at
  // conversation creation, then exercise the real Claude lifecycle below.
  const rows = {
    one:{creator_orca_session_id:'bt1'},two:{creator_orca_session_id:'bt2'},
    nested:{creator_dispatch_id:'two'},child:{creator_orca_session_id:'w-one'},
    retry:{retry_of_dispatch_id:'two'},loop:{creator_dispatch_id:'loop'},
    missing:{creator_orca_session_id:'gone'},three:{creator_orca_session_id:'bt3'},
    run:{run_id:'r'}
  }
  const db={dispatches:{getDispatchContextById:id=>rows[id]},
    runs:{getRun:()=>({coordinator_orca_session_id:'bt2'})},
    db:{prepare:()=>({get:id=>id==='w-legacy'?{id:'two'}:undefined})}}
  const records={getRecord:id=>id==='gone'?undefined:{location:identity(id)}}
  const runtime={getOrchestrationDb:()=>db}
  const hook=(fn,mocks)=>Function(...Object.keys(mocks),'return ('+fn.toString()+')')(...Object.values(mocks))
  const mocks={pilotClaudeAccounts:bot,Jr:()=>records}
  const start=hook(AKw,{...mocks,bKw:async()=>null,Pr_:async e=>e.mode.mode})
  const base={runtime,db,agent:'claude',creationTarget:{},params:{},mode:{mode:'terminal'}}
  assert.equal(await start({...base,dispatchId:'two'}),'structured')
  assert.equal(await start({...base,dispatchId:'three'}),'terminal')
  assert.equal(await start({...base,dispatchId:'one',agent:'codex'}),'terminal')
  await assert.rejects(start({...base,dispatchId:'one',params:{terminal:'unknown'}}),/structured/)
  const stop = new Error('test ends before session creation')
  for(const dispatchId of ['one','two','nested','child','retry','run']) {
    const worker=hook(wmS,{...mocks,hmS:{randomUUID:()=>'w-'+dispatchId},oaT:()=>false,Gw:{register:x=>x,forget(){}},
      xhf:()=>'',Ohf:()=>'',ox:()=>'',naT:async()=>{},Gnn:()=>'',sO:()=>'',DZr:()=>{throw stop}})
    await assert.rejects(worker({...base,dispatchId}),err=>err===stop)
    assert.equal(target('w-'+dispatchId).accountId,['one','child'].includes(dispatchId)?'acct1':'acct2')
  }
  bot.installHistory(id=>({sid:id==='w-cleared'?'w-two':id,db,records}))
  bot.checkReuse(db,'two',records,root,'w-two')
  assert.throws(()=>bot.checkReuse(db,'one',records,root,'w-two'))
  assert.throws(()=>bot.checkReuse(db,'two',records,root,undefined))
  const workers=['one','two','nested','child','retry','run','legacy','cleared'].map(x=>'w-'+x)
  const expected=[1,2,2,1,2,2,2,2].map(n=>home('acct'+n))
  assert.deepEqual(await Promise.all(workers.map(launch)),expected)
  router.selectedProfile=()=>({accountId:'acct1',home:home('acct1')})
  assert.deepEqual(await Promise.all(workers.map(launch)),expected)
  for(const bad of ['loop','missing','unknown']) assert.throws(()=>bot.worker('bad',db,bad,records,root))
  bots[1].id='changed'
  assert.throws(()=>target('w-two'),/stale/)
  bots[1].id='id-bt2'
  assert.throws(()=>target('w-two',{accountId:'acct1'}))
  console.log('16 worker launches passed across 8 sessions and 2 global defaults')
  const old=target('bt2')
  accounts=[aa[0]]
  assert.throws(()=>target("w-two"))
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
const instrumented=code.replace(marker,':(dYt(),Aze(),_Vh(),umb(),module.exports={AKw,wmS,pilotClaudeAccounts,Odp,Qa,Mno,Esh,_ka,TVh,Xre,Gkf,slc,wKp,ua});async function fgO')
const mod = new (require('node:module').Module)(file)
mod.filename=file
mod.paths=require('node:module')._nodeModulePaths(path.dirname(file))
mod._compile(instrumented,file)
run(mod.exports).catch(err=>{console.error(err);process.exitCode=1}).finally(()=>fs.rmSync(root,{recursive:true,force:true}))
