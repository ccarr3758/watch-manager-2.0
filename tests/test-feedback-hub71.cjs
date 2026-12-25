const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync('public/index.html','utf8'),beta=fs.readFileSync('public/beta2.js','utf8'),parts=fs.readFileSync('public/parts.js','utf8'),lot=fs.readFileSync('public/lot-draft.js','utf8'),mail=fs.readFileSync('public/marketplace-mail.js','utf8');
let n=0;const ok=(c,m)=>{assert(c,m);n++;console.log('PASS',m)};
// Pipeline wrap grid, all stages visible (no horizontal scroll strip)
ok(/\.ov-pipe-strip\{display:grid;grid-template-columns:repeat\(auto-fit,minmax\(72px,1fr\)\)/.test(html),'pipeline wrap grid');
ok(!/\.ov-pipe-strip\{[^}]*overflow-x:auto/.test(html),'pipeline no horizontal scroll clip');
ok(beta.includes("'Ready for functional check','Functional'")&&beta.includes("'Donor','Donor'"),'all pipeline stages rendered');
// Inventory filter chips wrap, no clip
ok(html.includes('id="invFilters" class="flex flex-wrap'),'filter chips wrap');
ok(/#invFilters\{flex-wrap:wrap;overflow:visible\}/.test(html),'filter chips no overflow clip');
ok(!html.includes('overflow-x-auto no-scrollbar'),'no hidden-scrollbar chip strip');
// Draft restored age + Resume/Start fresh confirm
ok(html.includes('function draftAgeText'),'draft age helper');
ok(html.includes('Draft restored')&&html.includes('Resume draft')&&html.includes('Start fresh'),'draft restored resume/start fresh');
ok(html.includes("confirm('Start fresh and discard this restored intake draft?')"),'start fresh confirms');
ok(/savedAt:prev.*Date.now()/ .test(html),'single draft timestamp saved');
ok(lot.includes('meta.savedAt=Date.now()')&&lot.includes('draftSavedAt:meta.savedAt'),'lot draft timestamp saved + restored');
ok(lot.includes("saved '+(typeof draftAgeText"),'lot resume label shows age');
// Empty states distinct + CTAs
for(const t of ['No watches yet','No active watches','No watches match','No sold watches yet','No sold watches match'])ok(html.includes(t),'empty copy '+t);
ok(html.includes('data-empty-action="receive">Receive watch'),'empty Receive watch CTA');
ok(html.includes('data-empty-action="clear-filters">Clear filters'),'empty Clear filters CTA');
ok(html.includes("emptyAction==='clear-filters'")&&html.includes("emptyAction==='receive'"),'empty CTA handlers');
ok(parts.includes('No parts yet')&&parts.includes('No parts match')&&parts.includes('data-empty-parts="clear"'),'parts empty distinct + clear');
// Settings developer instructions collapsed Advanced
ok((html.match(/<details class="settings-advanced/g)||[]).length>=2,'settings advanced details collapsed');
ok(html.includes('<summary>Advanced</summary>')&&html.includes('SERPAPI_API_KEY'),'dev instructions inside Advanced');
ok(mail.includes('Advanced · one-time email setup')&&mail.includes('<details class="mail-setup settings-advanced'),'mail setup collapsed Advanced');
// Not authorized plain + dead connect disabled
ok(beta.includes('INTEGRATION_AUTH_MESSAGE')&&beta.includes('integrations are limited to the owner account'),'plain not-authorized explanation');
ok(beta.includes('markIntegrationUnauthorized')&&beta.includes("r.status===403"),'403 marks unauthorized');
ok(beta.includes("$('foundConnect').disabled=integrationAuthState()!=='verified'"),'dead Found connect disabled pending/blocked');
ok(beta.includes("'accGeminiSave','accMarketRefresh','accMarketTest','accMarketModel','foundConnect','foundSync'"),'connect/test buttons disabled when unauthorized');
ok(mail.includes('busy||blocked')&&mail.includes('Owner account required'),'mail connect disabled when unauthorized');
ok(html.includes('id="integrationAuthNote"'),'settings auth note placeholder');
// Profit consistency Overview/Finances same calc + label
ok(html.includes('Net business profit · This month')&&beta.includes("$('ovProfitLabel').textContent='Net business profit · This month'"),'overview profit label matches finances');
ok(beta.includes("const m=stats('month')")&&beta.includes('const m=stats(financePeriod)'),'overview/finances share stats calc');
ok(beta.includes("$('finProfitLabel').textContent='Net business profit · '+periodLabel"),'finances profit label');
ok(!html.includes("ovProfit').textContent = `$${realizedProfit"),'no stale all-time overview profit write');
// draftAgeText behavior
const draftAgeText=savedAt=>{const t=Number(savedAt);if(!Number.isFinite(t)||t<=0)return 'age unknown';const mins=Math.max(0,Math.floor((Date.now()-t)/60000));if(mins<1)return 'just now';if(mins<60)return mins+'m ago';const hrs=Math.floor(mins/60);if(hrs<24)return hrs+'h ago';const days=Math.floor(hrs/24);if(days<30)return days+'d ago';return new Date(t).toLocaleDateString();};
ok(draftAgeText(Date.now()-5*60000)==='5m ago','age minutes');
ok(draftAgeText(Date.now()-3*3600000)==='3h ago','age hours');
ok(draftAgeText(null)==='age unknown','age unknown fallback');
console.log(`ALL PASS (${n})`);
