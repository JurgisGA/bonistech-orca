'use strict'
const fs = require('node:fs')
const {createHash} = require('node:crypto')
function patch(source) {
  // Reviewed Linux x64 server bundle from v1.4.324. Refuse upstream drift.
  if (createHash('sha256').update(source).digest('hex') !==
      'aa30abcee06ea82444c20d32b54ad6c5d30d7d744d1df526fb953ca0954c07a5')
    throw new Error('Unreviewed Orca bundle')
  function replace(from, to) {
    if (source.split(from).length !== 2) throw new Error('Unexpected Orca launch hook')
    source = source.replace(from, () => to)
  }
  // Reuse Orca's bot home registry and managed-account launch checks,
  // including its pre-spawn guard against environment overrides.
  const hook = 'pilotClaudeAccounts'
  const routes = fs.readFileSync(require.resolve('./bot-accounts.cjs'),'utf8')
  source = 'const '+hook+' = (function(exports){\n'+routes+'\nreturn exports})({});\n'+source
  replace('wKp(this.router),bKp(new Qal(',
    'wKp(this.router),'+hook+'.install(id=>Xre(()=>t.getBots()).byHome(id),t),bKp(new Qal(')
  replace('}:t.identity,f=t.targetAccount;if(f&&!f.current())',
    '}:t.identity,f='+hook+'.target(m,t.targetAccount,ua(),process.env.ORCA_USER_DATA_PATH);if(f&&!f.current())')
  replace(',f){let A=h.accountRecipe;if(!A||A.home!==h.claudeConfigDir)',
    ',f){let A=h.accountRecipe;'+hook+'.verify(f,A,ua());if(!A||A.home!==h.claudeConfigDir)')
  replace('C0(ZQ,await rMn({launchEnv:e,wslDistro:t?.wslDistro??null,',
    'C0(ZQ,'+hook+'.home(t,ua(),process.env.ORCA_USER_DATA_PATH)??await rMn({launchEnv:e,wslDistro:t?.wslDistro??null,')
  return source
}
module.exports = patch
if (require.main === module) {
  // Rebuild the release's launcher metadata bottom-up for this local fork.
  // Both server and bootstrap are checked on each start. Node pins stay intact.
  const hash = data => createHash('sha256').update(data).digest('hex')
  const original = fs.readFileSync('orcad-server.js','utf8')
  const boot = fs.readFileSync('orcad-boot.js','utf8')
  const launcher = fs.readFileSync('orcad.js','utf8')
  if (hash(launcher) !== '9d4161e0dce41327edc371a49db6851992bd940e0146e9c31625be9eb9e01a07' ||
      hash(boot) !== '723967e656b6d67a49897d3b5983c829d3a366f311c8a83d8bb4342fea057524')
    throw new Error('Unreviewed Orca launcher')
  const server = patch(original)
  const builtBoot = boot.replaceAll(hash(original),hash(server))
  const builtLauncher = launcher.replace(hash(boot),hash(builtBoot))
  if (builtBoot === boot || builtLauncher === launcher) throw new Error('Missing build metadata')
  fs.writeFileSync('orcad-server.js',server)
  fs.writeFileSync('orcad-boot.js',builtBoot)
  fs.writeFileSync('orcad.js',builtLauncher)
}

// Generate .version using the same artifact manifest as Orca preflight.
if (require.main === module) {
  const file = require('node:path').resolve('orcad-server.js')
  const mod = new (require('node:module').Module)(file)
  mod.filename = file
  mod.paths = module.paths
  const marker = ':ggO();async function fgO'
  const code = fs.readFileSync(file,'utf8')
  if (!code.includes(marker)) throw new Error('Missing Orca entry')
  mod._compile(code.replace(marker,':(dYt(),Aze(),module.exports=D_a);async function fgO'),file)
  mod.exports(process.cwd()).then(version => {
    fs.writeFileSync('.version', version+'\n')
    console.log('Built Orca', version)
  })
}
