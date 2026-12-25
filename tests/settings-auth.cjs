const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync('public/index.html','utf8'),beta=fs.readFileSync('public/beta2.js','utf8'),mail=fs.readFileSync('public/marketplace-mail.js','utf8');
let n=0;const ok=(c,m)=>{assert(c,m);n++;console.log('PASS',m)};
// Advanced collapse guaranteed regardless of injected markup / heritage.css
ok(html.includes('details.settings-advanced:not([open])>*:not(summary)'),'advanced content hidden when closed');
ok(html.includes('.settings-advanced>summary{display:list-item'),'advanced summary visible');
ok(!/<details class="settings-advanced[^"]*" open/.test(html)&&!mail.includes('mail-setup settings-advanced se-subcard rounded-xl p-3" open'),'no advanced details rendered open');
// Connect/test controls start disabled in markup (pending probe)
for(const id of ['accGeminiSave','accMarketRefresh','accMarketTest','accMarketModel','foundConnect','foundSync'])
  ok(html.includes(`id="${id}" disabled`),'initially disabled '+id);
// Tri-state gate + injected-panel refresh on 403
ok(beta.includes("return integrationAuthBlocked?'blocked':integrationAuthVerified?'verified':'pending'"),'tri-state auth');
ok(beta.includes("const state=integrationAuthState(),disabled=state!=='verified'"),'pending disables like blocked');
ok(beta.includes("document.querySelectorAll('[data-native-action],[data-native-business]')"),'native Found buttons gated');
ok(beta.includes("document.querySelectorAll('[data-mail-action]')"),'mail buttons gated in DOM');
ok(beta.includes("document.dispatchEvent(new CustomEvent('se-integration-unauthorized'))"),'unauthorized broadcasts to injected panels');
ok(beta.includes("details.settings-advanced,details.mail-setup"),'advanced force-closed on auth render');
ok(beta.includes('markIntegrationVerified();return j'),'integration success verifies owner');
ok(mail.includes("authState=typeof integrationAuthState==='function'?integrationAuthState():'pending',blocked=authState!=='verified'"),'mail pending counts blocked');
ok(mail.includes("if(!connection?.connected&&authState==='verified')"),'email setup only for verified owner');
ok(mail.includes("action(connection?.connected?'Email settings':'Set up email','settings',blocked)"),'Set up email disabled unauthorized');
ok(mail.includes("document.addEventListener('se-integration-unauthorized',()=>render())"),'mail re-renders on unauthorized');
ok(mail.includes('markIntegrationVerified()'),'mail success verifies owner');
ok(mail.includes("['settings','gmail','outlook','disconnect','status','sync','copy-callback'].includes(a)&&(typeof integrationAuthState!=='function'||integrationAuthState()!=='verified')"),'mail click handler owner-gated (Set up email inert pending/blocked)');
// Cache-busting: every local script versioned so stale JS cannot resurrect enabled buttons
for(const f of ['bank.js','beta2.js','parts.js','marketplace-mail.js','lot-draft.js'])
  ok(html.includes(`src="${f}?v=`),'cache-busted '+f);
// Behavioral: extract auth state machine with stubs
const src=beta.slice(beta.indexOf('let integrationAuthBlocked'),beta.indexOf('async function integrationRequest'));
const cloud={epoch:1};let geminiStatus='Not configured';
const els={};const $=id=>els[id]||(els[id]={disabled:false,hidden:true,textContent:''});
const document={querySelectorAll:()=>[],dispatchEvent:()=>{}};
const CustomEvent=class{constructor(t){this.type=t}};
eval(src.replace('const INTEGRATION_AUTH_MESSAGE','globalThis.INTEGRATION_AUTH_MESSAGE'));
ok(integrationAuthState()==='pending','starts pending (buttons disabled)');
markIntegrationUnauthorized();ok(integrationAuthState()==='blocked','403 -> blocked');
cloud.epoch=2;ok(integrationAuthState()==='pending','new sign-in epoch resets to pending');
markIntegrationVerified();ok(integrationAuthState()==='verified','probe success -> verified (buttons enable)');
console.log(`ALL PASS (${n})`);
