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
const view={account:null,config:null,versions:[],identity:null,format:'swiss',offset:0,board:null,busy:false,notice:'',error:'',accepted:null};
const localIdentity=difficulty=>({difficulty,catalogueRelease:CATALOGUE.release,rulesVersion:RULES_VERSION,opponentPolicy:OPPONENT_POLICY,version:RANKED_VERSION});
const versionKey=v=>JSON.stringify([v.catalogueRelease,v.rulesVersion,v.opponentPolicy,v.version]);
function api(){
  if(!client){
    try{client=createLeaderboardClient({baseURL:document.querySelector('meta[name="leaderboard-api"]')?.content??'',storage:{
      getItem:key=>sessionStorage.getItem(key),setItem:(key,value)=>sessionStorage.setItem(key,value),removeItem:key=>sessionStorage.removeItem(key),
    }});}catch{configurationError=true;client=createLeaderboardClient();}
  }
  return client;
}
const errorText=error=>c.errors[error?.code]??c.errors.unavailable;
const versions=()=>[...new Map([localIdentity(view.identity.difficulty),...(view.config?[view.config]:[]),...view.versions].map(v=>[versionKey(v),v])).values()];
function markup(){
  if(!api().configured)return `<p role="status">${configurationError?c.errors.configuration:c.unconfigured}</p>`;
  const identity=view.identity,options=versions();
  const current=view.config&&versionKey(view.config)===versionKey(localIdentity(identity.difficulty));
  return `<p class="dialog-lead">${c.help}</p>
    <div class="leaderboard-controls"><label for="leaderboard-difficulty">${copy.difficulty.label}</label>
    <select id="leaderboard-difficulty" data-leaderboard-control ${view.busy?'disabled':''}>${DIFFICULTIES.map(d=>`<option value="${d}" ${identity.difficulty===d?'selected':''}>${copy.difficulty.names[d]}</option>`).join('')}</select>
    <label for="leaderboard-version">${c.version}</label><select id="leaderboard-version" data-leaderboard-control ${view.busy?'disabled':''}>${options.map((v,i)=>`<option value="${i}" ${versionKey(v)===versionKey(identity)?'selected':''}>${esc(c.versionLabel(v.catalogueRelease.slice(0,12),v.version,v.rulesVersion))}</option>`).join('')}</select></div>
    <details class="leaderboard-versions"><summary>${c.versionDetails}</summary><p>${c.catalogue} <span>${esc(identity.catalogueRelease)}</span></p><p>${c.rules} <span>${esc(identity.rulesVersion)}</span></p><p>${c.field} <span>${esc(identity.opponentPolicy)} / ${identity.version}</span></p></details>
    <p id="leaderboard-notice" role="status">${esc(view.error||view.notice||(view.busy?c.loading:''))}</p>
    ${view.account?`<form id="leaderboard-name-form" class="leaderboard-account"><label for="leaderboard-name">${c.displayName}</label><input id="leaderboard-name" name="displayName" maxlength="30" required autocomplete="nickname" value="${esc(view.account.displayName)}"><button class="secondary-button" ${view.busy?'disabled':''}>${c.saveName}</button><button type="button" class="text-button" data-action="leaderboard-logout" ${view.busy?'disabled':''}>${c.signOut}</button></form>
      <div class="leaderboard-start"><label for="leaderboard-format">${c.newFormat}</label><select id="leaderboard-format" data-leaderboard-control ${view.busy?'disabled':''}>${FORMATS.map(f=>`<option value="${f.id}" ${view.format===f.id?'selected':''}>${copy.replay.formats[f.id]}</option>`).join('')}</select><button class="primary-button" data-action="leaderboard-start" ${view.busy||!current?'disabled':''}>${c.start}</button></div>${!current?`<p>${c.errors.version_changed}</p>`:''}
      ${ui.state.ranked&&ui.state.phase==='results'?`<button class="primary-button" data-action="leaderboard-submit" ${view.busy||view.accepted===ui.state.ranked.id?'disabled':''}>${view.accepted===ui.state.ranked.id?c.submitted:c.submit}</button><p>${c.submitHelp}</p>`:''}`:
      `<button class="primary-button" data-action="leaderboard-login" ${view.busy?'disabled':''}>${c.signIn(esc(view.config?.provider??'GitHub'))}</button><p>${c.signInHelp}</p>`}
    <div class="leaderboard-scroll" tabindex="0" role="region" aria-label="${c.title}"><table class="leaderboard-table"><thead><tr>${c.columns.map(text=>`<th scope="col">${text}</th>`).join('')}</tr></thead><tbody>${view.board?.entries.map((row,i)=>`<tr><td>${view.offset+i+1}</td><th scope="row">${esc(row.displayName)}</th><td>${row.mp}</td><td>${row.wins}</td><td>${row.rank}</td><td>${label(row.sb)}</td><td>${label(row.bp)}</td><td>${copy.replay.formats[row.format]??esc(row.format)}</td></tr>`).join('')??''}</tbody></table></div>
    ${view.board&&!view.board.entries.length?`<p>${c.empty}</p>`:''}<p class="planning-note">${c.order}</p>
    <div class="leaderboard-pages"><button class="secondary-button" data-action="leaderboard-previous" ${view.busy||!view.offset?'disabled':''}>${c.previous}</button><button class="secondary-button" data-action="leaderboard-next" ${view.busy||!view.board?.hasMore||view.offset>=1000?'disabled':''}>${c.next}</button><button class="text-button" data-action="leaderboard-retry" ${view.busy?'disabled':''}>${c.refresh}</button></div>`;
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
    if(view.account&&ui.state.ranked&&ui.state.phase==='results'){
      try{const status=await api().status(ui.state.ranked.id);if(status.status==='accepted'){view.accepted=status.id;view.notice=c.accepted(status.summary.mp,status.rank);}}catch{}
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
  if(!new URLSearchParams(location.hash.slice(1)).has('leaderboard_login'))return;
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
      view.accepted=null;$('#dialog').close();render();window.scrollTo({top:0,behavior:'auto'});toast(c.started);return;
    }
    if(action==='leaderboard-submit'){
      const ranked=ui.state.ranked;if(!ranked||ui.state.phase!=='results')return;
      let result;
      try{result=await api().submit(ranked);}catch(error){if(error.code!=='duplicate')throw error;result=await api().status(ranked.id);if(result.status!=='accepted')throw error;}
      view.accepted=result.id;view.notice=c.accepted(result.summary.mp,result.rank);
      view.identity={...ranked};view.offset=0;view.board=await api().board(view.identity);
    }
    if(action==='leaderboard-next'||action==='leaderboard-previous')view.offset+=action==='leaderboard-next'?50:-50;
  }catch(error){view.error=errorText(error);}
  finally{view.busy=false;update();if(action==='leaderboard-name')$('#leaderboard-name')?.focus({preventScroll:true});}
  if(['leaderboard-retry','leaderboard-next','leaderboard-previous'].includes(action))await load();
}
