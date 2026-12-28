// Optional rankings and authentication. Game writes stay with normal save flows.
import {copy} from './content.js';
import {ui} from './app-state.js';
import {$,modal,render,toast} from './app-ui.js';
import {esc,label} from './app-markup.js';
import {CATALOGUE,RULES_VERSION} from './engine.js';
import {DIFFICULTIES,OPPONENT_POLICY} from './tournament-difficulties.js';
import {FORMATS} from './tournament-formats.js';
import {RANKED_VERSION} from './ranked-protocol.js';
import {rankedState} from './ranked-run.js';
import {createLeaderboardClient} from './leaderboard-client.js';
import {canMutate,canLeaveSavedGame} from './app-storage.js';
import {endMatchReveal} from './app-reveal.js';
const c=copy.leaderboard;
let client,configurationError=false,sequence=0;
const view={account:null,config:null,versions:[],identity:null,format:'swiss',offset:0,board:null,busy:false,notice:'',error:'',accepted:null,rejected:null,uncertain:null};
const localIdentity=difficulty=>({difficulty,catalogueRelease:CATALOGUE.release,rulesVersion:RULES_VERSION,opponentPolicy:OPPONENT_POLICY,version:RANKED_VERSION});
const versionKey=v=>JSON.stringify([v.catalogueRelease,v.rulesVersion,v.opponentPolicy,v.version]);
function api(){
  if(!client){
    try{client=createLeaderboardClient({baseURL:document.querySelector('meta[name="leaderboard-api"]')?.content??'',storage:{
      getItem:key=>sessionStorage.getItem(key),setItem:(key,value)=>sessionStorage.setItem(key,value),removeItem:key=>sessionStorage.removeItem(key),
    },online:()=>navigator.onLine!==false});}catch{configurationError=true;client=createLeaderboardClient();}
  }
  return client;
}
// Only fixed copy is shown: codes from the server or a sign-in fragment select
// an own key, and anything else falls back to the generic message.
export function errorText(error){
  if(error?.code==='rate_limit'&&Number.isInteger(error.retryAfter)&&error.retryAfter>0)return c.rateLimitWait(error.retryAfter);
  return typeof error?.code==='string'&&Object.hasOwn(c.errors,error.code)?c.errors[error.code]:c.errors.unavailable;
}
// A local ranked run whose identity the server no longer issues can never be accepted.
const retiredRun=()=>!!(ui.state.ranked&&view.config&&versionKey(ui.state.ranked)!==versionKey(view.config));
function submission(){
  const ranked=ui.state.ranked;if(!ranked)return '';
  if(retiredRun())return `<p class="leaderboard-alert">${c.errors.retired} ${c.reload}</p>`;
  if(ui.state.phase!=='results')return '';
  const done=view.accepted===ranked.id||view.rejected===ranked.id,uncertain=view.uncertain===ranked.id;
  return `<button class="primary-button" data-action="leaderboard-submit" ${view.busy||done?'disabled':''}>${view.accepted===ranked.id?c.submitted:uncertain?c.check:c.submit}</button><p>${uncertain?c.uncertain:c.submitHelp}</p>`;
}
const cell=(full,short)=>`<span class="leaderboard-full">${full}</span><span class="leaderboard-short" aria-hidden="true">${short}</span>`;
function pages(){
  const board=view.board;if(!board?.entries.length)return `<div class="leaderboard-pages"><button class="text-button" data-action="leaderboard-retry" ${view.busy?'disabled':''}>${c.refresh}</button></div>`;
  const paged=view.offset>0||board.hasMore;
  return `<div class="leaderboard-pages"><p class="planning-note">${c.pageRange(view.offset+1,view.offset+board.entries.length)}</p>${paged?`<button class="secondary-button" data-action="leaderboard-previous" ${view.busy||!view.offset?'disabled':''}>${c.previous}</button><button class="secondary-button" data-action="leaderboard-next" ${view.busy||!board.hasMore||view.offset>=1000?'disabled':''}>${c.next}</button>`:''}<button class="text-button" data-action="leaderboard-retry" ${view.busy?'disabled':''}>${c.refresh}</button></div>`;
}
const versions=()=>[...new Map([localIdentity(view.identity.difficulty),...(view.config?[view.config]:[]),...view.versions].map(v=>[versionKey(v),v])).values()];
function markup(){
  if(!api().configured)return `<p role="status">${configurationError?c.errors.configuration:c.unconfigured}</p>`;
  const identity=view.identity,options=versions();
  const current=view.config&&versionKey(view.config)===versionKey(localIdentity(identity.difficulty)),paused=!!view.config?.startsPaused;
  return `<p class="dialog-lead">${c.help}</p>
    <div class="leaderboard-controls"><label for="leaderboard-difficulty">${copy.difficulty.label}</label>
    <select id="leaderboard-difficulty" data-leaderboard-control ${view.busy?'disabled':''}>${DIFFICULTIES.map(d=>`<option value="${d}" ${identity.difficulty===d?'selected':''}>${copy.difficulty.names[d]}</option>`).join('')}</select>
    <label for="leaderboard-version">${c.version}</label><select id="leaderboard-version" data-leaderboard-control ${view.busy?'disabled':''}>${options.map((v,i)=>`<option value="${i}" ${versionKey(v)===versionKey(identity)?'selected':''}>${esc(c.versionLabel(v.catalogueRelease.slice(0,12),v.version,v.rulesVersion))}</option>`).join('')}</select></div>
    <details class="leaderboard-versions"><summary>${c.versionDetails}</summary><p>${c.catalogue} <span>${esc(identity.catalogueRelease)}</span></p><p>${c.rules} <span>${esc(identity.rulesVersion)}</span></p><p>${c.field} <span>${esc(identity.opponentPolicy)} / ${identity.version}</span></p></details>
    <p id="leaderboard-notice" role="status">${esc(view.error||view.notice||(view.busy?c.loading:''))}</p>
    ${view.account?`<form id="leaderboard-name-form" class="leaderboard-account"><label for="leaderboard-name">${c.displayName}</label><input id="leaderboard-name" name="displayName" maxlength="30" required autocomplete="nickname" value="${esc(view.account.displayName)}"><button class="secondary-button" ${view.busy?'disabled':''}>${c.saveName}</button><button type="button" class="text-button" data-action="leaderboard-logout" ${view.busy?'disabled':''}>${c.signOut}</button></form>
      <div class="leaderboard-start"><label for="leaderboard-format">${c.newFormat}</label><select id="leaderboard-format" data-leaderboard-control ${view.busy?'disabled':''}>${FORMATS.map(f=>`<option value="${f.id}" ${view.format===f.id?'selected':''}>${copy.replay.formats[f.id]}</option>`).join('')}</select><button class="primary-button" data-action="leaderboard-start" ${view.busy||!current||paused?'disabled':''}>${c.start}</button></div>${view.config&&!current&&!retiredRun()?`<p class="leaderboard-alert">${c.errors.version_changed} ${c.reload}</p>`:paused?`<p class="leaderboard-alert">${c.errors.starts_paused}</p>`:''}
      ${submission()}`:
      `<button class="primary-button" data-action="leaderboard-login" ${view.busy?'disabled':''}>${c.signIn(esc(view.config?.provider??'GitHub'))}</button><p>${c.signInHelp}</p>`}
    <div class="leaderboard-scroll" tabindex="0" role="region" aria-label="${c.title}"><table class="leaderboard-table"><thead><tr>${c.columns.map((text,i)=>`<th scope="col" class="leaderboard-col-${i}">${cell(text,c.columnsShort[i])}</th>`).join('')}</tr></thead><tbody>${view.board?.entries.map((row,i)=>{
      const format=copy.replay.formats[row.format]??esc(row.format);
      return `<tr><td>${view.offset+i+1}</td><th scope="row">${esc(row.displayName)}<span class="leaderboard-row-format">${format}</span></th><td>${row.mp}</td><td>${row.wins}</td><td>${row.rank}</td><td>${label(row.sb)}</td><td>${label(row.bp)}</td><td class="leaderboard-col-7">${format}</td></tr>`;}).join('')??''}</tbody></table></div>
    ${view.board&&!view.board.entries.length?`<p>${c.empty}</p>`:''}<p class="planning-note">${c.order}</p>
    ${pages()}`;
}
function update(){const target=$('#leaderboard-content');if(target)target.innerHTML=markup();}
async function load(){
  const run=++sequence;view.busy=true;view.error='';update();
  try{
    const [config,history,account]=await Promise.allSettled([api().config(),api().versions(),api().session()?api().account():Promise.resolve(null)]);
    if(run!==sequence)return;
    if(config.status==='fulfilled')view.config=config.value;else throw config.reason;
    if(history.status==='fulfilled')view.versions=history.value.versions;
    view.account=account.status==='fulfilled'?account.value:null;
    const board=await api().board(view.identity,view.offset);if(run!==sequence)return;view.board=board;
    if(view.account&&ui.state.ranked&&ui.state.phase==='results'&&!retiredRun()){
      try{
        const status=await api().status(ui.state.ranked.id);
        if(status.status==='accepted'){view.accepted=status.id;view.uncertain=null;view.notice=c.accepted(status.summary.mp,status.rank);}
        if(status.status==='rejected'){view.rejected=status.id;view.uncertain=null;view.notice=c.errors.rejected;}
      }catch{}
    }
  }catch(error){if(run===sequence)view.error=errorText(error);}
  finally{if(run===sequence){view.busy=false;update();}}
}
export async function leaderboardView(){
  view.identity??=localIdentity(ui.state.difficulty);view.format=ui.state.format??'swiss';
  modal(`<h2 id="dialog-title">${c.title}</h2><div id="leaderboard-content"></div>`,true);update();
  if(api().configured)await load();
}
export async function initializeLeaderboard(){
  const params=new URLSearchParams(location.hash.slice(1));
  if(params.has('leaderboard_error')){
    // A sign-in route failed and returned here. Show its fixed copy, then the rankings.
    history.replaceState(null,'',`${location.pathname}${location.search}`);
    toast(errorText({code:params.get('leaderboard_error'),retryAfter:Number(params.get('retry_after'))||null}));
    await leaderboardView();return;
  }
  if(!params.has('leaderboard_login'))return;
  const callback=location.href;history.replaceState(null,'',`${location.pathname}${location.search}`);
  try{await api().finishSignIn(callback);toast(c.signedIn);await leaderboardView();}catch(error){toast(errorText(error));}
}
export function rankedStamp(){
  if(!ui.state.ranked)return '';
  return `<aside class="ranked-stamp"><strong>${c.ranked}</strong><span>${c.seed(ui.state.ranked.seed)}</span><button class="text-button" data-action="leaderboard">${ui.state.phase==='results'?c.resultAction:c.title} ↗</button></aside>`;
}
export async function leaderboardEvent(action,target){
  if(view.busy)return;
  if(action==='leaderboard-filter'){
    if(target.id==='leaderboard-format'){view.format=target.value;return;}
    if(target.id==='leaderboard-difficulty'&&DIFFICULTIES.includes(target.value))view.identity={...view.identity,difficulty:target.value};
    if(target.id==='leaderboard-version'){const selected=versions()[Number(target.value)];if(selected)view.identity={...selected,difficulty:view.identity.difficulty};}
    view.offset=0;view.board=null;await load();$(`#${target.id}`)?.focus({preventScroll:true});return;
  }
  if(action==='leaderboard-start'){
    if(!canMutate())return;
    $('#leaderboard-content').innerHTML=`<p>${c.replace}</p><p>${c.replaceHelp}</p><button class="primary-button" data-action="leaderboard-confirm">${c.start}</button><button class="secondary-button" data-action="leaderboard-retry">${c.keep}</button>`;return;
  }
  view.busy=true;view.error='';view.notice='';update();
  try{
    if(action==='leaderboard-login'){
      if(ui.backupBlocked||ui.storageFailed||!canMutate())throw {code:'auth_save'};
      await ui.saveStore?.flush();
      const url=await api().signInURL(location.href);
      if(!canLeaveSavedGame())throw {code:'auth_save'};
      window.location.assign(url);return;
    }
    if(action==='leaderboard-logout'){await api().signOut();view.account=null;}
    if(action==='leaderboard-name'){view.account=await api().rename(target.elements.namedItem('displayName')?.value??$('#leaderboard-name').value);view.notice=c.nameSaved;}
    if(action==='leaderboard-confirm'){
      if(!canMutate())return;
      const previous=ui.state,ticket=await api().start(localIdentity(view.identity.difficulty),view.format);
      if(ui.state!==previous||!canMutate())return;
      endMatchReveal();ui.state=rankedState(ticket,previous.mode,previous.teamName);ui.selectedSlot=0;ui.swapSlot=null;ui.selectedRound=null;ui.view='matches';
      view.accepted=null;view.rejected=null;view.uncertain=null;$('#dialog').close();render();window.scrollTo({top:0,behavior:'auto'});toast(c.started);return;
    }
    if(action==='leaderboard-submit'){
      const ranked=ui.state.ranked;if(!ranked||ui.state.phase!=='results'||retiredRun())return;
      let result;
      try{
        // After a lost reply, check the account-bound run before posting again.
        if(view.uncertain===ranked.id){
          result=await api().status(ranked.id);
          if(result.status==='rejected'){
            view.rejected=ranked.id;view.uncertain=null;throw {code:'rejected'};
          }
        }
        if(!result||result.status==='issued')result=await api().submit(ranked);
      }catch(error){
        // A lost response may follow an accepted submission; the next attempt checks it.
        if(['unavailable','timeout','offline'].includes(error.code))view.uncertain=ranked.id;
        if(error.code==='version_changed')throw {code:'retired'};
        if(error.code==='invalid_replay')view.rejected=ranked.id;
        if(error.code!=='duplicate')throw error;
        result=await api().status(ranked.id);
        if(result.status==='rejected'){view.rejected=ranked.id;view.uncertain=null;throw {code:'rejected'};}
        if(result.status!=='accepted')throw error;
      }
      view.accepted=result.id;view.uncertain=null;view.notice=c.accepted(result.summary.mp,result.rank);
      view.identity={...ranked};view.offset=0;view.board=await api().board(view.identity);
    }
    if(action==='leaderboard-next'||action==='leaderboard-previous')view.offset+=action==='leaderboard-next'?50:-50;
  }catch(error){view.error=errorText(error);}
  finally{view.busy=false;update();if(action==='leaderboard-name')$('#leaderboard-name')?.focus({preventScroll:true});}
  if(['leaderboard-retry','leaderboard-next','leaderboard-previous'].includes(action)){
    await load();
    // Keep keyboard focus on the paging control, or on the table if it is now disabled.
    const control=$(`[data-action="${action}"]`);
    (control&&!control.disabled?control:$('.leaderboard-scroll'))?.focus({preventScroll:true});
  }
}
