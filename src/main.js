/* OURO E PRATA V264 — OCULTAR TRANSFERIR ATLETAS PARA O PÚBLICO. Base: V263. */
/* OURO E PRATA V254 — CAMPEONAMENTO ENCERRADO: TODAS AS FUNÇÕES VISÍVEIS PARA CONSULTA; BLOQUEADAS SOMENTE INCLUSÕES, ALTERAÇÕES E EXCLUSÕES. Base: V239. Transferência entre campeonatos com vínculo automático da seleção correspondente. */
import { createClient } from '@supabase/supabase-js'
import './style.css'
import logoOuroPrata from './logo_ouro_prata.jpg'
import logoCopaNacoes from './logo_copa_das_nacoes_diamante.png'

const SUPABASE_URL = 'https://kfsxzpyzohcvzlsfvtyx.supabase.co'
const SUPABASE_KEY = 'sb_publishable_A0uWsabYDmYB4sbMtUMgdA_3wu_PFTD'
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)
const app = document.querySelector('#app')

const state = {
  tab: 'dashboard', competition: null, competitions: [], matches: [], teams: [], players: [], referees: [], groups: [], athleteParticipation: [], athleteControlReferenceDate: '2027-12-31', athleteCategoryRanges: {prata:{from:'',to:''},ouro:{from:'',to:''},diamante:{from:'',to:''}},
  selectedMatch: null, liveFunction: 'jogo', events: [], allEvents: [], lineups: [], votes: [], sponsors: [], financeEntries: [], financeCategories: [], media: [], session: null, profile: null, editingEventId: null,
  reportType: null, reportMatchId: null, siteAccessCount: 0, moderator: null, moderatorRequests: [], publicVotes: [], matchVotingConfigs: [], matchPublicVotes: [], selectionConfigs: [], selectionBallots: [], copaSelectionEligibility: [], copaSelectionPublicCandidates: [],
  pendingLineup: {}, lineupDirty: false, matchStartLineupMatchId: null, matchStartLineup: {},
  authMode: 'login', loading: false, youtubeStream: null, youtubeRequests: [], timerStartedAt: null, timerHalf: null, timerInterval: null, eventClockSeconds: 0, eventHalf: '1T', eventType: 'gol', eventTimerStartedAt: null, eventTimerInterval: null, editingSubId: null
}

const esc = (v='') => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]))
const flag = n => {
  const key = String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
  const codes = {
    argentina:'ar', brasil:'br', chile:'cl', colombia:'co', equador:'ec', paraguai:'py', uruguai:'uy', venezuela:'ve',
    'africa do sul':'za', argelia:'dz', camaroes:'cm', egito:'eg', gana:'gh', marrocos:'ma', nigeria:'ng', senegal:'sn'
  }
  const code = codes[key]
  return code
    ? `<img class="team-flag" src="https://flagcdn.com/w40/${code}.png" alt="Bandeira de ${esc(n)}" title="${esc(n)}" loading="eager" decoding="async" onerror="this.style.display='none'">`
    : '⚽'
}
const teamName = id => state.teams.find(t => t.id === id)?.name || '—'
const playerName = id => { const p=state.players.find(x=>x.id===id); return p ? (p.full_name||p.name||'—') : '—' }
const fmtDate = v => v ? new Date(v).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}) : '—'
const ADMIN_EMAIL = 'copadasnacoesouroeprata@gmail.com'
const canOperate = () => !!state.session && ['admin','organizador','arbitro','operador'].includes(state.profile?.role)
const getLineupStarterOverflowTeams = () => {
  if(state.tab!=='ao_vivo' || !state.selectedMatch) return []
  const teams = [...document.querySelectorAll('.lineupteam[data-lineup-team]')]
  return teams.map(teamEl => {
    const count = [...teamEl.querySelectorAll('[data-lineup-status]')].filter(b => b.dataset.status==='titular').length
    return {teamId:teamEl.dataset.lineupTeam, count}
  }).filter(x => x.count > 11)
}
const validateLineupStarterLimit = () => {
  const invalid = getLineupStarterOverflowTeams()
  if(!invalid.length) return true
  alert('FAVOR CONFERIR O NÚMERO DE TITULARES')
  return false
}
const hasUnsavedLineupChanges = () => state.tab==='ao_vivo' && !!state.selectedMatch && !!state.lineupDirty
const confirmLeaveLineup = async () => {
  if(!validateLineupStarterLimit()) return false
  if(!hasUnsavedLineupChanges()) return true
  const save=await askConfirm('Existem alterações na Súmula / Escalação que ainda não foram salvas.\n\nDeseja SALVAR as alterações antes de sair?')
  if(save){
    const saved=await saveLineup()
    return saved===true
  }
  const discard=await askConfirm('As alterações ainda não foram salvas. Confirma sair e DESCARTAR essas alterações?')
  if(!discard)return false
  state.lineupDirty=false
  return true
}
const navigateFromLive = async (tab, reportType=null) => {
  if(state.tab===tab && state.reportType===reportType) return true
  if(!(await confirmLeaveLineup())) return false
  state.tab=tab; state.reportType=reportType; if(tab==='ao_vivo')armLiveBackGuard(); render(); return true
}
const changeLiveFunction = async nextFunction => {
  if(state.liveFunction===nextFunction)return
  if(!(await confirmLeaveLineup()))return
  state.liveFunction=nextFunction
  render()
}
window.addEventListener('beforeunload', e=>{saveLiveRuntimeState();if(hasUnsavedLineupChanges()){e.preventDefault();e.returnValue=''}})
// V220: cria uma entrada de histórico enquanto o jogo ao vivo está aberto.
// Isso captura o botão Voltar do Android/Chrome (seta inferior do tablet),
// que não dispara keydown Escape.
let liveBackGuardArmed=false, liveBackPromptPending=false, allowLiveBackOnce=false
const armLiveBackGuard=()=>{
  if(state.tab!=='ao_vivo' || !state.selectedMatch || liveBackGuardArmed) return
  try{
    // Entrada sentinela no histórico: o Voltar do Android/Chrome gera popstate
    // antes de abandonar a tela do jogo, inclusive em tablets sem tecla Escape.
    history.pushState({...(history.state||{}),__ouroPrataLiveGuard:true,guardAt:Date.now()},document.title,location.href)
    liveBackGuardArmed=true
  }catch(err){console.warn('Não foi possível ativar a proteção do botão Voltar.',err)}
}
window.addEventListener('popstate',async()=>{
  if(state.tab!=='ao_vivo'){liveBackGuardArmed=false;return}
  if(allowLiveBackOnce){allowLiveBackOnce=false;liveBackGuardArmed=false;return}
  // Sem alterações pendentes, deixa o botão Voltar funcionar normalmente.
  if(!hasUnsavedLineupChanges()){liveBackGuardArmed=false;return}
  // Com alterações pendentes, restaura a sentinela ANTES de abrir a confirmação.
  try{
    history.pushState({...(history.state||{}),__ouroPrataLiveGuard:true,guardAt:Date.now()},document.title,location.href)
    liveBackGuardArmed=true
  }catch(err){console.warn('Falha ao restaurar proteção de navegação.',err)}
  if(liveBackPromptPending)return
  liveBackPromptPending=true
  try{
    const mayLeave=await confirmLeaveLineup()
    if(mayLeave){allowLiveBackOnce=true;history.back()}
  }finally{liveBackPromptPending=false}
})
window.addEventListener('pageshow',()=>{
  // Reativa a sentinela quando o navegador restaura a aplicação pelo cache do tablet.
  if(state.tab==='ao_vivo' && state.selectedMatch){liveBackGuardArmed=false;armLiveBackGuard()}
})
// V219: mantém também o tratamento da tecla Escape em teclados físicos.
window.addEventListener('keydown', async e=>{
  if(e.key!=='Escape' || !hasUnsavedLineupChanges()) return
  if(document.querySelector('#confirmModal')) { e.preventDefault(); e.stopImmediatePropagation(); return }
  e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation()
  await confirmLeaveLineup()
}, true)

const isAdmin = () => !!state.session && String(state.session.user?.email||'').trim().toLowerCase()===ADMIN_EMAIL && state.profile?.role==='admin'
// V235: campeonato encerrado fica somente para consulta de Arquivos e Relatórios.
const isCompetitionClosed = () => String(state.competition?.status||'').toLowerCase()==='completed';
const guardClosedCompetition = (action='realizar esta operação') => {
  if(!isCompetitionClosed()) return true;
  toast(`Campeonato encerrado: ${action} está bloqueado. Somente Arquivos e Relatórios permanecem disponíveis.`, 'error');
  return false;
};

// V238: bloqueio reforçado também para reabrir jogos, alterar status, configurar grupos/fases e excluir cadastros.
// V238: bloqueio centralizado de abertura de formulários e de qualquer operação
// de inclusão, alteração ou exclusão quando o campeonato estiver encerrado.
const CLOSED_MUTATION_SELECTOR = [
  '[data-crud]','[data-edit-crud]','[data-delete-crud]','[data-save-crud]',
  '[data-new-competition]','[data-edit-competition]','[data-save-competition]',
  '[data-configure-competition]','[data-phase-add]','[data-phase-save]','[data-phase-remove]',
  '[data-sponsor-new]','[data-sponsor-edit]','[data-sponsor-delete]','[data-sponsor-save]',
  '[data-media-new]','[data-media-delete]','[data-media-save]','[data-media-approve]','[data-media-reject]',
  '[data-fin-cat-add]','[data-fin-cat-edit]','[data-fin-cat-delete]','[data-finance-save]','[data-finance-delete]',
  '[data-game-event-edit]','[data-game-event-delete]','[data-game-reg-edit]','[data-game-reg-delete]',
  '[data-event-edit]','[data-event-delete]','[data-event-save]','[data-event-update]',
  '[data-delete-match]','[data-reopen-match]','[data-not-started]',
  '[data-generate-groups]','[data-generate-groups-confirm]','[data-open-match-agenda]',
  '[data-new-phase]','[data-phase-save]','[data-phase-delete]','[data-group-edit]','[data-group-save]','[data-group-delete]',
  '[data-save-group]','[data-configure-groups]','[data-group-configure]','[data-match-agenda-save]',
  '[data-save-match-shirt]','[data-lineup-status]','[data-lineup-present]',
  '[data-copa-submit]','[data-copa-eligible]','[data-voting-config-save]','[data-match-voting-save]',
  '[data-youtube-approve]','[data-youtube-reject]','[data-youtube-delete]'
].join(',');
if(!window.__ouroClosedCompetitionMutationGuard){
  window.__ouroClosedCompetitionMutationGuard=true;
  document.addEventListener('click',ev=>{
    if(!isCompetitionClosed())return;
    const target=ev.target instanceof Element?ev.target:null;
    if(!target)return;
    const control=target.closest(CLOSED_MUTATION_SELECTOR);
    if(!control || control.closest('[data-reopen-competition-config]'))return;
    ev.preventDefault();ev.stopPropagation();ev.stopImmediatePropagation();
    guardClosedCompetition('a abertura de formulários e as inclusões, alterações ou exclusões');
  },true);
  document.addEventListener('submit',ev=>{
    if(!isCompetitionClosed())return;
    ev.preventDefault();ev.stopPropagation();ev.stopImmediatePropagation();
    guardClosedCompetition('o envio de formulários e as inclusões, alterações ou exclusões');
  },true);
}

const isModerator = () => !!state.session && !!state.moderator?.approved
const canLiveOperate = () => canOperate() || (isModerator() && state.selectedMatch?.status!=='encerrado')
const roleLabel = r => ({admin:'Administrador',organizador:'Organizador',arbitro:'Árbitro',operador:'Operador',moderador:'Moderador',publico:'Público'})[r] || 'Público'
const cat = v => ({
  ouro: 'Ouro',
  prata: 'Prata',
  diamante: 'Diamante'
}[String(v || '').trim().toLowerCase()] || String(v || '—'))

const age = v => {
  if (!v) return '—'
  const d = new Date(String(v).slice(0,10) + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return '—'
  const n = new Date()
  let a = n.getFullYear() - d.getFullYear()
  const md = n.getMonth() - d.getMonth()
  if (md < 0 || (md === 0 && n.getDate() < d.getDate())) a--
  return a >= 0 ? String(a) : '—'
}

async function loadProfile(session){
  if(!session) return null
  const profileRes = await supabase.from('profiles').select('id,full_name,role,phone,created_at').eq('id', session.user.id).maybeSingle()
  if(profileRes.data) return profileRes.data
  const rpcRes = await supabase.rpc('get_my_profile')
  if(!rpcRes.error && Array.isArray(rpcRes.data) && rpcRes.data.length) return rpcRes.data[0]
  console.warn('Não foi possível carregar o perfil do usuário.', {
    userId: session.user.id,
    profileError: profileRes.error?.message || null,
    rpcError: rpcRes.error?.message || null
  })
  return null
}

async function loadModeratorData(){
  state.moderator=null
  state.moderatorRequests=[]
  if(!state.session)return
  try{
    const own=await supabase.from('moderators').select('id,user_id,username,approved,created_at,approved_at').eq('user_id',state.session.user.id).maybeSingle()
    if(own.data) state.moderator=own.data
    if(isAdmin()){
      const all=await supabase.from('moderators').select('id,user_id,username,approved,created_at,approved_at').order('created_at',{ascending:false})
      if(!all.error) state.moderatorRequests=all.data||[]
    }
  }catch(e){console.warn('Tabela de moderadores ainda não configurada no Supabase.',e)}
}

async function updateSiteAccessCount(){
  try{
    const key='ouro_prata_site_access_registered'
    const alreadyRegistered=sessionStorage.getItem(key)==='1'
    const res=alreadyRegistered
      ? await supabase.rpc('get_site_access_count')
      : await supabase.rpc('increment_site_access')
    if(!res.error && res.data!==null && res.data!==undefined){
      state.siteAccessCount=Number(res.data)||0
      if(!alreadyRegistered) sessionStorage.setItem(key,'1')
    }
  }catch(e){
    console.warn('Não foi possível atualizar o contador de acessos.',e)
  }
}

async function load(){
  // V53: mantém a aba atual após atualizar/recarregar a página.
  const validTabs=['dashboard','campeonatos','jogos','ao_vivo','times','atletas','arbitragem','grupos','classificacao','patrocinadores','financeiro','midia','relatorios','votacao','selecao_copa','banco_dados','moderadores','inscricoes_jogos','qrcode_votacao'];
  const requestedTab=new URLSearchParams(window.location.search).get('aba');
  const savedTab=localStorage.getItem('ouro_prata_active_tab_v53');
  const savedReportType=localStorage.getItem('ouro_prata_report_type_v53');
  const savedMatchId=localStorage.getItem('ouro_prata_selected_match_v53');
  if(requestedTab && validTabs.includes(requestedTab)) state.tab=requestedTab;
  else if(savedTab && validTabs.includes(savedTab)) state.tab=savedTab;
  if(state.tab==='relatorios' && savedReportType) state.reportType=savedReportType;
  state.loading=true
  await updateSiteAccessCount()
  const sessionRes=await supabase.auth.getSession(); state.session=sessionRes.data.session
  if(state.session){
    const userRes=await supabase.auth.getUser()
    if(userRes.error||!userRes.data.user){await supabase.auth.signOut();state.session=null;state.profile=null}
    else{state.session={...state.session,user:userRes.data.user};state.profile=await loadProfile(state.session);await loadModeratorData()}
  } else {state.profile=null;state.moderator=null;state.moderatorRequests=[]}
  // V263: QR Code do Site e Inscrições de Jogos ficam restritos a usuários autorizados.
  if(!canOperate() && ['qrcode','inscricoes_jogos'].includes(state.tab)) state.tab='dashboard'
  const cr=await supabase.from('competitions').select('*').order('season',{ascending:false}).order('created_at',{ascending:false})
  state.competitions=cr.data||[]
  if(!state.competitions.length){state.competition=null;state.matches=[];state.teams=[];state.players=[];state.groups=[];state.sponsors=[];state.media=[];state.allEvents=[];state.loading=false;render();return}
  const saved=localStorage.getItem('ouro_prata_competition_id')
  // V159: mantém o campeonato que o usuário estava consultando.
  // O campeonato Ativo só é usado como padrão quando ainda não existe uma seleção salva.
  const savedCompetition=state.competitions.find(x=>String(x.id)===String(saved))
  const activeCompetition=state.competitions.find(x=>String(x.status||'').trim().toLowerCase()==='active')
  state.competition=savedCompetition||activeCompetition||state.competitions[0]
  await loadCompetitionData();
  if(state.tab==='ao_vivo' && savedMatchId){
    await loadMatchDetails(savedMatchId,false);
  }
  await loadYoutubeStreams(); if(state.tab==='inscricoes_jogos') await refreshGameRegistrationView(true); state.loading=false; render()
}

async function loadCompetitionData(){
  if(!state.competition)return
  localStorage.setItem('ouro_prata_competition_id',state.competition.id)
  state.selectedMatch=null; state.events=[]; state.lineups=[]; state.votes=[]; state.publicVotes=[]
  const cid=state.competition.id
  const categoryRangeResult=await supabase.from('competition_athlete_category_ranges').select('*').eq('competition_id',cid).maybeSingle();
  if(!categoryRangeResult.error && categoryRangeResult.data){
    const r=categoryRangeResult.data;
    state.athleteCategoryRanges={prata:{from:r.prata_from_year??'',to:r.prata_to_year??''},ouro:{from:r.ouro_from_year??'',to:r.ouro_to_year??''},diamante:{from:r.diamante_from_year??'',to:r.diamante_to_year??''}};
  } else if(categoryRangeResult.error) console.warn('Faixas de categoria ainda não configuradas ou tabela indisponível:',categoryRangeResult.error.message);
  const [mr,tr,gr,sr,mdr,rr]=await Promise.all([
    supabase.from('matches').select('*').eq('competition_id',cid),
    supabase.from('teams').select('*').eq('competition_id',cid),
    supabase.from('groups').select('*').eq('competition_id',cid).order('position',{ascending:true}),
    supabase.from('sponsors').select('*').eq('competition_id',cid),
    supabase.from('media_files').select('*').eq('competition_id',cid).order('created_at',{ascending:false}),
    supabase.from('referees').select('*')
  ])
  state.matches=mr.data||[]; state.teams=tr.data||[]; state.groups=gr.data||[]; state.sponsors=sr.data||[]; state.media=mdr.data||[]; state.referees=rr.data||[]
  state.financeEntries=[];
  if(isAdmin()){
    const fr=await supabase.from('competition_finance_entries').select('*').eq('competition_id',cid).order('entry_date',{ascending:false}).order('created_at',{ascending:false});
    if(!fr.error) state.financeEntries=fr.data||[];
    else console.warn('Não foi possível carregar o financeiro da competição:',fr.error.message);
    const fc=await supabase.from('competition_finance_categories').select('*').eq('competition_id',cid).order('name',{ascending:true});
    if(!fc.error) state.financeCategories=fc.data||[];
    else { state.financeCategories=[]; console.warn('Não foi possível carregar as categorias financeiras:',fc.error.message); }
  } else { state.financeCategories=[]; }
  const tids=state.teams.map(x=>x.id)
  const playerSource=isAdmin()?'players':'players_public';
  let pr={data:[]};
  if(tids.length){
    const linked=await supabase.from(playerSource).select('*').in('team_id',tids);
    if(linked.error)console.warn('Falha ao carregar atletas vinculados:',linked.error.message);
    pr.data=linked.data||[];
  }
  // Atletas transferidos aguardando vínculo aparecem no cadastro do campeonato para o administrador.
  if(isAdmin()){
    const pending=await supabase.from('players').select('*').is('team_id',null).eq('competition_id',state.competition.id);
    if(!pending.error){
      const ids=new Set((pr.data||[]).map(x=>String(x.id)));
      pr.data=[...(pr.data||[]),...(pending.data||[]).filter(x=>!ids.has(String(x.id)))];
    } else console.warn('Falha ao carregar atletas aguardando seleção:',pending.error.message);
  }
  state.players=pr.data||[]
  const participationResult=await supabase.from('competition_athlete_participation').select('player_id,participates').eq('competition_id',cid);
  state.athleteParticipation=participationResult.error?[]:(participationResult.data||[]);
  if(participationResult.error)console.warn('Não foi possível carregar a participação dos atletas:',participationResult.error.message);
  const mids=state.matches.map(x=>x.id)
  const [er,lr]=await Promise.all([
    mids.length?supabase.from('match_events').select('*').in('match_id',mids).order('created_at',{ascending:true}):Promise.resolve({data:[]}),
    mids.length?supabase.from('match_lineups').select('*').in('match_id',mids):Promise.resolve({data:[]})
  ]);
  state.allEvents=er.data||[];
  // Carrega as escalações de todas as partidas também na entrada pelo menu Votação.
  // Antes, as escalações só eram carregadas ao abrir cada partida em Jogo ao vivo.
  state.lineups=lr.data||[];
  const [vr,mvc,mvv]=await Promise.all([
    supabase.rpc('get_championship_vote_counts',{p_competition_id:cid}),
    supabase.from('match_voting_configs').select('*').eq('competition_id',cid),
    (mids.length?supabase.from('match_public_votes').select('match_id,player_id,team_id').in('match_id',mids):Promise.resolve({data:[],error:null}))
  ]);
  state.publicVotes=vr.error?[]:(vr.data||[]);
  state.matchVotingConfigs=mvc.error?[]:(mvc.data||[]);
  state.matchPublicVotes=mvv.error?[]:(mvv.data||[]);
  const [sc,sb,se]=await Promise.all([
    supabase.from('copa_selection_configs').select('*').eq('competition_id',cid),
    supabase.from('copa_selection_ballots').select('selection_type,player_ids,device_id,created_at').eq('competition_id',cid),
    supabase.from('copa_selection_eligible_players').select('selection_type,player_id,enabled').eq('competition_id',cid)
  ]);
  state.selectionConfigs=sc.error?[]:(sc.data||[]);
  state.selectionBallots=sb.error?[]:(sb.data||[]);
  state.copaSelectionEligibility=se.error?[]:(se.data||[]);if(se.error)console.warn('V223: lista de elegibilidade da Seleção da Copa não foi carregada; votação pública usará os atletas cadastrados nas categorias correspondentes.',se.error.message);
  const publicEligible=await supabase.rpc('get_public_copa_selection_candidates',{p_competition_id:cid});
  state.copaSelectionPublicCandidates=publicEligible.error?[]:(publicEligible.data||[]);
  if(publicEligible.error)console.error('V229: falha ao carregar atletas aptos para votação pública:',publicEligible.error.message);
  syncVotingResetState();
  state.matches.sort((x,y)=>new Date(x.scheduled_at||0)-new Date(y.scheduled_at||0))
  // Garante que a Final exista assim que as duas semifinais forem cadastradas.
  await ensureFinalMatch();
  await ensureThirdPlaceMatch();
  await syncKnockoutBracket();
}

async function switchCompetition(id){
  const next=state.competitions.find(x=>x.id===id); if(!next)return
  if(!(await confirmLeaveLineup())) return
  state.competition=next
  // Persiste imediatamente a escolha para que o recarregamento mantenha este campeonato.
  localStorage.setItem('ouro_prata_competition_id',String(next.id))
  state.tab='dashboard'; state.reportType=null; state.lineupDirty=false
  await loadCompetitionData(); await loadYoutubeStreams(); render()
}
async function loadMatchDetails(id, doRender=true){
  if(state.selectedMatch?.id!==id){state.eventClockSeconds=0;state.eventHalf='1T';state.eventTimerStartedAt=null;stopEventTicker();state.editingSubId=null}
  state.selectedMatch = state.matches.find(m=>String(m.id)===String(id)) || null
  if(!state.selectedMatch){
    const mr = await supabase.from('matches').select('*').eq('id',id).maybeSingle()
    state.selectedMatch = mr.data || null
    if(state.selectedMatch){
      const i=state.matches.findIndex(m=>String(m.id)===String(id))
      if(i>=0) state.matches[i]=state.selectedMatch; else state.matches.push(state.selectedMatch)
    }
  }
  if(!state.selectedMatch){ state.events=[]; state.lineups=[]; state.votes=[]; if(doRender) render(); return }
  const [ev,lu,v] = await Promise.all([
    supabase.from('match_events').select('*').eq('match_id',id).order('created_at',{ascending:true}),
    supabase.from('match_lineups').select('*').eq('match_id',id),
    supabase.from('match_votes').select('*').eq('match_id',id)
  ])
  state.events=ev.data||[]; state.lineups=lu.data||[]; state.votes=v.data||[]
  restoreLiveRuntimeState(id,state.selectedMatch)
  if(doRender) render()
}

function subscribe(){
  supabase.channel('futebol-campo-live')
    .on('postgres_changes',{event:'*',schema:'public',table:'matches'}, async payload=>{
      const i=state.matches.findIndex(x=>x.id===payload.new?.id)
      if(payload.eventType==='DELETE'){ if(i>=0) state.matches.splice(i,1) }
      else if(i>=0) state.matches[i]=payload.new; else state.matches.push(payload.new)
      if(state.selectedMatch?.id===payload.new?.id) await loadMatchDetails(payload.new.id,false)
      // Atualiza as fases seguintes somente quando os resultados necessários estiverem concluídos.
      await syncKnockoutBracket()
      render()
    })
    .on('postgres_changes',{event:'*',schema:'public',table:'match_events'}, async payload=>{
      if(state.selectedMatch?.id===payload.new?.match_id) await loadMatchDetails(state.selectedMatch.id,false)
      render()
    })
    .on('postgres_changes',{event:'*',schema:'public',table:'match_lineups'}, async payload=>{
      if(state.selectedMatch?.id===payload.new?.match_id) await loadMatchDetails(state.selectedMatch.id,false)
      render()
    })
    .on('postgres_changes',{event:'*',schema:'public',table:'match_votes'}, async payload=>{
      if(state.selectedMatch?.id===payload.new?.match_id) await loadMatchDetails(state.selectedMatch.id,false)
      render()
    }).subscribe()
}

function nav(){const items=[['dashboard','Painel','🏠'],['qrcode','QR Code do Site','▦'],['qrcode_votacao','QR CODE Seleção da Copa','🏅'],['campeonatos','Campeonatos','🏆'],['times','Times','⚽'],['atletas','Atletas','👤'],['controle_atletas','Controle e Sorteio','🎲'],['arbitragem','Arbitragem','🚩'],['grupos','Grupos','🗂️'],['jogos','Jogos','📅'],['ao_vivo','Ao Vivo','📡'],['classificacao','Classificação','📊'],['relatorios','Relatórios','📄'],['votacao','Votação de Atleta','🗳️'],['selecao_copa','Seleção da Copa','🏅'],['patrocinadores','Patrocinadores','⭐'],['financeiro','Financeiro da Copa','💰'],['midia','Fotos/Arquivos','🖼️'],['banco_dados','Banco de Dados','🗄️'],['inscricoes_jogos','Inscrições de Jogos','📝'],['moderadores','Moderadores','🛡️']].filter(x=>(x[0]!=='banco_dados'||isAdmin())&&(x[0]!=='controle_atletas'||canOperate())&&(canOperate()||!['qrcode','inscricoes_jogos','qrcode_votacao','votacao','selecao_copa','financeiro'].includes(x[0]))&&(x[0]!=='financeiro'||isAdmin()));return `<aside><div class="brand">⚽ <span>OURO & PRATA</span></div><nav>${items.map(x=>`<button class="${state.tab===x[0]?'active':''}" data-tab="${x[0]}"><i>${x[2]}</i><span>${x[1]}</span></button>`).join('')}</nav><div class="sidefoot">${esc(state.competition?.name||'Nenhum campeonato')}<br><small>${state.competition?.season||''}</small><br><span class="sidefoot-credit">Desenvolvido por LUCKMANN</span></div></aside>`}
function header(){return `<header class="app-header"><div class="brand"><img class="app-logo" src="${logoOuroPrata}" alt="Seleção Ouro e Prata"><div><div class="eyebrow">GESTÃO ESPORTIVA • ONLINE</div><h1>${title()}</h1><div class="brand-subtitle">${esc(state.competition?.name||'Nenhum campeonato')} ${state.competition?.season?`• ${state.competition.season}`:''}</div></div></div><div class="header-actions"><label class="competition-switch"><span>CAMPEONATO</span><select id="competitionSelector">${state.competitions.map(c=>`<option value="${c.id}" ${c.id===state.competition?.id?'selected':''}>${esc(c.name)}${c.season?` • ${c.season}`:''}</option>`).join('')}</select></label><span class="pill">● ${state.session?'CONECTADO':'MODO PÚBLICO'}</span><button class="userbtn" id="authBtn">${state.session?`👤 ${esc(state.moderator?.username||state.profile?.full_name||state.session.user.email)} · ${state.moderator?'Moderador':roleLabel(state.profile?.role)}`:'🔐 Entrar'}</button></div></header>`}
function title(){return ({inscricoes_jogos:'Inscrições de Jogos',dashboard:'Painel geral',qrcode:'QR Code do Site',qrcode_votacao:'QR CODE Seleção da Copa',campeonatos:'Campeonatos',jogos:'Jogos',ao_vivo:'Central ao vivo',times:'Times',atletas:'Atletas',arbitragem:'Arbitragem',grupos:'Classificação por grupo',classificacao:'Classificação geral',patrocinadores:'Patrocinadores',financeiro:'Financeiro da Copa',midia:'Fotos e arquivos',relatorios:'Relatórios',votacao:'Votação pública',selecao_copa:'Seleção da Copa',banco_dados:'Banco de Dados',moderadores:'Moderadores'})[state.tab]}
function card(title,value,sub=''){return `<div class="card"><div class="muted">${title}</div><div class="big">${value}</div><div class="muted">${sub}</div></div>`}
function databaseView(){
  const rows=[
    ['times','⚽','Times',state.teams.length,'Equipes cadastradas'],
    ['atletas','👤','Atletas',state.players.length,'Atletas vinculados aos times'],
    ['jogos','📅','Jogos',state.matches.length,'Partidas do campeonato'],
    ['sumula','📝','Súmulas',state.matches.length,'Súmulas e dados das partidas'],
    ['cartoes','🟨','Cartões',state.allEvents.filter(e=>['amarelo','vermelho'].includes(String(e.type||'').toLowerCase())).length,'Ocorrências de cartões carregadas'],
    ['votos_partidas','🗳️','Votação por partida',(state.matchPublicVotes||[]).length,'Votos registrados'],
    ['votacao_final','🏅','Votação — Melhor atleta da final',state.publicVotes.filter(v=>v.vote_type==='final').reduce((n,v)=>n+Number(v.total||0),0),'Votos registrados'],
    ['grupos','🗂️','Classificação por grupo',state.groups.filter(g=>state.teams.some(t=>t.group_id===g.id)).length,'Grupos com equipes'],
    ['classificacao','📊','Classificação geral',state.teams.length,'Equipes na classificação'],
    ['arbitragem','🚩','Arbitragem',state.referees.length,'Árbitros cadastrados'],
    ['patrocinadores','⭐','Patrocinadores',state.sponsors.filter(s=>s.active).length,'Patrocinadores ativos']
  ];
  return `<section class="panel database-panel"><div class="panelhead"><div><span class="eyebrow">CENTRAL DE INFORMAÇÕES</span><h2>🗄️ Banco de Dados</h2><p class="muted">Centraliza as informações deste campeonato que estão armazenadas no banco de dados do sistema.</p></div><div class="panel-actions">${isAdmin()?'<button class="primary" data-db-export>⬇️ Exportar banco</button>':''}<button class="secondary" data-db-refresh>🔄 Atualizar</button></div></div><div class="database-info"><b>Campeonato:</b> ${esc(state.competition?.name||'—')} ${state.competition?.season?`• ${esc(state.competition.season)}`:''}<span>Armazenamento: <b>Supabase</b></span></div><div class="database-grid">${rows.map(([tab,icon,label,count,sub])=>`<button class="database-card" data-db-tab="${tab}"><span class="database-icon">${icon}</span><span class="database-card-body"><b>${label}</b><strong>${Number(count||0).toLocaleString('pt-BR')}</strong><small>${sub}</small></span><span class="database-arrow">›</span></button>`).join('')}</div><div class="database-note"><b>Dados abrangidos:</b> Times, Atletas, Jogos, Cartões, Súmulas, Votação por Partida, Banco de Votos, Votação do Melhor Atleta da Final, Classificação por Grupo, Classificação Geral, Arbitragem e Patrocinadores. Os registros permanecem vinculados ao campeonato selecionado.</div></section>`
}

async function exportDatabaseSnapshot(){
  if(!isAdmin())return toast('Somente o administrador pode exportar o banco de dados.','error')
  if(!state.competition)return toast('Nenhum campeonato selecionado.','error')
  const cid=state.competition.id
  const mids=state.matches.map(m=>m.id)
  const [lineups,events,votes]=await Promise.all([
    mids.length?supabase.from('match_lineups').select('*').in('match_id',mids):{data:[]},
    mids.length?supabase.from('match_events').select('*').in('match_id',mids).order('created_at',{ascending:true}):{data:[]},
    supabase.rpc('get_championship_vote_counts',{p_competition_id:cid})
  ])
  const snapshot={exportado_em:new Date().toISOString(),campeonato:state.competition,times:state.teams,atletas:state.players,jogos:state.matches,súmulas:{escalações:lineups.data||[],eventos:events.data||[]},cartões:(events.data||[]).filter(e=>['amarelo','vermelho'].includes(String(e.type||'').toLowerCase())),votacao:{contagem:votes.data||state.publicVotes||[]},grupos:state.groups,classificacao_geral:state.teams,arbitragem:state.referees,patrocinadores:state.sponsors,mídia:state.media}
  const blob=new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`banco_dados_ouro_prata_${state.competition.season||'campeonato'}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Backup do banco de dados exportado com sucesso.','ok')
}
function youtubeEmbedUrl(value){
  try{const u=new URL(String(value||'').trim());let id='';if(u.hostname==='youtu.be')id=u.pathname.split('/').filter(Boolean)[0]||'';else if(u.hostname.includes('youtube.com')){if(u.pathname==='/watch')id=u.searchParams.get('v')||'';else if(/^\/(live|embed|shorts)\//.test(u.pathname))id=u.pathname.split('/').filter(Boolean)[1]||'';}if(id&&/^[A-Za-z0-9_-]{6,}$/.test(id))return `https://www.youtube.com/embed/${id}?autoplay=0&playsinline=1&rel=0`;return ''}catch{return ''}
}
async function loadYoutubeStreams(){
 /* Manter a transmissão atual enquanto consulta o banco. Limpar youtubeStream antes da resposta fazia o player receber um estado transitório vazio e podia provocar reinício em atualizações da tela. */
 state.youtubeRequests=state.youtubeRequests||[];if(!state.competition)return;
 try{const r=await supabase.from('youtube_live_streams').select('*').eq('competition_id',String(state.competition.id)).order('criado_em',{ascending:false});if(r.error){console.warn('Falha ao carregar transmissões do YouTube:',r.error.message);return;}const rows=r.data||[];const approved=rows.find(x=>String(x.status||'').toLowerCase()==='aprovado')||null;state.youtubeStream=approved;state.youtubeRequests=rows.filter(x=>String(x.status||'').toLowerCase()==='pendente');}catch(e){console.warn('Falha ao carregar transmissão do YouTube.',e)}
}
function canApproveYoutube(){return isAdmin()||isModerator()}
function youtubeLivePanel(){
 const stream=state.youtubeStream;const embed=stream?youtubeEmbedUrl(stream.youtube_url):'';const canApprove=canApproveYoutube();
 return `<section class="panel youtube-live-panel"><div class="panelhead"><div><h2>▶️ YouTube ao vivo</h2><p class="muted">Assista à transmissão sem sair da Central ao vivo. O vídeo permanece aberto enquanto você registra as ocorrências.</p></div>${stream?'<span class="tag ao_vivo">TRANSMISSÃO APROVADA</span>':''}</div>
 ${embed?`<div class="youtube-player-placeholder empty">▶️ A transmissão está no miniplayer fixo no topo direito. A rolagem e os jogos permanecem acessíveis.</div><div class="youtube-panel-actions"><button type="button" class="secondary" data-youtube-return>↩ Voltar ao vídeo</button><button type="button" class="secondary" data-youtube-expand>⛶ Aumentar tela</button>${canApprove?`<button type="button" class="danger" data-youtube-delete="${esc(stream.id)}">🗑️ Excluir vídeo aprovado</button>`:''}</div>`:`<div class="empty youtube-empty">Nenhuma transmissão aprovada no momento.</div>`}
 <form class="youtube-submit-form" id="youtubeSubmitForm"><label>Enviar link da transmissão para aprovação<input id="youtubeLinkInput" type="url" placeholder="Cole o link do YouTube ao vivo" required></label><label>Nome/descrição (opcional)<input id="youtubeTitleInput" maxlength="120" placeholder="Ex.: Jogo ao vivo — Campo principal"></label><button class="primary" type="submit">📨 Enviar link</button><small class="muted">O link ficará disponível ao público somente após aprovação de um administrador ou moderador.</small></form>
 ${canApprove?`<div class="youtube-approval-list"><h3>Links aguardando aprovação (${state.youtubeRequests.length})</h3>${state.youtubeRequests.length?state.youtubeRequests.map(x=>`<div class="youtube-request-row"><div><b>${esc(x.titulo||'Transmissão do YouTube')}</b><div><a href="${esc(x.youtube_url)}" target="_blank" rel="noopener">${esc(x.youtube_url)}</a></div><small class="muted">Enviado em ${fmtDate(x.criado_em)}</small></div><div class="youtube-request-actions"><button class="smallbtn primary" data-youtube-approve="${x.id}">✅ Aprovar</button><button class="smallbtn danger" data-youtube-reject="${x.id}">✖ Recusar</button><button class="smallbtn danger" data-youtube-delete="${x.id}">🗑️ Excluir</button></div></div>`).join(''):'<div class="muted">Nenhum link pendente.</div>'}</div>`:''}</section>`
}
async function submitYoutubeLink(e){e.preventDefault();const input=document.querySelector('#youtubeLinkInput');const title=document.querySelector('#youtubeTitleInput')?.value.trim()||'';const url=String(input?.value||'').trim();if(!youtubeEmbedUrl(url)){toast('Informe um link válido de vídeo ou transmissão do YouTube.','error');return}const btn=document.querySelector('#youtubeSubmitForm button[type="submit"]');if(btn)btn.disabled=true;const payload={competition_id:String(state.competition.id),youtube_url:url,titulo:title||null,status:'Pendente',enviado_por:state.session?.user?.id||null};const res=await supabase.from('youtube_live_streams').insert(payload);if(res.error){if(btn)btn.disabled=false;toast(`Falha ao enviar: ${res.error.message}`,'error');console.error('Erro ao enviar transmissão do YouTube:',res.error);return}document.querySelector('#youtubeSubmitForm')?.reset();await loadYoutubeStreams();render();toast('Link enviado para aprovação.','ok')}
async function moderateYoutube(id,status){if(!canApproveYoutube()){toast('Somente administrador ou moderador aprovado pode decidir.','error');return}const normalized=status==='approved'?'Aprovado':'Rejeitado';const res=await supabase.from('youtube_live_streams').update({status:normalized,aprovado_por:state.session?.user?.id||null}).eq('id',id).eq('competition_id',String(state.competition.id));if(res.error){toast(`Não foi possível atualizar: ${res.error.message}`,'error');console.error('Erro ao moderar transmissão:',res.error);return}await loadYoutubeStreams();render();toast(status==='approved'?'Transmissão aprovada e publicada.':'Link recusado.','ok')}
async function deleteYoutubeStream(id){
 if(!canApproveYoutube()){toast('Somente administrador ou moderador aprovado pode excluir vídeos.','error');return;}
 if(!window.confirm('Confirma excluir este vídeo/link? Esta ação não pode ser desfeita.'))return;
 const res=await supabase.from('youtube_live_streams').delete().eq('id',id).eq('competition_id',String(state.competition.id));
 if(res.error){toast(`Não foi possível excluir: ${res.error.message}`,'error');console.error('Erro ao excluir transmissão:',res.error);return;}
 await loadYoutubeStreams();syncYoutubePersistentPlayer();render();toast('Vídeo/link excluído.','ok');
}
function ensureYoutubePersistentHost(){
 let host=document.getElementById('youtubePersistentPlayer');if(host)return host;
 host=document.createElement('div');host.id='youtubePersistentPlayer';host.className='youtube-persistent-player';
 host.innerHTML='<div class="youtube-persistent-head"><strong>▶ YouTube ao vivo</strong><div class="youtube-persistent-actions"><button type="button" class="secondary" data-youtube-return>Voltar à Central ao vivo</button><button type="button" class="secondary" data-youtube-expand>⛶ Tela cheia</button></div></div><div class="youtube-player-frame-slot" id="youtubePersistentFrameSlot"></div>';
 document.body.appendChild(host);
 host.querySelector('[data-youtube-return]').addEventListener('click',e=>{e.preventDefault();e.stopPropagation();state.selectedMatch=null;state.tab=state.tab==='ao_vivo'?'dashboard':'ao_vivo';render();if(state.tab==='ao_vivo')requestAnimationFrame(()=>document.querySelector('.youtube-live-panel')?.scrollIntoView({behavior:'auto',block:'start'}));});
 host.querySelector('[data-youtube-expand]').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(host.requestFullscreen)await host.requestFullscreen();else toast('Tela cheia não é suportada neste navegador.','error');}catch(e){toast('Não foi possível ampliar o vídeo.','error');}});
 return host;
}
function syncYoutubePersistentPlayer(){
 const host=ensureYoutubePersistentHost(),slot=host.querySelector('#youtubePersistentFrameSlot');
 const onLiveTab=state.tab==='ao_vivo';
 host.classList.toggle('youtube-on-live-tab',onLiveTab);
 if(onLiveTab)host.hidden=false;
 /* Nunca mover o elemento que contém o iframe: reparentar o iframe pode reiniciar o YouTube.
    Mantemos o host diretamente no body e usamos posicionamento absoluto na Central, para que
    ele acompanhe a rolagem da página sem recriar nem mover o iframe. */
 if(host.parentElement!==document.body)document.body.appendChild(host);
 if(onLiveTab){
   const main=document.querySelector('.layout > main');
   if(main){
     const header=main.querySelector(':scope > .app-header');
     const mainRect=main.getBoundingClientRect();
     const top=header?header.getBoundingClientRect().bottom+window.scrollY:mainRect.top+window.scrollY;
     /* Tablet e computador: vídeo com largura total da área principal da aba.
        Mantém o player fixo enquanto a Central ao vivo rola abaixo. */
     const desktop=window.matchMedia('(min-width: 1024px)').matches;
     host.style.setProperty('position','fixed','important');
     const headerBottom=header?header.getBoundingClientRect().bottom:mainRect.top;
     host.style.setProperty('top',Math.max(0,headerBottom+4)+'px','important');
     host.style.setProperty('left',Math.max(0,mainRect.left)+'px','important');
     host.style.setProperty('right','auto','important');host.style.setProperty('bottom','auto','important');
     host.style.setProperty('width',Math.max(0,main.clientWidth)+'px','important');
     host.style.setProperty('max-width',Math.max(0,main.clientWidth)+'px','important');
     host.style.setProperty('min-width','0','important');
     host.style.setProperty('height',desktop?'auto':'auto','important');
     host.style.setProperty('margin','0','important');host.style.setProperty('padding',desktop?'6px':'8px','important');
     host.style.setProperty('box-sizing','border-box','important');host.style.setProperty('z-index',desktop?'40':'99999','important');
     host.style.setProperty('border-radius','0 0 12px 12px','important');
     slot.style.setProperty('display','block','important');
     slot.style.setProperty('width','100%','important');slot.style.setProperty('max-width','100%','important');
     if(desktop){
       /* Computador: vídeo ocupa toda a largura, mas fica limitado à faixa superior
          entre o cabeçalho e os controles da Central ao vivo. */
       const desktopVideoHeight=Math.max(190,Math.min(340,Math.round(window.innerHeight*0.36)));
       host.style.setProperty('height',(desktopVideoHeight+12)+'px','important');
       host.style.setProperty('max-height',(desktopVideoHeight+12)+'px','important');
       slot.style.setProperty('height',desktopVideoHeight+'px','important');
       slot.style.setProperty('max-height',desktopVideoHeight+'px','important');
       slot.style.setProperty('aspect-ratio','auto','important');
     }else{
       host.style.setProperty('height','auto','important');
       host.style.removeProperty('max-height');
       slot.style.setProperty('height','auto','important');
       slot.style.setProperty('aspect-ratio','16 / 9','important');
       slot.style.removeProperty('max-height');
     }
     slot.style.setProperty('overflow','hidden','important');
     const iframe=slot.querySelector('iframe');
     if(iframe){iframe.style.setProperty('display','block','important');iframe.style.setProperty('width','100%','important');iframe.style.setProperty('height','100%','important');iframe.style.setProperty('border','0','important');}
     const livePanel=main.querySelector('.youtube-live-panel');
     const reserve=()=>{
       if(state.tab!=='ao_vivo'||!host.isConnected||!main.isConnected)return;
       const playerHeight=host.getBoundingClientRect().height+14;
       if(livePanel)livePanel.style.setProperty('margin-top',playerHeight+'px','important');
     };
     reserve();
     const frame=slot.querySelector('iframe');
     if(frame&&!frame.dataset.controlsSpaceBound){frame.dataset.controlsSpaceBound='1';frame.addEventListener('load',()=>requestAnimationFrame(reserve));}
     if(!host.dataset.desktopReserveResizeBound){
       host.dataset.desktopReserveResizeBound='1';
       window.addEventListener('resize',()=>requestAnimationFrame(reserve));
     }
   }
 }else{
   /* O vídeo deve aparecer somente na Central ao vivo.
      Fora dessa aba, ocultar o host inteiro para não cobrir comandos em Jogos,
      Atletas, Arbitragem e nas demais telas. O iframe é mantido no DOM para
      evitar reiniciar a transmissão quando o usuário voltar à Central ao vivo. */
   const oldLivePanel=document.querySelector('.youtube-live-panel');
   if(oldLivePanel)oldLivePanel.style.removeProperty('margin-top');
   const oldMain=document.querySelector('.layout > main');
   if(oldMain){
     oldMain.style.removeProperty('padding-top');
     [...oldMain.children].filter(el=>!el.classList.contains('app-header')).forEach(el=>el.style.removeProperty('margin-top'));
   }
   host.hidden=true;
   return;
 }
 const returnButton=host.querySelector('[data-youtube-return]');if(returnButton)returnButton.textContent=onLiveTab?'Voltar ao vídeo':'Voltar à Central ao vivo';
 const stream=state.youtubeStream,streamId=stream?.id==null?'':String(stream.id);let frame=slot.querySelector('#youtubeLiveFrame');
 /* Não remove nem recria o iframe em atualizações de estado transitórias. */
 if(!streamId){if(frame){host.hidden=false;return;}host.hidden=true;return;}
 /* Depois de criado, não substituir o iframe durante cliques/atualizações da interface.
    A troca do src ou a recriação do iframe reinicia o vídeo do YouTube. */
 if(!frame){const src=youtubeEmbedUrl(stream.youtube_url);if(!src){host.hidden=true;return;}frame=document.createElement('iframe');frame.id='youtubeLiveFrame';frame.dataset.youtubeStreamId=streamId;frame.src=src;frame.title='Transmissão ao vivo do YouTube';frame.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen';frame.allowFullscreen=true;frame.loading='eager';slot.appendChild(frame);}
 host.hidden=false;
}

if(!window.__youtubePersistentResizeBound){window.__youtubePersistentResizeBound=true;window.addEventListener('resize',()=>{if(state.tab==='ao_vivo')syncYoutubePersistentPlayer();});}
function ensureYoutubeStyles(){if(document.getElementById('youtubeLiveStyles'))return;const st=document.createElement('style');st.id='youtubeLiveStyles';st.textContent=`.youtube-live-panel{margin-bottom:14px}.youtube-player-wrap{display:flex;flex-direction:column;align-items:flex-start;gap:8px}.youtube-player-frame-slot{width:100%;aspect-ratio:16/9;background:#101010;border-radius:12px;overflow:hidden}.youtube-player-frame-slot iframe{width:100%;height:100%;border:0;display:block}.youtube-submit-form{display:grid;grid-template-columns:minmax(180px,2fr) minmax(150px,1fr) auto;gap:10px;align-items:end;margin-top:14px;padding-top:12px;border-top:1px solid var(--line,#dfe7e2)}.youtube-submit-form label{display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:700}.youtube-submit-form input{width:100%;min-width:0;padding:10px;border:1px solid #ccd8d1;border-radius:8px}.youtube-submit-form small{grid-column:1/-1}.youtube-approval-list{margin-top:16px}.youtube-request-row{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:10px 0;border-top:1px solid #e2e8e4}.youtube-request-row a{overflow-wrap:anywhere}.youtube-request-actions{display:flex;gap:6px;flex-shrink:0}.youtube-empty{padding:22px;text-align:center;background:#f5f8f6;border-radius:9px}@media(max-width:700px){.youtube-submit-form{grid-template-columns:1fr}.youtube-submit-form small{grid-column:auto}.youtube-request-row{align-items:flex-start;flex-direction:column}.youtube-request-actions{flex-wrap:wrap}}`;st.textContent+=`;#youtubePlayerWrap{position:fixed!important;top:100px!important;right:12px!important;bottom:auto!important;left:auto!important;width:min(320px,calc(100vw - 24px))!important;max-width:calc(100vw - 24px)!important;z-index:99999!important;background:#064b37!important;padding:8px!important;border-radius:12px!important;box-shadow:0 4px 18px #0005!important;box-sizing:border-box!important}#youtubePlayerFrameSlot{width:100%!important;aspect-ratio:16/9!important;height:auto!important;border-radius:8px!important;overflow:hidden!important}#youtubePlayerFrameSlot iframe{width:100%!important;height:100%!important}#youtubePlayerWrap [data-youtube-expand]{font-size:12px!important;padding:6px 8px!important;margin-top:4px!important}@media(max-width:700px){#youtubePlayerWrap{top:92px!important;right:8px!important;width:min(240px,calc(100vw - 16px))!important;max-width:calc(100vw - 16px)!important}}`;st.textContent+=`;#youtubePersistentPlayer{position:fixed!important;top:96px!important;right:10px!important;left:auto!important;bottom:auto!important;width:min(270px,calc(100vw - 20px))!important;max-width:calc(100vw - 20px)!important;z-index:99999!important;background:#064b37!important;color:#fff!important;padding:7px!important;border-radius:12px!important;box-shadow:0 4px 18px #0005!important;box-sizing:border-box!important}#youtubePersistentPlayer[hidden]{display:none!important}#youtubePersistentPlayer .youtube-persistent-head{display:flex;align-items:center;justify-content:space-between;gap:5px;margin-bottom:5px;font-size:10px}#youtubePersistentPlayer .youtube-persistent-head button,#youtubePersistentPlayer>[data-youtube-expand]{font-size:10px!important;padding:4px 6px!important;white-space:normal!important}#youtubePersistentFrameSlot{width:100%!important;aspect-ratio:16/9!important;background:#111!important;border-radius:8px!important;overflow:hidden!important}#youtubePersistentFrameSlot iframe{width:100%!important;height:100%!important;display:block!important;border:0!important}.youtube-player-placeholder{padding:14px!important;margin:8px 0!important;text-align:center}.youtube-panel-actions{display:flex;flex-wrap:wrap;gap:8px}.youtube-panel-actions button{font-size:12px!important;padding:7px 10px!important}@media(max-width:700px){#youtubePersistentPlayer{top:94px!important;right:6px!important;width:min(210px,calc(100vw - 12px))!important;max-width:calc(100vw - 12px)!important}}`;st.textContent+=`;#youtubePersistentPlayer{position:fixed!important;top:98px!important;right:12px!important;left:auto!important;bottom:auto!important;width:240px!important;max-width:calc(100vw - 300px)!important;z-index:99999!important;background:#064b37!important;color:#fff!important;padding:6px!important;border-radius:10px!important;box-shadow:0 3px 12px #0004!important;box-sizing:border-box!important}#youtubePersistentPlayer[hidden]{display:none!important}#youtubePersistentPlayer .youtube-persistent-head{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:4px!important;margin-bottom:4px!important;font-size:10px!important}#youtubePersistentPlayer .youtube-persistent-head button{font-size:10px!important;padding:4px 5px!important;white-space:normal!important}#youtubePersistentFrameSlot{width:100%!important;aspect-ratio:16/9!important;height:auto!important;background:#111!important;border-radius:7px!important;overflow:hidden!important}#youtubePersistentFrameSlot iframe{width:100%!important;height:100%!important;display:block!important;border:0!important}#youtubePlayerWrap{display:none!important}@media(max-width:700px){#youtubePersistentPlayer{top:96px!important;right:8px!important;width:190px!important;max-width:calc(100vw - 296px)!important}}@media(max-width:560px){#youtubePersistentPlayer{width:160px!important;max-width:calc(100vw - 288px)!important;right:5px!important}};#youtubePersistentPlayer{position:fixed!important;top:104px!important;right:12px!important;left:auto!important;bottom:auto!important;width:230px!important;max-width:calc(100vw - 310px)!important;min-width:0!important;height:auto!important;max-height:none!important;transform:none!important;z-index:99999!important;box-sizing:border-box!important}#youtubePersistentPlayer[hidden]{display:none!important}#youtubePersistentFrameSlot{display:block!important;width:100%!important;height:auto!important;aspect-ratio:16/9!important;max-height:none!important}#youtubePersistentFrameSlot iframe{display:block!important;width:100%!important;height:100%!important;min-height:0!important;max-height:none!important;aspect-ratio:16/9!important}#youtubePlayerWrap{display:none!important}@media(max-width:900px){#youtubePersistentPlayer{top:100px!important;right:8px!important;width:190px!important;max-width:calc(100vw - 230px)!important}}@media(max-width:560px){#youtubePersistentPlayer{top:96px!important;right:6px!important;width:160px!important;max-width:calc(100vw - 220px)!important}}`;st.textContent+=`;/* ajuste final v3: o player nao pode ocupar a area dos botoes do painel */
body>#youtubePersistentPlayer,body>#youtubePersistentPlayer.youtube-on-live-tab{
 position:fixed!important;top:100px!important;right:8px!important;left:auto!important;bottom:auto!important;
 width:190px!important;max-width:calc(100vw - 300px)!important;min-width:0!important;
 height:auto!important;max-height:none!important;z-index:40!important;box-sizing:border-box!important;
 padding:5px!important;border-radius:10px!important;overflow:hidden!important
}
body>#youtubePersistentPlayer .youtube-persistent-head{display:flex!important;gap:4px!important;margin:0 0 4px!important;font-size:9px!important}
body>#youtubePersistentPlayer .youtube-persistent-head strong{font-size:9px!important}
body>#youtubePersistentPlayer .youtube-persistent-head button{font-size:9px!important;padding:3px 4px!important;max-width:82px!important}
body>#youtubePersistentPlayer #youtubePersistentFrameSlot{display:block!important;width:100%!important;height:auto!important;aspect-ratio:16/9!important}
body>#youtubePersistentPlayer #youtubePersistentFrameSlot iframe{width:100%!important;height:100%!important}
body>#youtubePersistentPlayer>[data-youtube-expand]{font-size:9px!important;padding:3px 5px!important}
body>#youtubePlayerWrap{display:none!important}
@media(max-width:900px){body>#youtubePersistentPlayer,body>#youtubePersistentPlayer.youtube-on-live-tab{top:96px!important;right:6px!important;width:155px!important;max-width:calc(100vw - 290px)!important}}
@media(max-width:560px){body>#youtubePersistentPlayer,body>#youtubePersistentPlayer.youtube-on-live-tab{top:94px!important;right:5px!important;width:125px!important;max-width:calc(100vw - 285px)!important;padding:4px!important}}

body>#youtubePersistentPlayer{position:fixed!important;top:8px!important;right:8px!important;left:auto!important;bottom:auto!important;width:180px!important;max-width:calc(100vw - 220px)!important;min-width:0!important;height:auto!important;max-height:none!important;z-index:40!important;padding:5px!important;box-sizing:border-box!important}
body>#youtubePersistentPlayer .youtube-persistent-head{gap:4px!important;margin:0 0 4px!important;font-size:9px!important}
body>#youtubePersistentPlayer .youtube-persistent-head strong{font-size:9px!important}
body>#youtubePersistentPlayer .youtube-persistent-head button{font-size:9px!important;padding:3px 4px!important;max-width:85px!important}
body>#youtubePersistentPlayer #youtubePersistentFrameSlot{width:100%!important;aspect-ratio:16/9!important;height:auto!important}
body>#youtubePersistentPlayer #youtubePersistentFrameSlot iframe{width:100%!important;height:100%!important}
body>#youtubePersistentPlayer>[data-youtube-expand]{font-size:9px!important;padding:3px 5px!important}
/* Na Central ao vivo mantém o mesmo tamanho compacto; não expande sobre os controles. */
body>#youtubePersistentPlayer.youtube-on-live-tab{position:fixed!important;top:8px!important;right:8px!important;left:auto!important;bottom:auto!important;width:180px!important;max-width:calc(100vw - 220px)!important;z-index:40!important;border-radius:10px!important}
@media(max-width:900px){body>#youtubePersistentPlayer,body>#youtubePersistentPlayer.youtube-on-live-tab{top:6px!important;right:6px!important;width:155px!important;max-width:calc(100vw - 190px)!important}}
@media(max-width:560px){body>#youtubePersistentPlayer,body>#youtubePersistentPlayer.youtube-on-live-tab{top:6px!important;right:5px!important;width:125px!important;max-width:calc(100vw - 155px)!important;padding:4px!important}}

/* CORRECAO FINAL: player compacto; nunca ocupar a faixa do menu lateral nem cobrir controles */
body>#youtubePersistentPlayer{position:fixed!important;top:98px!important;right:8px!important;left:auto!important;bottom:auto!important;width:220px!important;max-width:calc(100vw - 300px)!important;min-width:0!important;height:auto!important;max-height:none!important;margin:0!important;z-index:20!important;box-sizing:border-box!important;padding:5px!important}
body>#youtubePersistentPlayer.youtube-on-live-tab{position:fixed!important;top:98px!important;right:8px!important;left:auto!important;bottom:auto!important;width:220px!important;max-width:calc(100vw - 300px)!important;min-width:0!important;height:auto!important;max-height:none!important;z-index:20!important;border-radius:10px!important}
body>#youtubePersistentPlayer .youtube-persistent-head{gap:3px!important;margin:0 0 3px!important;font-size:9px!important}
body>#youtubePersistentPlayer .youtube-persistent-head strong{font-size:9px!important}
body>#youtubePersistentPlayer .youtube-persistent-head button{font-size:9px!important;padding:2px 4px!important;max-width:78px!important}
body>#youtubePersistentPlayer #youtubePersistentFrameSlot{width:100%!important;height:auto!important;aspect-ratio:16/9!important}
body>#youtubePersistentPlayer #youtubePersistentFrameSlot iframe{width:100%!important;height:100%!important}
body>#youtubePersistentPlayer>[data-youtube-expand]{font-size:9px!important;padding:2px 4px!important}
@media(max-width:900px){body>#youtubePersistentPlayer,body>#youtubePersistentPlayer.youtube-on-live-tab{top:98px!important;right:6px!important;width:180px!important;max-width:calc(100vw - 300px)!important}}
@media(max-width:600px){body>#youtubePersistentPlayer,body>#youtubePersistentPlayer.youtube-on-live-tab{top:98px!important;right:5px!important;width:145px!important;max-width:calc(100vw - 300px)!important}}
`+`
/* V6: na aba Ao vivo, vídeo em fluxo normal, largura da área branca e rolagem da página; fora dela fica miniatura fixa. */
main > #youtubePersistentPlayer.youtube-on-live-tab{position:relative!important;top:auto!important;right:auto!important;bottom:auto!important;left:auto!important;display:block!important;width:100%!important;max-width:100%!important;min-width:0!important;height:auto!important;margin:0 0 14px!important;z-index:1!important;box-sizing:border-box!important;border-radius:0 0 12px 12px!important;box-shadow:0 2px 8px #0002!important;padding:10px!important}
main > #youtubePersistentPlayer.youtube-on-live-tab .youtube-persistent-head{display:flex!important;align-items:center!important;justify-content:space-between!important;flex-wrap:wrap!important;gap:8px!important;font-size:14px!important;margin-bottom:8px!important}
main > #youtubePersistentPlayer.youtube-on-live-tab .youtube-persistent-head strong{font-size:14px!important}
main > #youtubePersistentPlayer.youtube-on-live-tab .youtube-persistent-head button{font-size:12px!important;max-width:none!important;padding:7px 10px!important}
main > #youtubePersistentPlayer.youtube-on-live-tab #youtubePersistentFrameSlot{width:100%!important;aspect-ratio:16/9!important;height:auto!important}
main > #youtubePersistentPlayer.youtube-on-live-tab #youtubePersistentFrameSlot iframe{width:100%!important;height:100%!important}
main > #youtubePersistentPlayer.youtube-on-live-tab>[data-youtube-expand]{font-size:12px!important;padding:6px 9px!important;margin-top:6px!important}
body > #youtubePersistentPlayer:not(.youtube-on-live-tab){position:fixed!important;top:96px!important;right:8px!important;left:auto!important;bottom:auto!important;width:180px!important;max-width:calc(100vw - 300px)!important;min-width:0!important;z-index:40!important}
@media(max-width:900px){body > #youtubePersistentPlayer:not(.youtube-on-live-tab){width:155px!important;max-width:calc(100vw - 290px)!important}}
@media(max-width:560px){body > #youtubePersistentPlayer:not(.youtube-on-live-tab){width:125px!important;max-width:calc(100vw - 285px)!important}}
`;document.head.appendChild(st)}


let gameRegistrationEvents=[], gameAthleteRegistrations=[], gameRegistrationPlayers=[], gameRegistrationLoaded=false, gameRegistrationLoading=false, gameRegistrationAttempted=false, gameRegistrationLoadError='';
function fmtRegistrationTimestamp(value){if(!value)return '—';const d=new Date(value);if(Number.isNaN(d.getTime()))return '—';const base=d.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});return `${base},${String(d.getMilliseconds()).padStart(3,'0').slice(0,2)}`}
async function refreshGameRegistrationView(force=false){
 if(gameRegistrationLoading)return;
 gameRegistrationLoading=true;
 gameRegistrationAttempted=false;
 gameRegistrationLoadError='';
 const cachedPlayers=Array.isArray(state.players)?state.players.slice():[];
 if(cachedPlayers.length){
  const byId=new Map(gameRegistrationPlayers.map(p=>[String(p.id),p]));
  cachedPlayers.forEach(p=>{if(p?.id)byId.set(String(p.id),p)});
  gameRegistrationPlayers=[...byId.values()];
 }
 try{
  // Busca a lista completa diretamente. Não depende de state.teams estar pronto
  // nem de uma lista de IDs eventualmente vazia durante a inicialização.
  const admin=isAdmin();
  const sources=admin?['players','players_public']:['players_public'];
  let remotePlayers=[], playerError=null, successfulSource='';
  for(const source of sources){
   for(let attempt=0;attempt<4;attempt++){
    let result=await supabase.from(source).select('*');
    if(!result.error && Array.isArray(result.data)){
     remotePlayers=result.data;
     successfulSource=source;
     if(remotePlayers.length || attempt===3)break;
    }else playerError=result.error||new Error('Consulta sem dados.');
    if(attempt<3)await new Promise(resolve=>setTimeout(resolve,[400,900,1600][attempt]));
   }
   if(successfulSource && remotePlayers.length)break;
  }
  const [evRes,regRes]=await Promise.all([
   supabase.from('game_registration_events').select('*').order('game_date',{ascending:false}),
   supabase.from('game_athlete_registrations').select('*').order('registered_at',{ascending:true}).order('id',{ascending:true})
  ]);
  if(evRes.error)throw evRes.error;
  if(regRes.error)throw regRes.error;
  gameRegistrationEvents=evRes.data||[];
  gameAthleteRegistrations=regRes.data||[];
  const byId=new Map();
  [...gameRegistrationPlayers,...cachedPlayers,...remotePlayers].forEach(p=>{if(p?.id)byId.set(String(p.id),p)});
  gameRegistrationPlayers=[...byId.values()];
  gameRegistrationPlayers.sort((a,b)=>String(a.full_name||a.name||'').localeCompare(String(b.full_name||b.name||''),'pt-BR'));
  if(remotePlayers.length){
   // Mantém também o cache principal sincronizado para as demais telas.
   state.players=remotePlayers;
   gameRegistrationLoadError='';
  }else if(!gameRegistrationPlayers.length){
   gameRegistrationLoadError=playerError?.message||`A consulta ${successfulSource||sources.join('/')} não retornou atletas.`;
  }else{
   gameRegistrationLoadError='';
  }
  // Só marca como carregado quando há atletas ou quando o banco realmente
  // confirmou uma lista vazia sem erro; em caso de falha, mantém retry possível.
  gameRegistrationLoaded=gameRegistrationPlayers.length>0 || (!playerError && !!successfulSource);
 }catch(e){
  console.error('Falha ao atualizar inscrições de jogos:',e);
  gameRegistrationLoadError=e.message||'Falha ao carregar inscrições.';
  gameRegistrationLoaded=gameRegistrationPlayers.length>0;
 }finally{
  gameRegistrationAttempted=true;
  gameRegistrationLoading=false;
  render();
}
}
let gameRegistrationTicker=null;
function formatRegistrationCountdown(ms){if(ms<=0)return '00:00:00';const total=Math.floor(ms/1000),days=Math.floor(total/86400),hours=Math.floor((total%86400)/3600),minutes=Math.floor((total%3600)/60),seconds=total%60;const clock=[hours,minutes,seconds].map(n=>String(n).padStart(2,'0')).join(':');return days>0?`${days}d ${clock}`:clock}
function updateGameRegistrationCountdowns(){document.querySelectorAll('[data-registration-countdown]').forEach(el=>{const opens=Number(el.dataset.opensAt),closes=Number(el.dataset.closesAt),active=el.dataset.eventActive==='true',now=Date.now();if(!active){el.textContent='Inscrições indisponíveis';el.dataset.phase='closed';return}if(now<opens){el.textContent='Abre em: '+formatRegistrationCountdown(opens-now);el.dataset.phase='waiting';return}if(now<=closes){el.textContent='Encerra em: '+formatRegistrationCountdown(closes-now);el.dataset.phase='open';return}el.textContent='Inscrições encerradas';el.dataset.phase='closed';});}
function startGameRegistrationTicker(){updateGameRegistrationCountdowns();if(gameRegistrationTicker)clearInterval(gameRegistrationTicker);gameRegistrationTicker=setInterval(updateGameRegistrationCountdowns,1000)}
function gameRegistrationsView(){
 if(!gameRegistrationLoaded){
  if(Array.isArray(state.players)&&state.players.length){gameRegistrationPlayers=state.players.slice();}
  if(!gameRegistrationLoading&&(!gameRegistrationAttempted||!gameRegistrationLoaded))Promise.resolve().then(()=>refreshGameRegistrationView(true));
  if(!gameRegistrationLoaded)return '<section class="panel"><h2>📝 Inscrições de Jogos</h2><p>Carregando a lista de atletas e inscrições...</p></section>';
 }
 const admin=isAdmin(),events=gameRegistrationEvents,regs=gameAthleteRegistrations;
 const active=events.filter(e=>e.active && new Date()<=new Date(e.closes_at));
 const categoryLabel={prata:'Prata',ouro:'Ouro',diamante:'Diamante'};
 const eligiblePlayers=gameRegistrationPlayers.filter(p=>p.active!==false);
 const options=eligiblePlayers.slice().sort((a,b)=>String(a.full_name||a.name||'').localeCompare(String(b.full_name||b.name||''),'pt-BR')).map(p=>`<option value="${p.id}">${esc(p.full_name||p.name)} — ${esc(categoryLabel[String(p.category).toLowerCase()]||p.category)}</option>`).join('');
 const css=`<style>.game-registration-layout{max-width:1240px;margin:0 auto;padding:clamp(14px,2.2vw,26px);border:1px solid #e1eae5;border-radius:20px;background:linear-gradient(180deg,#fff 0%,#fbfdfc 100%);box-shadow:0 8px 28px rgba(13,65,46,.07)}.game-registration-layout>.panelhead:first-child{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:4px 2px 18px;border-bottom:1px solid #e6eee9;margin-bottom:20px}.game-registration-layout>.panelhead:first-child h2{font-size:clamp(21px,2.4vw,28px);margin:0 0 6px;color:#123f30}.game-registration-layout>.panelhead:first-child p{margin:0;line-height:1.55;max-width:760px}.game-registration-layout>.panelhead:first-child .tag{background:#e9f4ee;color:#155c40;border:1px solid #d2e7da;border-radius:999px;padding:8px 13px;font-weight:700;white-space:nowrap}.game-registration-layout h3{color:#174a37;margin:22px 0 12px;font-size:18px}.game-registration-layout h4{margin:16px 0 8px;color:#254d3d}.game-registration-layout #gameRegistrationCreate{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;padding:18px;background:#f4f9f6;border:1px solid #dfebe4;border-radius:16px;margin:18px 0 24px}.game-registration-layout label{display:flex;flex-direction:column;gap:7px;font-size:13px;font-weight:700;color:#345447;min-width:0}.game-registration-layout input,.game-registration-layout select{min-height:46px;width:100%;box-sizing:border-box;border:1px solid #cbdad1;border-radius:10px;background:#fff;padding:10px 12px;color:#19392c;font-size:14px}.game-registration-layout input:focus,.game-registration-layout select:focus{outline:2px solid #a8d4bb;border-color:#36845d}.game-registration-layout button{border-radius:10px;min-height:42px;font-weight:700}.game-registration-layout #gameRegistrationCreate>div{display:flex;align-items:end}.game-registration-layout #gameRegistrationCreate button{min-height:46px;padding:0 18px}.game-registration-layout>.panelhead:not(:first-child){display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:18px 0 10px}.game-registration-layout .subpanel{border:1px solid #dce9e1;border-left:5px solid #198052;border-radius:16px;padding:clamp(14px,2vw,20px);margin:14px 0;background:#fff;box-shadow:0 4px 15px rgba(20,75,52,.055)}.game-registration-layout .subpanel h3{margin:0 0 8px;font-size:17px}.game-registration-layout .subpanel>p{margin:8px 0;color:#52685d;line-height:1.5}.game-registration-layout .registration-countdown{display:inline-flex;align-items:center;gap:8px;max-width:100%;padding:10px 14px!important;border:1px solid #cfe7d8;background:#edf8f1!important;color:#12613f!important;border-radius:11px;font-size:15px}.game-registration-layout .gameRegistrationJoin{display:grid;grid-template-columns:minmax(240px,1.2fr) minmax(190px,.8fr) minmax(175px,auto);align-items:end;gap:12px;padding:14px;background:#f6faf7;border:1px solid #e2eee6;border-radius:13px;margin:14px 0}.game-registration-layout .gameRegistrationJoin button{width:100%;min-height:46px}.game-registration-layout .reg-public-list{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.game-registration-layout .reg-public-list span{background:#edf5f1;border:1px solid #d6e7df;border-radius:999px;padding:7px 12px;font-size:13px;color:#28533f}.game-registration-layout .tablewrap{overflow-x:auto;border:1px solid #e0e9e3;border-radius:13px;background:#fff;margin:10px 0 20px}.game-registration-layout .tablewrap table{width:100%;border-collapse:separate;border-spacing:0;min-width:680px}.game-registration-layout .tablewrap th{background:#edf5f0;color:#315443;font-size:12px;text-transform:uppercase;letter-spacing:.035em;padding:12px 11px;white-space:nowrap}.game-registration-layout .tablewrap td{padding:11px;border-top:1px solid #e9efeb;color:#30483c;font-size:13px;vertical-align:middle}.game-registration-layout .tablewrap tbody tr:nth-child(even){background:#fbfdfb}.game-registration-layout .tablewrap tbody tr:hover{background:#f0f7f2}.game-registration-layout .reg-actions{display:flex;gap:6px;flex-wrap:wrap}.game-registration-layout .reg-report{font-variant-numeric:tabular-nums;white-space:nowrap}.game-registration-layout .game-reg-report-filters{padding:16px;background:#f5f9f6;border:1px solid #e1ebe4;border-radius:15px;margin:12px 0}.game-registration-layout .game-reg-report-filters .reg-actions{align-items:end}.game-registration-layout .muted{line-height:1.5}@media(max-width:760px){.game-registration-layout{padding:13px;border-radius:14px}.game-registration-layout #gameRegistrationCreate{grid-template-columns:1fr}.game-registration-layout .gameRegistrationJoin{grid-template-columns:1fr}.game-registration-layout .gameRegistrationJoin button{width:100%}.game-registration-layout>.panelhead:first-child{align-items:flex-start}.game-registration-layout>.panelhead:first-child .tag{font-size:12px}.game-registration-layout .game-reg-report-filters{grid-template-columns:1fr!important}.game-registration-layout .game-reg-report-filters .reg-actions{display:grid;grid-template-columns:1fr 1fr}.game-registration-layout .game-reg-report-filters button{width:100%}}@media(max-width:420px){.game-registration-layout>.panelhead:first-child{display:block}.game-registration-layout>.panelhead:first-child .tag{display:inline-block;margin-top:10px}.game-registration-layout .game-reg-report-filters .reg-actions{grid-template-columns:1fr}}
/* V254: campo Classe amplo, visível e editável no Controle e Sorteio */
#athleteControlTable{min-width:1320px!important;table-layout:fixed!important}#athleteControlTable th:nth-child(2),#athleteControlTable td:nth-child(2){width:250px!important;min-width:250px!important}#athleteControlTable td.athlete-class-cell input[data-ac-class]{display:block!important;width:230px!important;min-width:230px!important;max-width:230px!important;padding:9px 10px!important;box-sizing:border-box!important;font-size:14px!important;background:#fff!important;color:#173f32!important;border:1px solid #9aafa4!important;border-radius:7px!important}
</style>`;
 return css+`<section class="panel game-registration-layout"><div class="panelhead"><div><h2>📝 Inscrições de Jogos</h2><p class="muted">Escolha seu nome na lista e informe seu número individual de cadastro para confirmar a inscrição. O número não aparece na lista pública.</p></div><span class="tag">${events.length} jogos cadastrados</span></div>
 ${admin?`<form id="gameRegistrationCreate" class="formgrid"><label>Nome do jogo / evento<input name="title" required placeholder="Ex.: Torneio de futebol"></label><label>Categoria<select name="category" required><option value="prata">Prata</option><option value="ouro">Ouro</option><option value="diamante">Diamante</option></select></label><label>Faixa de nascimento permitida (ex.: 1977-1988)<input name="allowed_birth_years" required placeholder="Ex.: 1977-1988"></label><label>Data do jogo<input type="date" name="game_date" required></label><label>Abertura das inscrições<input type="datetime-local" name="opens_at" required></label><label>Fechamento das inscrições<input type="datetime-local" name="closes_at" required></label><label>Limite de atletas<input type="number" name="max_athletes" min="1" max="1000" value="100" required></label><div><button class="primary" type="submit">➕ Criar jogo e abrir inscrições</button></div></form>`:''}
 ${gameRegistrationPlayers.length?'':`<div class="notice warning"><strong>Lista de atletas não carregada.</strong><p>${esc(gameRegistrationLoadError||'Não foi possível obter a lista de atletas.')}</p><button class="secondary" type="button" data-game-reg-retry>🔄 Tentar carregar atletas novamente</button></div>`}
 <div class="panelhead"><h3>Inscrições abertas</h3><button class="secondary" type="button" data-tab-direct="votacao">🗳️ Acessar votação pública</button></div>
 ${active.length?active.map(e=>{const current=regs.filter(r=>r.event_id===e.id&&r.status==='Inscrito');const eventOptions=eligiblePlayers.slice().sort((a,b)=>String(a.full_name||a.name||'').localeCompare(String(b.full_name||b.name||''),'pt-BR')).map(p=>`<option value="${p.id}">${esc(p.full_name||p.name)} — ${esc(categoryLabel[String(p.category).toLowerCase()]||p.category)}</option>`).join('');return `<div class="panel subpanel"><h3>${esc(e.title)} — ${esc(categoryLabel[e.category]||e.category)}</h3><p>Jogo: ${esc(e.game_date)} · Encerramento: ${fmtDate(e.closes_at)} · Vagas: ${current.length}/${e.max_athletes}</p><p class="registration-countdown" data-registration-countdown data-opens-at="${new Date(e.opens_at).getTime()}" data-closes-at="${new Date(e.closes_at).getTime()}" data-event-active="${e.active?'true':'false'}" style="font-weight:700;color:#075b40;background:#eaf5ef;border-radius:8px;padding:9px 12px">Calculando prazo...</p>${Date.now()<new Date(e.opens_at).getTime()?`<p class="muted" style="background:#fff7e6;border:1px solid #f0d9a8;padding:8px;border-radius:8px">Inscrições ainda não abertas. Você já pode selecionar seu nome e informar seu número individual; o envio será liberado em ${fmtDate(e.opens_at)}.</p>`:''}<form class="gameRegistrationJoin formgrid" data-event-id="${e.id}"><label>Atleta cadastrado<select name="player_id" required><option value="">Selecione seu nome na lista</option>${eventOptions}</select></label><label>Seu número individual<input name="registration_number" type="password" inputmode="numeric" autocomplete="off" required placeholder="Somente você deve saber"></label><div><button class="primary" type="submit">✅ Confirmar inscrição</button></div></form><h4>Atletas inscritos</h4><div class="reg-public-list">${current.length?current.map(r=>`<span>${esc(r.player_name)}</span>`).join(''):'<span>Ainda não há atletas inscritos.</span>'}</div></div>`}).join(''):'<p class="muted">Não há inscrições abertas neste momento.</p>'}
 <h3>Jogos cadastrados</h3><div class="tablewrap"><table><thead><tr><th>Jogo</th><th>Data</th><th>Categoria</th><th>Período de inscrição</th><th>Inscritos</th><th>Status</th>${admin?'<th>Ações</th>':''}</tr></thead><tbody>${events.map(e=>{const rr=regs.filter(r=>r.event_id===e.id&&r.status==='Inscrito');const open=e.active&&Date.now()>=new Date(e.opens_at).getTime()&&Date.now()<=new Date(e.closes_at).getTime();return `<tr><td>${esc(e.title)}</td><td>${esc(e.game_date)}</td><td>${esc(categoryLabel[e.category]||e.category)}</td><td>${fmtDate(e.opens_at)} – ${fmtDate(e.closes_at)}</td><td>${rr.length}/${e.max_athletes}</td><td>${open?'Aberta':e.active?'Fechada':'Inativa'}</td>${admin?`<td class="reg-actions"><button class="smallbtn" data-game-event-edit="${e.id}">✏️ Alterar</button><button class="danger smallbtn" data-game-event-delete="${e.id}">🗑️ Excluir</button></td>`:''}</tr>`}).join('')}</tbody></table></div>
 <h3>Relação de inscritos — filtros e impressão</h3><p class="muted">Filtre por jogo, período ou categoria. A impressão respeita os filtros selecionados e mantém a ordem cronológica da inscrição.</p>
 <div class="formgrid game-reg-report-filters" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;align-items:end">
 <label>Jogo<select id="gameRegFilterEvent"><option value="">Todos os jogos</option>${events.map(e=>`<option value="${e.id}">${esc(e.title)}</option>`).join('')}</select></label>
 <label>Data inicial<input type="date" id="gameRegFilterFrom"></label><label>Data final<input type="date" id="gameRegFilterTo"></label>
 <label>Categoria<select id="gameRegFilterCategory"><option value="">Todas</option><option value="ouro">Ouro</option><option value="prata">Prata</option><option value="diamante">Diamante</option></select></label>
 <div class="reg-actions"><button class="secondary" type="button" data-game-reg-filter-clear>Limpar filtros</button><button class="primary" type="button" data-game-reg-print>🖨️ Imprimir relação</button></div></div>
 <div class="tablewrap"><table id="gameRegPublicReportTable"><thead><tr><th>Ordem</th><th>Data</th><th>Horário</th><th>Categoria</th><th>Nome</th><th>Posição</th><th>Nascimento</th><th>Time A x Time B</th>${admin?'<th>Ações</th>':''}</tr></thead><tbody>${regs.filter(r=>r.status==='Inscrito').slice().sort((a,b)=>new Date(a.registered_at)-new Date(b.registered_at)||String(a.id).localeCompare(String(b.id))).map((r,i)=>{const ev=events.find(e=>e.id===r.event_id),pl=gameRegistrationPlayers.find(p=>String(p.id)===String(r.player_id)),dt=r.registered_at?new Date(r.registered_at):null;const date=dt&&!Number.isNaN(dt.getTime())?dt.toLocaleDateString('pt-BR'):'—',time=dt&&!Number.isNaN(dt.getTime())?`${dt.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false})},${String(dt.getMilliseconds()).padStart(3,'0').slice(0,2)}`:'—';return `<tr data-game-reg-row data-event="${esc(r.event_id)}" data-category="${esc(String(ev?.category||r.category||'').toLowerCase())}" data-team="${esc(pl?.team_id||'')}" data-nickname="${esc(pl?.nickname||'')}" data-date="${dt&&!Number.isNaN(dt.getTime())?dt.toISOString().slice(0,10):''}"><td>${i+1}</td><td>${date}</td><td class="reg-report">${time}</td><td>${esc(categoryLabel[ev?.category||r.category]||ev?.category||r.category||'—')}</td><td>${esc(r.player_name)}</td><td>${esc(pl?.position||'—')}</td><td>${esc(r.birth_date||'—')}</td><td>${/rachão|rachao/i.test(ev?.title||'')?'':esc(ev?.title||'Jogo removido')}</td>${admin?`<td class="reg-actions"><button class="smallbtn" data-game-reg-edit="${r.id}">✏️ Alterar</button><button class="danger smallbtn" data-game-reg-delete="${r.id}">🗑️ Excluir</button></td>`:''}</tr>`}).join('')}</tbody></table></div><p class="muted" id="gameRegFilterCount">${regs.filter(r=>r.status==='Inscrito').length} inscrição(ões).</p>
 <section id="gameRegPrintArea" style="display:none"></section>
 </section>`;
}
function applyGameRegistrationReportFilters(){
 const table=document.getElementById('gameRegPublicReportTable');if(!table)return;
 const event=document.getElementById('gameRegFilterEvent')?.value||'',from=document.getElementById('gameRegFilterFrom')?.value||'',to=document.getElementById('gameRegFilterTo')?.value||'',category=document.getElementById('gameRegFilterCategory')?.value||'';
 let visible=0;table.querySelectorAll('[data-game-reg-row]').forEach(row=>{const d=row.dataset.date||'',ok=(!event||row.dataset.event===event)&&(!from||d>=from)&&(!to||d<=to)&&(!category||row.dataset.category===category);row.hidden=!ok;if(ok){visible++;const n=row.querySelector('td');if(n)n.textContent=visible;}});
 const count=document.getElementById('gameRegFilterCount');if(count)count.textContent=`${visible} inscrição(ões) conforme os filtros.`;
}
function printGameRegistrationReport(){
 applyGameRegistrationReportFilters();
 const sourceTable=document.getElementById('gameRegPublicReportTable');
 if(!sourceTable)return;
 const sourceRows=[...sourceTable.querySelectorAll('tbody tr[data-game-reg-row]')].filter(row=>!row.hidden);
 const printTable=document.createElement('table');
 const thead=document.createElement('thead'),headRow=document.createElement('tr');
 ['Nº','Data','Horário','Categoria','Nome','Apelido','Posição','Time A','x','Time B'].forEach(label=>{const th=document.createElement('th');th.textContent=label;headRow.appendChild(th)});
 thead.appendChild(headRow);printTable.appendChild(thead);
 const tbody=document.createElement('tbody');
 sourceRows.forEach((row,index)=>{
  const cells=[...row.children];
  const matchup=String(cells[7]?.textContent||'').trim();
  let home='',away='';
  if(matchup&&!/rachão|rachao/i.test(matchup)){
   const parts=matchup.split(/\s+(?:x|×|vs\.?|versus)\s+/i);
   if(parts.length>=2){home=parts.shift().trim();away=parts.join(' x ').trim();}
   // Se o título for apenas um identificador (ex.: "Jogo 01") ou qualquer nome sem confronto,
   // não preencher Time A nem Time B: manter as duas células vazias.
  }
  const values=[String(index+1),cells[1]?.textContent?.trim()||'',cells[2]?.textContent?.trim()||'',cells[3]?.textContent?.trim()||'',cells[4]?.textContent?.trim()||'',row.dataset.nickname||'',cells[5]?.textContent?.trim()||'',home,'x',away];
  const tr=document.createElement('tr');
  values.forEach(value=>{const td=document.createElement('td');td.textContent=value;tr.appendChild(td)});
  tbody.appendChild(tr);
 });
 printTable.appendChild(tbody);
 const event=document.getElementById('gameRegFilterEvent'),category=document.getElementById('gameRegFilterCategory'),from=document.getElementById('gameRegFilterFrom')?.value,to=document.getElementById('gameRegFilterTo')?.value;
 const filters=[event?.selectedOptions[0]?.text||'Todos os jogos',category?.selectedOptions[0]?.text||'Todas as categorias',from?`De: ${from}`:'',to?`Até: ${to}`:''].filter(Boolean).join(' | ');
 const header=`<header><h1>OURO & PRATA — Relação de inscritos</h1><p>${esc(filters)}</p><p>Emitido em ${new Date().toLocaleString('pt-BR')}</p></header>`;
 const printWindow=window.open('','_blank');
 if(!printWindow){toast('Permita janelas pop-up para imprimir a relação.','error');return;}
 printWindow.document.open();
 printWindow.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OURO & PRATA — Relação de inscritos</title><style>*{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#111;margin:0;padding:8mm}header{text-align:center;margin:0 0 10px}header h1{font-size:15pt;margin:0 0 5px}header p{font-size:9pt;margin:3px}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:8.5pt}th,td{border:1px solid #555;padding:4px 5px;text-align:left;vertical-align:middle;overflow-wrap:anywhere}th{background:#eee;font-weight:700}th:nth-child(1),td:nth-child(1){width:5%}th:nth-child(2),td:nth-child(2){width:8%}th:nth-child(3),td:nth-child(3){width:8%}th:nth-child(4),td:nth-child(4){width:8%}th:nth-child(5),td:nth-child(5){width:30%}th:nth-child(6),td:nth-child(6){width:10%}th:nth-child(7),td:nth-child(7){width:14%}th:nth-child(8),td:nth-child(8){width:5%;text-align:center}th:nth-child(9),td:nth-child(9){width:2%;text-align:center}th:nth-child(10),td:nth-child(10){width:5%;text-align:center}tr{break-inside:avoid;page-break-inside:avoid}thead{display:table-header-group}@page{size:A4 portrait;margin:8mm}@media print{body{padding:0}}</style></head><body>${header}${printTable.outerHTML}</body></html>`);
 printWindow.document.close();
 printWindow.onload=()=>{printWindow.focus();printWindow.print();};
}
async function submitGameRegistrationCreate(form){
 const f=new FormData(form),category=String(f.get('category')),years=parseBirthYearRange(f.get('allowed_birth_years'));
 if(!years?.length){toast('Informe uma faixa de anos de nascimento válida.','error');return}const opens=new Date(f.get('opens_at')),closes=new Date(f.get('closes_at'));if(!(closes>opens)){toast('O fechamento deve ser posterior à abertura.','error');return}
 if(!await askConfirm('Confirma salvar e abrir este jogo para inscrições?'))return;
 const {error}=await supabase.from('game_registration_events').insert({title:String(f.get('title')).trim(),game_date:f.get('game_date'),opens_at:opens.toISOString(),closes_at:closes.toISOString(),max_athletes:Number(f.get('max_athletes')),category,allowed_birth_years:[...new Set(years)],created_by:state.session?.user?.id,active:true});if(error){toast('Não foi possível criar o jogo: '+error.message,'error');return}toast('Jogo cadastrado.');gameRegistrationLoaded=false;await refreshGameRegistrationView();
}
async function submitGameRegistrationJoin(form){
 const f=new FormData(form),eventId=form.dataset.eventId,playerId=String(f.get('player_id')||''),regNo=String(f.get('registration_number')||'').trim();if(!playerId||!/^\d+$/.test(regNo)){toast('Selecione seu nome e informe seu número individual.','error');return}
 const event=gameRegistrationEvents.find(e=>String(e.id)===String(eventId));const now=Date.now();if(!event||!event.active){toast('Este jogo está inativo e não aceita inscrições.','error');return}if(now<new Date(event.opens_at).getTime()){toast('Inscrição ainda não liberada. Você pode deixar os dados preenchidos; o envio estará disponível a partir de '+fmtDate(event.opens_at)+'.','error');return}if(now>new Date(event.closes_at).getTime()){toast('O prazo de inscrição deste jogo já terminou.','error');return}
 const {data,error}=await supabase.rpc('register_game_athlete_public',{p_event_id:eventId,p_player_id:playerId,p_registration_number:Number(regNo)});
 if(error){toast('Não foi possível confirmar a inscrição: '+error.message,'error');return}
 if(data?.requires_transfer){
  const previousTitle=String(data.previous_event_title||'outro jogo');
  const accepted=await askConfirm(`Este atleta já está inscrito em \"${previousTitle}\". Deseja CANCELAR a inscrição anterior e TRANSFERIR para \"${event.title}\"? A troca só será concluída se o novo jogo aceitar a inscrição.`);
  if(!accepted)return;
  const moved=await supabase.rpc('transfer_game_athlete_public',{p_event_id:eventId,p_player_id:playerId,p_registration_number:Number(regNo)});
  if(moved.error){toast('Não foi possível trocar de jogo: '+moved.error.message,'error');return}
  if(moved.data?.ok===false){toast(moved.data.message||'A troca não foi autorizada.','error');return}
  toast(moved.data?.message||'Inscrição transferida com sucesso.');
 }else if(data?.ok===false){toast(data.message||'Inscrição não autorizada.','error');return}
 else toast(data?.message||'Inscrição realizada com sucesso.');
 gameRegistrationLoaded=false;await refreshGameRegistrationView();
}
function gameEventLocalDateTime(value){if(!value)return '';const d=new Date(value);if(Number.isNaN(d.getTime()))return '';const pad=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`}
function defaultBirthYears(category){return []}
function parseBirthYearRange(value){const raw=String(value||'').trim();if(!raw)return [];const m=raw.match(/^(\d{4})\s*[-–aA]\s*(\d{4})$/);let years=[];if(m){const a=Number(m[1]),b=Number(m[2]);if(a<1900||b>2100||a>b)return null;for(let y=a;y<=b;y++)years.push(y)}else{years=raw.split(',').map(x=>Number(x.trim()));if(years.some(y=>!Number.isInteger(y)||y<1900||y>2100))return null}return [...new Set(years)]}
function editGameRegistrationEvent(id){
 if(!isAdmin())return;const e=gameRegistrationEvents.find(x=>String(x.id)===String(id));if(!e)return;
 const category=String(e.category||'prata').toLowerCase();const years=Array.isArray(e.allowed_birth_years)&&e.allowed_birth_years.length?`${Math.min(...e.allowed_birth_years)}-${Math.max(...e.allowed_birth_years)}`:'';
 document.getElementById('gameRegistrationEditModal')?.remove();
 document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="gameRegistrationEditModal"><div class="modalbox config-modal"><button class="close" type="button" data-game-reg-edit-close>×</button><div class="eyebrow">INSCRIÇÕES DE JOGOS</div><h2>Alterar jogo — todos os campos</h2><label>Nome do jogo / evento<input id="greTitle" value="${esc(e.title||'')}" required></label><label>Data do jogo<input id="greGameDate" type="date" value="${esc(String(e.game_date||'').slice(0,10))}" required></label><label>Categoria<select id="greCategory"><option value="prata" ${category==='prata'?'selected':''}>Prata</option><option value="ouro" ${category==='ouro'?'selected':''}>Ouro</option><option value="diamante" ${category==='diamante'?'selected':''}>Diamante</option></select></label><label>Abertura das inscrições<input id="greOpens" type="datetime-local" value="${gameEventLocalDateTime(e.opens_at)}" required></label><label>Fechamento das inscrições<input id="greCloses" type="datetime-local" value="${gameEventLocalDateTime(e.closes_at)}" required></label><label>Limite de atletas<input id="greMax" type="number" min="1" max="1000" value="${Number(e.max_athletes)||100}" required></label><label>Faixa de nascimento permitida<input id="greYears" value="${esc(years)}" placeholder="Ex.: 1977-1988" required></label><label>Status do jogo<select id="greActive"><option value="true" ${e.active?'selected':''}>Ativo</option><option value="false" ${!e.active?'selected':''}>Inativo</option></select></label><div class="modal-actions"><button class="secondary" type="button" data-game-reg-edit-close>Cancelar</button><button class="primary" type="button" data-game-reg-edit-save="${e.id}">💾 Salvar todas as alterações</button></div></div></div>`);
 document.querySelectorAll('[data-game-reg-edit-close]').forEach(b=>b.addEventListener('click',()=>document.getElementById('gameRegistrationEditModal')?.remove()));
 document.querySelector('[data-game-reg-edit-save]')?.addEventListener('click',()=>saveGameRegistrationEventEdit(e.id));
}
async function saveGameRegistrationEventEdit(id){
 if(!isAdmin())return;const title=document.getElementById('greTitle')?.value.trim(),gameDate=document.getElementById('greGameDate')?.value,category=document.getElementById('greCategory')?.value,opensText=document.getElementById('greOpens')?.value,closesText=document.getElementById('greCloses')?.value,max=Number(document.getElementById('greMax')?.value),yearText=document.getElementById('greYears')?.value,active=document.getElementById('greActive')?.value==='true';
 const opens=new Date(opensText),closes=new Date(closesText),years=parseBirthYearRange(yearText);
 if(!title||!gameDate||!['prata','ouro','diamante'].includes(category)||Number.isNaN(opens.getTime())||Number.isNaN(closes.getTime())||closes<=opens||!Number.isInteger(max)||max<1||max>1000||!years?.length){toast('Confira todos os campos. Verifique datas, limite e faixa de nascimento.','error');return}
 
 if(!await askConfirm('Confirma SALVAR todas as alterações deste jogo?'))return;
 const {error}=await supabase.from('game_registration_events').update({title,game_date:gameDate,category,opens_at:opens.toISOString(),closes_at:closes.toISOString(),max_athletes:max,allowed_birth_years:years,active}).eq('id',id);
 if(error){toast('Não foi possível salvar as alterações: '+error.message,'error');return}
 document.getElementById('gameRegistrationEditModal')?.remove();toast('Todos os campos do jogo foram atualizados.');gameRegistrationLoaded=false;await refreshGameRegistrationView();
}
async function deleteGameRegistrationEvent(id){if(!isAdmin())return;if(!await askConfirm('Confirma EXCLUIR este jogo/evento? As inscrições vinculadas também poderão ser removidas conforme as regras do banco.'))return;const {error}=await supabase.from('game_registration_events').delete().eq('id',id);if(error){toast('Não foi possível excluir: '+error.message,'error');return}toast('Jogo excluído.');gameRegistrationLoaded=false;await refreshGameRegistrationView()}
async function editGameRegistration(id){if(!isAdmin())return;const r=gameAthleteRegistrations.find(x=>String(x.id)===String(id));if(!r)return;const n=prompt('Informe o novo número individual do atleta para validar a alteração:', '');if(n===null)return;const p=state.players.find(x=>String(x.registration_number)===String(n).trim());if(!p){toast('Número de cadastro não encontrado na base administrativa.','error');return}if(!await askConfirm(`Confirma SALVAR a alteração da inscrição para ${p.full_name||p.name}?`))return;const {error}=await supabase.from('game_athlete_registrations').update({player_id:p.id,player_name:p.full_name||p.name,birth_date:p.birth_date,category:String(p.category).toLowerCase()}).eq('id',id);if(error){toast('Não foi possível alterar: '+error.message,'error');return}toast('Inscrição alterada e salva.');gameRegistrationLoaded=false;await refreshGameRegistrationView()}
async function deleteGameRegistration(id){if(!isAdmin())return;if(!await askConfirm('Confirma EXCLUIR esta inscrição? Esta ação não poderá ser desfeita.'))return;const {error}=await supabase.from('game_athlete_registrations').delete().eq('id',id);if(error){toast('Não foi possível excluir: '+error.message,'error');return}toast('Inscrição excluída.');gameRegistrationLoaded=false;await refreshGameRegistrationView()}
function siteQrCodeView(){return `<section class="panel"><div class="panelhead"><div><h2>▦ QR Code — Ouro & Prata</h2><p class="muted">Aponte a câmera do celular para acessar diretamente o site oficial do projeto.</p></div></div><div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:28px;padding:24px 8px"><div style="background:#fff;padding:16px;border:1px solid #d7e2dc;border-radius:16px;max-width:340px;width:100%;text-align:center"><img src="data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0nMS4wJyBlbmNvZGluZz0nVVRGLTgnPz4KPHN2ZyB3aWR0aD0iNDkuMm1tIiBoZWlnaHQ9IjQ5LjJtbSIgdmVyc2lvbj0iMS4xIiB2aWV3Qm94PSIwIDAgNDkuMiA0OS4yIiBmaWxsX2NvbG9yPSIjMDY0YjM1IiBiYWNrX2NvbG9yPSJ3aGl0ZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cGF0aCBkPSJNNC44LDQuOEg2VjZINC44ek02LDQuOEg3LjJWNkg2ek03LjIsNC44SDguNFY2SDcuMnpNOC40LDQuOEg5LjZWNkg4LjR6TTkuNiw0LjhIMTAuOFY2SDkuNnpNMTAuOCw0LjhIMTJWNkgxMC44ek0xMiw0LjhIMTMuMlY2SDEyek0xNC40LDQuOEgxNS42VjZIMTQuNHpNMTgsNC44SDE5LjJWNkgxOHpNMjYuNCw0LjhIMjcuNlY2SDI2LjR6TTI3LjYsNC44SDI4LjhWNkgyNy42ek0zMCw0LjhIMzEuMlY2SDMwek0zMS4yLDQuOEgzMi40VjZIMzEuMnpNMzMuNiw0LjhIMzQuOFY2SDMzLjZ6TTM2LDQuOEgzNy4yVjZIMzZ6TTM3LjIsNC44SDM4LjRWNkgzNy4yek0zOC40LDQuOEgzOS42VjZIMzguNHpNMzkuNiw0LjhINDAuOFY2SDM5LjZ6TTQwLjgsNC44SDQyVjZINDAuOHpNNDIsNC44SDQzLjJWNkg0MnpNNDMuMiw0LjhINDQuNFY2SDQzLjJ6TTQuOCw2SDZWNy4ySDQuOHpNMTIsNkgxMy4yVjcuMkgxMnpNMTUuNiw2SDE2LjhWNy4ySDE1LjZ6TTIxLjYsNkgyMi44VjcuMkgyMS42ek0yMi44LDZIMjRWNy4ySDIyLjh6TTI3LjYsNkgyOC44VjcuMkgyNy42ek0zMCw2SDMxLjJWNy4ySDMwek0zMy42LDZIMzQuOFY3LjJIMzMuNnpNMzYsNkgzNy4yVjcuMkgzNnpNNDMuMiw2SDQ0LjRWNy4ySDQzLjJ6TTQuOCw3LjJINlY4LjRINC44ek03LjIsNy4ySDguNFY4LjRINy4yek04LjQsNy4ySDkuNlY4LjRIOC40ek05LjYsNy4ySDEwLjhWOC40SDkuNnpNMTIsNy4ySDEzLjJWOC40SDEyek0xNC40LDcuMkgxNS42VjguNEgxNC40ek0xNS42LDcuMkgxNi44VjguNEgxNS42ek0xNi44LDcuMkgxOFY4LjRIMTYuOHpNMTgsNy4ySDE5LjJWOC40SDE4ek0yMS42LDcuMkgyMi44VjguNEgyMS42ek0yMi44LDcuMkgyNFY4LjRIMjIuOHpNMjQsNy4ySDI1LjJWOC40SDI0ek0zMCw3LjJIMzEuMlY4LjRIMzB6TTMyLjQsNy4ySDMzLjZWOC40SDMyLjR6TTMzLjYsNy4ySDM0LjhWOC40SDMzLjZ6TTM2LDcuMkgzNy4yVjguNEgzNnpNMzguNCw3LjJIMzkuNlY4LjRIMzguNHpNMzkuNiw3LjJINDAuOFY4LjRIMzkuNnpNNDAuOCw3LjJINDJWOC40SDQwLjh6TTQzLjIsNy4ySDQ0LjRWOC40SDQzLjJ6TTQuOCw4LjRINlY5LjZINC44ek03LjIsOC40SDguNFY5LjZINy4yek04LjQsOC40SDkuNlY5LjZIOC40ek05LjYsOC40SDEwLjhWOS42SDkuNnpNMTIsOC40SDEzLjJWOS42SDEyek0xNi44LDguNEgxOFY5LjZIMTYuOHpNMjAuNCw4LjRIMjEuNlY5LjZIMjAuNHpNMjEuNiw4LjRIMjIuOFY5LjZIMjEuNnpNMjcuNiw4LjRIMjguOFY5LjZIMjcuNnpNMjguOCw4LjRIMzBWOS42SDI4Ljh6TTMwLDguNEgzMS4yVjkuNkgzMHpNMzIuNCw4LjRIMzMuNlY5LjZIMzIuNHpNMzMuNiw4LjRIMzQuOFY5LjZIMzMuNnpNMzYsOC40SDM3LjJWOS42SDM2ek0zOC40LDguNEgzOS42VjkuNkgzOC40ek0zOS42LDguNEg0MC44VjkuNkgzOS42ek00MC44LDguNEg0MlY5LjZINDAuOHpNNDMuMiw4LjRINDQuNFY5LjZINDMuMnpNNC44LDkuNkg2VjEwLjhINC44ek03LjIsOS42SDguNFYxMC44SDcuMnpNOC40LDkuNkg5LjZWMTAuOEg4LjR6TTkuNiw5LjZIMTAuOFYxMC44SDkuNnpNMTIsOS42SDEzLjJWMTAuOEgxMnpNMTQuNCw5LjZIMTUuNlYxMC44SDE0LjR6TTE1LjYsOS42SDE2LjhWMTAuOEgxNS42ek0xOCw5LjZIMTkuMlYxMC44SDE4ek0yMS42LDkuNkgyMi44VjEwLjhIMjEuNnpNMjIuOCw5LjZIMjRWMTAuOEgyMi44ek0yNS4yLDkuNkgyNi40VjEwLjhIMjUuMnpNMjguOCw5LjZIMzBWMTAuOEgyOC44ek0zMCw5LjZIMzEuMlYxMC44SDMwek0zNiw5LjZIMzcuMlYxMC44SDM2ek0zOC40LDkuNkgzOS42VjEwLjhIMzguNHpNMzkuNiw5LjZINDAuOFYxMC44SDM5LjZ6TTQwLjgsOS42SDQyVjEwLjhINDAuOHpNNDMuMiw5LjZINDQuNFYxMC44SDQzLjJ6TTQuOCwxMC44SDZWMTJINC44ek0xMiwxMC44SDEzLjJWMTJIMTJ6TTE2LjgsMTAuOEgxOFYxMkgxNi44ek0yMS42LDEwLjhIMjIuOFYxMkgyMS42ek0yNS4yLDEwLjhIMjYuNFYxMkgyNS4yek0yNy42LDEwLjhIMjguOFYxMkgyNy42ek0zMS4yLDEwLjhIMzIuNFYxMkgzMS4yek0zMi40LDEwLjhIMzMuNlYxMkgzMi40ek0zMy42LDEwLjhIMzQuOFYxMkgzMy42ek0zNiwxMC44SDM3LjJWMTJIMzZ6TTQzLjIsMTAuOEg0NC40VjEySDQzLjJ6TTQuOCwxMkg2VjEzLjJINC44ek02LDEySDcuMlYxMy4ySDZ6TTcuMiwxMkg4LjRWMTMuMkg3LjJ6TTguNCwxMkg5LjZWMTMuMkg4LjR6TTkuNiwxMkgxMC44VjEzLjJIOS42ek0xMC44LDEySDEyVjEzLjJIMTAuOHpNMTIsMTJIMTMuMlYxMy4ySDEyek0xNC40LDEySDE1LjZWMTMuMkgxNC40ek0xNi44LDEySDE4VjEzLjJIMTYuOHpNMTkuMiwxMkgyMC40VjEzLjJIMTkuMnpNMjEuNiwxMkgyMi44VjEzLjJIMjEuNnpNMjQsMTJIMjUuMlYxMy4ySDI0ek0yNi40LDEySDI3LjZWMTMuMkgyNi40ek0yOC44LDEySDMwVjEzLjJIMjguOHpNMzEuMiwxMkgzMi40VjEzLjJIMzEuMnpNMzMuNiwxMkgzNC44VjEzLjJIMzMuNnpNMzYsMTJIMzcuMlYxMy4ySDM2ek0zNy4yLDEySDM4LjRWMTMuMkgzNy4yek0zOC40LDEySDM5LjZWMTMuMkgzOC40ek0zOS42LDEySDQwLjhWMTMuMkgzOS42ek00MC44LDEySDQyVjEzLjJINDAuOHpNNDIsMTJINDMuMlYxMy4ySDQyek00My4yLDEySDQ0LjRWMTMuMkg0My4yek0xNC40LDEzLjJIMTUuNlYxNC40SDE0LjR6TTE1LjYsMTMuMkgxNi44VjE0LjRIMTUuNnpNMTYuOCwxMy4ySDE4VjE0LjRIMTYuOHpNMTgsMTMuMkgxOS4yVjE0LjRIMTh6TTE5LjIsMTMuMkgyMC40VjE0LjRIMTkuMnpNMjAuNCwxMy4ySDIxLjZWMTQuNEgyMC40ek0yMi44LDEzLjJIMjRWMTQuNEgyMi44ek0yNi40LDEzLjJIMjcuNlYxNC40SDI2LjR6TTI3LjYsMTMuMkgyOC44VjE0LjRIMjcuNnpNMzEuMiwxMy4ySDMyLjRWMTQuNEgzMS4yek0zMi40LDEzLjJIMzMuNlYxNC40SDMyLjR6TTEwLjgsMTQuNEgxMlYxNS42SDEwLjh6TTEyLDE0LjRIMTMuMlYxNS42SDEyek0xNi44LDE0LjRIMThWMTUuNkgxNi44ek0xOCwxNC40SDE5LjJWMTUuNkgxOHpNMTkuMiwxNC40SDIwLjRWMTUuNkgxOS4yek0yMC40LDE0LjRIMjEuNlYxNS42SDIwLjR6TTIxLjYsMTQuNEgyMi44VjE1LjZIMjEuNnpNMjUuMiwxNC40SDI2LjRWMTUuNkgyNS4yek0yNi40LDE0LjRIMjcuNlYxNS42SDI2LjR6TTI3LjYsMTQuNEgyOC44VjE1LjZIMjcuNnpNMzEuMiwxNC40SDMyLjRWMTUuNkgzMS4yek0zMi40LDE0LjRIMzMuNlYxNS42SDMyLjR6TTMzLjYsMTQuNEgzNC44VjE1LjZIMzMuNnpNMzYsMTQuNEgzNy4yVjE1LjZIMzZ6TTM4LjQsMTQuNEgzOS42VjE1LjZIMzguNHpNNDAuOCwxNC40SDQyVjE1LjZINDAuOHpNNDMuMiwxNC40SDQ0LjRWMTUuNkg0My4yek00LjgsMTUuNkg2VjE2LjhINC44ek02LDE1LjZINy4yVjE2LjhINnpNOS42LDE1LjZIMTAuOFYxNi44SDkuNnpNMTAuOCwxNS42SDEyVjE2LjhIMTAuOHpNMTQuNCwxNS42SDE1LjZWMTYuOEgxNC40ek0xOCwxNS42SDE5LjJWMTYuOEgxOHpNMjAuNCwxNS42SDIxLjZWMTYuOEgyMC40ek0yMi44LDE1LjZIMjRWMTYuOEgyMi44ek0yNi40LDE1LjZIMjcuNlYxNi44SDI2LjR6TTI3LjYsMTUuNkgyOC44VjE2LjhIMjcuNnpNMjguOCwxNS42SDMwVjE2LjhIMjguOHpNMzEuMiwxNS42SDMyLjRWMTYuOEgzMS4yek0zMi40LDE1LjZIMzMuNlYxNi44SDMyLjR6TTM0LjgsMTUuNkgzNlYxNi44SDM0Ljh6TTM3LjIsMTUuNkgzOC40VjE2LjhIMzcuMnpNMzguNCwxNS42SDM5LjZWMTYuOEgzOC40ek00MC44LDE1LjZINDJWMTYuOEg0MC44ek00MiwxNS42SDQzLjJWMTYuOEg0MnpNNiwxNi44SDcuMlYxOEg2ek03LjIsMTYuOEg4LjRWMThINy4yek0xMiwxNi44SDEzLjJWMThIMTJ6TTE0LjQsMTYuOEgxNS42VjE4SDE0LjR6TTE2LjgsMTYuOEgxOFYxOEgxNi44ek0xOCwxNi44SDE5LjJWMThIMTh6TTIyLjgsMTYuOEgyNFYxOEgyMi44ek0yNCwxNi44SDI1LjJWMThIMjR6TTI1LjIsMTYuOEgyNi40VjE4SDI1LjJ6TTI2LjQsMTYuOEgyNy42VjE4SDI2LjR6TTMwLDE2LjhIMzEuMlYxOEgzMHpNMzQuOCwxNi44SDM2VjE4SDM0Ljh6TTM2LDE2LjhIMzcuMlYxOEgzNnpNMzcuMiwxNi44SDM4LjRWMThIMzcuMnpNMzkuNiwxNi44SDQwLjhWMThIMzkuNnpNNDAuOCwxNi44SDQyVjE4SDQwLjh6TTQyLDE2LjhINDMuMlYxOEg0MnpNNy4yLDE4SDguNFYxOS4ySDcuMnpNOS42LDE4SDEwLjhWMTkuMkg5LjZ6TTE2LjgsMThIMThWMTkuMkgxNi44ek0xOCwxOEgxOS4yVjE5LjJIMTh6TTIwLjQsMThIMjEuNlYxOS4ySDIwLjR6TTIyLjgsMThIMjRWMTkuMkgyMi44ek0yNCwxOEgyNS4yVjE5LjJIMjR6TTI2LjQsMThIMjcuNlYxOS4ySDI2LjR6TTI3LjYsMThIMjguOFYxOS4ySDI3LjZ6TTMxLjIsMThIMzIuNFYxOS4ySDMxLjJ6TTMyLjQsMThIMzMuNlYxOS4ySDMyLjR6TTMzLjYsMThIMzQuOFYxOS4ySDMzLjZ6TTM0LjgsMThIMzZWMTkuMkgzNC44ek0zNiwxOEgzNy4yVjE5LjJIMzZ6TTM3LjIsMThIMzguNFYxOS4ySDM3LjJ6TTQwLjgsMThINDJWMTkuMkg0MC44ek00MiwxOEg0My4yVjE5LjJINDJ6TTQzLjIsMThINDQuNFYxOS4ySDQzLjJ6TTQuOCwxOS4ySDZWMjAuNEg0Ljh6TTEwLjgsMTkuMkgxMlYyMC40SDEwLjh6TTEyLDE5LjJIMTMuMlYyMC40SDEyek0xMy4yLDE5LjJIMTQuNFYyMC40SDEzLjJ6TTE0LjQsMTkuMkgxNS42VjIwLjRIMTQuNHpNMTYuOCwxOS4ySDE4VjIwLjRIMTYuOHpNMTkuMiwxOS4ySDIwLjRWMjAuNEgxOS4yek0yNS4yLDE5LjJIMjYuNFYyMC40SDI1LjJ6TTI2LjQsMTkuMkgyNy42VjIwLjRIMjYuNHpNMjguOCwxOS4ySDMwVjIwLjRIMjguOHpNMzAsMTkuMkgzMS4yVjIwLjRIMzB6TTMxLjIsMTkuMkgzMi40VjIwLjRIMzEuMnpNMzIuNCwxOS4ySDMzLjZWMjAuNEgzMi40ek0zNiwxOS4ySDM3LjJWMjAuNEgzNnpNMzcuMiwxOS4ySDM4LjRWMjAuNEgzNy4yek0zOC40LDE5LjJIMzkuNlYyMC40SDM4LjR6TTM5LjYsMTkuMkg0MC44VjIwLjRIMzkuNnpNNC44LDIwLjRINlYyMS42SDQuOHpNOS42LDIwLjRIMTAuOFYyMS42SDkuNnpNMTAuOCwyMC40SDEyVjIxLjZIMTAuOHpNMTMuMiwyMC40SDE0LjRWMjEuNkgxMy4yek0xNC40LDIwLjRIMTUuNlYyMS42SDE0LjR6TTE4LDIwLjRIMTkuMlYyMS42SDE4ek0yMC40LDIwLjRIMjEuNlYyMS42SDIwLjR6TTIyLjgsMjAuNEgyNFYyMS42SDIyLjh6TTI0LDIwLjRIMjUuMlYyMS42SDI0ek0yNS4yLDIwLjRIMjYuNFYyMS42SDI1LjJ6TTI2LjQsMjAuNEgyNy42VjIxLjZIMjYuNHpNMjcuNiwyMC40SDI4LjhWMjEuNkgyNy42ek0yOC44LDIwLjRIMzBWMjEuNkgyOC44ek0zMCwyMC40SDMxLjJWMjEuNkgzMHpNMzEuMiwyMC40SDMyLjRWMjEuNkgzMS4yek0zMi40LDIwLjRIMzMuNlYyMS42SDMyLjR6TTM2LDIwLjRIMzcuMlYyMS42SDM2ek00MC44LDIwLjRINDJWMjEuNkg0MC44ek00My4yLDIwLjRINDQuNFYyMS42SDQzLjJ6TTQuOCwyMS42SDZWMjIuOEg0Ljh6TTcuMiwyMS42SDguNFYyMi44SDcuMnpNOC40LDIxLjZIOS42VjIyLjhIOC40ek05LjYsMjEuNkgxMC44VjIyLjhIOS42ek0xMiwyMS42SDEzLjJWMjIuOEgxMnpNMTMuMiwyMS42SDE0LjRWMjIuOEgxMy4yek0xNC40LDIxLjZIMTUuNlYyMi44SDE0LjR6TTE2LjgsMjEuNkgxOFYyMi44SDE2Ljh6TTIwLjQsMjEuNkgyMS42VjIyLjhIMjAuNHpNMjIuOCwyMS42SDI0VjIyLjhIMjIuOHpNMjYuNCwyMS42SDI3LjZWMjIuOEgyNi40ek0yNy42LDIxLjZIMjguOFYyMi44SDI3LjZ6TTMxLjIsMjEuNkgzMi40VjIyLjhIMzEuMnpNMzMuNiwyMS42SDM0LjhWMjIuOEgzMy42ek0zNC44LDIxLjZIMzZWMjIuOEgzNC44ek0zNy4yLDIxLjZIMzguNFYyMi44SDM3LjJ6TTM5LjYsMjEuNkg0MC44VjIyLjhIMzkuNnpNNDAuOCwyMS42SDQyVjIyLjhINDAuOHpNNDIsMjEuNkg0My4yVjIyLjhINDJ6TTQuOCwyMi44SDZWMjRINC44ek03LjIsMjIuOEg4LjRWMjRINy4yek0xMC44LDIyLjhIMTJWMjRIMTAuOHpNMTgsMjIuOEgxOS4yVjI0SDE4ek0xOS4yLDIyLjhIMjAuNFYyNEgxOS4yek0yMC40LDIyLjhIMjEuNlYyNEgyMC40ek0yMS42LDIyLjhIMjIuOFYyNEgyMS42ek0yNS4yLDIyLjhIMjYuNFYyNEgyNS4yek0zMy42LDIyLjhIMzQuOFYyNEgzMy42ek0zNC44LDIyLjhIMzZWMjRIMzQuOHpNMzYsMjIuOEgzNy4yVjI0SDM2ek0zOC40LDIyLjhIMzkuNlYyNEgzOC40ek0zOS42LDIyLjhINDAuOFYyNEgzOS42ek00MC44LDIyLjhINDJWMjRINDAuOHpNNDIsMjIuOEg0My4yVjI0SDQyek00My4yLDIyLjhINDQuNFYyNEg0My4yek02LDI0SDcuMlYyNS4ySDZ6TTcuMiwyNEg4LjRWMjUuMkg3LjJ6TTEwLjgsMjRIMTJWMjUuMkgxMC44ek0xMiwyNEgxMy4yVjI1LjJIMTJ6TTEzLjIsMjRIMTQuNFYyNS4ySDEzLjJ6TTE1LjYsMjRIMTYuOFYyNS4ySDE1LjZ6TTE2LjgsMjRIMThWMjUuMkgxNi44ek0xOCwyNEgxOS4yVjI1LjJIMTh6TTIwLjQsMjRIMjEuNlYyNS4ySDIwLjR6TTIxLjYsMjRIMjIuOFYyNS4ySDIxLjZ6TTI0LDI0SDI1LjJWMjUuMkgyNHpNMjUuMiwyNEgyNi40VjI1LjJIMjUuMnpNMjYuNCwyNEgyNy42VjI1LjJIMjYuNHpNMjcuNiwyNEgyOC44VjI1LjJIMjcuNnpNMjguOCwyNEgzMFYyNS4ySDI4Ljh6TTM0LjgsMjRIMzZWMjUuMkgzNC44ek0zNy4yLDI0SDM4LjRWMjUuMkgzNy4yek0zOC40LDI0SDM5LjZWMjUuMkgzOC40ek0zOS42LDI0SDQwLjhWMjUuMkgzOS42ek00MiwyNEg0My4yVjI1LjJINDJ6TTQzLjIsMjRINDQuNFYyNS4ySDQzLjJ6TTYsMjUuMkg3LjJWMjYuNEg2ek04LjQsMjUuMkg5LjZWMjYuNEg4LjR6TTkuNiwyNS4ySDEwLjhWMjYuNEg5LjZ6TTEzLjIsMjUuMkgxNC40VjI2LjRIMTMuMnpNMTQuNCwyNS4ySDE1LjZWMjYuNEgxNC40ek0xNi44LDI1LjJIMThWMjYuNEgxNi44ek0xOS4yLDI1LjJIMjAuNFYyNi40SDE5LjJ6TTIxLjYsMjUuMkgyMi44VjI2LjRIMjEuNnpNMjQsMjUuMkgyNS4yVjI2LjRIMjR6TTI2LjQsMjUuMkgyNy42VjI2LjRIMjYuNHpNMjguOCwyNS4ySDMwVjI2LjRIMjguOHpNMzIuNCwyNS4ySDMzLjZWMjYuNEgzMi40ek0zMy42LDI1LjJIMzQuOFYyNi40SDMzLjZ6TTM0LjgsMjUuMkgzNlYyNi40SDM0Ljh6TTM2LDI1LjJIMzcuMlYyNi40SDM2ek0zNy4yLDI1LjJIMzguNFYyNi40SDM3LjJ6TTQzLjIsMjUuMkg0NC40VjI2LjRINDMuMnpNNiwyNi40SDcuMlYyNy42SDZ6TTkuNiwyNi40SDEwLjhWMjcuNkg5LjZ6TTEwLjgsMjYuNEgxMlYyNy42SDEwLjh6TTEyLDI2LjRIMTMuMlYyNy42SDEyek0xNS42LDI2LjRIMTYuOFYyNy42SDE1LjZ6TTE4LDI2LjRIMTkuMlYyNy42SDE4ek0yMC40LDI2LjRIMjEuNlYyNy42SDIwLjR6TTIyLjgsMjYuNEgyNFYyNy42SDIyLjh6TTI1LjIsMjYuNEgyNi40VjI3LjZIMjUuMnpNMjYuNCwyNi40SDI3LjZWMjcuNkgyNi40ek0yOC44LDI2LjRIMzBWMjcuNkgyOC44ek0zMCwyNi40SDMxLjJWMjcuNkgzMHpNMzEuMiwyNi40SDMyLjRWMjcuNkgzMS4yek0zMi40LDI2LjRIMzMuNlYyNy42SDMyLjR6TTM3LjIsMjYuNEgzOC40VjI3LjZIMzcuMnpNMzkuNiwyNi40SDQwLjhWMjcuNkgzOS42ek00MC44LDI2LjRINDJWMjcuNkg0MC44ek00My4yLDI2LjRINDQuNFYyNy42SDQzLjJ6TTQuOCwyNy42SDZWMjguOEg0Ljh6TTYsMjcuNkg3LjJWMjguOEg2ek03LjIsMjcuNkg4LjRWMjguOEg3LjJ6TTguNCwyNy42SDkuNlYyOC44SDguNHpNOS42LDI3LjZIMTAuOFYyOC44SDkuNnpNMTUuNiwyNy42SDE2LjhWMjguOEgxNS42ek0xOCwyNy42SDE5LjJWMjguOEgxOHpNMTkuMiwyNy42SDIwLjRWMjguOEgxOS4yek0yMS42LDI3LjZIMjIuOFYyOC44SDIxLjZ6TTIyLjgsMjcuNkgyNFYyOC44SDIyLjh6TTI2LjQsMjcuNkgyNy42VjI4LjhIMjYuNHpNMjguOCwyNy42SDMwVjI4LjhIMjguOHpNMzEuMiwyNy42SDMyLjRWMjguOEgzMS4yek0zMi40LDI3LjZIMzMuNlYyOC44SDMyLjR6TTMzLjYsMjcuNkgzNC44VjI4LjhIMzMuNnpNMzYsMjcuNkgzNy4yVjI4LjhIMzZ6TTM3LjIsMjcuNkgzOC40VjI4LjhIMzcuMnpNMzkuNiwyNy42SDQwLjhWMjguOEgzOS42ek00MC44LDI3LjZINDJWMjguOEg0MC44ek00My4yLDI3LjZINDQuNFYyOC44SDQzLjJ6TTcuMiwyOC44SDguNFYzMEg3LjJ6TTEwLjgsMjguOEgxMlYzMEgxMC44ek0xMiwyOC44SDEzLjJWMzBIMTJ6TTEzLjIsMjguOEgxNC40VjMwSDEzLjJ6TTIwLjQsMjguOEgyMS42VjMwSDIwLjR6TTIxLjYsMjguOEgyMi44VjMwSDIxLjZ6TTIyLjgsMjguOEgyNFYzMEgyMi44ek0yNCwyOC44SDI1LjJWMzBIMjR6TTI1LjIsMjguOEgyNi40VjMwSDI1LjJ6TTI2LjQsMjguOEgyNy42VjMwSDI2LjR6TTMxLjIsMjguOEgzMi40VjMwSDMxLjJ6TTM0LjgsMjguOEgzNlYzMEgzNC44ek0zNiwyOC44SDM3LjJWMzBIMzZ6TTM3LjIsMjguOEgzOC40VjMwSDM3LjJ6TTM4LjQsMjguOEgzOS42VjMwSDM4LjR6TTM5LjYsMjguOEg0MC44VjMwSDM5LjZ6TTQyLDI4LjhINDMuMlYzMEg0MnpNNDMuMiwyOC44SDQ0LjRWMzBINDMuMnpNNC44LDMwSDZWMzEuMkg0Ljh6TTkuNiwzMEgxMC44VjMxLjJIOS42ek0xMy4yLDMwSDE0LjRWMzEuMkgxMy4yek0xNS42LDMwSDE2LjhWMzEuMkgxNS42ek0xNi44LDMwSDE4VjMxLjJIMTYuOHpNMTkuMiwzMEgyMC40VjMxLjJIMTkuMnpNMjAuNCwzMEgyMS42VjMxLjJIMjAuNHpNMjEuNiwzMEgyMi44VjMxLjJIMjEuNnpNMjIuOCwzMEgyNFYzMS4ySDIyLjh6TTI1LjIsMzBIMjYuNFYzMS4ySDI1LjJ6TTI3LjYsMzBIMjguOFYzMS4ySDI3LjZ6TTI4LjgsMzBIMzBWMzEuMkgyOC44ek0zMCwzMEgzMS4yVjMxLjJIMzB6TTMzLjYsMzBIMzQuOFYzMS4ySDMzLjZ6TTM2LDMwSDM3LjJWMzEuMkgzNnpNMzcuMiwzMEgzOC40VjMxLjJIMzcuMnpNMzguNCwzMEgzOS42VjMxLjJIMzguNHpNMzkuNiwzMEg0MC44VjMxLjJIMzkuNnpNNDAuOCwzMEg0MlYzMS4ySDQwLjh6TTQuOCwzMS4ySDZWMzIuNEg0Ljh6TTcuMiwzMS4ySDguNFYzMi40SDcuMnpNOS42LDMxLjJIMTAuOFYzMi40SDkuNnpNMTIsMzEuMkgxMy4yVjMyLjRIMTJ6TTE0LjQsMzEuMkgxNS42VjMyLjRIMTQuNHpNMTUuNiwzMS4ySDE2LjhWMzIuNEgxNS42ek0xOCwzMS4ySDE5LjJWMzIuNEgxOHpNMTkuMiwzMS4ySDIwLjRWMzIuNEgxOS4yek0yMS42LDMxLjJIMjIuOFYzMi40SDIxLjZ6TTIyLjgsMzEuMkgyNFYzMi40SDIyLjh6TTI3LjYsMzEuMkgyOC44VjMyLjRIMjcuNnpNMjguOCwzMS4ySDMwVjMyLjRIMjguOHpNMzAsMzEuMkgzMS4yVjMyLjRIMzB6TTMxLjIsMzEuMkgzMi40VjMyLjRIMzEuMnpNMzcuMiwzMS4ySDM4LjRWMzIuNEgzNy4yek0zOC40LDMxLjJIMzkuNlYzMi40SDM4LjR6TTM5LjYsMzEuMkg0MC44VjMyLjRIMzkuNnpNNDAuOCwzMS4ySDQyVjMyLjRINDAuOHpNNDIsMzEuMkg0My4yVjMyLjRINDJ6TTQuOCwzMi40SDZWMzMuNkg0Ljh6TTcuMiwzMi40SDguNFYzMy42SDcuMnpNOS42LDMyLjRIMTAuOFYzMy42SDkuNnpNMTAuOCwzMi40SDEyVjMzLjZIMTAuOHpNMTQuNCwzMi40SDE1LjZWMzMuNkgxNC40ek0xOS4yLDMyLjRIMjAuNFYzMy42SDE5LjJ6TTIxLjYsMzIuNEgyMi44VjMzLjZIMjEuNnpNMjIuOCwzMi40SDI0VjMzLjZIMjIuOHpNMjcuNiwzMi40SDI4LjhWMzMuNkgyNy42ek0zMy42LDMyLjRIMzQuOFYzMy42SDMzLjZ6TTM5LjYsMzIuNEg0MC44VjMzLjZIMzkuNnpNNDAuOCwzMi40SDQyVjMzLjZINDAuOHpNNC44LDMzLjZINlYzNC44SDQuOHpNNiwzMy42SDcuMlYzNC44SDZ6TTguNCwzMy42SDkuNlYzNC44SDguNHpNOS42LDMzLjZIMTAuOFYzNC44SDkuNnpNMTIsMzMuNkgxMy4yVjM0LjhIMTJ6TTE2LjgsMzMuNkgxOFYzNC44SDE2Ljh6TTE5LjIsMzMuNkgyMC40VjM0LjhIMTkuMnpNMjAuNCwzMy42SDIxLjZWMzQuOEgyMC40ek0yMS42LDMzLjZIMjIuOFYzNC44SDIxLjZ6TTIyLjgsMzMuNkgyNFYzNC44SDIyLjh6TTMxLjIsMzMuNkgzMi40VjM0LjhIMzEuMnpNMzIuNCwzMy42SDMzLjZWMzQuOEgzMi40ek0zMy42LDMzLjZIMzQuOFYzNC44SDMzLjZ6TTM0LjgsMzMuNkgzNlYzNC44SDM0Ljh6TTM2LDMzLjZIMzcuMlYzNC44SDM2ek0zNy4yLDMzLjZIMzguNFYzNC44SDM3LjJ6TTM4LjQsMzMuNkgzOS42VjM0LjhIMzguNHpNNDMuMiwzMy42SDQ0LjRWMzQuOEg0My4yek0xNC40LDM0LjhIMTUuNlYzNkgxNC40ek0xNi44LDM0LjhIMThWMzZIMTYuOHpNMjcuNiwzNC44SDI4LjhWMzZIMjcuNnpNMjguOCwzNC44SDMwVjM2SDI4Ljh6TTMwLDM0LjhIMzEuMlYzNkgzMHpNMzMuNiwzNC44SDM0LjhWMzZIMzMuNnpNMzguNCwzNC44SDM5LjZWMzZIMzguNHpNMzkuNiwzNC44SDQwLjhWMzZIMzkuNnpNNDMuMiwzNC44SDQ0LjRWMzZINDMuMnpNNC44LDM2SDZWMzcuMkg0Ljh6TTYsMzZINy4yVjM3LjJINnpNNy4yLDM2SDguNFYzNy4ySDcuMnpNOC40LDM2SDkuNlYzNy4ySDguNHpNOS42LDM2SDEwLjhWMzcuMkg5LjZ6TTEwLjgsMzZIMTJWMzcuMkgxMC44ek0xMiwzNkgxMy4yVjM3LjJIMTJ6TTE1LjYsMzZIMTYuOFYzNy4ySDE1LjZ6TTE4LDM2SDE5LjJWMzcuMkgxOHpNMjAuNCwzNkgyMS42VjM3LjJIMjAuNHpNMjIuOCwzNkgyNFYzNy4ySDIyLjh6TTI1LjIsMzZIMjYuNFYzNy4ySDI1LjJ6TTI2LjQsMzZIMjcuNlYzNy4ySDI2LjR6TTI3LjYsMzZIMjguOFYzNy4ySDI3LjZ6TTI4LjgsMzZIMzBWMzcuMkgyOC44ek0zMS4yLDM2SDMyLjRWMzcuMkgzMS4yek0zMi40LDM2SDMzLjZWMzcuMkgzMi40ek0zMy42LDM2SDM0LjhWMzcuMkgzMy42ek0zNiwzNkgzNy4yVjM3LjJIMzZ6TTM4LjQsMzZIMzkuNlYzNy4ySDM4LjR6TTQyLDM2SDQzLjJWMzcuMkg0MnpNNC44LDM3LjJINlYzOC40SDQuOHpNMTIsMzcuMkgxMy4yVjM4LjRIMTJ6TTE0LjQsMzcuMkgxNS42VjM4LjRIMTQuNHpNMTUuNiwzNy4ySDE2LjhWMzguNEgxNS42ek0xOS4yLDM3LjJIMjAuNFYzOC40SDE5LjJ6TTIwLjQsMzcuMkgyMS42VjM4LjRIMjAuNHpNMjEuNiwzNy4ySDIyLjhWMzguNEgyMS42ek0yMi44LDM3LjJIMjRWMzguNEgyMi44ek0yNCwzNy4ySDI1LjJWMzguNEgyNHpNMjcuNiwzNy4ySDI4LjhWMzguNEgyNy42ek0yOC44LDM3LjJIMzBWMzguNEgyOC44ek0zMCwzNy4ySDMxLjJWMzguNEgzMHpNMzEuMiwzNy4ySDMyLjRWMzguNEgzMS4yek0zMi40LDM3LjJIMzMuNlYzOC40SDMyLjR6TTMzLjYsMzcuMkgzNC44VjM4LjRIMzMuNnpNMzguNCwzNy4ySDM5LjZWMzguNEgzOC40ek0zOS42LDM3LjJINDAuOFYzOC40SDM5LjZ6TTQwLjgsMzcuMkg0MlYzOC40SDQwLjh6TTQyLDM3LjJINDMuMlYzOC40SDQyek00LjgsMzguNEg2VjM5LjZINC44ek03LjIsMzguNEg4LjRWMzkuNkg3LjJ6TTguNCwzOC40SDkuNlYzOS42SDguNHpNOS42LDM4LjRIMTAuOFYzOS42SDkuNnpNMTIsMzguNEgxMy4yVjM5LjZIMTJ6TTE2LjgsMzguNEgxOFYzOS42SDE2Ljh6TTE5LjIsMzguNEgyMC40VjM5LjZIMTkuMnpNMjAuNCwzOC40SDIxLjZWMzkuNkgyMC40ek0yMS42LDM4LjRIMjIuOFYzOS42SDIxLjZ6TTI2LjQsMzguNEgyNy42VjM5LjZIMjYuNHpNMjcuNiwzOC40SDI4LjhWMzkuNkgyNy42ek0yOC44LDM4LjRIMzBWMzkuNkgyOC44ek0zMCwzOC40SDMxLjJWMzkuNkgzMHpNMzEuMiwzOC40SDMyLjRWMzkuNkgzMS4yek0zMy42LDM4LjRIMzQuOFYzOS42SDMzLjZ6TTM0LjgsMzguNEgzNlYzOS42SDM0Ljh6TTM2LDM4LjRIMzcuMlYzOS42SDM2ek0zNy4yLDM4LjRIMzguNFYzOS42SDM3LjJ6TTM4LjQsMzguNEgzOS42VjM5LjZIMzguNHpNMzkuNiwzOC40SDQwLjhWMzkuNkgzOS42ek00MiwzOC40SDQzLjJWMzkuNkg0MnpNNDMuMiwzOC40SDQ0LjRWMzkuNkg0My4yek00LjgsMzkuNkg2VjQwLjhINC44ek03LjIsMzkuNkg4LjRWNDAuOEg3LjJ6TTguNCwzOS42SDkuNlY0MC44SDguNHpNOS42LDM5LjZIMTAuOFY0MC44SDkuNnpNMTIsMzkuNkgxMy4yVjQwLjhIMTJ6TTE1LjYsMzkuNkgxNi44VjQwLjhIMTUuNnpNMTkuMiwzOS42SDIwLjRWNDAuOEgxOS4yek0yMC40LDM5LjZIMjEuNlY0MC44SDIwLjR6TTIyLjgsMzkuNkgyNFY0MC44SDIyLjh6TTI0LDM5LjZIMjUuMlY0MC44SDI0ek0yNS4yLDM5LjZIMjYuNFY0MC44SDI1LjJ6TTI4LjgsMzkuNkgzMFY0MC44SDI4Ljh6TTMwLDM5LjZIMzEuMlY0MC44SDMwek0zNC44LDM5LjZIMzZWNDAuOEgzNC44ek0zNy4yLDM5LjZIMzguNFY0MC44SDM3LjJ6TTM4LjQsMzkuNkgzOS42VjQwLjhIMzguNHpNNDAuOCwzOS42SDQyVjQwLjhINDAuOHpNNDIsMzkuNkg0My4yVjQwLjhINDJ6TTQuOCw0MC44SDZWNDJINC44ek03LjIsNDAuOEg4LjRWNDJINy4yek04LjQsNDAuOEg5LjZWNDJIOC40ek05LjYsNDAuOEgxMC44VjQySDkuNnpNMTIsNDAuOEgxMy4yVjQySDEyek0xNS42LDQwLjhIMTYuOFY0MkgxNS42ek0xOCw0MC44SDE5LjJWNDJIMTh6TTIxLjYsNDAuOEgyMi44VjQySDIxLjZ6TTI0LDQwLjhIMjUuMlY0MkgyNHpNMjUuMiw0MC44SDI2LjRWNDJIMjUuMnpNMjYuNCw0MC44SDI3LjZWNDJIMjYuNHpNMjcuNiw0MC44SDI4LjhWNDJIMjcuNnpNMjguOCw0MC44SDMwVjQySDI4Ljh6TTMxLjIsNDAuOEgzMi40VjQySDMxLjJ6TTMyLjQsNDAuOEgzMy42VjQySDMyLjR6TTMzLjYsNDAuOEgzNC44VjQySDMzLjZ6TTM4LjQsNDAuOEgzOS42VjQySDM4LjR6TTM5LjYsNDAuOEg0MC44VjQySDM5LjZ6TTQwLjgsNDAuOEg0MlY0Mkg0MC44ek00Miw0MC44SDQzLjJWNDJINDJ6TTQzLjIsNDAuOEg0NC40VjQySDQzLjJ6TTQuOCw0Mkg2VjQzLjJINC44ek0xMiw0MkgxMy4yVjQzLjJIMTJ6TTE4LDQySDE5LjJWNDMuMkgxOHpNMTkuMiw0MkgyMC40VjQzLjJIMTkuMnpNMjIuOCw0MkgyNFY0My4ySDIyLjh6TTI3LjYsNDJIMjguOFY0My4ySDI3LjZ6TTI4LjgsNDJIMzBWNDMuMkgyOC44ek0zMCw0MkgzMS4yVjQzLjJIMzB6TTMyLjQsNDJIMzMuNlY0My4ySDMyLjR6TTM0LjgsNDJIMzZWNDMuMkgzNC44ek0zOS42LDQySDQwLjhWNDMuMkgzOS42ek00MC44LDQySDQyVjQzLjJINDAuOHpNNC44LDQzLjJINlY0NC40SDQuOHpNNiw0My4ySDcuMlY0NC40SDZ6TTcuMiw0My4ySDguNFY0NC40SDcuMnpNOC40LDQzLjJIOS42VjQ0LjRIOC40ek05LjYsNDMuMkgxMC44VjQ0LjRIOS42ek0xMC44LDQzLjJIMTJWNDQuNEgxMC44ek0xMiw0My4ySDEzLjJWNDQuNEgxMnpNMTUuNiw0My4ySDE2LjhWNDQuNEgxNS42ek0xOCw0My4ySDE5LjJWNDQuNEgxOHpNMTkuMiw0My4ySDIwLjRWNDQuNEgxOS4yek0yMi44LDQzLjJIMjRWNDQuNEgyMi44ek0yNCw0My4ySDI1LjJWNDQuNEgyNHpNMjYuNCw0My4ySDI3LjZWNDQuNEgyNi40ek0yOC44LDQzLjJIMzBWNDQuNEgyOC44ek0zMCw0My4ySDMxLjJWNDQuNEgzMHpNMzEuMiw0My4ySDMyLjRWNDQuNEgzMS4yek0zMi40LDQzLjJIMzMuNlY0NC40SDMyLjR6TTMzLjYsNDMuMkgzNC44VjQ0LjRIMzMuNnpNMzQuOCw0My4ySDM2VjQ0LjRIMzQuOHpNMzkuNiw0My4ySDQwLjhWNDQuNEgzOS42ek00Miw0My4ySDQzLjJWNDQuNEg0MnoiIGlkPSJxci1wYXRoIiBmaWxsPSIjMDAwMDAwIiBmaWxsLW9wYWNpdHk9IjEiIGZpbGwtcnVsZT0ibm9uemVybyIgc3Ryb2tlPSJub25lIi8+PC9zdmc+" alt="QR Code para acessar ouroeprata.vercel.app" style="display:block;width:100%;height:auto;image-rendering:pixelated"><strong style="display:block;color:#064b35;margin-top:12px">OURO & PRATA</strong><small style="color:#52645c">Acesse o site oficial</small></div><div style="max-width:420px;min-width:240px"><h3>Como acessar</h3><ol><li>Abra a câmera do celular.</li><li>Aponte para o QR Code.</li><li>Toque no aviso para abrir o site.</li></ol><p><strong>Endereço oficial:</strong><br><a href="https://ouroeprata.vercel.app" target="_blank" rel="noopener">https://ouroeprata.vercel.app</a></p><a class="primary" href="data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0nMS4wJyBlbmNvZGluZz0nVVRGLTgnPz4KPHN2ZyB3aWR0aD0iNDkuMm1tIiBoZWlnaHQ9IjQ5LjJtbSIgdmVyc2lvbj0iMS4xIiB2aWV3Qm94PSIwIDAgNDkuMiA0OS4yIiBmaWxsX2NvbG9yPSIjMDY0YjM1IiBiYWNrX2NvbG9yPSJ3aGl0ZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cGF0aCBkPSJNNC44LDQuOEg2VjZINC44ek02LDQuOEg3LjJWNkg2ek03LjIsNC44SDguNFY2SDcuMnpNOC40LDQuOEg5LjZWNkg4LjR6TTkuNiw0LjhIMTAuOFY2SDkuNnpNMTAuOCw0LjhIMTJWNkgxMC44ek0xMiw0LjhIMTMuMlY2SDEyek0xNC40LDQuOEgxNS42VjZIMTQuNHpNMTgsNC44SDE5LjJWNkgxOHpNMjYuNCw0LjhIMjcuNlY2SDI2LjR6TTI3LjYsNC44SDI4LjhWNkgyNy42ek0zMCw0LjhIMzEuMlY2SDMwek0zMS4yLDQuOEgzMi40VjZIMzEuMnpNMzMuNiw0LjhIMzQuOFY2SDMzLjZ6TTM2LDQuOEgzNy4yVjZIMzZ6TTM3LjIsNC44SDM4LjRWNkgzNy4yek0zOC40LDQuOEgzOS42VjZIMzguNHpNMzkuNiw0LjhINDAuOFY2SDM5LjZ6TTQwLjgsNC44SDQyVjZINDAuOHpNNDIsNC44SDQzLjJWNkg0MnpNNDMuMiw0LjhINDQuNFY2SDQzLjJ6TTQuOCw2SDZWNy4ySDQuOHpNMTIsNkgxMy4yVjcuMkgxMnpNMTUuNiw2SDE2LjhWNy4ySDE1LjZ6TTIxLjYsNkgyMi44VjcuMkgyMS42ek0yMi44LDZIMjRWNy4ySDIyLjh6TTI3LjYsNkgyOC44VjcuMkgyNy42ek0zMCw2SDMxLjJWNy4ySDMwek0zMy42LDZIMzQuOFY3LjJIMzMuNnpNMzYsNkgzNy4yVjcuMkgzNnpNNDMuMiw2SDQ0LjRWNy4ySDQzLjJ6TTQuOCw3LjJINlY4LjRINC44ek03LjIsNy4ySDguNFY4LjRINy4yek04LjQsNy4ySDkuNlY4LjRIOC40ek05LjYsNy4ySDEwLjhWOC40SDkuNnpNMTIsNy4ySDEzLjJWOC40SDEyek0xNC40LDcuMkgxNS42VjguNEgxNC40ek0xNS42LDcuMkgxNi44VjguNEgxNS42ek0xNi44LDcuMkgxOFY4LjRIMTYuOHpNMTgsNy4ySDE5LjJWOC40SDE4ek0yMS42LDcuMkgyMi44VjguNEgyMS42ek0yMi44LDcuMkgyNFY4LjRIMjIuOHpNMjQsNy4ySDI1LjJWOC40SDI0ek0zMCw3LjJIMzEuMlY4LjRIMzB6TTMyLjQsNy4ySDMzLjZWOC40SDMyLjR6TTMzLjYsNy4ySDM0LjhWOC40SDMzLjZ6TTM2LDcuMkgzNy4yVjguNEgzNnpNMzguNCw3LjJIMzkuNlY4LjRIMzguNHpNMzkuNiw3LjJINDAuOFY4LjRIMzkuNnpNNDAuOCw3LjJINDJWOC40SDQwLjh6TTQzLjIsNy4ySDQ0LjRWOC40SDQzLjJ6TTQuOCw4LjRINlY5LjZINC44ek03LjIsOC40SDguNFY5LjZINy4yek04LjQsOC40SDkuNlY5LjZIOC40ek05LjYsOC40SDEwLjhWOS42SDkuNnpNMTIsOC40SDEzLjJWOS42SDEyek0xNi44LDguNEgxOFY5LjZIMTYuOHpNMjAuNCw4LjRIMjEuNlY5LjZIMjAuNHpNMjEuNiw4LjRIMjIuOFY5LjZIMjEuNnpNMjcuNiw4LjRIMjguOFY5LjZIMjcuNnpNMjguOCw4LjRIMzBWOS42SDI4Ljh6TTMwLDguNEgzMS4yVjkuNkgzMHpNMzIuNCw4LjRIMzMuNlY5LjZIMzIuNHpNMzMuNiw4LjRIMzQuOFY5LjZIMzMuNnpNMzYsOC40SDM3LjJWOS42SDM2ek0zOC40LDguNEgzOS42VjkuNkgzOC40ek0zOS42LDguNEg0MC44VjkuNkgzOS42ek00MC44LDguNEg0MlY5LjZINDAuOHpNNDMuMiw4LjRINDQuNFY5LjZINDMuMnpNNC44LDkuNkg2VjEwLjhINC44ek03LjIsOS42SDguNFYxMC44SDcuMnpNOC40LDkuNkg5LjZWMTAuOEg4LjR6TTkuNiw5LjZIMTAuOFYxMC44SDkuNnpNMTIsOS42SDEzLjJWMTAuOEgxMnpNMTQuNCw5LjZIMTUuNlYxMC44SDE0LjR6TTE1LjYsOS42SDE2LjhWMTAuOEgxNS42ek0xOCw5LjZIMTkuMlYxMC44SDE4ek0yMS42LDkuNkgyMi44VjEwLjhIMjEuNnpNMjIuOCw5LjZIMjRWMTAuOEgyMi44ek0yNS4yLDkuNkgyNi40VjEwLjhIMjUuMnpNMjguOCw5LjZIMzBWMTAuOEgyOC44ek0zMCw5LjZIMzEuMlYxMC44SDMwek0zNiw5LjZIMzcuMlYxMC44SDM2ek0zOC40LDkuNkgzOS42VjEwLjhIMzguNHpNMzkuNiw5LjZINDAuOFYxMC44SDM5LjZ6TTQwLjgsOS42SDQyVjEwLjhINDAuOHpNNDMuMiw5LjZINDQuNFYxMC44SDQzLjJ6TTQuOCwxMC44SDZWMTJINC44ek0xMiwxMC44SDEzLjJWMTJIMTJ6TTE2LjgsMTAuOEgxOFYxMkgxNi44ek0yMS42LDEwLjhIMjIuOFYxMkgyMS42ek0yNS4yLDEwLjhIMjYuNFYxMkgyNS4yek0yNy42LDEwLjhIMjguOFYxMkgyNy42ek0zMS4yLDEwLjhIMzIuNFYxMkgzMS4yek0zMi40LDEwLjhIMzMuNlYxMkgzMi40ek0zMy42LDEwLjhIMzQuOFYxMkgzMy42ek0zNiwxMC44SDM3LjJWMTJIMzZ6TTQzLjIsMTAuOEg0NC40VjEySDQzLjJ6TTQuOCwxMkg2VjEzLjJINC44ek02LDEySDcuMlYxMy4ySDZ6TTcuMiwxMkg4LjRWMTMuMkg3LjJ6TTguNCwxMkg5LjZWMTMuMkg4LjR6TTkuNiwxMkgxMC44VjEzLjJIOS42ek0xMC44LDEySDEyVjEzLjJIMTAuOHpNMTIsMTJIMTMuMlYxMy4ySDEyek0xNC40LDEySDE1LjZWMTMuMkgxNC40ek0xNi44LDEySDE4VjEzLjJIMTYuOHpNMTkuMiwxMkgyMC40VjEzLjJIMTkuMnpNMjEuNiwxMkgyMi44VjEzLjJIMjEuNnpNMjQsMTJIMjUuMlYxMy4ySDI0ek0yNi40LDEySDI3LjZWMTMuMkgyNi40ek0yOC44LDEySDMwVjEzLjJIMjguOHpNMzEuMiwxMkgzMi40VjEzLjJIMzEuMnpNMzMuNiwxMkgzNC44VjEzLjJIMzMuNnpNMzYsMTJIMzcuMlYxMy4ySDM2ek0zNy4yLDEySDM4LjRWMTMuMkgzNy4yek0zOC40LDEySDM5LjZWMTMuMkgzOC40ek0zOS42LDEySDQwLjhWMTMuMkgzOS42ek00MC44LDEySDQyVjEzLjJINDAuOHpNNDIsMTJINDMuMlYxMy4ySDQyek00My4yLDEySDQ0LjRWMTMuMkg0My4yek0xNC40LDEzLjJIMTUuNlYxNC40SDE0LjR6TTE1LjYsMTMuMkgxNi44VjE0LjRIMTUuNnpNMTYuOCwxMy4ySDE4VjE0LjRIMTYuOHpNMTgsMTMuMkgxOS4yVjE0LjRIMTh6TTE5LjIsMTMuMkgyMC40VjE0LjRIMTkuMnpNMjAuNCwxMy4ySDIxLjZWMTQuNEgyMC40ek0yMi44LDEzLjJIMjRWMTQuNEgyMi44ek0yNi40LDEzLjJIMjcuNlYxNC40SDI2LjR6TTI3LjYsMTMuMkgyOC44VjE0LjRIMjcuNnpNMzEuMiwxMy4ySDMyLjRWMTQuNEgzMS4yek0zMi40LDEzLjJIMzMuNlYxNC40SDMyLjR6TTEwLjgsMTQuNEgxMlYxNS42SDEwLjh6TTEyLDE0LjRIMTMuMlYxNS42SDEyek0xNi44LDE0LjRIMThWMTUuNkgxNi44ek0xOCwxNC40SDE5LjJWMTUuNkgxOHpNMTkuMiwxNC40SDIwLjRWMTUuNkgxOS4yek0yMC40LDE0LjRIMjEuNlYxNS42SDIwLjR6TTIxLjYsMTQuNEgyMi44VjE1LjZIMjEuNnpNMjUuMiwxNC40SDI2LjRWMTUuNkgyNS4yek0yNi40LDE0LjRIMjcuNlYxNS42SDI2LjR6TTI3LjYsMTQuNEgyOC44VjE1LjZIMjcuNnpNMzEuMiwxNC40SDMyLjRWMTUuNkgzMS4yek0zMi40LDE0LjRIMzMuNlYxNS42SDMyLjR6TTMzLjYsMTQuNEgzNC44VjE1LjZIMzMuNnpNMzYsMTQuNEgzNy4yVjE1LjZIMzZ6TTM4LjQsMTQuNEgzOS42VjE1LjZIMzguNHpNNDAuOCwxNC40SDQyVjE1LjZINDAuOHpNNDMuMiwxNC40SDQ0LjRWMTUuNkg0My4yek00LjgsMTUuNkg2VjE2LjhINC44ek02LDE1LjZINy4yVjE2LjhINnpNOS42LDE1LjZIMTAuOFYxNi44SDkuNnpNMTAuOCwxNS42SDEyVjE2LjhIMTAuOHpNMTQuNCwxNS42SDE1LjZWMTYuOEgxNC40ek0xOCwxNS42SDE5LjJWMTYuOEgxOHpNMjAuNCwxNS42SDIxLjZWMTYuOEgyMC40ek0yMi44LDE1LjZIMjRWMTYuOEgyMi44ek0yNi40LDE1LjZIMjcuNlYxNi44SDI2LjR6TTI3LjYsMTUuNkgyOC44VjE2LjhIMjcuNnpNMjguOCwxNS42SDMwVjE2LjhIMjguOHpNMzEuMiwxNS42SDMyLjRWMTYuOEgzMS4yek0zMi40LDE1LjZIMzMuNlYxNi44SDMyLjR6TTM0LjgsMTUuNkgzNlYxNi44SDM0Ljh6TTM3LjIsMTUuNkgzOC40VjE2LjhIMzcuMnpNMzguNCwxNS42SDM5LjZWMTYuOEgzOC40ek00MC44LDE1LjZINDJWMTYuOEg0MC44ek00MiwxNS42SDQzLjJWMTYuOEg0MnpNNiwxNi44SDcuMlYxOEg2ek03LjIsMTYuOEg4LjRWMThINy4yek0xMiwxNi44SDEzLjJWMThIMTJ6TTE0LjQsMTYuOEgxNS42VjE4SDE0LjR6TTE2LjgsMTYuOEgxOFYxOEgxNi44ek0xOCwxNi44SDE5LjJWMThIMTh6TTIyLjgsMTYuOEgyNFYxOEgyMi44ek0yNCwxNi44SDI1LjJWMThIMjR6TTI1LjIsMTYuOEgyNi40VjE4SDI1LjJ6TTI2LjQsMTYuOEgyNy42VjE4SDI2LjR6TTMwLDE2LjhIMzEuMlYxOEgzMHpNMzQuOCwxNi44SDM2VjE4SDM0Ljh6TTM2LDE2LjhIMzcuMlYxOEgzNnpNMzcuMiwxNi44SDM4LjRWMThIMzcuMnpNMzkuNiwxNi44SDQwLjhWMThIMzkuNnpNNDAuOCwxNi44SDQyVjE4SDQwLjh6TTQyLDE2LjhINDMuMlYxOEg0MnpNNy4yLDE4SDguNFYxOS4ySDcuMnpNOS42LDE4SDEwLjhWMTkuMkg5LjZ6TTE2LjgsMThIMThWMTkuMkgxNi44ek0xOCwxOEgxOS4yVjE5LjJIMTh6TTIwLjQsMThIMjEuNlYxOS4ySDIwLjR6TTIyLjgsMThIMjRWMTkuMkgyMi44ek0yNCwxOEgyNS4yVjE5LjJIMjR6TTI2LjQsMThIMjcuNlYxOS4ySDI2LjR6TTI3LjYsMThIMjguOFYxOS4ySDI3LjZ6TTMxLjIsMThIMzIuNFYxOS4ySDMxLjJ6TTMyLjQsMThIMzMuNlYxOS4ySDMyLjR6TTMzLjYsMThIMzQuOFYxOS4ySDMzLjZ6TTM0LjgsMThIMzZWMTkuMkgzNC44ek0zNiwxOEgzNy4yVjE5LjJIMzZ6TTM3LjIsMThIMzguNFYxOS4ySDM3LjJ6TTQwLjgsMThINDJWMTkuMkg0MC44ek00MiwxOEg0My4yVjE5LjJINDJ6TTQzLjIsMThINDQuNFYxOS4ySDQzLjJ6TTQuOCwxOS4ySDZWMjAuNEg0Ljh6TTEwLjgsMTkuMkgxMlYyMC40SDEwLjh6TTEyLDE5LjJIMTMuMlYyMC40SDEyek0xMy4yLDE5LjJIMTQuNFYyMC40SDEzLjJ6TTE0LjQsMTkuMkgxNS42VjIwLjRIMTQuNHpNMTYuOCwxOS4ySDE4VjIwLjRIMTYuOHpNMTkuMiwxOS4ySDIwLjRWMjAuNEgxOS4yek0yNS4yLDE5LjJIMjYuNFYyMC40SDI1LjJ6TTI2LjQsMTkuMkgyNy42VjIwLjRIMjYuNHpNMjguOCwxOS4ySDMwVjIwLjRIMjguOHpNMzAsMTkuMkgzMS4yVjIwLjRIMzB6TTMxLjIsMTkuMkgzMi40VjIwLjRIMzEuMnpNMzIuNCwxOS4ySDMzLjZWMjAuNEgzMi40ek0zNiwxOS4ySDM3LjJWMjAuNEgzNnpNMzcuMiwxOS4ySDM4LjRWMjAuNEgzNy4yek0zOC40LDE5LjJIMzkuNlYyMC40SDM4LjR6TTM5LjYsMTkuMkg0MC44VjIwLjRIMzkuNnpNNC44LDIwLjRINlYyMS42SDQuOHpNOS42LDIwLjRIMTAuOFYyMS42SDkuNnpNMTAuOCwyMC40SDEyVjIxLjZIMTAuOHpNMTMuMiwyMC40SDE0LjRWMjEuNkgxMy4yek0xNC40LDIwLjRIMTUuNlYyMS42SDE0LjR6TTE4LDIwLjRIMTkuMlYyMS42SDE4ek0yMC40LDIwLjRIMjEuNlYyMS42SDIwLjR6TTIyLjgsMjAuNEgyNFYyMS42SDIyLjh6TTI0LDIwLjRIMjUuMlYyMS42SDI0ek0yNS4yLDIwLjRIMjYuNFYyMS42SDI1LjJ6TTI2LjQsMjAuNEgyNy42VjIxLjZIMjYuNHpNMjcuNiwyMC40SDI4LjhWMjEuNkgyNy42ek0yOC44LDIwLjRIMzBWMjEuNkgyOC44ek0zMCwyMC40SDMxLjJWMjEuNkgzMHpNMzEuMiwyMC40SDMyLjRWMjEuNkgzMS4yek0zMi40LDIwLjRIMzMuNlYyMS42SDMyLjR6TTM2LDIwLjRIMzcuMlYyMS42SDM2ek00MC44LDIwLjRINDJWMjEuNkg0MC44ek00My4yLDIwLjRINDQuNFYyMS42SDQzLjJ6TTQuOCwyMS42SDZWMjIuOEg0Ljh6TTcuMiwyMS42SDguNFYyMi44SDcuMnpNOC40LDIxLjZIOS42VjIyLjhIOC40ek05LjYsMjEuNkgxMC44VjIyLjhIOS42ek0xMiwyMS42SDEzLjJWMjIuOEgxMnpNMTMuMiwyMS42SDE0LjRWMjIuOEgxMy4yek0xNC40LDIxLjZIMTUuNlYyMi44SDE0LjR6TTE2LjgsMjEuNkgxOFYyMi44SDE2Ljh6TTIwLjQsMjEuNkgyMS42VjIyLjhIMjAuNHpNMjIuOCwyMS42SDI0VjIyLjhIMjIuOHpNMjYuNCwyMS42SDI3LjZWMjIuOEgyNi40ek0yNy42LDIxLjZIMjguOFYyMi44SDI3LjZ6TTMxLjIsMjEuNkgzMi40VjIyLjhIMzEuMnpNMzMuNiwyMS42SDM0LjhWMjIuOEgzMy42ek0zNC44LDIxLjZIMzZWMjIuOEgzNC44ek0zNy4yLDIxLjZIMzguNFYyMi44SDM3LjJ6TTM5LjYsMjEuNkg0MC44VjIyLjhIMzkuNnpNNDAuOCwyMS42SDQyVjIyLjhINDAuOHpNNDIsMjEuNkg0My4yVjIyLjhINDJ6TTQuOCwyMi44SDZWMjRINC44ek03LjIsMjIuOEg4LjRWMjRINy4yek0xMC44LDIyLjhIMTJWMjRIMTAuOHpNMTgsMjIuOEgxOS4yVjI0SDE4ek0xOS4yLDIyLjhIMjAuNFYyNEgxOS4yek0yMC40LDIyLjhIMjEuNlYyNEgyMC40ek0yMS42LDIyLjhIMjIuOFYyNEgyMS42ek0yNS4yLDIyLjhIMjYuNFYyNEgyNS4yek0zMy42LDIyLjhIMzQuOFYyNEgzMy42ek0zNC44LDIyLjhIMzZWMjRIMzQuOHpNMzYsMjIuOEgzNy4yVjI0SDM2ek0zOC40LDIyLjhIMzkuNlYyNEgzOC40ek0zOS42LDIyLjhINDAuOFYyNEgzOS42ek00MC44LDIyLjhINDJWMjRINDAuOHpNNDIsMjIuOEg0My4yVjI0SDQyek00My4yLDIyLjhINDQuNFYyNEg0My4yek02LDI0SDcuMlYyNS4ySDZ6TTcuMiwyNEg4LjRWMjUuMkg3LjJ6TTEwLjgsMjRIMTJWMjUuMkgxMC44ek0xMiwyNEgxMy4yVjI1LjJIMTJ6TTEzLjIsMjRIMTQuNFYyNS4ySDEzLjJ6TTE1LjYsMjRIMTYuOFYyNS4ySDE1LjZ6TTE2LjgsMjRIMThWMjUuMkgxNi44ek0xOCwyNEgxOS4yVjI1LjJIMTh6TTIwLjQsMjRIMjEuNlYyNS4ySDIwLjR6TTIxLjYsMjRIMjIuOFYyNS4ySDIxLjZ6TTI0LDI0SDI1LjJWMjUuMkgyNHpNMjUuMiwyNEgyNi40VjI1LjJIMjUuMnpNMjYuNCwyNEgyNy42VjI1LjJIMjYuNHpNMjcuNiwyNEgyOC44VjI1LjJIMjcuNnpNMjguOCwyNEgzMFYyNS4ySDI4Ljh6TTM0LjgsMjRIMzZWMjUuMkgzNC44ek0zNy4yLDI0SDM4LjRWMjUuMkgzNy4yek0zOC40LDI0SDM5LjZWMjUuMkgzOC40ek0zOS42LDI0SDQwLjhWMjUuMkgzOS42ek00MiwyNEg0My4yVjI1LjJINDJ6TTQzLjIsMjRINDQuNFYyNS4ySDQzLjJ6TTYsMjUuMkg3LjJWMjYuNEg2ek04LjQsMjUuMkg5LjZWMjYuNEg4LjR6TTkuNiwyNS4ySDEwLjhWMjYuNEg5LjZ6TTEzLjIsMjUuMkgxNC40VjI2LjRIMTMuMnpNMTQuNCwyNS4ySDE1LjZWMjYuNEgxNC40ek0xNi44LDI1LjJIMThWMjYuNEgxNi44ek0xOS4yLDI1LjJIMjAuNFYyNi40SDE5LjJ6TTIxLjYsMjUuMkgyMi44VjI2LjRIMjEuNnpNMjQsMjUuMkgyNS4yVjI2LjRIMjR6TTI2LjQsMjUuMkgyNy42VjI2LjRIMjYuNHpNMjguOCwyNS4ySDMwVjI2LjRIMjguOHpNMzIuNCwyNS4ySDMzLjZWMjYuNEgzMi40ek0zMy42LDI1LjJIMzQuOFYyNi40SDMzLjZ6TTM0LjgsMjUuMkgzNlYyNi40SDM0Ljh6TTM2LDI1LjJIMzcuMlYyNi40SDM2ek0zNy4yLDI1LjJIMzguNFYyNi40SDM3LjJ6TTQzLjIsMjUuMkg0NC40VjI2LjRINDMuMnpNNiwyNi40SDcuMlYyNy42SDZ6TTkuNiwyNi40SDEwLjhWMjcuNkg5LjZ6TTEwLjgsMjYuNEgxMlYyNy42SDEwLjh6TTEyLDI2LjRIMTMuMlYyNy42SDEyek0xNS42LDI2LjRIMTYuOFYyNy42SDE1LjZ6TTE4LDI2LjRIMTkuMlYyNy42SDE4ek0yMC40LDI2LjRIMjEuNlYyNy42SDIwLjR6TTIyLjgsMjYuNEgyNFYyNy42SDIyLjh6TTI1LjIsMjYuNEgyNi40VjI3LjZIMjUuMnpNMjYuNCwyNi40SDI3LjZWMjcuNkgyNi40ek0yOC44LDI2LjRIMzBWMjcuNkgyOC44ek0zMCwyNi40SDMxLjJWMjcuNkgzMHpNMzEuMiwyNi40SDMyLjRWMjcuNkgzMS4yek0zMi40LDI2LjRIMzMuNlYyNy42SDMyLjR6TTM3LjIsMjYuNEgzOC40VjI3LjZIMzcuMnpNMzkuNiwyNi40SDQwLjhWMjcuNkgzOS42ek00MC44LDI2LjRINDJWMjcuNkg0MC44ek00My4yLDI2LjRINDQuNFYyNy42SDQzLjJ6TTQuOCwyNy42SDZWMjguOEg0Ljh6TTYsMjcuNkg3LjJWMjguOEg2ek03LjIsMjcuNkg4LjRWMjguOEg3LjJ6TTguNCwyNy42SDkuNlYyOC44SDguNHpNOS42LDI3LjZIMTAuOFYyOC44SDkuNnpNMTUuNiwyNy42SDE2LjhWMjguOEgxNS42ek0xOCwyNy42SDE5LjJWMjguOEgxOHpNMTkuMiwyNy42SDIwLjRWMjguOEgxOS4yek0yMS42LDI3LjZIMjIuOFYyOC44SDIxLjZ6TTIyLjgsMjcuNkgyNFYyOC44SDIyLjh6TTI2LjQsMjcuNkgyNy42VjI4LjhIMjYuNHpNMjguOCwyNy42SDMwVjI4LjhIMjguOHpNMzEuMiwyNy42SDMyLjRWMjguOEgzMS4yek0zMi40LDI3LjZIMzMuNlYyOC44SDMyLjR6TTMzLjYsMjcuNkgzNC44VjI4LjhIMzMuNnpNMzYsMjcuNkgzNy4yVjI4LjhIMzZ6TTM3LjIsMjcuNkgzOC40VjI4LjhIMzcuMnpNMzkuNiwyNy42SDQwLjhWMjguOEgzOS42ek00MC44LDI3LjZINDJWMjguOEg0MC44ek00My4yLDI3LjZINDQuNFYyOC44SDQzLjJ6TTcuMiwyOC44SDguNFYzMEg3LjJ6TTEwLjgsMjguOEgxMlYzMEgxMC44ek0xMiwyOC44SDEzLjJWMzBIMTJ6TTEzLjIsMjguOEgxNC40VjMwSDEzLjJ6TTIwLjQsMjguOEgyMS42VjMwSDIwLjR6TTIxLjYsMjguOEgyMi44VjMwSDIxLjZ6TTIyLjgsMjguOEgyNFYzMEgyMi44ek0yNCwyOC44SDI1LjJWMzBIMjR6TTI1LjIsMjguOEgyNi40VjMwSDI1LjJ6TTI2LjQsMjguOEgyNy42VjMwSDI2LjR6TTMxLjIsMjguOEgzMi40VjMwSDMxLjJ6TTM0LjgsMjguOEgzNlYzMEgzNC44ek0zNiwyOC44SDM3LjJWMzBIMzZ6TTM3LjIsMjguOEgzOC40VjMwSDM3LjJ6TTM4LjQsMjguOEgzOS42VjMwSDM4LjR6TTM5LjYsMjguOEg0MC44VjMwSDM5LjZ6TTQyLDI4LjhINDMuMlYzMEg0MnpNNDMuMiwyOC44SDQ0LjRWMzBINDMuMnpNNC44LDMwSDZWMzEuMkg0Ljh6TTkuNiwzMEgxMC44VjMxLjJIOS42ek0xMy4yLDMwSDE0LjRWMzEuMkgxMy4yek0xNS42LDMwSDE2LjhWMzEuMkgxNS42ek0xNi44LDMwSDE4VjMxLjJIMTYuOHpNMTkuMiwzMEgyMC40VjMxLjJIMTkuMnpNMjAuNCwzMEgyMS42VjMxLjJIMjAuNHpNMjEuNiwzMEgyMi44VjMxLjJIMjEuNnpNMjIuOCwzMEgyNFYzMS4ySDIyLjh6TTI1LjIsMzBIMjYuNFYzMS4ySDI1LjJ6TTI3LjYsMzBIMjguOFYzMS4ySDI3LjZ6TTI4LjgsMzBIMzBWMzEuMkgyOC44ek0zMCwzMEgzMS4yVjMxLjJIMzB6TTMzLjYsMzBIMzQuOFYzMS4ySDMzLjZ6TTM2LDMwSDM3LjJWMzEuMkgzNnpNMzcuMiwzMEgzOC40VjMxLjJIMzcuMnpNMzguNCwzMEgzOS42VjMxLjJIMzguNHpNMzkuNiwzMEg0MC44VjMxLjJIMzkuNnpNNDAuOCwzMEg0MlYzMS4ySDQwLjh6TTQuOCwzMS4ySDZWMzIuNEg0Ljh6TTcuMiwzMS4ySDguNFYzMi40SDcuMnpNOS42LDMxLjJIMTAuOFYzMi40SDkuNnpNMTIsMzEuMkgxMy4yVjMyLjRIMTJ6TTE0LjQsMzEuMkgxNS42VjMyLjRIMTQuNHpNMTUuNiwzMS4ySDE2LjhWMzIuNEgxNS42ek0xOCwzMS4ySDE5LjJWMzIuNEgxOHpNMTkuMiwzMS4ySDIwLjRWMzIuNEgxOS4yek0yMS42LDMxLjJIMjIuOFYzMi40SDIxLjZ6TTIyLjgsMzEuMkgyNFYzMi40SDIyLjh6TTI3LjYsMzEuMkgyOC44VjMyLjRIMjcuNnpNMjguOCwzMS4ySDMwVjMyLjRIMjguOHpNMzAsMzEuMkgzMS4yVjMyLjRIMzB6TTMxLjIsMzEuMkgzMi40VjMyLjRIMzEuMnpNMzcuMiwzMS4ySDM4LjRWMzIuNEgzNy4yek0zOC40LDMxLjJIMzkuNlYzMi40SDM4LjR6TTM5LjYsMzEuMkg0MC44VjMyLjRIMzkuNnpNNDAuOCwzMS4ySDQyVjMyLjRINDAuOHpNNDIsMzEuMkg0My4yVjMyLjRINDJ6TTQuOCwzMi40SDZWMzMuNkg0Ljh6TTcuMiwzMi40SDguNFYzMy42SDcuMnpNOS42LDMyLjRIMTAuOFYzMy42SDkuNnpNMTAuOCwzMi40SDEyVjMzLjZIMTAuOHpNMTQuNCwzMi40SDE1LjZWMzMuNkgxNC40ek0xOS4yLDMyLjRIMjAuNFYzMy42SDE5LjJ6TTIxLjYsMzIuNEgyMi44VjMzLjZIMjEuNnpNMjIuOCwzMi40SDI0VjMzLjZIMjIuOHpNMjcuNiwzMi40SDI4LjhWMzMuNkgyNy42ek0zMy42LDMyLjRIMzQuOFYzMy42SDMzLjZ6TTM5LjYsMzIuNEg0MC44VjMzLjZIMzkuNnpNNDAuOCwzMi40SDQyVjMzLjZINDAuOHpNNC44LDMzLjZINlYzNC44SDQuOHpNNiwzMy42SDcuMlYzNC44SDZ6TTguNCwzMy42SDkuNlYzNC44SDguNHpNOS42LDMzLjZIMTAuOFYzNC44SDkuNnpNMTIsMzMuNkgxMy4yVjM0LjhIMTJ6TTE2LjgsMzMuNkgxOFYzNC44SDE2Ljh6TTE5LjIsMzMuNkgyMC40VjM0LjhIMTkuMnpNMjAuNCwzMy42SDIxLjZWMzQuOEgyMC40ek0yMS42LDMzLjZIMjIuOFYzNC44SDIxLjZ6TTIyLjgsMzMuNkgyNFYzNC44SDIyLjh6TTMxLjIsMzMuNkgzMi40VjM0LjhIMzEuMnpNMzIuNCwzMy42SDMzLjZWMzQuOEgzMi40ek0zMy42LDMzLjZIMzQuOFYzNC44SDMzLjZ6TTM0LjgsMzMuNkgzNlYzNC44SDM0Ljh6TTM2LDMzLjZIMzcuMlYzNC44SDM2ek0zNy4yLDMzLjZIMzguNFYzNC44SDM3LjJ6TTM4LjQsMzMuNkgzOS42VjM0LjhIMzguNHpNNDMuMiwzMy42SDQ0LjRWMzQuOEg0My4yek0xNC40LDM0LjhIMTUuNlYzNkgxNC40ek0xNi44LDM0LjhIMThWMzZIMTYuOHpNMjcuNiwzNC44SDI4LjhWMzZIMjcuNnpNMjguOCwzNC44SDMwVjM2SDI4Ljh6TTMwLDM0LjhIMzEuMlYzNkgzMHpNMzMuNiwzNC44SDM0LjhWMzZIMzMuNnpNMzguNCwzNC44SDM5LjZWMzZIMzguNHpNMzkuNiwzNC44SDQwLjhWMzZIMzkuNnpNNDMuMiwzNC44SDQ0LjRWMzZINDMuMnpNNC44LDM2SDZWMzcuMkg0Ljh6TTYsMzZINy4yVjM3LjJINnpNNy4yLDM2SDguNFYzNy4ySDcuMnpNOC40LDM2SDkuNlYzNy4ySDguNHpNOS42LDM2SDEwLjhWMzcuMkg5LjZ6TTEwLjgsMzZIMTJWMzcuMkgxMC44ek0xMiwzNkgxMy4yVjM3LjJIMTJ6TTE1LjYsMzZIMTYuOFYzNy4ySDE1LjZ6TTE4LDM2SDE5LjJWMzcuMkgxOHpNMjAuNCwzNkgyMS42VjM3LjJIMjAuNHpNMjIuOCwzNkgyNFYzNy4ySDIyLjh6TTI1LjIsMzZIMjYuNFYzNy4ySDI1LjJ6TTI2LjQsMzZIMjcuNlYzNy4ySDI2LjR6TTI3LjYsMzZIMjguOFYzNy4ySDI3LjZ6TTI4LjgsMzZIMzBWMzcuMkgyOC44ek0zMS4yLDM2SDMyLjRWMzcuMkgzMS4yek0zMi40LDM2SDMzLjZWMzcuMkgzMi40ek0zMy42LDM2SDM0LjhWMzcuMkgzMy42ek0zNiwzNkgzNy4yVjM3LjJIMzZ6TTM4LjQsMzZIMzkuNlYzNy4ySDM4LjR6TTQyLDM2SDQzLjJWMzcuMkg0MnpNNC44LDM3LjJINlYzOC40SDQuOHpNMTIsMzcuMkgxMy4yVjM4LjRIMTJ6TTE0LjQsMzcuMkgxNS42VjM4LjRIMTQuNHpNMTUuNiwzNy4ySDE2LjhWMzguNEgxNS42ek0xOS4yLDM3LjJIMjAuNFYzOC40SDE5LjJ6TTIwLjQsMzcuMkgyMS42VjM4LjRIMjAuNHpNMjEuNiwzNy4ySDIyLjhWMzguNEgyMS42ek0yMi44LDM3LjJIMjRWMzguNEgyMi44ek0yNCwzNy4ySDI1LjJWMzguNEgyNHpNMjcuNiwzNy4ySDI4LjhWMzguNEgyNy42ek0yOC44LDM3LjJIMzBWMzguNEgyOC44ek0zMCwzNy4ySDMxLjJWMzguNEgzMHpNMzEuMiwzNy4ySDMyLjRWMzguNEgzMS4yek0zMi40LDM3LjJIMzMuNlYzOC40SDMyLjR6TTMzLjYsMzcuMkgzNC44VjM4LjRIMzMuNnpNMzguNCwzNy4ySDM5LjZWMzguNEgzOC40ek0zOS42LDM3LjJINDAuOFYzOC40SDM5LjZ6TTQwLjgsMzcuMkg0MlYzOC40SDQwLjh6TTQyLDM3LjJINDMuMlYzOC40SDQyek00LjgsMzguNEg2VjM5LjZINC44ek03LjIsMzguNEg4LjRWMzkuNkg3LjJ6TTguNCwzOC40SDkuNlYzOS42SDguNHpNOS42LDM4LjRIMTAuOFYzOS42SDkuNnpNMTIsMzguNEgxMy4yVjM5LjZIMTJ6TTE2LjgsMzguNEgxOFYzOS42SDE2Ljh6TTE5LjIsMzguNEgyMC40VjM5LjZIMTkuMnpNMjAuNCwzOC40SDIxLjZWMzkuNkgyMC40ek0yMS42LDM4LjRIMjIuOFYzOS42SDIxLjZ6TTI2LjQsMzguNEgyNy42VjM5LjZIMjYuNHpNMjcuNiwzOC40SDI4LjhWMzkuNkgyNy42ek0yOC44LDM4LjRIMzBWMzkuNkgyOC44ek0zMCwzOC40SDMxLjJWMzkuNkgzMHpNMzEuMiwzOC40SDMyLjRWMzkuNkgzMS4yek0zMy42LDM4LjRIMzQuOFYzOS42SDMzLjZ6TTM0LjgsMzguNEgzNlYzOS42SDM0Ljh6TTM2LDM4LjRIMzcuMlYzOS42SDM2ek0zNy4yLDM4LjRIMzguNFYzOS42SDM3LjJ6TTM4LjQsMzguNEgzOS42VjM5LjZIMzguNHpNMzkuNiwzOC40SDQwLjhWMzkuNkgzOS42ek00MiwzOC40SDQzLjJWMzkuNkg0MnpNNDMuMiwzOC40SDQ0LjRWMzkuNkg0My4yek00LjgsMzkuNkg2VjQwLjhINC44ek03LjIsMzkuNkg4LjRWNDAuOEg3LjJ6TTguNCwzOS42SDkuNlY0MC44SDguNHpNOS42LDM5LjZIMTAuOFY0MC44SDkuNnpNMTIsMzkuNkgxMy4yVjQwLjhIMTJ6TTE1LjYsMzkuNkgxNi44VjQwLjhIMTUuNnpNMTkuMiwzOS42SDIwLjRWNDAuOEgxOS4yek0yMC40LDM5LjZIMjEuNlY0MC44SDIwLjR6TTIyLjgsMzkuNkgyNFY0MC44SDIyLjh6TTI0LDM5LjZIMjUuMlY0MC44SDI0ek0yNS4yLDM5LjZIMjYuNFY0MC44SDI1LjJ6TTI4LjgsMzkuNkgzMFY0MC44SDI4Ljh6TTMwLDM5LjZIMzEuMlY0MC44SDMwek0zNC44LDM5LjZIMzZWNDAuOEgzNC44ek0zNy4yLDM5LjZIMzguNFY0MC44SDM3LjJ6TTM4LjQsMzkuNkgzOS42VjQwLjhIMzguNHpNNDAuOCwzOS42SDQyVjQwLjhINDAuOHpNNDIsMzkuNkg0My4yVjQwLjhINDJ6TTQuOCw0MC44SDZWNDJINC44ek03LjIsNDAuOEg4LjRWNDJINy4yek04LjQsNDAuOEg5LjZWNDJIOC40ek05LjYsNDAuOEgxMC44VjQySDkuNnpNMTIsNDAuOEgxMy4yVjQySDEyek0xNS42LDQwLjhIMTYuOFY0MkgxNS42ek0xOCw0MC44SDE5LjJWNDJIMTh6TTIxLjYsNDAuOEgyMi44VjQySDIxLjZ6TTI0LDQwLjhIMjUuMlY0MkgyNHpNMjUuMiw0MC44SDI2LjRWNDJIMjUuMnpNMjYuNCw0MC44SDI3LjZWNDJIMjYuNHpNMjcuNiw0MC44SDI4LjhWNDJIMjcuNnpNMjguOCw0MC44SDMwVjQySDI4Ljh6TTMxLjIsNDAuOEgzMi40VjQySDMxLjJ6TTMyLjQsNDAuOEgzMy42VjQySDMyLjR6TTMzLjYsNDAuOEgzNC44VjQySDMzLjZ6TTM4LjQsNDAuOEgzOS42VjQySDM4LjR6TTM5LjYsNDAuOEg0MC44VjQySDM5LjZ6TTQwLjgsNDAuOEg0MlY0Mkg0MC44ek00Miw0MC44SDQzLjJWNDJINDJ6TTQzLjIsNDAuOEg0NC40VjQySDQzLjJ6TTQuOCw0Mkg2VjQzLjJINC44ek0xMiw0MkgxMy4yVjQzLjJIMTJ6TTE4LDQySDE5LjJWNDMuMkgxOHpNMTkuMiw0MkgyMC40VjQzLjJIMTkuMnpNMjIuOCw0MkgyNFY0My4ySDIyLjh6TTI3LjYsNDJIMjguOFY0My4ySDI3LjZ6TTI4LjgsNDJIMzBWNDMuMkgyOC44ek0zMCw0MkgzMS4yVjQzLjJIMzB6TTMyLjQsNDJIMzMuNlY0My4ySDMyLjR6TTM0LjgsNDJIMzZWNDMuMkgzNC44ek0zOS42LDQySDQwLjhWNDMuMkgzOS42ek00MC44LDQySDQyVjQzLjJINDAuOHpNNC44LDQzLjJINlY0NC40SDQuOHpNNiw0My4ySDcuMlY0NC40SDZ6TTcuMiw0My4ySDguNFY0NC40SDcuMnpNOC40LDQzLjJIOS42VjQ0LjRIOC40ek05LjYsNDMuMkgxMC44VjQ0LjRIOS42ek0xMC44LDQzLjJIMTJWNDQuNEgxMC44ek0xMiw0My4ySDEzLjJWNDQuNEgxMnpNMTUuNiw0My4ySDE2LjhWNDQuNEgxNS42ek0xOCw0My4ySDE5LjJWNDQuNEgxOHpNMTkuMiw0My4ySDIwLjRWNDQuNEgxOS4yek0yMi44LDQzLjJIMjRWNDQuNEgyMi44ek0yNCw0My4ySDI1LjJWNDQuNEgyNHpNMjYuNCw0My4ySDI3LjZWNDQuNEgyNi40ek0yOC44LDQzLjJIMzBWNDQuNEgyOC44ek0zMCw0My4ySDMxLjJWNDQuNEgzMHpNMzEuMiw0My4ySDMyLjRWNDQuNEgzMS4yek0zMi40LDQzLjJIMzMuNlY0NC40SDMyLjR6TTMzLjYsNDMuMkgzNC44VjQ0LjRIMzMuNnpNMzQuOCw0My4ySDM2VjQ0LjRIMzQuOHpNMzkuNiw0My4ySDQwLjhWNDQuNEgzOS42ek00Miw0My4ySDQzLjJWNDQuNEg0MnoiIGlkPSJxci1wYXRoIiBmaWxsPSIjMDAwMDAwIiBmaWxsLW9wYWNpdHk9IjEiIGZpbGwtcnVsZT0ibm9uemVybyIgc3Ryb2tlPSJub25lIi8+PC9zdmc+" download="QR_CODE_OURO_E_PRATA.svg" style="display:inline-block;text-decoration:none;margin-top:8px">⬇️ Baixar QR Code</a><div style="margin:22px auto 4px;max-width:620px;text-align:left;background:#f3f8f5;border:1px solid #d7e2dc;border-radius:12px;padding:18px 20px"><h3 style="margin:0 0 12px;color:#064b35">🗳️ Como votar na Seleção da Copa — passo a passo</h3><ol style="margin:0;padding-left:22px;line-height:1.65"><li>Abra a câmera do celular e aponte para o QR Code. Se estiver nesta mesma tela, também pode abrir o link direto da Seleção da Copa.</li><li>Na página <b>Seleção da Copa</b>, confira as opções <b>Seleção Ouro + Prata</b> e <b>Seleção Diamante</b>.</li><li>Na seleção em que deseja votar, marque <b>exatamente 11 atletas</b>, incluindo obrigatoriamente <b>1 goleiro</b>.</li><li>Confira os nomes marcados e toque em <b>Confirmar seleção</b>.</li><li>Aguarde a mensagem de confirmação do voto. Repita o procedimento na outra seleção, se desejar votar nela também.</li></ol><p style="margin:12px 0 0;color:#52645b;font-size:13px"><b>Importante:</b> cada dispositivo/navegador pode registrar um voto por seleção. Se aparecer que o dispositivo já votou, não será possível votar novamente nele. A votação só pode ser registrada durante o período liberado pela organização.</p></div></div></div></section>`}
function votingQrCodeView(){return `<section class="panel"><div class="panelhead"><div><h2>🏅 QR CODE — Seleção da Copa</h2><p class="muted">Compartilhe este código para acessar a Seleção da Copa e registrar seu voto.</p></div></div><div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:28px;padding:24px 8px"><div style="background:#fff;padding:16px;border:1px solid #d7e2dc;border-radius:16px;max-width:340px;width:100%;text-align:center"><img src="data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0nMS4wJyBlbmNvZGluZz0nVVRGLTgnPz4KPHN2ZyB3aWR0aD0iMzIuOG1tIiBoZWlnaHQ9IjMyLjhtbSIgdmVyc2lvbj0iMS4xIiB2aWV3Qm94PSIwIDAgMzIuOCAzMi44IiBmaWxsX2NvbG9yPSIjMDAwMDAwIiBiYWNrX2NvbG9yPSJ3aGl0ZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cGF0aCBkPSJNMy4yLDMuMkg0VjRIMy4yek00LDMuMkg0LjhWNEg0ek00LjgsMy4ySDUuNlY0SDQuOHpNNS42LDMuMkg2LjRWNEg1LjZ6TTYuNCwzLjJINy4yVjRINi40ek03LjIsMy4ySDhWNEg3LjJ6TTgsMy4ySDguOFY0SDh6TTEyLjgsMy4ySDEzLjZWNEgxMi44ek0xOC40LDMuMkgxOS4yVjRIMTguNHpNMTkuMiwzLjJIMjBWNEgxOS4yek0yMC44LDMuMkgyMS42VjRIMjAuOHpNMjEuNiwzLjJIMjIuNFY0SDIxLjZ6TTI0LDMuMkgyNC44VjRIMjR6TTI0LjgsMy4ySDI1LjZWNEgyNC44ek0yNS42LDMuMkgyNi40VjRIMjUuNnpNMjYuNCwzLjJIMjcuMlY0SDI2LjR6TTI3LjIsMy4ySDI4VjRIMjcuMnpNMjgsMy4ySDI4LjhWNEgyOHpNMjguOCwzLjJIMjkuNlY0SDI4Ljh6TTMuMiw0SDRWNC44SDMuMnpNOCw0SDguOFY0LjhIOHpNMTIsNEgxMi44VjQuOEgxMnpNMTUuMiw0SDE2VjQuOEgxNS4yek0xNy42LDRIMTguNFY0LjhIMTcuNnpNMTkuMiw0SDIwVjQuOEgxOS4yek0yMC44LDRIMjEuNlY0LjhIMjAuOHpNMjQsNEgyNC44VjQuOEgyNHpNMjguOCw0SDI5LjZWNC44SDI4Ljh6TTMuMiw0LjhINFY1LjZIMy4yek00LjgsNC44SDUuNlY1LjZINC44ek01LjYsNC44SDYuNFY1LjZINS42ek02LjQsNC44SDcuMlY1LjZINi40ek04LDQuOEg4LjhWNS42SDh6TTkuNiw0LjhIMTAuNFY1LjZIOS42ek0xMC40LDQuOEgxMS4yVjUuNkgxMC40ek0xMS4yLDQuOEgxMlY1LjZIMTEuMnpNMTIsNC44SDEyLjhWNS42SDEyek0xNC40LDQuOEgxNS4yVjUuNkgxNC40ek0xNS4yLDQuOEgxNlY1LjZIMTUuMnpNMTkuMiw0LjhIMjBWNS42SDE5LjJ6TTIwLDQuOEgyMC44VjUuNkgyMHpNMjAuOCw0LjhIMjEuNlY1LjZIMjAuOHpNMjQsNC44SDI0LjhWNS42SDI0ek0yNS42LDQuOEgyNi40VjUuNkgyNS42ek0yNi40LDQuOEgyNy4yVjUuNkgyNi40ek0yNy4yLDQuOEgyOFY1LjZIMjcuMnpNMjguOCw0LjhIMjkuNlY1LjZIMjguOHpNMy4yLDUuNkg0VjYuNEgzLjJ6TTQuOCw1LjZINS42VjYuNEg0Ljh6TTUuNiw1LjZINi40VjYuNEg1LjZ6TTYuNCw1LjZINy4yVjYuNEg2LjR6TTgsNS42SDguOFY2LjRIOHpNOS42LDUuNkgxMC40VjYuNEg5LjZ6TTExLjIsNS42SDEyVjYuNEgxMS4yek0xMi44LDUuNkgxMy42VjYuNEgxMi44ek0xNS4yLDUuNkgxNlY2LjRIMTUuMnpNMTcuNiw1LjZIMTguNFY2LjRIMTcuNnpNMjAuOCw1LjZIMjEuNlY2LjRIMjAuOHpNMjIuNCw1LjZIMjMuMlY2LjRIMjIuNHpNMjQsNS42SDI0LjhWNi40SDI0ek0yNS42LDUuNkgyNi40VjYuNEgyNS42ek0yNi40LDUuNkgyNy4yVjYuNEgyNi40ek0yNy4yLDUuNkgyOFY2LjRIMjcuMnpNMjguOCw1LjZIMjkuNlY2LjRIMjguOHpNMy4yLDYuNEg0VjcuMkgzLjJ6TTQuOCw2LjRINS42VjcuMkg0Ljh6TTUuNiw2LjRINi40VjcuMkg1LjZ6TTYuNCw2LjRINy4yVjcuMkg2LjR6TTgsNi40SDguOFY3LjJIOHpNOS42LDYuNEgxMC40VjcuMkg5LjZ6TTEwLjQsNi40SDExLjJWNy4ySDEwLjR6TTEyLDYuNEgxMi44VjcuMkgxMnpNMTMuNiw2LjRIMTQuNFY3LjJIMTMuNnpNMTQuNCw2LjRIMTUuMlY3LjJIMTQuNHpNMTUuMiw2LjRIMTZWNy4ySDE1LjJ6TTE2LDYuNEgxNi44VjcuMkgxNnpNMTkuMiw2LjRIMjBWNy4ySDE5LjJ6TTIwLDYuNEgyMC44VjcuMkgyMHpNMjAuOCw2LjRIMjEuNlY3LjJIMjAuOHpNMjEuNiw2LjRIMjIuNFY3LjJIMjEuNnpNMjQsNi40SDI0LjhWNy4ySDI0ek0yNS42LDYuNEgyNi40VjcuMkgyNS42ek0yNi40LDYuNEgyNy4yVjcuMkgyNi40ek0yNy4yLDYuNEgyOFY3LjJIMjcuMnpNMjguOCw2LjRIMjkuNlY3LjJIMjguOHpNMy4yLDcuMkg0VjhIMy4yek04LDcuMkg4LjhWOEg4ek05LjYsNy4ySDEwLjRWOEg5LjZ6TTEwLjQsNy4ySDExLjJWOEgxMC40ek0xMy42LDcuMkgxNC40VjhIMTMuNnpNMTQuNCw3LjJIMTUuMlY4SDE0LjR6TTE2LjgsNy4ySDE3LjZWOEgxNi44ek0xNy42LDcuMkgxOC40VjhIMTcuNnpNMTguNCw3LjJIMTkuMlY4SDE4LjR6TTIwLDcuMkgyMC44VjhIMjB6TTI0LDcuMkgyNC44VjhIMjR6TTI4LjgsNy4ySDI5LjZWOEgyOC44ek0zLjIsOEg0VjguOEgzLjJ6TTQsOEg0LjhWOC44SDR6TTQuOCw4SDUuNlY4LjhINC44ek01LjYsOEg2LjRWOC44SDUuNnpNNi40LDhINy4yVjguOEg2LjR6TTcuMiw4SDhWOC44SDcuMnpNOCw4SDguOFY4LjhIOHpNOS42LDhIMTAuNFY4LjhIOS42ek0xMS4yLDhIMTJWOC44SDExLjJ6TTEyLjgsOEgxMy42VjguOEgxMi44ek0xNC40LDhIMTUuMlY4LjhIMTQuNHpNMTYsOEgxNi44VjguOEgxNnpNMTcuNiw4SDE4LjRWOC44SDE3LjZ6TTE5LjIsOEgyMFY4LjhIMTkuMnpNMjAuOCw4SDIxLjZWOC44SDIwLjh6TTIyLjQsOEgyMy4yVjguOEgyMi40ek0yNCw4SDI0LjhWOC44SDI0ek0yNC44LDhIMjUuNlY4LjhIMjQuOHpNMjUuNiw4SDI2LjRWOC44SDI1LjZ6TTI2LjQsOEgyNy4yVjguOEgyNi40ek0yNy4yLDhIMjhWOC44SDI3LjJ6TTI4LDhIMjguOFY4LjhIMjh6TTI4LjgsOEgyOS42VjguOEgyOC44ek05LjYsOC44SDEwLjRWOS42SDkuNnpNMTAuNCw4LjhIMTEuMlY5LjZIMTAuNHpNMTIsOC44SDEyLjhWOS42SDEyek0xMi44LDguOEgxMy42VjkuNkgxMi44ek0xNC40LDguOEgxNS4yVjkuNkgxNC40ek0xNiw4LjhIMTYuOFY5LjZIMTZ6TTE3LjYsOC44SDE4LjRWOS42SDE3LjZ6TTE4LjQsOC44SDE5LjJWOS42SDE4LjR6TTE5LjIsOC44SDIwVjkuNkgxOS4yek0yMCw4LjhIMjAuOFY5LjZIMjB6TTIxLjYsOC44SDIyLjRWOS42SDIxLjZ6TTIyLjQsOC44SDIzLjJWOS42SDIyLjR6TTMuMiw5LjZINFYxMC40SDMuMnpNNC44LDkuNkg1LjZWMTAuNEg0Ljh6TTUuNiw5LjZINi40VjEwLjRINS42ek02LjQsOS42SDcuMlYxMC40SDYuNHpNNy4yLDkuNkg4VjEwLjRINy4yek04LDkuNkg4LjhWMTAuNEg4ek0xMS4yLDkuNkgxMlYxMC40SDExLjJ6TTEyLDkuNkgxMi44VjEwLjRIMTJ6TTEzLjYsOS42SDE0LjRWMTAuNEgxMy42ek0xNiw5LjZIMTYuOFYxMC40SDE2ek0xNi44LDkuNkgxNy42VjEwLjRIMTYuOHpNMTguNCw5LjZIMTkuMlYxMC40SDE4LjR6TTIwLjgsOS42SDIxLjZWMTAuNEgyMC44ek0yMi40LDkuNkgyMy4yVjEwLjRIMjIuNHpNMjQsOS42SDI0LjhWMTAuNEgyNHpNMjQuOCw5LjZIMjUuNlYxMC40SDI0Ljh6TTI1LjYsOS42SDI2LjRWMTAuNEgyNS42ek0yNi40LDkuNkgyNy4yVjEwLjRIMjYuNHpNMjcuMiw5LjZIMjhWMTAuNEgyNy4yek0zLjIsMTAuNEg0VjExLjJIMy4yek00LjgsMTAuNEg1LjZWMTEuMkg0Ljh6TTUuNiwxMC40SDYuNFYxMS4ySDUuNnpNNy4yLDEwLjRIOFYxMS4ySDcuMnpNMTEuMiwxMC40SDEyVjExLjJIMTEuMnpNMTIsMTAuNEgxMi44VjExLjJIMTJ6TTEyLjgsMTAuNEgxMy42VjExLjJIMTIuOHpNMTMuNiwxMC40SDE0LjRWMTEuMkgxMy42ek0xNC40LDEwLjRIMTUuMlYxMS4ySDE0LjR6TTE2LDEwLjRIMTYuOFYxMS4ySDE2ek0xNi44LDEwLjRIMTcuNlYxMS4ySDE2Ljh6TTE3LjYsMTAuNEgxOC40VjExLjJIMTcuNnpNMTguNCwxMC40SDE5LjJWMTEuMkgxOC40ek0xOS4yLDEwLjRIMjBWMTEuMkgxOS4yek0yMCwxMC40SDIwLjhWMTEuMkgyMHpNMjAuOCwxMC40SDIxLjZWMTEuMkgyMC44ek0yMS42LDEwLjRIMjIuNFYxMS4ySDIxLjZ6TTI0LDEwLjRIMjQuOFYxMS4ySDI0ek0yNC44LDEwLjRIMjUuNlYxMS4ySDI0Ljh6TTI2LjQsMTAuNEgyNy4yVjExLjJIMjYuNHpNMjcuMiwxMC40SDI4VjExLjJIMjcuMnpNMjguOCwxMC40SDI5LjZWMTEuMkgyOC44ek0zLjIsMTEuMkg0VjEySDMuMnpNNC44LDExLjJINS42VjEySDQuOHpNOCwxMS4ySDguOFYxMkg4ek05LjYsMTEuMkgxMC40VjEySDkuNnpNMTEuMiwxMS4ySDEyVjEySDExLjJ6TTEyLDExLjJIMTIuOFYxMkgxMnpNMTIuOCwxMS4ySDEzLjZWMTJIMTIuOHpNMTMuNiwxMS4ySDE0LjRWMTJIMTMuNnpNMTQuNCwxMS4ySDE1LjJWMTJIMTQuNHpNMTUuMiwxMS4ySDE2VjEySDE1LjJ6TTE2LjgsMTEuMkgxNy42VjEySDE2Ljh6TTIwLDExLjJIMjAuOFYxMkgyMHpNMjMuMiwxMS4ySDI0VjEySDIzLjJ6TTI1LjYsMTEuMkgyNi40VjEySDI1LjZ6TTI3LjIsMTEuMkgyOFYxMkgyNy4yek0yOCwxMS4ySDI4LjhWMTJIMjh6TTQuOCwxMkg1LjZWMTIuOEg0Ljh6TTUuNiwxMkg2LjRWMTIuOEg1LjZ6TTcuMiwxMkg4VjEyLjhINy4yek0xMC40LDEySDExLjJWMTIuOEgxMC40ek0xMS4yLDEySDEyVjEyLjhIMTEuMnpNMTIuOCwxMkgxMy42VjEyLjhIMTIuOHpNMTMuNiwxMkgxNC40VjEyLjhIMTMuNnpNMTUuMiwxMkgxNlYxMi44SDE1LjJ6TTE2LjgsMTJIMTcuNlYxMi44SDE2Ljh6TTE3LjYsMTJIMTguNFYxMi44SDE3LjZ6TTE4LjQsMTJIMTkuMlYxMi44SDE4LjR6TTE5LjIsMTJIMjBWMTIuOEgxOS4yek0yMCwxMkgyMC44VjEyLjhIMjB6TTIxLjYsMTJIMjIuNFYxMi44SDIxLjZ6TTIzLjIsMTJIMjRWMTIuOEgyMy4yek0yNS42LDEySDI2LjRWMTIuOEgyNS42ek0yNi40LDEySDI3LjJWMTIuOEgyNi40ek0yNy4yLDEySDI4VjEyLjhIMjcuMnpNMjguOCwxMkgyOS42VjEyLjhIMjguOHpNNCwxMi44SDQuOFYxMy42SDR6TTQuOCwxMi44SDUuNlYxMy42SDQuOHpNNS42LDEyLjhINi40VjEzLjZINS42ek03LjIsMTIuOEg4VjEzLjZINy4yek04LDEyLjhIOC44VjEzLjZIOHpNMTIsMTIuOEgxMi44VjEzLjZIMTJ6TTE0LjQsMTIuOEgxNS4yVjEzLjZIMTQuNHpNMTUuMiwxMi44SDE2VjEzLjZIMTUuMnpNMTYsMTIuOEgxNi44VjEzLjZIMTZ6TTE5LjIsMTIuOEgyMFYxMy42SDE5LjJ6TTIwLjgsMTIuOEgyMS42VjEzLjZIMjAuOHpNMjEuNiwxMi44SDIyLjRWMTMuNkgyMS42ek0yMi40LDEyLjhIMjMuMlYxMy42SDIyLjR6TTIzLjIsMTIuOEgyNFYxMy42SDIzLjJ6TTI0LjgsMTIuOEgyNS42VjEzLjZIMjQuOHpNMjUuNiwxMi44SDI2LjRWMTMuNkgyNS42ek0yNi40LDEyLjhIMjcuMlYxMy42SDI2LjR6TTQsMTMuNkg0LjhWMTQuNEg0ek01LjYsMTMuNkg2LjRWMTQuNEg1LjZ6TTYuNCwxMy42SDcuMlYxNC40SDYuNHpNMTAuNCwxMy42SDExLjJWMTQuNEgxMC40ek0xMiwxMy42SDEyLjhWMTQuNEgxMnpNMTUuMiwxMy42SDE2VjE0LjRIMTUuMnpNMTcuNiwxMy42SDE4LjRWMTQuNEgxNy42ek0yMCwxMy42SDIwLjhWMTQuNEgyMHpNMjEuNiwxMy42SDIyLjRWMTQuNEgyMS42ek0yNCwxMy42SDI0LjhWMTQuNEgyNHpNMjcuMiwxMy42SDI4VjE0LjRIMjcuMnpNMjgsMTMuNkgyOC44VjE0LjRIMjh6TTI4LjgsMTMuNkgyOS42VjE0LjRIMjguOHpNMy4yLDE0LjRINFYxNS4ySDMuMnpNNC44LDE0LjRINS42VjE1LjJINC44ek01LjYsMTQuNEg2LjRWMTUuMkg1LjZ6TTgsMTQuNEg4LjhWMTUuMkg4ek04LjgsMTQuNEg5LjZWMTUuMkg4Ljh6TTkuNiwxNC40SDEwLjRWMTUuMkg5LjZ6TTExLjIsMTQuNEgxMlYxNS4ySDExLjJ6TTEyLDE0LjRIMTIuOFYxNS4ySDEyek0xMi44LDE0LjRIMTMuNlYxNS4ySDEyLjh6TTEzLjYsMTQuNEgxNC40VjE1LjJIMTMuNnpNMTQuNCwxNC40SDE1LjJWMTUuMkgxNC40ek0xNS4yLDE0LjRIMTZWMTUuMkgxNS4yek0xNiwxNC40SDE2LjhWMTUuMkgxNnpNMTYuOCwxNC40SDE3LjZWMTUuMkgxNi44ek0xNy42LDE0LjRIMTguNFYxNS4ySDE3LjZ6TTE5LjIsMTQuNEgyMFYxNS4ySDE5LjJ6TTIzLjIsMTQuNEgyNFYxNS4ySDIzLjJ6TTI0LDE0LjRIMjQuOFYxNS4ySDI0ek0yNC44LDE0LjRIMjUuNlYxNS4ySDI0Ljh6TTI2LjQsMTQuNEgyNy4yVjE1LjJIMjYuNHpNMjcuMiwxNC40SDI4VjE1LjJIMjcuMnpNMjgsMTQuNEgyOC44VjE1LjJIMjh6TTQuOCwxNS4ySDUuNlYxNkg0Ljh6TTYuNCwxNS4ySDcuMlYxNkg2LjR6TTcuMiwxNS4ySDhWMTZINy4yek0xNS4yLDE1LjJIMTZWMTZIMTUuMnpNMjAsMTUuMkgyMC44VjE2SDIwek0yMS42LDE1LjJIMjIuNFYxNkgyMS42ek0yMy4yLDE1LjJIMjRWMTZIMjMuMnpNMjQsMTUuMkgyNC44VjE2SDI0ek0yNS42LDE1LjJIMjYuNFYxNkgyNS42ek0yNy4yLDE1LjJIMjhWMTZIMjcuMnpNNCwxNkg0LjhWMTYuOEg0ek01LjYsMTZINi40VjE2LjhINS42ek02LjQsMTZINy4yVjE2LjhINi40ek04LDE2SDguOFYxNi44SDh6TTguOCwxNkg5LjZWMTYuOEg4Ljh6TTEwLjQsMTZIMTEuMlYxNi44SDEwLjR6TTExLjIsMTZIMTJWMTYuOEgxMS4yek0xMiwxNkgxMi44VjE2LjhIMTJ6TTEzLjYsMTZIMTQuNFYxNi44SDEzLjZ6TTE1LjIsMTZIMTZWMTYuOEgxNS4yek0xNiwxNkgxNi44VjE2LjhIMTZ6TTE2LjgsMTZIMTcuNlYxNi44SDE2Ljh6TTE5LjIsMTZIMjBWMTYuOEgxOS4yek0yMC44LDE2SDIxLjZWMTYuOEgyMC44ek0yMS42LDE2SDIyLjRWMTYuOEgyMS42ek0yMi40LDE2SDIzLjJWMTYuOEgyMi40ek0yMy4yLDE2SDI0VjE2LjhIMjMuMnpNMjQuOCwxNkgyNS42VjE2LjhIMjQuOHpNMjUuNiwxNkgyNi40VjE2LjhIMjUuNnpNMjYuNCwxNkgyNy4yVjE2LjhIMjYuNHpNMjguOCwxNkgyOS42VjE2LjhIMjguOHpNMy4yLDE2LjhINFYxNy42SDMuMnpNNCwxNi44SDQuOFYxNy42SDR6TTUuNiwxNi44SDYuNFYxNy42SDUuNnpNOC44LDE2LjhIOS42VjE3LjZIOC44ek0xMC40LDE2LjhIMTEuMlYxNy42SDEwLjR6TTExLjIsMTYuOEgxMlYxNy42SDExLjJ6TTE0LjQsMTYuOEgxNS4yVjE3LjZIMTQuNHpNMTYsMTYuOEgxNi44VjE3LjZIMTZ6TTE3LjYsMTYuOEgxOC40VjE3LjZIMTcuNnpNMTguNCwxNi44SDE5LjJWMTcuNkgxOC40ek0xOS4yLDE2LjhIMjBWMTcuNkgxOS4yek0yMCwxNi44SDIwLjhWMTcuNkgyMHpNMjEuNiwxNi44SDIyLjRWMTcuNkgyMS42ek0yNCwxNi44SDI0LjhWMTcuNkgyNHpNMjQuOCwxNi44SDI1LjZWMTcuNkgyNC44ek0yNi40LDE2LjhIMjcuMlYxNy42SDI2LjR6TTI3LjIsMTYuOEgyOFYxNy42SDI3LjJ6TTI4LjgsMTYuOEgyOS42VjE3LjZIMjguOHpNMy4yLDE3LjZINFYxOC40SDMuMnpNNC44LDE3LjZINS42VjE4LjRINC44ek01LjYsMTcuNkg2LjRWMTguNEg1LjZ6TTYuNCwxNy42SDcuMlYxOC40SDYuNHpNNy4yLDE3LjZIOFYxOC40SDcuMnpNOCwxNy42SDguOFYxOC40SDh6TTExLjIsMTcuNkgxMlYxOC40SDExLjJ6TTE0LjQsMTcuNkgxNS4yVjE4LjRIMTQuNHpNMTUuMiwxNy42SDE2VjE4LjRIMTUuMnpNMTYsMTcuNkgxNi44VjE4LjRIMTZ6TTE3LjYsMTcuNkgxOC40VjE4LjRIMTcuNnpNMjAsMTcuNkgyMC44VjE4LjRIMjB6TTIyLjQsMTcuNkgyMy4yVjE4LjRIMjIuNHpNMjQuOCwxNy42SDI1LjZWMTguNEgyNC44ek0yNS42LDE3LjZIMjYuNFYxOC40SDI1LjZ6TTI3LjIsMTcuNkgyOFYxOC40SDI3LjJ6TTI4LDE3LjZIMjguOFYxOC40SDI4ek0zLjIsMTguNEg0VjE5LjJIMy4yek03LjIsMTguNEg4VjE5LjJINy4yek04LjgsMTguNEg5LjZWMTkuMkg4Ljh6TTExLjIsMTguNEgxMlYxOS4ySDExLjJ6TTEyLDE4LjRIMTIuOFYxOS4ySDEyek0xMi44LDE4LjRIMTMuNlYxOS4ySDEyLjh6TTE1LjIsMTguNEgxNlYxOS4ySDE1LjJ6TTE4LjQsMTguNEgxOS4yVjE5LjJIMTguNHpNMTkuMiwxOC40SDIwVjE5LjJIMTkuMnpNMjAsMTguNEgyMC44VjE5LjJIMjB6TTIwLjgsMTguNEgyMS42VjE5LjJIMjAuOHpNMjEuNiwxOC40SDIyLjRWMTkuMkgyMS42ek0yMi40LDE4LjRIMjMuMlYxOS4ySDIyLjR6TTIzLjIsMTguNEgyNFYxOS4ySDIzLjJ6TTI0LDE4LjRIMjQuOFYxOS4ySDI0ek0yNC44LDE4LjRIMjUuNlYxOS4ySDI0Ljh6TTI1LjYsMTguNEgyNi40VjE5LjJIMjUuNnpNMjYuNCwxOC40SDI3LjJWMTkuMkgyNi40ek0yNy4yLDE4LjRIMjhWMTkuMkgyNy4yek0yOCwxOC40SDI4LjhWMTkuMkgyOHpNMy4yLDE5LjJINFYyMEgzLjJ6TTgsMTkuMkg4LjhWMjBIOHpNOS42LDE5LjJIMTAuNFYyMEg5LjZ6TTEyLjgsMTkuMkgxMy42VjIwSDEyLjh6TTE0LjQsMTkuMkgxNS4yVjIwSDE0LjR6TTE1LjIsMTkuMkgxNlYyMEgxNS4yek0xNy42LDE5LjJIMTguNFYyMEgxNy42ek0xOC40LDE5LjJIMTkuMlYyMEgxOC40ek0yMCwxOS4ySDIwLjhWMjBIMjB6TTIzLjIsMTkuMkgyNFYyMEgyMy4yek0yNC44LDE5LjJIMjUuNlYyMEgyNC44ek0yNS42LDE5LjJIMjYuNFYyMEgyNS42ek0yNi40LDE5LjJIMjcuMlYyMEgyNi40ek0zLjIsMjBINFYyMC44SDMuMnpNNCwyMEg0LjhWMjAuOEg0ek00LjgsMjBINS42VjIwLjhINC44ek01LjYsMjBINi40VjIwLjhINS42ek02LjQsMjBINy4yVjIwLjhINi40ek03LjIsMjBIOFYyMC44SDcuMnpNOS42LDIwSDEwLjRWMjAuOEg5LjZ6TTEwLjQsMjBIMTEuMlYyMC44SDEwLjR6TTExLjIsMjBIMTJWMjAuOEgxMS4yek0xMi44LDIwSDEzLjZWMjAuOEgxMi44ek0xNC40LDIwSDE1LjJWMjAuOEgxNC40ek0xNS4yLDIwSDE2VjIwLjhIMTUuMnpNMTYsMjBIMTYuOFYyMC44SDE2ek0xOS4yLDIwSDIwVjIwLjhIMTkuMnpNMjAsMjBIMjAuOFYyMC44SDIwek0yNCwyMEgyNC44VjIwLjhIMjR6TTI2LjQsMjBIMjcuMlYyMC44SDI2LjR6TTI4LjgsMjBIMjkuNlYyMC44SDI4Ljh6TTMuMiwyMC44SDRWMjEuNkgzLjJ6TTYuNCwyMC44SDcuMlYyMS42SDYuNHpNNy4yLDIwLjhIOFYyMS42SDcuMnpNOCwyMC44SDguOFYyMS42SDh6TTguOCwyMC44SDkuNlYyMS42SDguOHpNOS42LDIwLjhIMTAuNFYyMS42SDkuNnpNMTAuNCwyMC44SDExLjJWMjEuNkgxMC40ek0xMS4yLDIwLjhIMTJWMjEuNkgxMS4yek0xMiwyMC44SDEyLjhWMjEuNkgxMnpNMTguNCwyMC44SDE5LjJWMjEuNkgxOC40ek0yMCwyMC44SDIwLjhWMjEuNkgyMHpNMjMuMiwyMC44SDI0VjIxLjZIMjMuMnpNMjQsMjAuOEgyNC44VjIxLjZIMjR6TTI2LjQsMjAuOEgyNy4yVjIxLjZIMjYuNHpNMjcuMiwyMC44SDI4VjIxLjZIMjcuMnpNMjgsMjAuOEgyOC44VjIxLjZIMjh6TTMuMiwyMS42SDRWMjIuNEgzLjJ6TTQuOCwyMS42SDUuNlYyMi40SDQuOHpNNS42LDIxLjZINi40VjIyLjRINS42ek0xMC40LDIxLjZIMTEuMlYyMi40SDEwLjR6TTEyLjgsMjEuNkgxMy42VjIyLjRIMTIuOHpNMTYsMjEuNkgxNi44VjIyLjRIMTZ6TTE4LjQsMjEuNkgxOS4yVjIyLjRIMTguNHpNMTkuMiwyMS42SDIwVjIyLjRIMTkuMnpNMjAsMjEuNkgyMC44VjIyLjRIMjB6TTIwLjgsMjEuNkgyMS42VjIyLjRIMjAuOHpNMjEuNiwyMS42SDIyLjRWMjIuNEgyMS42ek0yMy4yLDIxLjZIMjRWMjIuNEgyMy4yek0yNCwyMS42SDI0LjhWMjIuNEgyNHpNMjYuNCwyMS42SDI3LjJWMjIuNEgyNi40ek0yNy4yLDIxLjZIMjhWMjIuNEgyNy4yek0yOCwyMS42SDI4LjhWMjIuNEgyOHpNMjguOCwyMS42SDI5LjZWMjIuNEgyOC44ek0zLjIsMjIuNEg0VjIzLjJIMy4yek02LjQsMjIuNEg3LjJWMjMuMkg2LjR6TTcuMiwyMi40SDhWMjMuMkg3LjJ6TTgsMjIuNEg4LjhWMjMuMkg4ek0xMC40LDIyLjRIMTEuMlYyMy4ySDEwLjR6TTEyLDIyLjRIMTIuOFYyMy4ySDEyek0xMi44LDIyLjRIMTMuNlYyMy4ySDEyLjh6TTE2LjgsMjIuNEgxNy42VjIzLjJIMTYuOHpNMTguNCwyMi40SDE5LjJWMjMuMkgxOC40ek0yMC44LDIyLjRIMjEuNlYyMy4ySDIwLjh6TTIxLjYsMjIuNEgyMi40VjIzLjJIMjEuNnpNMjIuNCwyMi40SDIzLjJWMjMuMkgyMi40ek0yMy4yLDIyLjRIMjRWMjMuMkgyMy4yek0yNCwyMi40SDI0LjhWMjMuMkgyNHpNMjQuOCwyMi40SDI1LjZWMjMuMkgyNC44ek0yNS42LDIyLjRIMjYuNFYyMy4ySDI1LjZ6TTI2LjQsMjIuNEgyNy4yVjIzLjJIMjYuNHpNMjgsMjIuNEgyOC44VjIzLjJIMjh6TTI4LjgsMjIuNEgyOS42VjIzLjJIMjguOHpNOS42LDIzLjJIMTAuNFYyNEg5LjZ6TTExLjIsMjMuMkgxMlYyNEgxMS4yek0xMiwyMy4ySDEyLjhWMjRIMTJ6TTE2LDIzLjJIMTYuOFYyNEgxNnpNMTYuOCwyMy4ySDE3LjZWMjRIMTYuOHpNMTcuNiwyMy4ySDE4LjRWMjRIMTcuNnpNMTguNCwyMy4ySDE5LjJWMjRIMTguNHpNMjAuOCwyMy4ySDIxLjZWMjRIMjAuOHpNMjEuNiwyMy4ySDIyLjRWMjRIMjEuNnpNMjIuNCwyMy4ySDIzLjJWMjRIMjIuNHpNMjUuNiwyMy4ySDI2LjRWMjRIMjUuNnpNMjcuMiwyMy4ySDI4VjI0SDI3LjJ6TTI4LjgsMjMuMkgyOS42VjI0SDI4Ljh6TTMuMiwyNEg0VjI0LjhIMy4yek00LDI0SDQuOFYyNC44SDR6TTQuOCwyNEg1LjZWMjQuOEg0Ljh6TTUuNiwyNEg2LjRWMjQuOEg1LjZ6TTYuNCwyNEg3LjJWMjQuOEg2LjR6TTcuMiwyNEg4VjI0LjhINy4yek04LDI0SDguOFYyNC44SDh6TTEwLjQsMjRIMTEuMlYyNC44SDEwLjR6TTE1LjIsMjRIMTZWMjQuOEgxNS4yek0xNi44LDI0SDE3LjZWMjQuOEgxNi44ek0xOS4yLDI0SDIwVjI0LjhIMTkuMnpNMjAuOCwyNEgyMS42VjI0LjhIMjAuOHpNMjEuNiwyNEgyMi40VjI0LjhIMjEuNnpNMjIuNCwyNEgyMy4yVjI0LjhIMjIuNHpNMjQsMjRIMjQuOFYyNC44SDI0ek0yNS42LDI0SDI2LjRWMjQuOEgyNS42ek0yNy4yLDI0SDI4VjI0LjhIMjcuMnpNMjgsMjRIMjguOFYyNC44SDI4ek0zLjIsMjQuOEg0VjI1LjZIMy4yek04LDI0LjhIOC44VjI1LjZIOHpNOS42LDI0LjhIMTAuNFYyNS42SDkuNnpNMTEuMiwyNC44SDEyVjI1LjZIMTEuMnpNMTIuOCwyNC44SDEzLjZWMjUuNkgxMi44ek0xMy42LDI0LjhIMTQuNFYyNS42SDEzLjZ6TTE0LjQsMjQuOEgxNS4yVjI1LjZIMTQuNHpNMTYsMjQuOEgxNi44VjI1LjZIMTZ6TTE2LjgsMjQuOEgxNy42VjI1LjZIMTYuOHpNMTcuNiwyNC44SDE4LjRWMjUuNkgxNy42ek0yMS42LDI0LjhIMjIuNFYyNS42SDIxLjZ6TTIyLjQsMjQuOEgyMy4yVjI1LjZIMjIuNHpNMjUuNiwyNC44SDI2LjRWMjUuNkgyNS42ek0yNi40LDI0LjhIMjcuMlYyNS42SDI2LjR6TTI3LjIsMjQuOEgyOFYyNS42SDI3LjJ6TTI4LDI0LjhIMjguOFYyNS42SDI4ek0yOC44LDI0LjhIMjkuNlYyNS42SDI4Ljh6TTMuMiwyNS42SDRWMjYuNEgzLjJ6TTQuOCwyNS42SDUuNlYyNi40SDQuOHpNNS42LDI1LjZINi40VjI2LjRINS42ek02LjQsMjUuNkg3LjJWMjYuNEg2LjR6TTgsMjUuNkg4LjhWMjYuNEg4ek05LjYsMjUuNkgxMC40VjI2LjRIOS42ek0xMC40LDI1LjZIMTEuMlYyNi40SDEwLjR6TTExLjIsMjUuNkgxMlYyNi40SDExLjJ6TTEyLDI1LjZIMTIuOFYyNi40SDEyek0xMi44LDI1LjZIMTMuNlYyNi40SDEyLjh6TTE0LjQsMjUuNkgxNS4yVjI2LjRIMTQuNHpNMTYsMjUuNkgxNi44VjI2LjRIMTZ6TTE5LjIsMjUuNkgyMFYyNi40SDE5LjJ6TTIwLDI1LjZIMjAuOFYyNi40SDIwek0yMC44LDI1LjZIMjEuNlYyNi40SDIwLjh6TTIyLjQsMjUuNkgyMy4yVjI2LjRIMjIuNHpNMjMuMiwyNS42SDI0VjI2LjRIMjMuMnpNMjQsMjUuNkgyNC44VjI2LjRIMjR6TTI0LjgsMjUuNkgyNS42VjI2LjRIMjQuOHpNMjUuNiwyNS42SDI2LjRWMjYuNEgyNS42ek0yNi40LDI1LjZIMjcuMlYyNi40SDI2LjR6TTI4LDI1LjZIMjguOFYyNi40SDI4ek0yOC44LDI1LjZIMjkuNlYyNi40SDI4Ljh6TTMuMiwyNi40SDRWMjcuMkgzLjJ6TTQuOCwyNi40SDUuNlYyNy4ySDQuOHpNNS42LDI2LjRINi40VjI3LjJINS42ek02LjQsMjYuNEg3LjJWMjcuMkg2LjR6TTgsMjYuNEg4LjhWMjcuMkg4ek05LjYsMjYuNEgxMC40VjI3LjJIOS42ek0xMC40LDI2LjRIMTEuMlYyNy4ySDEwLjR6TTEyLjgsMjYuNEgxMy42VjI3LjJIMTIuOHpNMTMuNiwyNi40SDE0LjRWMjcuMkgxMy42ek0xNC40LDI2LjRIMTUuMlYyNy4ySDE0LjR6TTE1LjIsMjYuNEgxNlYyNy4ySDE1LjJ6TTE2LjgsMjYuNEgxNy42VjI3LjJIMTYuOHpNMTcuNiwyNi40SDE4LjRWMjcuMkgxNy42ek0yMCwyNi40SDIwLjhWMjcuMkgyMHpNMjEuNiwyNi40SDIyLjRWMjcuMkgyMS42ek0yMi40LDI2LjRIMjMuMlYyNy4ySDIyLjR6TTIzLjIsMjYuNEgyNFYyNy4ySDIzLjJ6TTI1LjYsMjYuNEgyNi40VjI3LjJIMjUuNnpNMjcuMiwyNi40SDI4VjI3LjJIMjcuMnpNMjguOCwyNi40SDI5LjZWMjcuMkgyOC44ek0zLjIsMjcuMkg0VjI4SDMuMnpNNC44LDI3LjJINS42VjI4SDQuOHpNNS42LDI3LjJINi40VjI4SDUuNnpNNi40LDI3LjJINy4yVjI4SDYuNHpNOCwyNy4ySDguOFYyOEg4ek05LjYsMjcuMkgxMC40VjI4SDkuNnpNMTIsMjcuMkgxMi44VjI4SDEyek0xMy42LDI3LjJIMTQuNFYyOEgxMy42ek0xNS4yLDI3LjJIMTZWMjhIMTUuMnpNMTYsMjcuMkgxNi44VjI4SDE2ek0xOS4yLDI3LjJIMjBWMjhIMTkuMnpNMjAsMjcuMkgyMC44VjI4SDIwek0yMC44LDI3LjJIMjEuNlYyOEgyMC44ek0yMS42LDI3LjJIMjIuNFYyOEgyMS42ek0yMi40LDI3LjJIMjMuMlYyOEgyMi40ek0yMy4yLDI3LjJIMjRWMjhIMjMuMnpNMjQsMjcuMkgyNC44VjI4SDI0ek0yNC44LDI3LjJIMjUuNlYyOEgyNC44ek0yNi40LDI3LjJIMjcuMlYyOEgyNi40ek0zLjIsMjhINFYyOC44SDMuMnpNOCwyOEg4LjhWMjguOEg4ek0xMC40LDI4SDExLjJWMjguOEgxMC40ek0xMiwyOEgxMi44VjI4LjhIMTJ6TTEyLjgsMjhIMTMuNlYyOC44SDEyLjh6TTEzLjYsMjhIMTQuNFYyOC44SDEzLjZ6TTE0LjQsMjhIMTUuMlYyOC44SDE0LjR6TTE1LjIsMjhIMTZWMjguOEgxNS4yek0xNy42LDI4SDE4LjRWMjguOEgxNy42ek0yMCwyOEgyMC44VjI4LjhIMjB6TTI1LjYsMjhIMjYuNFYyOC44SDI1LjZ6TTI2LjQsMjhIMjcuMlYyOC44SDI2LjR6TTI3LjIsMjhIMjhWMjguOEgyNy4yek0zLjIsMjguOEg0VjI5LjZIMy4yek00LDI4LjhINC44VjI5LjZINHpNNC44LDI4LjhINS42VjI5LjZINC44ek01LjYsMjguOEg2LjRWMjkuNkg1LjZ6TTYuNCwyOC44SDcuMlYyOS42SDYuNHpNNy4yLDI4LjhIOFYyOS42SDcuMnpNOCwyOC44SDguOFYyOS42SDh6TTkuNiwyOC44SDEwLjRWMjkuNkg5LjZ6TTEwLjQsMjguOEgxMS4yVjI5LjZIMTAuNHpNMTEuMiwyOC44SDEyVjI5LjZIMTEuMnpNMTIsMjguOEgxMi44VjI5LjZIMTJ6TTEyLjgsMjguOEgxMy42VjI5LjZIMTIuOHpNMTMuNiwyOC44SDE0LjRWMjkuNkgxMy42ek0xNC40LDI4LjhIMTUuMlYyOS42SDE0LjR6TTE1LjIsMjguOEgxNlYyOS42SDE1LjJ6TTE2LjgsMjguOEgxNy42VjI5LjZIMTYuOHpNMTcuNiwyOC44SDE4LjRWMjkuNkgxNy42ek0yMC44LDI4LjhIMjEuNlYyOS42SDIwLjh6TTIxLjYsMjguOEgyMi40VjI5LjZIMjEuNnpNMjIuNCwyOC44SDIzLjJWMjkuNkgyMi40ek0yMy4yLDI4LjhIMjRWMjkuNkgyMy4yek0yNC44LDI4LjhIMjUuNlYyOS42SDI0Ljh6TTI4LDI4LjhIMjguOFYyOS42SDI4eiIgaWQ9InFyLXBhdGgiIGZpbGw9IiMwMDAwMDAiIGZpbGwtb3BhY2l0eT0iMSIgZmlsbC1ydWxlPSJub256ZXJvIiBzdHJva2U9Im5vbmUiLz48L3N2Zz4=" alt="QR Code para acessar a Seleção da Copa e votar" style="display:block;width:100%;height:auto;image-rendering:pixelated"><strong style="display:block;color:#064b35;margin-top:12px">SELEÇÃO DA COPA</strong><small style="color:#52645c">Acesse e registre seu voto</small></div><div style="max-width:420px;min-width:240px"><h3>Como acessar</h3><ol><li>Abra a câmera do celular.</li><li>Aponte para o QR Code.</li><li>Toque no aviso para abrir a Seleção da Copa e votar.</li></ol><p><strong>Link direto da Seleção da Copa:</strong><br><a href="https://ouroeprata.vercel.app/?aba=selecao_copa" target="_blank" rel="noopener">https://ouroeprata.vercel.app/?aba=selecao_copa</a></p><a class="primary" href="data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0nMS4wJyBlbmNvZGluZz0nVVRGLTgnPz4KPHN2ZyB3aWR0aD0iNTRtbSIgaGVpZ2h0PSI1NG1tIiB2ZXJzaW9uPSIxLjEiIHZpZXdCb3g9IjAgMCA1NCA1NCIgZmlsbF9jb2xvcj0iIzA2NGIzNSIgYmFja19jb2xvcj0id2hpdGUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHBhdGggZD0iTTQuOCw0LjhINlY2SDQuOHpNNiw0LjhINy4yVjZINnpNNy4yLDQuOEg4LjRWNkg3LjJ6TTguNCw0LjhIOS42VjZIOC40ek05LjYsNC44SDEwLjhWNkg5LjZ6TTEwLjgsNC44SDEyVjZIMTAuOHpNMTIsNC44SDEzLjJWNkgxMnpNMTQuNCw0LjhIMTUuNlY2SDE0LjR6TTE1LjYsNC44SDE2LjhWNkgxNS42ek0xOS4yLDQuOEgyMC40VjZIMTkuMnpNMjIuOCw0LjhIMjRWNkgyMi44ek0yNCw0LjhIMjUuMlY2SDI0ek0yNi40LDQuOEgyNy42VjZIMjYuNHpNMjcuNiw0LjhIMjguOFY2SDI3LjZ6TTMwLDQuOEgzMS4yVjZIMzB6TTMxLjIsNC44SDMyLjRWNkgzMS4yek0zNC44LDQuOEgzNlY2SDM0Ljh6TTM2LDQuOEgzNy4yVjZIMzZ6TTM4LjQsNC44SDM5LjZWNkgzOC40ek00MC44LDQuOEg0MlY2SDQwLjh6TTQyLDQuOEg0My4yVjZINDJ6TTQzLjIsNC44SDQ0LjRWNkg0My4yek00NC40LDQuOEg0NS42VjZINDQuNHpNNDUuNiw0LjhINDYuOFY2SDQ1LjZ6TTQ2LjgsNC44SDQ4VjZINDYuOHpNNDgsNC44SDQ5LjJWNkg0OHpNNC44LDZINlY3LjJINC44ek0xMiw2SDEzLjJWNy4ySDEyek0xNS42LDZIMTYuOFY3LjJIMTUuNnpNMTYuOCw2SDE4VjcuMkgxNi44ek0xOS4yLDZIMjAuNFY3LjJIMTkuMnpNMjEuNiw2SDIyLjhWNy4ySDIxLjZ6TTI1LjIsNkgyNi40VjcuMkgyNS4yek0yNi40LDZIMjcuNlY3LjJIMjYuNHpNMzIuNCw2SDMzLjZWNy4ySDMyLjR6TTM4LjQsNkgzOS42VjcuMkgzOC40ek00MC44LDZINDJWNy4ySDQwLjh6TTQ4LDZINDkuMlY3LjJINDh6TTQuOCw3LjJINlY4LjRINC44ek03LjIsNy4ySDguNFY4LjRINy4yek04LjQsNy4ySDkuNlY4LjRIOC40ek05LjYsNy4ySDEwLjhWOC40SDkuNnpNMTIsNy4ySDEzLjJWOC40SDEyek0xNC40LDcuMkgxNS42VjguNEgxNC40ek0xNS42LDcuMkgxNi44VjguNEgxNS42ek0xOCw3LjJIMTkuMlY4LjRIMTh6TTIwLjQsNy4ySDIxLjZWOC40SDIwLjR6TTIyLjgsNy4ySDI0VjguNEgyMi44ek0yNi40LDcuMkgyNy42VjguNEgyNi40ek0yOC44LDcuMkgzMFY4LjRIMjguOHpNMzAsNy4ySDMxLjJWOC40SDMwek0zMy42LDcuMkgzNC44VjguNEgzMy42ek0zNy4yLDcuMkgzOC40VjguNEgzNy4yek00MC44LDcuMkg0MlY4LjRINDAuOHpNNDMuMiw3LjJINDQuNFY4LjRINDMuMnpNNDQuNCw3LjJINDUuNlY4LjRINDQuNHpNNDUuNiw3LjJINDYuOFY4LjRINDUuNnpNNDgsNy4ySDQ5LjJWOC40SDQ4ek00LjgsOC40SDZWOS42SDQuOHpNNy4yLDguNEg4LjRWOS42SDcuMnpNOC40LDguNEg5LjZWOS42SDguNHpNOS42LDguNEgxMC44VjkuNkg5LjZ6TTEyLDguNEgxMy4yVjkuNkgxMnpNMTYuOCw4LjRIMThWOS42SDE2Ljh6TTE5LjIsOC40SDIwLjRWOS42SDE5LjJ6TTIyLjgsOC40SDI0VjkuNkgyMi44ek0yNS4yLDguNEgyNi40VjkuNkgyNS4yek0yNi40LDguNEgyNy42VjkuNkgyNi40ek0zMCw4LjRIMzEuMlY5LjZIMzB6TTMyLjQsOC40SDMzLjZWOS42SDMyLjR6TTMzLjYsOC40SDM0LjhWOS42SDMzLjZ6TTM0LjgsOC40SDM2VjkuNkgzNC44ek0zNiw4LjRIMzcuMlY5LjZIMzZ6TTM4LjQsOC40SDM5LjZWOS42SDM4LjR6TTQwLjgsOC40SDQyVjkuNkg0MC44ek00My4yLDguNEg0NC40VjkuNkg0My4yek00NC40LDguNEg0NS42VjkuNkg0NC40ek00NS42LDguNEg0Ni44VjkuNkg0NS42ek00OCw4LjRINDkuMlY5LjZINDh6TTQuOCw5LjZINlYxMC44SDQuOHpNNy4yLDkuNkg4LjRWMTAuOEg3LjJ6TTguNCw5LjZIOS42VjEwLjhIOC40ek05LjYsOS42SDEwLjhWMTAuOEg5LjZ6TTEyLDkuNkgxMy4yVjEwLjhIMTJ6TTE0LjQsOS42SDE1LjZWMTAuOEgxNC40ek0xOS4yLDkuNkgyMC40VjEwLjhIMTkuMnpNMjAuNCw5LjZIMjEuNlYxMC44SDIwLjR6TTIxLjYsOS42SDIyLjhWMTAuOEgyMS42ek0yMi44LDkuNkgyNFYxMC44SDIyLjh6TTI1LjIsOS42SDI2LjRWMTAuOEgyNS4yek0yNi40LDkuNkgyNy42VjEwLjhIMjYuNHpNMjguOCw5LjZIMzBWMTAuOEgyOC44ek0zMS4yLDkuNkgzMi40VjEwLjhIMzEuMnpNMzIuNCw5LjZIMzMuNlYxMC44SDMyLjR6TTMzLjYsOS42SDM0LjhWMTAuOEgzMy42ek00MC44LDkuNkg0MlYxMC44SDQwLjh6TTQzLjIsOS42SDQ0LjRWMTAuOEg0My4yek00NC40LDkuNkg0NS42VjEwLjhINDQuNHpNNDUuNiw5LjZINDYuOFYxMC44SDQ1LjZ6TTQ4LDkuNkg0OS4yVjEwLjhINDh6TTQuOCwxMC44SDZWMTJINC44ek0xMiwxMC44SDEzLjJWMTJIMTJ6TTE1LjYsMTAuOEgxNi44VjEySDE1LjZ6TTIwLjQsMTAuOEgyMS42VjEySDIwLjR6TTIyLjgsMTAuOEgyNFYxMkgyMi44ek0yNCwxMC44SDI1LjJWMTJIMjR6TTI1LjIsMTAuOEgyNi40VjEySDI1LjJ6TTI3LjYsMTAuOEgyOC44VjEySDI3LjZ6TTI4LjgsMTAuOEgzMFYxMkgyOC44ek0zMCwxMC44SDMxLjJWMTJIMzB6TTMyLjQsMTAuOEgzMy42VjEySDMyLjR6TTM4LjQsMTAuOEgzOS42VjEySDM4LjR6TTQwLjgsMTAuOEg0MlYxMkg0MC44ek00OCwxMC44SDQ5LjJWMTJINDh6TTQuOCwxMkg2VjEzLjJINC44ek02LDEySDcuMlYxMy4ySDZ6TTcuMiwxMkg4LjRWMTMuMkg3LjJ6TTguNCwxMkg5LjZWMTMuMkg4LjR6TTkuNiwxMkgxMC44VjEzLjJIOS42ek0xMC44LDEySDEyVjEzLjJIMTAuOHpNMTIsMTJIMTMuMlYxMy4ySDEyek0xNC40LDEySDE1LjZWMTMuMkgxNC40ek0xNi44LDEySDE4VjEzLjJIMTYuOHpNMTkuMiwxMkgyMC40VjEzLjJIMTkuMnpNMjEuNiwxMkgyMi44VjEzLjJIMjEuNnpNMjQsMTJIMjUuMlYxMy4ySDI0ek0yNi40LDEySDI3LjZWMTMuMkgyNi40ek0yOC44LDEySDMwVjEzLjJIMjguOHpNMzEuMiwxMkgzMi40VjEzLjJIMzEuMnpNMzMuNiwxMkgzNC44VjEzLjJIMzMuNnpNMzYsMTJIMzcuMlYxMy4ySDM2ek0zOC40LDEySDM5LjZWMTMuMkgzOC40ek00MC44LDEySDQyVjEzLjJINDAuOHpNNDIsMTJINDMuMlYxMy4ySDQyek00My4yLDEySDQ0LjRWMTMuMkg0My4yek00NC40LDEySDQ1LjZWMTMuMkg0NC40ek00NS42LDEySDQ2LjhWMTMuMkg0NS42ek00Ni44LDEySDQ4VjEzLjJINDYuOHpNNDgsMTJINDkuMlYxMy4ySDQ4ek0xNC40LDEzLjJIMTUuNlYxNC40SDE0LjR6TTE1LjYsMTMuMkgxNi44VjE0LjRIMTUuNnpNMTgsMTMuMkgxOS4yVjE0LjRIMTh6TTE5LjIsMTMuMkgyMC40VjE0LjRIMTkuMnpNMjAuNCwxMy4ySDIxLjZWMTQuNEgyMC40ek0yNS4yLDEzLjJIMjYuNFYxNC40SDI1LjJ6TTI3LjYsMTMuMkgyOC44VjE0LjRIMjcuNnpNMjguOCwxMy4ySDMwVjE0LjRIMjguOHpNMzAsMTMuMkgzMS4yVjE0LjRIMzB6TTMxLjIsMTMuMkgzMi40VjE0LjRIMzEuMnpNMzIuNCwxMy4ySDMzLjZWMTQuNEgzMi40ek0zMy42LDEzLjJIMzQuOFYxNC40SDMzLjZ6TTM2LDEzLjJIMzcuMlYxNC40SDM2ek0zNy4yLDEzLjJIMzguNFYxNC40SDM3LjJ6TTM4LjQsMTMuMkgzOS42VjE0LjRIMzguNHpNMTAuOCwxNC40SDEyVjE1LjZIMTAuOHpNMTIsMTQuNEgxMy4yVjE1LjZIMTJ6TTE2LjgsMTQuNEgxOFYxNS42SDE2Ljh6TTE5LjIsMTQuNEgyMC40VjE1LjZIMTkuMnpNMjQsMTQuNEgyNS4yVjE1LjZIMjR6TTI1LjIsMTQuNEgyNi40VjE1LjZIMjUuMnpNMjYuNCwxNC40SDI3LjZWMTUuNkgyNi40ek0yNy42LDE0LjRIMjguOFYxNS42SDI3LjZ6TTMxLjIsMTQuNEgzMi40VjE1LjZIMzEuMnpNMzQuOCwxNC40SDM2VjE1LjZIMzQuOHpNMzYsMTQuNEgzNy4yVjE1LjZIMzZ6TTQwLjgsMTQuNEg0MlYxNS42SDQwLjh6TTQzLjIsMTQuNEg0NC40VjE1LjZINDMuMnpNNDUuNiwxNC40SDQ2LjhWMTUuNkg0NS42ek00OCwxNC40SDQ5LjJWMTUuNkg0OHpNNC44LDE1LjZINlYxNi44SDQuOHpNNy4yLDE1LjZIOC40VjE2LjhINy4yek04LjQsMTUuNkg5LjZWMTYuOEg4LjR6TTEwLjgsMTUuNkgxMlYxNi44SDEwLjh6TTE0LjQsMTUuNkgxNS42VjE2LjhIMTQuNHpNMTYuOCwxNS42SDE4VjE2LjhIMTYuOHpNMTgsMTUuNkgxOS4yVjE2LjhIMTh6TTIxLjYsMTUuNkgyMi44VjE2LjhIMjEuNnpNMjIuOCwxNS42SDI0VjE2LjhIMjIuOHpNMjUuMiwxNS42SDI2LjRWMTYuOEgyNS4yek0yNi40LDE1LjZIMjcuNlYxNi44SDI2LjR6TTMyLjQsMTUuNkgzMy42VjE2LjhIMzIuNHpNMzQuOCwxNS42SDM2VjE2LjhIMzQuOHpNMzYsMTUuNkgzNy4yVjE2LjhIMzZ6TTM3LjIsMTUuNkgzOC40VjE2LjhIMzcuMnpNMzkuNiwxNS42SDQwLjhWMTYuOEgzOS42ek00MiwxNS42SDQzLjJWMTYuOEg0MnpNNDMuMiwxNS42SDQ0LjRWMTYuOEg0My4yek00NS42LDE1LjZINDYuOFYxNi44SDQ1LjZ6TTguNCwxNi44SDkuNlYxOEg4LjR6TTkuNiwxNi44SDEwLjhWMThIOS42ek0xMiwxNi44SDEzLjJWMThIMTJ6TTEzLjIsMTYuOEgxNC40VjE4SDEzLjJ6TTE2LjgsMTYuOEgxOFYxOEgxNi44ek0xOCwxNi44SDE5LjJWMThIMTh6TTE5LjIsMTYuOEgyMC40VjE4SDE5LjJ6TTIyLjgsMTYuOEgyNFYxOEgyMi44ek0yNCwxNi44SDI1LjJWMThIMjR6TTI3LjYsMTYuOEgyOC44VjE4SDI3LjZ6TTMyLjQsMTYuOEgzMy42VjE4SDMyLjR6TTM0LjgsMTYuOEgzNlYxOEgzNC44ek0zNiwxNi44SDM3LjJWMThIMzZ6TTM3LjIsMTYuOEgzOC40VjE4SDM3LjJ6TTM4LjQsMTYuOEgzOS42VjE4SDM4LjR6TTQwLjgsMTYuOEg0MlYxOEg0MC44ek00MiwxNi44SDQzLjJWMThINDJ6TTQzLjIsMTYuOEg0NC40VjE4SDQzLjJ6TTQ2LjgsMTYuOEg0OFYxOEg0Ni44ek00OCwxNi44SDQ5LjJWMThINDh6TTcuMiwxOEg4LjRWMTkuMkg3LjJ6TTguNCwxOEg5LjZWMTkuMkg4LjR6TTkuNiwxOEgxMC44VjE5LjJIOS42ek0xMC44LDE4SDEyVjE5LjJIMTAuOHpNMTMuMiwxOEgxNC40VjE5LjJIMTMuMnpNMTYuOCwxOEgxOFYxOS4ySDE2Ljh6TTE4LDE4SDE5LjJWMTkuMkgxOHpNMjAuNCwxOEgyMS42VjE5LjJIMjAuNHpNMjIuOCwxOEgyNFYxOS4ySDIyLjh6TTI2LjQsMThIMjcuNlYxOS4ySDI2LjR6TTMwLDE4SDMxLjJWMTkuMkgzMHpNMzYsMThIMzcuMlYxOS4ySDM2ek0zNy4yLDE4SDM4LjRWMTkuMkgzNy4yek00MC44LDE4SDQyVjE5LjJINDAuOHpNNDIsMThINDMuMlYxOS4ySDQyek00My4yLDE4SDQ0LjRWMTkuMkg0My4yek00LjgsMTkuMkg2VjIwLjRINC44ek02LDE5LjJINy4yVjIwLjRINnpNNy4yLDE5LjJIOC40VjIwLjRINy4yek04LjQsMTkuMkg5LjZWMjAuNEg4LjR6TTkuNiwxOS4ySDEwLjhWMjAuNEg5LjZ6TTEyLDE5LjJIMTMuMlYyMC40SDEyek0xMy4yLDE5LjJIMTQuNFYyMC40SDEzLjJ6TTE2LjgsMTkuMkgxOFYyMC40SDE2Ljh6TTE4LDE5LjJIMTkuMlYyMC40SDE4ek0xOS4yLDE5LjJIMjAuNFYyMC40SDE5LjJ6TTI0LDE5LjJIMjUuMlYyMC40SDI0ek0yNy42LDE5LjJIMjguOFYyMC40SDI3LjZ6TTI4LjgsMTkuMkgzMFYyMC40SDI4Ljh6TTMwLDE5LjJIMzEuMlYyMC40SDMwek0zMS4yLDE5LjJIMzIuNFYyMC40SDMxLjJ6TTMyLjQsMTkuMkgzMy42VjIwLjRIMzIuNHpNMzMuNiwxOS4ySDM0LjhWMjAuNEgzMy42ek0zNy4yLDE5LjJIMzguNFYyMC40SDM3LjJ6TTQwLjgsMTkuMkg0MlYyMC40SDQwLjh6TTQyLDE5LjJINDMuMlYyMC40SDQyek00Ni44LDE5LjJINDhWMjAuNEg0Ni44ek00OCwxOS4ySDQ5LjJWMjAuNEg0OHpNOC40LDIwLjRIOS42VjIxLjZIOC40ek05LjYsMjAuNEgxMC44VjIxLjZIOS42ek0xNS42LDIwLjRIMTYuOFYyMS42SDE1LjZ6TTIwLjQsMjAuNEgyMS42VjIxLjZIMjAuNHpNMjIuOCwyMC40SDI0VjIxLjZIMjIuOHpNMjUuMiwyMC40SDI2LjRWMjEuNkgyNS4yek0yNi40LDIwLjRIMjcuNlYyMS42SDI2LjR6TTI4LjgsMjAuNEgzMFYyMS42SDI4Ljh6TTMwLDIwLjRIMzEuMlYyMS42SDMwek0zMS4yLDIwLjRIMzIuNFYyMS42SDMxLjJ6TTM0LjgsMjAuNEgzNlYyMS42SDM0Ljh6TTM3LjIsMjAuNEgzOC40VjIxLjZIMzcuMnpNMzguNCwyMC40SDM5LjZWMjEuNkgzOC40ek0zOS42LDIwLjRINDAuOFYyMS42SDM5LjZ6TTQ1LjYsMjAuNEg0Ni44VjIxLjZINDUuNnpNNC44LDIxLjZINlYyMi44SDQuOHpNNiwyMS42SDcuMlYyMi44SDZ6TTcuMiwyMS42SDguNFYyMi44SDcuMnpNMTIsMjEuNkgxMy4yVjIyLjhIMTJ6TTE0LjQsMjEuNkgxNS42VjIyLjhIMTQuNHpNMTYuOCwyMS42SDE4VjIyLjhIMTYuOHpNMjEuNiwyMS42SDIyLjhWMjIuOEgyMS42ek0yNCwyMS42SDI1LjJWMjIuOEgyNHpNMjUuMiwyMS42SDI2LjRWMjIuOEgyNS4yek0yNi40LDIxLjZIMjcuNlYyMi44SDI2LjR6TTI3LjYsMjEuNkgyOC44VjIyLjhIMjcuNnpNMjguOCwyMS42SDMwVjIyLjhIMjguOHpNMzIuNCwyMS42SDMzLjZWMjIuOEgzMi40ek0zMy42LDIxLjZIMzQuOFYyMi44SDMzLjZ6TTM0LjgsMjEuNkgzNlYyMi44SDM0Ljh6TTM2LDIxLjZIMzcuMlYyMi44SDM2ek0zNy4yLDIxLjZIMzguNFYyMi44SDM3LjJ6TTQwLjgsMjEuNkg0MlYyMi44SDQwLjh6TTQ0LjQsMjEuNkg0NS42VjIyLjhINDQuNHpNNDYuOCwyMS42SDQ4VjIyLjhINDYuOHpNNDgsMjEuNkg0OS4yVjIyLjhINDh6TTYsMjIuOEg3LjJWMjRINnpNOC40LDIyLjhIOS42VjI0SDguNHpNOS42LDIyLjhIMTAuOFYyNEg5LjZ6TTEwLjgsMjIuOEgxMlYyNEgxMC44ek0xMy4yLDIyLjhIMTQuNFYyNEgxMy4yek0xNC40LDIyLjhIMTUuNlYyNEgxNC40ek0xOS4yLDIyLjhIMjAuNFYyNEgxOS4yek0yMS42LDIyLjhIMjIuOFYyNEgyMS42ek0yNy42LDIyLjhIMjguOFYyNEgyNy42ek0zMi40LDIyLjhIMzMuNlYyNEgzMi40ek0zMy42LDIyLjhIMzQuOFYyNEgzMy42ek0zNiwyMi44SDM3LjJWMjRIMzZ6TTM4LjQsMjIuOEgzOS42VjI0SDM4LjR6TTQyLDIyLjhINDMuMlYyNEg0MnpNNDQuNCwyMi44SDQ1LjZWMjRINDQuNHpNNDUuNiwyMi44SDQ2LjhWMjRINDUuNnpNNC44LDI0SDZWMjUuMkg0Ljh6TTcuMiwyNEg4LjRWMjUuMkg3LjJ6TTguNCwyNEg5LjZWMjUuMkg4LjR6TTEwLjgsMjRIMTJWMjUuMkgxMC44ek0xMiwyNEgxMy4yVjI1LjJIMTJ6TTE0LjQsMjRIMTUuNlYyNS4ySDE0LjR6TTE1LjYsMjRIMTYuOFYyNS4ySDE1LjZ6TTIwLjQsMjRIMjEuNlYyNS4ySDIwLjR6TTIxLjYsMjRIMjIuOFYyNS4ySDIxLjZ6TTIyLjgsMjRIMjRWMjUuMkgyMi44ek0yNS4yLDI0SDI2LjRWMjUuMkgyNS4yek0yNy42LDI0SDI4LjhWMjUuMkgyNy42ek0yOC44LDI0SDMwVjI1LjJIMjguOHpNMzAsMjRIMzEuMlYyNS4ySDMwek0zMS4yLDI0SDMyLjRWMjUuMkgzMS4yek0zNC44LDI0SDM2VjI1LjJIMzQuOHpNMzYsMjRIMzcuMlYyNS4ySDM2ek0zNy4yLDI0SDM4LjRWMjUuMkgzNy4yek0zOS42LDI0SDQwLjhWMjUuMkgzOS42ek00MC44LDI0SDQyVjI1LjJINDAuOHpNNDIsMjRINDMuMlYyNS4ySDQyek00My4yLDI0SDQ0LjRWMjUuMkg0My4yek00NS42LDI0SDQ2LjhWMjUuMkg0NS42ek00OCwyNEg0OS4yVjI1LjJINDh6TTQuOCwyNS4ySDZWMjYuNEg0Ljh6TTguNCwyNS4ySDkuNlYyNi40SDguNHpNMTAuOCwyNS4ySDEyVjI2LjRIMTAuOHpNMTMuMiwyNS4ySDE0LjRWMjYuNEgxMy4yek0xNS42LDI1LjJIMTYuOFYyNi40SDE1LjZ6TTI2LjQsMjUuMkgyNy42VjI2LjRIMjYuNHpNMjcuNiwyNS4ySDI4LjhWMjYuNEgyNy42ek0yOC44LDI1LjJIMzBWMjYuNEgyOC44ek0zMCwyNS4ySDMxLjJWMjYuNEgzMHpNMzEuMiwyNS4ySDMyLjRWMjYuNEgzMS4yek0zMi40LDI1LjJIMzMuNlYyNi40SDMyLjR6TTM0LjgsMjUuMkgzNlYyNi40SDM0Ljh6TTM2LDI1LjJIMzcuMlYyNi40SDM2ek0zNy4yLDI1LjJIMzguNFYyNi40SDM3LjJ6TTM4LjQsMjUuMkgzOS42VjI2LjRIMzguNHpNNDIsMjUuMkg0My4yVjI2LjRINDJ6TTQ0LjQsMjUuMkg0NS42VjI2LjRINDQuNHpNNDUuNiwyNS4ySDQ2LjhWMjYuNEg0NS42ek03LjIsMjYuNEg4LjRWMjcuNkg3LjJ6TTguNCwyNi40SDkuNlYyNy42SDguNHpNOS42LDI2LjRIMTAuOFYyNy42SDkuNnpNMTAuOCwyNi40SDEyVjI3LjZIMTAuOHpNMTIsMjYuNEgxMy4yVjI3LjZIMTJ6TTE1LjYsMjYuNEgxNi44VjI3LjZIMTUuNnpNMTYuOCwyNi40SDE4VjI3LjZIMTYuOHpNMTgsMjYuNEgxOS4yVjI3LjZIMTh6TTIwLjQsMjYuNEgyMS42VjI3LjZIMjAuNHpNMjEuNiwyNi40SDIyLjhWMjcuNkgyMS42ek0yMi44LDI2LjRIMjRWMjcuNkgyMi44ek0yNS4yLDI2LjRIMjYuNFYyNy42SDI1LjJ6TTI2LjQsMjYuNEgyNy42VjI3LjZIMjYuNHpNMjcuNiwyNi40SDI4LjhWMjcuNkgyNy42ek0yOC44LDI2LjRIMzBWMjcuNkgyOC44ek0zMCwyNi40SDMxLjJWMjcuNkgzMHpNMzIuNCwyNi40SDMzLjZWMjcuNkgzMi40ek0zNy4yLDI2LjRIMzguNFYyNy42SDM3LjJ6TTM4LjQsMjYuNEgzOS42VjI3LjZIMzguNHpNNDIsMjYuNEg0My4yVjI3LjZINDJ6TTQzLjIsMjYuNEg0NC40VjI3LjZINDMuMnpNNDgsMjYuNEg0OS4yVjI3LjZINDh6TTYsMjcuNkg3LjJWMjguOEg2ek03LjIsMjcuNkg4LjRWMjguOEg3LjJ6TTguNCwyNy42SDkuNlYyOC44SDguNHpNMTQuNCwyNy42SDE1LjZWMjguOEgxNC40ek0yMC40LDI3LjZIMjEuNlYyOC44SDIwLjR6TTIyLjgsMjcuNkgyNFYyOC44SDIyLjh6TTMxLjIsMjcuNkgzMi40VjI4LjhIMzEuMnpNMzIuNCwyNy42SDMzLjZWMjguOEgzMi40ek0zMy42LDI3LjZIMzQuOFYyOC44SDMzLjZ6TTM2LDI3LjZIMzcuMlYyOC44SDM2ek0zOC40LDI3LjZIMzkuNlYyOC44SDM4LjR6TTQ0LjQsMjcuNkg0NS42VjI4LjhINDQuNHpNNy4yLDI4LjhIOC40VjMwSDcuMnpNOS42LDI4LjhIMTAuOFYzMEg5LjZ6TTEwLjgsMjguOEgxMlYzMEgxMC44ek0xMiwyOC44SDEzLjJWMzBIMTJ6TTEzLjIsMjguOEgxNC40VjMwSDEzLjJ6TTE0LjQsMjguOEgxNS42VjMwSDE0LjR6TTE1LjYsMjguOEgxNi44VjMwSDE1LjZ6TTE2LjgsMjguOEgxOFYzMEgxNi44ek0xOS4yLDI4LjhIMjAuNFYzMEgxOS4yek0yMS42LDI4LjhIMjIuOFYzMEgyMS42ek0yMi44LDI4LjhIMjRWMzBIMjIuOHpNMjQsMjguOEgyNS4yVjMwSDI0ek0yNi40LDI4LjhIMjcuNlYzMEgyNi40ek0yOC44LDI4LjhIMzBWMzBIMjguOHpNMzAsMjguOEgzMS4yVjMwSDMwek0zMS4yLDI4LjhIMzIuNFYzMEgzMS4yek0zMi40LDI4LjhIMzMuNlYzMEgzMi40ek0zNC44LDI4LjhIMzZWMzBIMzQuOHpNMzcuMiwyOC44SDM4LjRWMzBIMzcuMnpNMzkuNiwyOC44SDQwLjhWMzBIMzkuNnpNNDAuOCwyOC44SDQyVjMwSDQwLjh6TTQyLDI4LjhINDMuMlYzMEg0MnpNNDMuMiwyOC44SDQ0LjRWMzBINDMuMnpNNDQuNCwyOC44SDQ1LjZWMzBINDQuNHpNNDUuNiwyOC44SDQ2LjhWMzBINDUuNnpNNC44LDMwSDZWMzEuMkg0Ljh6TTcuMiwzMEg4LjRWMzEuMkg3LjJ6TTkuNiwzMEgxMC44VjMxLjJIOS42ek0xMy4yLDMwSDE0LjRWMzEuMkgxMy4yek0xNC40LDMwSDE1LjZWMzEuMkgxNC40ek0xOCwzMEgxOS4yVjMxLjJIMTh6TTIxLjYsMzBIMjIuOFYzMS4ySDIxLjZ6TTI0LDMwSDI1LjJWMzEuMkgyNHpNMjUuMiwzMEgyNi40VjMxLjJIMjUuMnpNMzAsMzBIMzEuMlYzMS4ySDMwek0zMS4yLDMwSDMyLjRWMzEuMkgzMS4yek0zMi40LDMwSDMzLjZWMzEuMkgzMi40ek0zNC44LDMwSDM2VjMxLjJIMzQuOHpNMzcuMiwzMEgzOC40VjMxLjJIMzcuMnpNMzguNCwzMEgzOS42VjMxLjJIMzguNHpNNDIsMzBINDMuMlYzMS4ySDQyek00My4yLDMwSDQ0LjRWMzEuMkg0My4yek00NS42LDMwSDQ2LjhWMzEuMkg0NS42ek00LjgsMzEuMkg2VjMyLjRINC44ek0xMC44LDMxLjJIMTJWMzIuNEgxMC44ek0xMiwzMS4ySDEzLjJWMzIuNEgxMnpNMTMuMiwzMS4ySDE0LjRWMzIuNEgxMy4yek0xNS42LDMxLjJIMTYuOFYzMi40SDE1LjZ6TTE4LDMxLjJIMTkuMlYzMi40SDE4ek0yNCwzMS4ySDI1LjJWMzIuNEgyNHpNMjcuNiwzMS4ySDI4LjhWMzIuNEgyNy42ek0yOC44LDMxLjJIMzBWMzIuNEgyOC44ek0zMCwzMS4ySDMxLjJWMzIuNEgzMHpNMzMuNiwzMS4ySDM0LjhWMzIuNEgzMy42ek0zNC44LDMxLjJIMzZWMzIuNEgzNC44ek0zNiwzMS4ySDM3LjJWMzIuNEgzNnpNMzcuMiwzMS4ySDM4LjRWMzIuNEgzNy4yek0zOS42LDMxLjJINDAuOFYzMi40SDM5LjZ6TTQwLjgsMzEuMkg0MlYzMi40SDQwLjh6TTQ1LjYsMzEuMkg0Ni44VjMyLjRINDUuNnpNNDYuOCwzMS4ySDQ4VjMyLjRINDYuOHpNNDgsMzEuMkg0OS4yVjMyLjRINDh6TTQuOCwzMi40SDZWMzMuNkg0Ljh6TTguNCwzMi40SDkuNlYzMy42SDguNHpNOS42LDMyLjRIMTAuOFYzMy42SDkuNnpNMTAuOCwzMi40SDEyVjMzLjZIMTAuOHpNMTUuNiwzMi40SDE2LjhWMzMuNkgxNS42ek0yMC40LDMyLjRIMjEuNlYzMy42SDIwLjR6TTIxLjYsMzIuNEgyMi44VjMzLjZIMjEuNnpNMjQsMzIuNEgyNS4yVjMzLjZIMjR6TTI2LjQsMzIuNEgyNy42VjMzLjZIMjYuNHpNMzAsMzIuNEgzMS4yVjMzLjZIMzB6TTM2LDMyLjRIMzcuMlYzMy42SDM2ek0zNy4yLDMyLjRIMzguNFYzMy42SDM3LjJ6TTQwLjgsMzIuNEg0MlYzMy42SDQwLjh6TTQyLDMyLjRINDMuMlYzMy42SDQyek00NC40LDMyLjRINDUuNlYzMy42SDQ0LjR6TTYsMzMuNkg3LjJWMzQuOEg2ek05LjYsMzMuNkgxMC44VjM0LjhIOS42ek0xMC44LDMzLjZIMTJWMzQuOEgxMC44ek0xMiwzMy42SDEzLjJWMzQuOEgxMnpNMTMuMiwzMy42SDE0LjRWMzQuOEgxMy4yek0xNi44LDMzLjZIMThWMzQuOEgxNi44ek0xOCwzMy42SDE5LjJWMzQuOEgxOHpNMjEuNiwzMy42SDIyLjhWMzQuOEgyMS42ek0yMi44LDMzLjZIMjRWMzQuOEgyMi44ek0yNS4yLDMzLjZIMjYuNFYzNC44SDI1LjJ6TTI3LjYsMzMuNkgyOC44VjM0LjhIMjcuNnpNMjguOCwzMy42SDMwVjM0LjhIMjguOHpNMzAsMzMuNkgzMS4yVjM0LjhIMzB6TTM0LjgsMzMuNkgzNlYzNC44SDM0Ljh6TTM2LDMzLjZIMzcuMlYzNC44SDM2ek0zOC40LDMzLjZIMzkuNlYzNC44SDM4LjR6TTQwLjgsMzMuNkg0MlYzNC44SDQwLjh6TTQyLDMzLjZINDMuMlYzNC44SDQyek00NC40LDMzLjZINDUuNlYzNC44SDQ0LjR6TTQ2LjgsMzMuNkg0OFYzNC44SDQ2Ljh6TTQ4LDMzLjZINDkuMlYzNC44SDQ4ek00LjgsMzQuOEg2VjM2SDQuOHpNNiwzNC44SDcuMlYzNkg2ek03LjIsMzQuOEg4LjRWMzZINy4yek05LjYsMzQuOEgxMC44VjM2SDkuNnpNMTAuOCwzNC44SDEyVjM2SDEwLjh6TTE0LjQsMzQuOEgxNS42VjM2SDE0LjR6TTE5LjIsMzQuOEgyMC40VjM2SDE5LjJ6TTIwLjQsMzQuOEgyMS42VjM2SDIwLjR6TTIxLjYsMzQuOEgyMi44VjM2SDIxLjZ6TTI0LDM0LjhIMjUuMlYzNkgyNHpNMjYuNCwzNC44SDI3LjZWMzZIMjYuNHpNMzMuNiwzNC44SDM0LjhWMzZIMzMuNnpNMzQuOCwzNC44SDM2VjM2SDM0Ljh6TTM3LjIsMzQuOEgzOC40VjM2SDM3LjJ6TTM4LjQsMzQuOEgzOS42VjM2SDM4LjR6TTQyLDM0LjhINDMuMlYzNkg0MnpNNDQuNCwzNC44SDQ1LjZWMzZINDQuNHpNNDUuNiwzNC44SDQ2LjhWMzZINDUuNnpNNDYuOCwzNC44SDQ4VjM2SDQ2Ljh6TTQuOCwzNkg2VjM3LjJINC44ek04LjQsMzZIOS42VjM3LjJIOC40ek0xMiwzNkgxMy4yVjM3LjJIMTJ6TTE0LjQsMzZIMTUuNlYzNy4ySDE0LjR6TTE5LjIsMzZIMjAuNFYzNy4ySDE5LjJ6TTIxLjYsMzZIMjIuOFYzNy4ySDIxLjZ6TTI1LjIsMzZIMjYuNFYzNy4ySDI1LjJ6TTI2LjQsMzZIMjcuNlYzNy4ySDI2LjR6TTI3LjYsMzZIMjguOFYzNy4ySDI3LjZ6TTI4LjgsMzZIMzBWMzcuMkgyOC44ek0zMCwzNkgzMS4yVjM3LjJIMzB6TTMxLjIsMzZIMzIuNFYzNy4ySDMxLjJ6TTM0LjgsMzZIMzZWMzcuMkgzNC44ek0zNiwzNkgzNy4yVjM3LjJIMzZ6TTM3LjIsMzZIMzguNFYzNy4ySDM3LjJ6TTM4LjQsMzZIMzkuNlYzNy4ySDM4LjR6TTQwLjgsMzZINDJWMzcuMkg0MC44ek00My4yLDM2SDQ0LjRWMzcuMkg0My4yek00Ni44LDM2SDQ4VjM3LjJINDYuOHpNNDgsMzZINDkuMlYzNy4ySDQ4ek00LjgsMzcuMkg2VjM4LjRINC44ek05LjYsMzcuMkgxMC44VjM4LjRIOS42ek0xMC44LDM3LjJIMTJWMzguNEgxMC44ek0xNi44LDM3LjJIMThWMzguNEgxNi44ek0yMS42LDM3LjJIMjIuOFYzOC40SDIxLjZ6TTI0LDM3LjJIMjUuMlYzOC40SDI0ek0yNi40LDM3LjJIMjcuNlYzOC40SDI2LjR6TTI4LjgsMzcuMkgzMFYzOC40SDI4Ljh6TTMzLjYsMzcuMkgzNC44VjM4LjRIMzMuNnpNMzguNCwzNy4ySDM5LjZWMzguNEgzOC40ek0zOS42LDM3LjJINDAuOFYzOC40SDM5LjZ6TTQyLDM3LjJINDMuMlYzOC40SDQyek00My4yLDM3LjJINDQuNFYzOC40SDQzLjJ6TTQ0LjQsMzcuMkg0NS42VjM4LjRINDQuNHpNNDUuNiwzNy4ySDQ2LjhWMzguNEg0NS42ek00Ni44LDM3LjJINDhWMzguNEg0Ni44ek00OCwzNy4ySDQ5LjJWMzguNEg0OHpNNC44LDM4LjRINlYzOS42SDQuOHpNNy4yLDM4LjRIOC40VjM5LjZINy4yek05LjYsMzguNEgxMC44VjM5LjZIOS42ek0xMiwzOC40SDEzLjJWMzkuNkgxMnpNMTQuNCwzOC40SDE1LjZWMzkuNkgxNC40ek0xOCwzOC40SDE5LjJWMzkuNkgxOHpNMTkuMiwzOC40SDIwLjRWMzkuNkgxOS4yek0yMC40LDM4LjRIMjEuNlYzOS42SDIwLjR6TTIxLjYsMzguNEgyMi44VjM5LjZIMjEuNnpNMjQsMzguNEgyNS4yVjM5LjZIMjR6TTI1LjIsMzguNEgyNi40VjM5LjZIMjUuMnpNMjYuNCwzOC40SDI3LjZWMzkuNkgyNi40ek0yNy42LDM4LjRIMjguOFYzOS42SDI3LjZ6TTMzLjYsMzguNEgzNC44VjM5LjZIMzMuNnpNMzQuOCwzOC40SDM2VjM5LjZIMzQuOHpNMzYsMzguNEgzNy4yVjM5LjZIMzZ6TTM3LjIsMzguNEgzOC40VjM5LjZIMzcuMnpNMzguNCwzOC40SDM5LjZWMzkuNkgzOC40ek0zOS42LDM4LjRINDAuOFYzOS42SDM5LjZ6TTQwLjgsMzguNEg0MlYzOS42SDQwLjh6TTQyLDM4LjRINDMuMlYzOS42SDQyek00My4yLDM4LjRINDQuNFYzOS42SDQzLjJ6TTQ1LjYsMzguNEg0Ni44VjM5LjZINDUuNnpNNDYuOCwzOC40SDQ4VjM5LjZINDYuOHpNNDgsMzguNEg0OS4yVjM5LjZINDh6TTE0LjQsMzkuNkgxNS42VjQwLjhIMTQuNHpNMTUuNiwzOS42SDE2LjhWNDAuOEgxNS42ek0xOCwzOS42SDE5LjJWNDAuOEgxOHpNMTkuMiwzOS42SDIwLjRWNDAuOEgxOS4yek0yMC40LDM5LjZIMjEuNlY0MC44SDIwLjR6TTIxLjYsMzkuNkgyMi44VjQwLjhIMjEuNnpNMjIuOCwzOS42SDI0VjQwLjhIMjIuOHpNMjQsMzkuNkgyNS4yVjQwLjhIMjR6TTI1LjIsMzkuNkgyNi40VjQwLjhIMjUuMnpNMjcuNiwzOS42SDI4LjhWNDAuOEgyNy42ek0zMS4yLDM5LjZIMzIuNFY0MC44SDMxLjJ6TTMyLjQsMzkuNkgzMy42VjQwLjhIMzIuNHpNMzYsMzkuNkgzNy4yVjQwLjhIMzZ6TTM3LjIsMzkuNkgzOC40VjQwLjhIMzcuMnpNMzguNCwzOS42SDM5LjZWNDAuOEgzOC40ek00My4yLDM5LjZINDQuNFY0MC44SDQzLjJ6TTQ0LjQsMzkuNkg0NS42VjQwLjhINDQuNHpNNDYuOCwzOS42SDQ4VjQwLjhINDYuOHpNNC44LDQwLjhINlY0Mkg0Ljh6TTYsNDAuOEg3LjJWNDJINnpNNy4yLDQwLjhIOC40VjQySDcuMnpNOC40LDQwLjhIOS42VjQySDguNHpNOS42LDQwLjhIMTAuOFY0Mkg5LjZ6TTEwLjgsNDAuOEgxMlY0MkgxMC44ek0xMiw0MC44SDEzLjJWNDJIMTJ6TTE1LjYsNDAuOEgxNi44VjQySDE1LjZ6TTE2LjgsNDAuOEgxOFY0MkgxNi44ek0xOCw0MC44SDE5LjJWNDJIMTh6TTE5LjIsNDAuOEgyMC40VjQySDE5LjJ6TTIwLjQsNDAuOEgyMS42VjQySDIwLjR6TTI2LjQsNDAuOEgyNy42VjQySDI2LjR6TTI3LjYsNDAuOEgyOC44VjQySDI3LjZ6TTI4LjgsNDAuOEgzMFY0MkgyOC44ek0zMCw0MC44SDMxLjJWNDJIMzB6TTMyLjQsNDAuOEgzMy42VjQySDMyLjR6TTM4LjQsNDAuOEgzOS42VjQySDM4LjR6TTQwLjgsNDAuOEg0MlY0Mkg0MC44ek00My4yLDQwLjhINDQuNFY0Mkg0My4yek00NC40LDQwLjhINDUuNlY0Mkg0NC40ek00NS42LDQwLjhINDYuOFY0Mkg0NS42ek00OCw0MC44SDQ5LjJWNDJINDh6TTQuOCw0Mkg2VjQzLjJINC44ek0xMiw0MkgxMy4yVjQzLjJIMTJ6TTE0LjQsNDJIMTUuNlY0My4ySDE0LjR6TTE1LjYsNDJIMTYuOFY0My4ySDE1LjZ6TTE2LjgsNDJIMThWNDMuMkgxNi44ek0xOS4yLDQySDIwLjRWNDMuMkgxOS4yek0yMC40LDQySDIxLjZWNDMuMkgyMC40ek0yMi44LDQySDI0VjQzLjJIMjIuOHpNMjQsNDJIMjUuMlY0My4ySDI0ek0yNy42LDQySDI4LjhWNDMuMkgyNy42ek0zMCw0MkgzMS4yVjQzLjJIMzB6TTMzLjYsNDJIMzQuOFY0My4ySDMzLjZ6TTM3LjIsNDJIMzguNFY0My4ySDM3LjJ6TTM4LjQsNDJIMzkuNlY0My4ySDM4LjR6TTQzLjIsNDJINDQuNFY0My4ySDQzLjJ6TTQ0LjQsNDJINDUuNlY0My4ySDQ0LjR6TTQ2LjgsNDJINDhWNDMuMkg0Ni44ek00OCw0Mkg0OS4yVjQzLjJINDh6TTQuOCw0My4ySDZWNDQuNEg0Ljh6TTcuMiw0My4ySDguNFY0NC40SDcuMnpNOC40LDQzLjJIOS42VjQ0LjRIOC40ek05LjYsNDMuMkgxMC44VjQ0LjRIOS42ek0xMiw0My4ySDEzLjJWNDQuNEgxMnpNMTUuNiw0My4ySDE2LjhWNDQuNEgxNS42ek0yMS42LDQzLjJIMjIuOFY0NC40SDIxLjZ6TTI2LjQsNDMuMkgyNy42VjQ0LjRIMjYuNHpNMjcuNiw0My4ySDI4LjhWNDQuNEgyNy42ek0yOC44LDQzLjJIMzBWNDQuNEgyOC44ek0zMy42LDQzLjJIMzQuOFY0NC40SDMzLjZ6TTM0LjgsNDMuMkgzNlY0NC40SDM0Ljh6TTM2LDQzLjJIMzcuMlY0NC40SDM2ek0zNy4yLDQzLjJIMzguNFY0NC40SDM3LjJ6TTM4LjQsNDMuMkgzOS42VjQ0LjRIMzguNHpNMzkuNiw0My4ySDQwLjhWNDQuNEgzOS42ek00MC44LDQzLjJINDJWNDQuNEg0MC44ek00Miw0My4ySDQzLjJWNDQuNEg0MnpNNDMuMiw0My4ySDQ0LjRWNDQuNEg0My4yek00NS42LDQzLjJINDYuOFY0NC40SDQ1LjZ6TTQ2LjgsNDMuMkg0OFY0NC40SDQ2Ljh6TTQ4LDQzLjJINDkuMlY0NC40SDQ4ek00LjgsNDQuNEg2VjQ1LjZINC44ek03LjIsNDQuNEg4LjRWNDUuNkg3LjJ6TTguNCw0NC40SDkuNlY0NS42SDguNHpNOS42LDQ0LjRIMTAuOFY0NS42SDkuNnpNMTIsNDQuNEgxMy4yVjQ1LjZIMTJ6TTE1LjYsNDQuNEgxNi44VjQ1LjZIMTUuNnpNMTYuOCw0NC40SDE4VjQ1LjZIMTYuOHpNMjEuNiw0NC40SDIyLjhWNDUuNkgyMS42ek0yMi44LDQ0LjRIMjRWNDUuNkgyMi44ek0yNS4yLDQ0LjRIMjYuNFY0NS42SDI1LjJ6TTI2LjQsNDQuNEgyNy42VjQ1LjZIMjYuNHpNMjcuNiw0NC40SDI4LjhWNDUuNkgyNy42ek0zMS4yLDQ0LjRIMzIuNFY0NS42SDMxLjJ6TTM0LjgsNDQuNEgzNlY0NS42SDM0Ljh6TTM2LDQ0LjRIMzcuMlY0NS42SDM2ek0zNy4yLDQ0LjRIMzguNFY0NS42SDM3LjJ6TTM4LjQsNDQuNEgzOS42VjQ1LjZIMzguNHpNNDAuOCw0NC40SDQyVjQ1LjZINDAuOHpNNDQuNCw0NC40SDQ1LjZWNDUuNkg0NC40ek00NS42LDQ0LjRINDYuOFY0NS42SDQ1LjZ6TTQuOCw0NS42SDZWNDYuOEg0Ljh6TTcuMiw0NS42SDguNFY0Ni44SDcuMnpNOC40LDQ1LjZIOS42VjQ2LjhIOC40ek05LjYsNDUuNkgxMC44VjQ2LjhIOS42ek0xMiw0NS42SDEzLjJWNDYuOEgxMnpNMTgsNDUuNkgxOS4yVjQ2LjhIMTh6TTIyLjgsNDUuNkgyNFY0Ni44SDIyLjh6TTI1LjIsNDUuNkgyNi40VjQ2LjhIMjUuMnpNMzIuNCw0NS42SDMzLjZWNDYuOEgzMi40ek0zMy42LDQ1LjZIMzQuOFY0Ni44SDMzLjZ6TTM0LjgsNDUuNkgzNlY0Ni44SDM0Ljh6TTM2LDQ1LjZIMzcuMlY0Ni44SDM2ek0zNy4yLDQ1LjZIMzguNFY0Ni44SDM3LjJ6TTM5LjYsNDUuNkg0MC44VjQ2LjhIMzkuNnpNNDIsNDUuNkg0My4yVjQ2LjhINDJ6TTQ4LDQ1LjZINDkuMlY0Ni44SDQ4ek00LjgsNDYuOEg2VjQ4SDQuOHpNMTIsNDYuOEgxMy4yVjQ4SDEyek0xNS42LDQ2LjhIMTYuOFY0OEgxNS42ek0xNi44LDQ2LjhIMThWNDhIMTYuOHpNMjAuNCw0Ni44SDIxLjZWNDhIMjAuNHpNMjIuOCw0Ni44SDI0VjQ4SDIyLjh6TTI0LDQ2LjhIMjUuMlY0OEgyNHpNMjYuNCw0Ni44SDI3LjZWNDhIMjYuNHpNMjcuNiw0Ni44SDI4LjhWNDhIMjcuNnpNMzAsNDYuOEgzMS4yVjQ4SDMwek0zMS4yLDQ2LjhIMzIuNFY0OEgzMS4yek0zMi40LDQ2LjhIMzMuNlY0OEgzMi40ek0zNiw0Ni44SDM3LjJWNDhIMzZ6TTM3LjIsNDYuOEgzOC40VjQ4SDM3LjJ6TTM4LjQsNDYuOEgzOS42VjQ4SDM4LjR6TTQwLjgsNDYuOEg0MlY0OEg0MC44ek00Miw0Ni44SDQzLjJWNDhINDJ6TTQ0LjQsNDYuOEg0NS42VjQ4SDQ0LjR6TTQ4LDQ2LjhINDkuMlY0OEg0OHpNNC44LDQ4SDZWNDkuMkg0Ljh6TTYsNDhINy4yVjQ5LjJINnpNNy4yLDQ4SDguNFY0OS4ySDcuMnpNOC40LDQ4SDkuNlY0OS4ySDguNHpNOS42LDQ4SDEwLjhWNDkuMkg5LjZ6TTEwLjgsNDhIMTJWNDkuMkgxMC44ek0xMiw0OEgxMy4yVjQ5LjJIMTJ6TTE1LjYsNDhIMTYuOFY0OS4ySDE1LjZ6TTIwLjQsNDhIMjEuNlY0OS4ySDIwLjR6TTI1LjIsNDhIMjYuNFY0OS4ySDI1LjJ6TTMxLjIsNDhIMzIuNFY0OS4ySDMxLjJ6TTMzLjYsNDhIMzQuOFY0OS4ySDMzLjZ6TTM4LjQsNDhIMzkuNlY0OS4ySDM4LjR6TTQwLjgsNDhINDJWNDkuMkg0MC44ek00My4yLDQ4SDQ0LjRWNDkuMkg0My4yek00OCw0OEg0OS4yVjQ5LjJINDh6IiBpZD0icXItcGF0aCIgZmlsbD0iIzAwMDAwMCIgZmlsbC1vcGFjaXR5PSIxIiBmaWxsLXJ1bGU9Im5vbnplcm8iIHN0cm9rZT0ibm9uZSIvPjwvc3ZnPg==" download="QR_CODE_SELECAO_DA_COPA.svg" style="display:inline-block;text-decoration:none;margin-top:8px">⬇️ Baixar QR Code</a></div></div><div style="margin:24px auto 4px;max-width:900px;padding:22px 26px;background:#f3f8f5;border:1px solid #cfe2d7;border-radius:14px"><h3 style="margin:0 0 14px;color:#064b35">🗳️ Como votar na Seleção da Copa — passo a passo</h3><ol style="margin:0;padding-left:24px;line-height:1.8;color:#243b32"><li>Abra a câmera do celular e aponte para o QR Code. Se preferir, toque no link direto da Seleção da Copa exibido nesta página.</li><li>Na página que abrir, confira o campeonato selecionado e entre na votação da Seleção da Copa.</li><li>Escolha a categoria de votação disponível: <strong>Ouro + Prata</strong> ou <strong>Diamante</strong>.</li><li>Marque <strong>exatamente 11 atletas</strong>, incluindo obrigatoriamente <strong>1 goleiro</strong>.</li><li>Confira os atletas marcados e, se necessário, corrija a seleção antes de enviar.</li><li>Toque em <strong>Confirmar seleção / Votar</strong> e aguarde a mensagem informando que o voto foi registrado.</li></ol><p style="margin:14px 0 0;color:#52665d;font-size:13px"><strong>Importante:</strong> cada dispositivo poderá registrar um voto por categoria. Confira sua seleção antes de confirmar, pois o voto enviado poderá não ser alterado.</p></div></section>`}
function content(){

  if(!canOperate()&&['qrcode_votacao','votacao','selecao_copa','controle_atletas'].includes(state.tab)) return `<section class="panel"><h2>Acesso restrito</h2><p class="muted">Esta área está disponível somente para usuários autorizados.</p></section>`;
  if(state.tab==='financeiro'&&!isAdmin()) return `<section class="panel"><h2>Acesso restrito</h2><p class="muted">O financeiro da Copa está disponível somente para o administrador.</p></section>`;
  if(state.tab==='inscricoes_jogos') return gameRegistrationsView()
  if(state.tab==='qrcode') return siteQrCodeView()
  if(state.tab==='qrcode_votacao') return votingQrCodeView()
  if(state.tab==='campeonatos') return competitionsView()
  if(state.tab==='dashboard') return `<section class="public-portal-banner"><div><span class="status ao_vivo">● ACOMPANHAMENTO AO VIVO</span><h2>Resultados e informações dos jogos em tempo real</h2><p class="muted">Qualquer pessoa pode acompanhar placares, tempo de jogo, escalações, arbitragem e ocorrências sem fazer login.</p></div><div class="dashboard-live-actions"><button class="primary" data-tab-direct="ao_vivo">🔴 Ver jogos ao vivo</button><button class="secondary" data-tab-direct="ao_vivo">▶️ Assistir YouTube ao vivo</button></div></section><section class="grid4 dashboard-stats">${card('Times',state.teams.length,'seleções cadastradas')}${card('Atletas',state.players.length,'cadastros')}${card('Árbitros',state.referees.length,'cadastros')}${card('Jogos',state.matches.length,'na competição')}${card('Acessos',Number(state.siteAccessCount||0).toLocaleString('pt-BR'),'ao site')}</section><section class="panel hero"><div><span class="status">${state.competition?.status?.toUpperCase()||'ATIVA'}</span><h2>${esc(state.competition?.name||'Nenhum campeonato')}</h2><p class="muted">Central profissional para jogos, súmulas, escalações, arbitragem, classificação e acompanhamento em tempo real.</p></div><div class="hero-score">${state.matches.filter(m=>m.status==='ao_vivo').length}<small>partidas ao vivo</small></div></section><section class="panel"><h2>Seleções</h2><div class="flags">${state.teams.map(t=>`<span>${flag(t.name)} ${esc(t.name)}</span>`).join('')}</div></section><section class="panel"><h2>Próximos jogos</h2>${matchesTable(false,null,'columns')}</section>`
  if(state.tab==='jogos') return gamesView()
  if(state.tab==='ao_vivo') return `${youtubeLivePanel()}${state.selectedMatch ? liveSheet() : `<section class="panel"><div class="panelhead"><div><h2>Central ao vivo</h2><p class="muted">Selecione uma partida para acompanhar o placar e abrir a súmula. O vídeo do YouTube permanece disponível acima.</p></div></div>${matchesTable(true,null,'columns')}</section>`}`
  if(state.tab==='times') return list('Times',state.teams.map(t=>[flag(t.name)+' '+esc(t.name),t.country||'Seleção']), 'team')
  if(state.tab==='atletas') return list('Atletas',state.players.map(p=>[esc(p.full_name||p.name),(esc(teamName(p.team_id)))+' • '+esc(p.category||'')+' • '+esc(p.position||'')]), 'player')
  if(state.tab==='controle_atletas') return canOperate()?athleteControlView():`<section class="panel"><h2>Acesso restrito</h2><p class="muted">O Controle e Sorteio está disponível somente para usuários autorizados.</p></section>`
  if(state.tab==='arbitragem') return list('Equipe de arbitragem',state.referees.slice().sort((a,b)=>String(a.name||"").localeCompare(String(b.name||""),"pt-BR",{sensitivity:"base"})).map(r=>[esc(r.name),esc(r.registration||'Árbitro')]), 'referee')
  if(state.tab==='grupos') return groupStandingsView()
  if(state.tab==='classificacao') return classificationView('geral')
  if(state.tab==='patrocinadores') return sponsorsView()
  if(state.tab==='financeiro') return isAdmin()?financeView():(state.tab='dashboard',dashboardView())
  if(state.tab==='midia') return mediaView()
  if(state.tab==='relatorios') return reportsView()
  if(state.tab==='votacao') return publicVotingView()
  if(state.tab==='selecao_copa') return copaSelectionView()
  if(state.tab==='banco_dados') return isAdmin()?databaseView():(state.tab='dashboard',dashboardView())
  if(state.tab==='moderadores') return moderatorsView()
}
function athleteControlView(){
  const players=[...state.players].sort((a,b)=>String(a.full_name||a.name||'').localeCompare(String(b.full_name||b.name||''),'pt-BR',{sensitivity:'base'}));
  const categoryOf=p=>{
    const raw=String(p.category||p.class_name||'').trim();
    const match=raw.match(/^(prata|ouro|diamante)/i);
    return match?match[1].toLowerCase():'';
  };
  const participates=p=>(state.athleteParticipation||[]).some(x=>String(x.player_id)===String(p.id)&&x.participates===true);
  return `<style>
  .athlete-control-list{display:grid;grid-template-columns:1fr;gap:10px;margin-top:14px}
  .athlete-control-card{border:1px solid #dce9e1;border-radius:12px;padding:12px;background:#fff;box-shadow:0 2px 8px rgba(20,70,48,.045);min-width:0}
  .athlete-control-fields{display:grid;grid-template-columns:minmax(170px,1.5fr) minmax(120px,1fr) minmax(120px,.9fr) minmax(120px,1fr) minmax(150px,1.1fr) auto;gap:10px;align-items:end}
  .athlete-control-fields label{display:flex;flex-direction:column;gap:5px;min-width:0;font-size:12px;font-weight:700;color:#486052}
  .athlete-control-fields input,.athlete-control-fields select{width:100%;min-width:0;max-width:100%;height:40px;box-sizing:border-box;padding:8px 9px;border:1px solid #b9cbbf;border-radius:7px;background:#fff;color:#183d2f;font-size:14px}
  .athlete-control-fields .athlete-name{font-size:14px;font-weight:700;color:#173f32;min-height:40px;display:flex;align-items:center;overflow-wrap:anywhere}
  .athlete-control-fields .save-athlete-row{display:flex;align-items:end}
  .athlete-control-fields .save-athlete-row button{height:40px;white-space:nowrap}
  .athlete-control-head{display:grid;grid-template-columns:minmax(170px,1.5fr) minmax(120px,1fr) minmax(120px,.9fr) minmax(120px,1fr) minmax(150px,1.1fr) auto;gap:10px;padding:0 12px 7px;color:#66766d;font-size:11px;font-weight:800;text-transform:uppercase}
  .athlete-control-extra{display:flex!important;visibility:visible!important;opacity:1!important;height:auto!important;max-height:none!important;overflow:visible!important;align-items:center;gap:12px;flex-wrap:wrap;margin-top:12px;padding:12px 0 2px;border-top:1px solid #edf2ee;position:relative;z-index:1}
  .athlete-participation{display:flex!important;visibility:visible!important;align-items:center;gap:8px;min-width:250px;flex:0 1 auto}
  .athlete-participation button{display:inline-flex!important;visibility:visible!important;align-items:center;justify-content:center;min-height:44px;padding:8px 16px;border:1px solid #cbd8d0;border-radius:9px;background:#fff;color:#173f32;font-weight:700;cursor:pointer;position:relative;z-index:2}
  .athlete-participation button.is-participating{background:#08734b;color:#fff;border-color:#08734b}
  .athlete-participation-status{font-weight:700;color:#68766f}
  .athlete-participation-status.is-participating{color:#08734b}
  .athlete-skill-buttons{display:flex!important;visibility:visible!important;opacity:1!important;gap:6px;flex-wrap:wrap;align-items:center;min-height:44px;flex:1 1 360px}
  .athlete-skill-buttons button{display:inline-flex!important;visibility:visible!important;align-items:center;justify-content:center;width:44px;min-width:44px;height:44px;min-height:44px;border:1px solid #d2ddd6;border-radius:9px;background:#fff;color:#263d31;font-weight:800;font-size:16px;cursor:pointer;position:relative;z-index:2}
  .athlete-skill-buttons button.selected{background:#08734b;color:#fff;border-color:#08734b}
  .athlete-skill-label{font-size:12px;font-weight:800;color:#66766d;margin-right:2px}
  @media(max-width:900px){.athlete-control-head{display:none}.athlete-control-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.athlete-control-fields .name-field{grid-column:span 2}.athlete-control-fields .save-athlete-row{grid-column:span 2}.athlete-control-fields .save-athlete-row button{width:100%}}
  @media(max-width:520px){.athlete-control-card{padding:10px}.athlete-control-fields{grid-template-columns:1fr}.athlete-control-fields .name-field,.athlete-control-fields .save-athlete-row{grid-column:span 1}.athlete-participation{min-width:0;width:100%}.athlete-skill-buttons{width:100%}}
  </style>
  <section class="panel"><div class="panelhead"><div><h2>🎲 Controle e Sorteio de Atletas</h2><p class="muted">Gerencie os atletas cadastrados, marque quem participará do campeonato e distribua somente os participantes entre as seleções.</p></div></div>
  <style>
  .category-range-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:12px 0}
  .category-range-item{border:1px solid #dce9e1;border-radius:10px;padding:10px;min-width:0}
  .category-range-item strong{display:block;margin-bottom:8px;color:#173f32}
  .category-range-inputs{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .category-range-inputs label{display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:700;color:#486052;min-width:0}
  .category-range-inputs input{width:100%;min-width:0;box-sizing:border-box;height:42px;padding:8px;border:1px solid #9aafa4;border-radius:7px;font-size:16px;color:#173f32;background:#fff}
  .category-range-actions{display:flex;align-items:end;gap:12px;flex-wrap:wrap}
  .category-range-actions label{display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:700;color:#486052}
  @media(max-width:680px){.category-range-grid{grid-template-columns:1fr}.category-range-actions>*{width:100%}.category-range-actions button{min-height:44px}}
  </style>
  <div class="panel" style="margin:12px 0 18px;padding:14px"><h3>⚙️ Faixas de nascimento por categoria — referência 2027</h3><p class="muted">Informe os anos inicial e final de cada categoria. Ao salvar, o sistema recalcula automaticamente a Classe dos atletas pela data de nascimento.</p>
  <div class="category-range-grid">
  ${['Prata','Ouro','Diamante'].map(c=>{const k=c.toLowerCase(),v=state.athleteCategoryRanges[k]||{};return `<div class="category-range-item"><strong>${c}</strong><div class="category-range-inputs"><label>Ano inicial<input type="number" inputmode="numeric" min="1900" max="2027" data-range-from="${k}" value="${esc(v.from)}" placeholder="Ex.: 1977"></label><label>Ano final<input type="number" inputmode="numeric" min="1900" max="2027" data-range-to="${k}" value="${esc(v.to)}" placeholder="Ex.: 1988"></label></div></div>`}).join('')}
  </div><div class="category-range-actions"><button class="primary" type="button" data-save-category-ranges ${(!canOperate()||isCompetitionClosed())?'disabled':''}>Salvar faixas e recalcular classes</button><label>Data de referência para idade<input type="date" id="athleteControlReferenceDate" value="${esc(state.athleteControlReferenceDate||'2027-12-31')}"></label></div></div>
  <div class="panelhead"><div><b>${players.length} atleta(s) cadastrado(s) • ${(state.athleteParticipation||[]).filter(x=>x.participates).length} participante(s) marcado(s)</b><p class="muted">A tela mantém somente Nome, Apelido, Categoria, Posição, Seleção e Ação. Marque a participação e selecione a habilidade de A até J.</p></div><button class="primary" type="button" data-athlete-draw ${(!canOperate()||isCompetitionClosed()||state.teams.length<2)?'disabled':''}>🎲 Sortear participantes entre seleções</button></div>
  ${isCompetitionClosed()?'<p class="error">Campeonato encerrado: consulta liberada; alterações e sorteios bloqueados.</p>':''}
  <div class="athlete-control-head"><span>Nome</span><span>Apelido</span><span>Categoria</span><span>Posição</span><span>Seleção</span><span>Ação</span></div>
  <div class="athlete-control-list">
  ${players.map(p=>{const yes=participates(p);return `<article class="athlete-control-card" data-athlete-control-row="${esc(p.id)}" data-skill-selected="${esc(p.skill_level||'')}">
    <div class="athlete-control-fields">
      <div class="name-field"><span class="athlete-name">${esc(p.full_name||p.name||'—')}</span></div>
      <label>Apelido<input aria-label="Apelido" data-ac-nickname value="${esc(p.nickname||'')}"></label>
      <label>Categoria<select aria-label="Categoria" data-ac-category><option value="">Selecione</option>${['Prata','Ouro','Diamante'].map(c=>`<option value="${c.toLowerCase()}" ${categoryOf(p)===c.toLowerCase()?'selected':''}>${c}</option>`).join('')}</select></label>
      <label>Posição<input aria-label="Posição" data-ac-position value="${esc(p.position||'')}"></label>
      <label>Seleção<select aria-label="Seleção" data-ac-team><option value="">Sem seleção</option>${state.teams.map(t=>`<option value="${esc(t.id)}" ${String(p.team_id||'')===String(t.id)?'selected':''}>${esc(t.name)}</option>`).join('')}</select></label>
      <div class="save-athlete-row"><button class="smallbtn primary" type="button" data-athlete-control-save="${esc(p.id)}" ${(!canOperate()||isCompetitionClosed())?'disabled':''}>Salvar</button></div>
    </div>
    <div class="athlete-control-extra"><div class="athlete-participation"><button type="button" data-athlete-participation="${esc(p.id)}" class="${yes?'is-participating':''}" ${(!canOperate()||isCompetitionClosed())?'disabled':''}>${yes?'Cancelar participação':'Marcar participação'}</button><span class="athlete-participation-status ${yes?'is-participating':''}">${yes?'Participa':'Não participa'}</span></div><div class="athlete-skill-buttons"><span class="athlete-skill-label">HABILIDADE (A–J)</span>${'ABCDEFGHIJ'.split('').map(level=>`<button type="button" data-ac-skill="${level}" class="${String(p.skill_level||'').toUpperCase()===level?'selected':''}" aria-pressed="${String(p.skill_level||'').toUpperCase()===level?'true':'false'}" ${(!canOperate()||isCompetitionClosed())?'disabled':''}>${level}</button>`).join('')}</div></div>
  </article>`}).join('')||'<p class="muted">Nenhum atleta cadastrado neste campeonato.</p>'}
  </div></section>`
}
function athleteClassFromBirthDate(birthDate,ranges=state.athleteCategoryRanges){
  if(!birthDate)return null;
  const year=Number(String(birthDate).slice(0,4));
  if(!Number.isInteger(year)||year<1900||year>2027)return null;
  for(const c of ['prata','ouro','diamante']){
    const r=ranges[c]||{},from=Number(r.from||0),to=Number(r.to||0);
    if(from&&to&&year>=from&&year<=to)return `${c[0].toUpperCase()+c.slice(1)} ${year}`;
  }
  return null;
}
async function saveAthleteCategoryRanges(){
  if(!canOperate())return toast('Faça login com permissão para configurar as categorias.','error');
  if(!guardClosedCompetition('a configuração das faixas de nascimento'))return;
  if(!state.competition?.id)return toast('Selecione um campeonato antes de configurar as faixas.','error');
  const ranges={};
  for(const c of ['prata','ouro','diamante']){
    const rawFrom=document.querySelector(`[data-range-from="${c}"]`)?.value?.trim()||'';
    const rawTo=document.querySelector(`[data-range-to="${c}"]`)?.value?.trim()||'';
    if((rawFrom&&!rawTo)||(!rawFrom&&rawTo))return toast(`Informe o ano inicial e final da categoria ${c}.`,'error');
    const from=rawFrom?Number(rawFrom):null,to=rawTo?Number(rawTo):null;
    if(from!==null&&(!Number.isInteger(from)||from<1900||from>2027||!Number.isInteger(to)||to<1900||to>2027||from>to))return toast(`Confira os anos da categoria ${c}. Use anos entre 1900 e 2027 e início menor ou igual ao fim.`,'error');
    ranges[c]={from,to};
  }
  const active=Object.entries(ranges).filter(([,r])=>r.from!==null).sort((a,b)=>a[1].from-b[1].from);
  let widest=active[0]||null;
  for(let i=1;i<active.length;i++){
    if(widest&&active[i][1].from<=widest[1].to)return toast(`As faixas de ${widest[0]} e ${active[i][0]} se sobrepõem. Ajuste os anos para que cada atleta pertença a apenas uma categoria.`,'error');
    if(!widest||active[i][1].to>widest[1].to)widest=active[i];
  }
  if(!await askConfirm(`Confirma salvar as faixas e recalcular a Classe dos ${state.players.length} atletas deste campeonato? Os demais dados dos atletas serão preservados.`))return;
  const payload={competition_id:state.competition.id,prata_from_year:ranges.prata.from,prata_to_year:ranges.prata.to,ouro_from_year:ranges.ouro.from,ouro_to_year:ranges.ouro.to,diamante_from_year:ranges.diamante.from,diamante_to_year:ranges.diamante.to,updated_at:new Date().toISOString()};
  const {error:rangeError}=await supabase.from('competition_athlete_category_ranges').upsert(payload,{onConflict:'competition_id'});
  if(rangeError)return toast('Não foi possível salvar as faixas. Verifique a migração SQL V249. '+rangeError.message,'error');
  state.athleteCategoryRanges=ranges;
  const updates=state.players.map(p=>{
    const calculated=athleteClassFromBirthDate(p.birth_date,ranges);
    const old=String(p.class_name||'');
    const wasAutomatic=/^(Prata|Ouro|Diamante)\s+\d{4}$/i.test(old);
    if(calculated===old)return null;
    if(calculated!==null)return {id:p.id,class_name:calculated};
    if(wasAutomatic)return {id:p.id,class_name:null};
    return null;
  }).filter(Boolean);
  let completed=0;
  for(let i=0;i<updates.length;i+=20){
    const batch=updates.slice(i,i+20);
    const results=await Promise.all(batch.map(u=>supabase.from('players').update({class_name:u.class_name}).eq('id',u.id)));
    const failed=results.find(r=>r.error);
    if(failed){await loadCompetitionData();render();return toast(`As faixas foram salvas, mas o recálculo foi interrompido após ${completed} atletas. Erro: ${failed.error.message}`,'error');}
    completed+=batch.length;
  }
  await loadCompetitionData();render();
  toast(`Faixas salvas. Classe recalculada para ${completed} atleta(s); os demais dados foram preservados.`,'ok');
}
async function saveAthleteControlRow(id){
  if(!canOperate())return toast('Faça login com permissão para alterar atletas.','error');
  if(!guardClosedCompetition('a alteração dos dados dos atletas'))return;
  const row=document.querySelector(`[data-athlete-control-row="${CSS.escape(String(id))}"]`);const p=state.players.find(x=>String(x.id)===String(id));if(!row||!p)return;
  const category=row.querySelector('[data-ac-category]')?.value||null;
  const position=row.querySelector('[data-ac-position]')?.value.trim()||null;
  const nickname=row.querySelector('[data-ac-nickname]')?.value.trim()||null;
  const team_id=row.querySelector('[data-ac-team]')?.value||null;
  const skill_level=String(row.dataset.skillSelected||'').toUpperCase()||null;
  if(!await askConfirm(`Confirma salvar os dados de ${p.full_name||p.name}?`))return;
  const {error}=await supabase.from('players').update({category,position,nickname,team_id,skill_level}).eq('id',id);
  if(error){toast('Erro ao salvar: '+error.message,'error');return}
  Object.assign(p,{category,position,nickname,team_id,skill_level});render();toast('Dados do atleta, seleção e habilidade atualizados.','ok');
}
async function toggleAthleteParticipation(id){
  if(!canOperate())return toast('Faça login com permissão para alterar a participação.','error');
  if(!guardClosedCompetition('a alteração da participação dos atletas'))return;
  if(!state.competition?.id)return toast('Selecione um campeonato.','error');
  const current=(state.athleteParticipation||[]).find(x=>String(x.player_id)===String(id));
  const participates=!(current&&current.participates===true);
  const payload={competition_id:state.competition.id,player_id:id,participates,updated_at:new Date().toISOString()};
  const {error}=await supabase.from('competition_athlete_participation').upsert(payload,{onConflict:'competition_id,player_id'});
  if(error)return toast('Não foi possível salvar a participação: '+error.message,'error');
  const rest=(state.athleteParticipation||[]).filter(x=>String(x.player_id)!==String(id));
  state.athleteParticipation=[...rest,{player_id:id,participates}];
  render();
  toast(participates?'Atleta marcado para participar do campeonato.':'Participação do atleta desmarcada.','ok');
}

async function drawAthletesToTeams(){
  if(!canOperate())return toast('Faça login com permissão para realizar o sorteio.','error');
  if(!guardClosedCompetition('o sorteio e a alteração das seleções dos atletas'))return;
  if(state.teams.length<2)return toast('Cadastre pelo menos duas seleções para realizar o sorteio.','error');
  const participatingIds=new Set((state.athleteParticipation||[]).filter(x=>x.participates===true).map(x=>String(x.player_id)));
  const eligible=state.players.filter(p=>p.id&&participatingIds.has(String(p.id)));
  if(!eligible.length)return toast('Nenhum atleta foi marcado para participar. Marque a participação antes de realizar o sorteio.','error');
  if(!await askConfirm(`Confirma sortear somente os ${eligible.length} atleta(s) marcados para participar entre ${state.teams.length} seleções existentes? O sorteio substituirá a seleção atual dos participantes.`))return;
  const shuffled=[...eligible].sort(()=>Math.random()-.5),assignments=new Map();shuffled.forEach((p,i)=>assignments.set(p.id,state.teams[i%state.teams.length].id));
  for(let i=0;i<shuffled.length;i+=40){const batch=shuffled.slice(i,i+40);for(const p of batch){const {error}=await supabase.from('players').update({team_id:assignments.get(p.id)}).eq('id',p.id);if(error){toast('Sorteio interrompido. Falha ao atualizar atleta: '+error.message,'error');await loadCompetitionData();render();return}}}
  await loadCompetitionData();render();toast(`Sorteio concluído: ${eligible.length} participante(s) distribuídos entre ${state.teams.length} seleções.`,'ok');
}
function competitionStatusLabel(s){return ({active:'ATIVO',completed:'REALIZADO',archived:'ARQUIVADO',draft:'EM PREPARAÇÃO'})[s]||String(s||'ATIVO').toUpperCase()}
function competitionsView(){return `<section class="panel"><div class="panelhead"><div><h2>🏆 Campeonatos</h2><p class="muted">Cadastre novos campeonatos sem apagar o histórico das edições anteriores.</p></div>${canOperate()?'<button class="primary" data-new-competition>+ Novo campeonato</button>':''}</div><div class="competition-grid">${state.competitions.map(c=>`<div class="competition-card ${c.id===state.competition?.id?'selected':''}"><div class="competition-card-head"><span class="status">${competitionStatusLabel(c.status)}</span><b>${c.season||''}</b></div><h3>${esc(c.name)}</h3><p class="muted">${Number(c.group_count||0)} grupo(s) • ${Array.isArray(c.phases)?c.phases.length:0} fase(s)</p><div class="competition-actions"><button class="smallbtn primary" data-select-competition="${c.id}">👁️ Abrir</button>${c.status==='completed'?(isAdmin()?`<button class="smallbtn danger" data-reopen-competition-config="${c.id}">🔓 Reabrir configuração</button>`:'<span class="muted">🔒 Configuração bloqueada</span>'):canOperate()?`<button class="smallbtn" data-edit-competition="${c.id}">✏️ Alterar</button>`:''}</div></div>`).join('')}</div></section>`}
function openCompetitionModal(id=''){if(!canOperate())return;const c=id?state.competitions.find(x=>x.id===id):null;if(c?.status==='completed')return toast(isAdmin()?'Reabra a configuração do campeonato antes de alterar.':'Campeonato encerrado: configuração bloqueada.','error');document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="competitionModal"><div class="modalbox config-modal"><button class="close" data-close>×</button><div class="eyebrow">CAMPEONATO</div><h2>${id?'Alterar campeonato':'Novo campeonato'}</h2><label>Nome do campeonato<input id="cmpName" value="${esc(c?.name||'')}" placeholder="Ex.: 3ª Copa das Nações Ouro/Prata/Diamante"></label><label>Temporada<input id="cmpSeason" type="number" value="${c?.season||new Date().getFullYear()}"></label><label>Status<select id="cmpStatus"><option value="draft" ${c?.status==='draft'?'selected':''}>Em preparação</option><option value="active" ${!c||c?.status==='active'?'selected':''}>Ativo</option><option value="completed" ${c?.status==='completed'?'selected':''}>Realizado</option><option value="archived" ${c?.status==='archived'?'selected':''}>Arquivado</option></select></label><label>Quantidade inicial de grupos<select id="cmpGroups">${[1,2,3,4,5,6,7,8].map(n=>`<option value="${n}" ${Number(c?.group_count||2)===n?'selected':''}>${n}</option>`).join('')}</select></label><div class="modal-actions"><button class="secondary" data-close>Cancelar</button><button class="primary" data-save-competition="${id}">💾 Salvar</button></div></div></div>`)}
async function reopenCompetitionConfig(id){if(!isAdmin())return toast('Somente o administrador pode reabrir a configuração.','error');const c=state.competitions.find(x=>String(x.id)===String(id));if(!c||c.status!=='completed')return toast('Este campeonato não está encerrado.','error');if(!await askConfirm(`ATENÇÃO: deseja reabrir a configuração do campeonato “${c.name}”? Após confirmar, será permitido alterar seus dados.`))return;const res=await supabase.from('competitions').update({status:'active'}).eq('id',id);if(res.error)return toast('Não foi possível reabrir: '+res.error.message,'error');state.competitions=(await supabase.from('competitions').select('*').order('season',{ascending:false}).order('created_at',{ascending:false})).data||[];state.competition=state.competitions.find(x=>String(x.id)===String(id))||state.competition;await loadCompetitionData();render();toast('Configuração reaberta pelo administrador.','ok');openCompetitionModal(id)}
async function saveCompetition(id=''){if(!guardClosedCompetition('a alteração das configurações do campeonato'))return;if(!canOperate())return;const existing=id?state.competitions.find(x=>String(x.id)===String(id)):null;if(existing?.status==='completed')return toast('Campeonato encerrado: somente o administrador pode reabrir a configuração antes de alterar.','error');const name=document.querySelector('#cmpName')?.value.trim();const season=Number(document.querySelector('#cmpSeason')?.value)||new Date().getFullYear();const status=document.querySelector('#cmpStatus')?.value||'draft';const group_count=Number(document.querySelector('#cmpGroups')?.value)||2;if(!name)return toast('Informe o nome do campeonato.','error');if(!await askConfirm(id?'Confirma ALTERAR este campeonato?':'Confirma CRIAR este campeonato?'))return;let res;if(id)res=await supabase.from('competitions').update({name,season,status,group_count}).eq('id',id);else res=await supabase.from('competitions').insert({name,season,status,group_count,max_groups:8,phases:[{name:'Classificatória',type:'classificatoria'}],classification_criteria:['pontos','confronto_direto','saldo','gols_marcados','gols_sofridos']}).select().single();if(res.error)return toast(res.error.message,'error');document.querySelector('#competitionModal')?.remove();state.competitions=(await supabase.from('competitions').select('*').order('season',{ascending:false}).order('created_at',{ascending:false})).data||[];if(!id&&res.data){state.competition=res.data;await supabase.from('groups').insert(Array.from({length:group_count},(_,i)=>({competition_id:res.data.id,name:'Grupo '+String.fromCharCode(65+i),position:i+1})));await loadCompetitionData()}else if(id){state.competition=state.competitions.find(x=>x.id===id)||state.competition;await loadCompetitionData()}render();toast(id?'Campeonato alterado com sucesso.':'Novo campeonato criado com sucesso.')}
function gamesView(){
  const classificatoria=state.matches.filter(m=>!m.phase_type||m.phase_type==='classificatoria');
  const eliminatorias=state.matches.filter(m=>m.phase_type&&m.phase_type!=='classificatoria');
  const phaseOrder={quartas:1,semifinal:2,final:3}; const phaseSubOrder=name=>(name==='3º Lugar'?1:2);
  const phaseKeys=[...new Set(eliminatorias.map(m=>`${m.phase_name||'Fase seguinte'}|${m.phase_type||'mata-mata'}`))].sort((a,b)=>{const ta=a.split('|')[1],tb=b.split('|')[1];return (phaseOrder[ta]||99)-(phaseOrder[tb]||99)||phaseSubOrder(a.split('|')[0])-phaseSubOrder(b.split('|')[0])||a.localeCompare(b,'pt-BR')});
  return `<section class="panel"><div class="panelhead"><div><h2>Calendário e partidas</h2></div><div class="panel-actions games-main-actions">${canOperate()?'<button class="primary" data-generate-groups>⚙️ Gerar Jogos/Grupo</button><button class="primary" data-new-phase>🏆 Criar Fases</button><button class="primary" data-open-match-agenda>📅 Agenda de Jogos</button><button class="primary" data-crud="match">+ Novo Jogo</button>':''}</div></div><div class="games-section-block"><div class="phase-head"><div><h3>📋 Fase classificatória</h3></div><span class="tag">${classificatoria.length} jogo(s)</span></div>${classificatoria.length?matchesTable(true,m=>!m.phase_type||m.phase_type==='classificatoria','columns'):'<div class="empty">Nenhum jogo da fase classificatória.</div>'}</div>${phaseKeys.length?`<div class="games-next-phases"><div class="phase-head"><div><h3>🏆 Fases seguintes</h3><p class="muted">Quartas de Final, Semifinal e Final ficam em blocos separados.</p></div><span class="tag">${eliminatorias.length} jogo(s)</span></div>${phaseKeys.map(key=>{const [name,type]=key.split('|');const phaseMatches=eliminatorias.filter(m=>(m.phase_name||'Fase seguinte')===name&&(m.phase_type||'mata-mata')===type);return `<div class="games-section-block knockout-block"><div class="phase-head"><div><h3>${esc(name==='3º Lugar'?'Disputa de 3º Lugar':roundLabel(type))}</h3></div><span class="tag">${phaseMatches.length} jogo(s)</span></div>${matchesTable(true,m=>(m.phase_name||'Fase seguinte')===name&&(m.phase_type||'mata-mata')===type,'columns')}</div>`}).join('')}</div>`:'<div class="games-section-block"><div class="empty">Nenhuma fase seguinte criada.</div></div>'}</section>`
}
function matchStatusLabel(status){return status==='agendado'?'PARTIDA NÃO INICIADA':status==='ao_vivo'?'AO VIVO':status==='encerrado'?'ENCERRADA':status.toUpperCase()}
function phaseLabel(m){return (!m?.phase_type||m.phase_type==='classificatoria')?'Fase classificatória':roundLabel(m.phase_type)}
function matchGroupLabel(m){const direct=m?.group_id?state.groups.find(g=>String(g.id)===String(m.group_id)):null;if(direct)return direct.name||'Grupo';const ids=[m?.home_team_id,m?.away_team_id].filter(Boolean);const names=[...new Set(ids.map(id=>{const team=state.teams.find(t=>String(t.id)===String(id));const group=team?.group_id?state.groups.find(g=>String(g.id)===String(team.group_id)):null;return group?.name||''}).filter(Boolean))];return names.length?names.join(' × '):'Grupo não definido'}
function phasesGamesView(){const phaseMap=new Map();state.matches.filter(m=>m.phase_name&&m.phase_type&&m.phase_type!=='classificatoria').forEach(m=>{const key=`${m.phase_name}|${m.phase_type}`;if(!phaseMap.has(key))phaseMap.set(key,{name:m.phase_name,type:m.phase_type,matches:[]});phaseMap.get(key).matches.push(m)});if(!phaseMap.size)return '';const phaseOrder={quartas:1,semifinal:2,final:3}; const phaseSubOrder=name=>(name==='3º Lugar'?1:2);return `<div class="phase-cards">${[...phaseMap.values()].sort((a,b)=>(phaseOrder[a.type]||99)-(phaseOrder[b.type]||99)||phaseSubOrder(a.name)-phaseSubOrder(b.name)||a.name.localeCompare(b.name,'pt-BR')).map(p=>`<div class="phase-card"><div><h3>${esc(p.name==='3º Lugar'?'Disputa de 3º Lugar':roundLabel(p.type))}</h3><p class="muted">${p.matches.length} jogo(s)</p></div><div class="phase-mini-list">${p.matches.sort((a,b)=>(a.bracket_order||0)-(b.bracket_order||0)).map((m,i)=>`<div><b>${m.phase_type==='final'&&Number(m.bracket_order||1)===2?'3º Lugar':'Jogo '+String(m.bracket_order||i+1).padStart(2,'0')}</b> · ${esc(m.home_source||teamName(m.home_team_id))} × ${esc(m.away_source||teamName(m.away_team_id))}</div>`).join('')}</div></div>`).join('')}</div>`}
function roundLabel(v){return ({quartas:'Quartas de Final',semifinal:'Semifinal',final:'Final'})[v]||String(v||'').toUpperCase()}
function matchesTable(selectable=false,filterFn=null,layout='table'){const source=(filterFn?state.matches.filter(filterFn):state.matches);if(!source.length)return `<div class="empty">Nenhum jogo cadastrado ainda.</div>`;const rows=source.map(m=>{const h=m.home_team_id?teamName(m.home_team_id):(m.home_source||'A definir'),a=m.away_team_id?teamName(m.away_team_id):(m.away_source||'A definir');const unresolved=!m.home_team_id||!m.away_team_id;const staffActions=canOperate()?`${m.status==='encerrado'?`<button class="smallbtn" data-reopen-match="${m.id}">↩ Reabrir</button>`:`<button class="smallbtn" data-edit-crud="match" data-id="${m.id}">✏️ Alterar</button>`}${m.status!=='ao_vivo'?`<button class="smallbtn" data-not-started="${m.id}">⏳ Não iniciada</button>`:''}${isAdmin()?`<button class="smallbtn danger" data-delete-match="${m.id}">🗑️ Excluir jogo</button>`:''}`:'';const actions=selectable?`${staffActions}${!unresolved?`<button class="smallbtn primary" data-open-match="${m.id}">${m.status==='ao_vivo'?'🔴 Acompanhar ao vivo':'👁️ Ver partida'}</button>`:`<span class="muted">Aguardando definição</span>`}`:'';return {m,h,a,unresolved,actions};});if(layout==='columns')return `<div class="match-columns">${rows.map(({m,h,a,unresolved,actions})=>`<article class="match-column-card ${m.status==='ao_vivo'?'is-live':''}"><div class="match-col-head"><span class="tag">${esc(phaseLabel(m))}</span><span class="tag ${m.status}">${matchStatusLabel(m.status)}</span></div><div class="match-col-date">📅 ${fmtDate(m.scheduled_at)} <span class="match-group-label">· ${esc(matchGroupLabel(m))}</span></div><div class="match-col-teams"><div>${m.home_team_id?flag(h):'🏆'} <b>${esc(h)}</b></div><strong>${m.home_score||0} × ${m.away_score||0}</strong><div><b>${esc(a)}</b> ${m.away_team_id?flag(a):'🏆'}</div></div>${selectable?`<div class="match-col-actions">${actions}</div>`:''}</article>`).join('')}</div>`;if(layout==='report')return `<div class="tablewrap report-games-wrap"><table class="report-games-table"><thead><tr><th>Fase</th><th>Data</th><th>Equipe 1</th><th>Equipe 2</th><th>Placar</th><th>Status</th>${selectable?'<th>Ações</th>':''}</tr></thead><tbody>${rows.map(({m,h,a,actions})=>`<tr><td><span class="tag">${esc(phaseLabel(m))}</span></td><td>${fmtDate(m.scheduled_at)}</td><td class="report-games-team">${m.home_team_id?flag(h):'🏆'} <b>${esc(h)}</b></td><td class="report-games-team">${m.away_team_id?flag(a):'🏆'} <b>${esc(a)}</b></td><td><b>${m.home_score||0} × ${m.away_score||0}</b></td><td><span class="tag ${m.status}">${matchStatusLabel(m.status)}</span></td>${selectable?`<td>${actions}</td>`:''}</tr>`).join('')}</tbody></table></div>`;return `<div class="tablewrap"><table><tr><th>Fase</th><th>Data</th><th>Jogo</th><th>Placar</th><th>Status</th>${selectable?'<th>Ações</th>':''}</tr>${rows.map(({m,h,a,actions})=>`<tr><td><span class="tag">${esc(phaseLabel(m))}</span></td><td>${fmtDate(m.scheduled_at)}</td><td>${m.home_team_id?flag(h):'🏆'} <b>${esc(h)}</b> × <b>${esc(a)}</b> ${m.away_team_id?'':'🏆'}</td><td><b>${m.home_score||0} × ${m.away_score||0}</b></td><td><span class="tag ${m.status}">${matchStatusLabel(m.status)}</span></td>${selectable?`<td>${actions}</td>`:''}</tr>`).join('')}</table></div>`}

function openGroupGamesModal(){
 if(!guardClosedCompetition('a abertura da configuração dos grupos'))return;
 if(!canOperate())return;
 const groups=state.groups.slice().sort((a,b)=>a.position-b.position);
 const groupedTeams=groups.reduce((n,g)=>n+state.teams.filter(t=>String(t.group_id)===String(g.id)).length,0);
 document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="groupGamesModal"><div class="modalbox config-modal"><button class="close" data-close>×</button><div class="eyebrow">GERAÇÃO AUTOMÁTICA</div><h2>Gerar jogos dos grupos</h2><p class="muted">Configure a sequência e a agenda. Os jogos serão intercalados entre os grupos, evitando gerar primeiro todos os jogos de um único grupo.</p>
 <label>Modelo de confrontos<select id="ggMode"><option value="same">Jogos somente entre times do mesmo grupo</option><option value="cross">Confrontos entre grupos</option></select></label>
 <label>Confrontos entre grupos<select id="ggCrossMode"><option value="rank">Posições equivalentes (1º do Grupo A × 1º do Grupo B etc.)</option><option value="all">Todos contra todos entre grupos</option></select></label>
 <label>Quantidade de jogos<select id="ggLegs"><option value="1">Somente ida</option><option value="2">Ida e volta</option></select></label>
 <label>Quantidade de times classificados por grupo<input id="ggQualifiers" type="number" min="1" max="32" value="2"></label>
 <label>Data e horário do primeiro jogo<input id="ggDate" type="datetime-local"></label>
 <div class="grid2"><label>Intervalo entre jogos<input id="ggInterval" type="number" min="1" max="720" value="2"></label><label>Unidade<select id="ggIntervalUnit"><option value="hours">Horas</option><option value="days">Dias</option></select></label></div>
 <label>Dia da semana<select id="ggWeekday"><option value="any">Não restringir (seguir intervalo)</option><option value="0">Domingo</option><option value="1">Segunda-feira</option><option value="2">Terça-feira</option><option value="3">Quarta-feira</option><option value="4">Quinta-feira</option><option value="5">Sexta-feira</option><option value="6">Sábado</option></select></label>
 <div class="notice">${groups.length} grupo(s) • ${state.teams.length} time(s) • ${groupedTeams} time(s) vinculados. A agenda poderá ser alterada individualmente depois, em “Agenda de jogos”.</div>
 <div class="modal-actions"><button class="secondary" data-close>Cancelar</button><button class="primary" data-generate-groups-confirm>⚽ Gerar jogos</button></div></div></div>`);
}
function nextScheduledDate(cursor, interval, unit, weekday){
 const d=new Date(cursor);
 if(unit==='days')d.setDate(d.getDate()+interval);else d.setHours(d.getHours()+interval);
 if(weekday!=='any'){
   const target=Number(weekday);
   while(d.getDay()!==target)d.setDate(d.getDate()+1);
 }
 return d;
}
async function generateGroupGames(){
 if(!guardClosedCompetition('a configuração dos grupos e geração de jogos'))return;
 if(!canOperate()||!state.competition)return;
 const mode=document.querySelector('#ggMode')?.value||'same';
 const crossMode=document.querySelector('#ggCrossMode')?.value||'rank';
 const legs=Number(document.querySelector('#ggLegs')?.value)||1;
 const qualifiers=Math.max(1,Math.min(32,Number(document.querySelector('#ggQualifiers')?.value)||2));
 const dateValue=document.querySelector('#ggDate')?.value||'';
 const interval=Math.max(1,Number(document.querySelector('#ggInterval')?.value)||2);
 const unit=document.querySelector('#ggIntervalUnit')?.value||'hours';
 const weekday=document.querySelector('#ggWeekday')?.value||'any';
 let cursor=dateValue?new Date(dateValue):null;
 if(dateValue&&Number.isNaN(cursor.getTime()))return toast('Data e horário inicial inválidos.','error');
 const groups=state.groups.slice().sort((a,b)=>a.position-b.position);
 let pairs=[];
 if(mode==='same'){
   // Monta uma fila independente para cada grupo e retira exatamente
   // um confronto por grupo a cada rodada, repetindo até esvaziar as filas.
   // Assim a ordem fica A1, B1, C1, A2, B2, C2... (sem blocos por grupo).
   // Ordena os times por nome e monta confrontos em rodadas dentro
   // de cada grupo: (1 x 2), (3 x 4), (5 x 6)...
   // Depois intercala as rodadas entre grupos: A(1x2), B(1x2),
   // A(3x4), B(3x4). As demais combinações entram em rodadas seguintes.
   const groupRounds=groups.map(g=>{
     const teams=state.teams
       .filter(t=>String(t.group_id)===String(g.id))
       .slice()
       .sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'pt-BR',{numeric:true,sensitivity:'base'}));
     const rounds=[];
     // Primeira rodada: confrontos entre equipes vizinhas na ordem:
     // 1x2, 3x4, 5x6... exatamente como solicitado.
     const firstRound=[];
     for(let i=0;i<teams.length;i+=2){
       if(teams[i+1])firstRound.push({h:teams[i],a:teams[i+1],group:g.id});
     }
     if(firstRound.length)rounds.push(firstRound);
     // Demais confrontos: distribuir em rodadas sem repetir uma equipe
     // dentro da mesma rodada, mantendo todos os pares uma única vez.
     const remaining=[];
     for(let i=0;i<teams.length;i++){
       for(let j=i+1;j<teams.length;j++){
         if(j===i+1 && i%2===0)continue; // já está na primeira rodada
         remaining.push({h:teams[i],a:teams[j],group:g.id});
       }
     }
     for(const fixture of remaining){
       let roundIndex=1;
       while(true){
         if(!rounds[roundIndex])rounds[roundIndex]=[];
         const used=new Set(rounds[roundIndex].flatMap(x=>[String(x.h.id),String(x.a.id)]));
         if(!used.has(String(fixture.h.id))&&!used.has(String(fixture.a.id))){
           rounds[roundIndex].push(fixture);
           break;
         }
         roundIndex++;
       }
     }
     return {groupId:g.id,rounds};
   }).filter(item=>item.rounds.length);
   const maxRounds=Math.max(0,...groupRounds.map(item=>item.rounds.length));
   for(let round=0;round<maxRounds;round++){
     // Intercala partida a partida entre os grupos, e não bloco a bloco.
     // Exemplo: A jogo 1, B jogo 1, A jogo 2, B jogo 2...
     const maxFixturesInRound=Math.max(0,...groupRounds.map(item=>(item.rounds[round]||[]).length));
     for(let fixtureIndex=0;fixtureIndex<maxFixturesInRound;fixtureIndex++){
       for(const item of groupRounds){
         const fixture=(item.rounds[round]||[])[fixtureIndex];
         if(fixture)pairs.push(fixture);
       }
     }
   }
 }else{
   const active=groups.filter(g=>state.teams.some(t=>String(t.group_id)===String(g.id)));
   const lists=active.map(g=>state.teams.filter(t=>String(t.group_id)===String(g.id)));
   if(crossMode==='rank'){const max=Math.max(0,...lists.map(a=>a.length));for(let pos=0;pos<max;pos++)for(let i=0;i<lists.length;i++)for(let j=i+1;j<lists.length;j++)if(lists[i][pos]&&lists[j][pos])pairs.push({h:lists[i][pos],a:lists[j][pos],group:null});}
   else for(let i=0;i<lists.length;i++)for(let j=i+1;j<lists.length;j++)for(const h of lists[i])for(const a of lists[j])pairs.push({h,a,group:null});
 }
 if(!pairs.length)return toast('Não há times suficientes vinculados aos grupos para gerar jogos.','error');
 if(legs===2)pairs=pairs.flatMap(p=>[p,{...p,h:p.a,a:p.h,returnLeg:true}]);
 const existing=state.matches.filter(m=>!m.phase_type||m.phase_type==='classificatoria');
 if(!await askConfirm(`${existing.length?`Já existem ${existing.length} jogos. `:''}Gerar ${pairs.length} novos jogos em sequência alternada entre os grupos (primeira rodada 1x2, 3x4, 5x6 em cada grupo e rodadas seguintes sem repetir equipe, intercaladas entre grupos; ${legs===2?'ida e volta':'somente ida'})?`))return;
 const rows=pairs.map((p,i)=>{
   let scheduled_at=null;
   if(cursor){scheduled_at=cursor.toISOString();cursor=nextScheduledDate(cursor,interval,unit,weekday);}
   return {competition_id:state.competition.id,group_id:p.group||null,home_team_id:p.h.id,away_team_id:p.a.id,scheduled_at,status:'agendado',home_score:0,away_score:0,phase_type:'classificatoria',phase_name:'Classificatória',bracket_order:existing.length+i+1,field_name:null};
 });
 const res=await supabase.from('matches').insert(rows);
 if(res.error)return toast('Erro ao gerar jogos: '+res.error.message,'error');
 const phases=Array.isArray(state.competition.phases)?state.competition.phases.slice():[];
 const idx=phases.findIndex(p=>p&&p.type==='classificatoria');
 const cfg={name:'Classificatória',type:'classificatoria',qualifiers_per_group:qualifiers,group_mode:mode,cross_mode:crossMode,legs};
 if(idx>=0)phases[idx]={...phases[idx],...cfg};else phases.unshift(cfg);
 const saved=await supabase.from('competitions').update({phases}).eq('id',state.competition.id);
 if(saved.error)console.warn('Jogos criados, configuração não salva:',saved.error.message);
 document.querySelector('#groupGamesModal')?.remove();await load();toast(`${rows.length} jogos gerados com sucesso. Agenda disponível para ajustes.`);
}
function localDateTimeValue(value){
 if(!value)return '';
 const d=new Date(value);if(Number.isNaN(d.getTime()))return '';
 const pad=n=>String(n).padStart(2,'0');
 return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function openMatchAgenda(){if(!guardClosedCompetition('a abertura da agenda para alterações'))return;
 if(!canOperate())return;
 const matches=state.matches.slice().sort((a,b)=>(a.scheduled_at||'').localeCompare(b.scheduled_at||'')||(a.bracket_order||0)-(b.bracket_order||0));
 const rows=matches.map(m=>`<div class="agenda-row" style="display:grid;grid-template-columns:minmax(150px,1fr) minmax(190px,240px) auto;gap:8px;align-items:center;padding:9px;border-bottom:1px solid var(--border,#ddd)"><div><b>${esc(m.home_team_id?teamName(m.home_team_id):(m.home_source||'A definir'))} × ${esc(m.away_team_id?teamName(m.away_team_id):(m.away_source||'A definir'))}</b><div class="muted">${esc(phaseLabel(m))} · ${esc(m.group_id?(state.groups.find(g=>String(g.id)===String(m.group_id))?.name||'Grupo'):'')}</div></div><input type="datetime-local" data-agenda-date="${m.id}" value="${localDateTimeValue(m.scheduled_at)}" aria-label="Data e horário do jogo"><button class="smallbtn primary" data-agenda-save="${m.id}">💾 Salvar</button></div>`).join('');
 document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="matchAgendaModal"><div class="modalbox config-modal" style="max-width:900px"><button class="close" data-close>×</button><div class="eyebrow">PROGRAMAÇÃO</div><h2>📅 Agenda de jogos</h2><p class="muted">Altere a data e o horário de cada partida individualmente. Jogos em andamento ou encerrados também aparecem, mas a alteração de agenda só deve ser feita quando apropriado.</p><div style="max-height:65vh;overflow:auto">${rows||'<div class="empty">Nenhum jogo cadastrado.</div>'}</div><div class="modal-actions"><button class="secondary" data-close>Fechar</button></div></div></div>`);
}
async function saveAgendaDate(id){
 if(!canOperate())return;
 const input=document.querySelector(`[data-agenda-date="${CSS.escape(String(id))}"]`);
 const value=input?.value||'';
 const scheduled_at=value?new Date(value).toISOString():null;
 const res=await supabase.from('matches').update({scheduled_at}).eq('id',id).eq('competition_id',state.competition.id);
 if(res.error)return toast('Não foi possível salvar a data: '+res.error.message,'error');
 const match=state.matches.find(m=>String(m.id)===String(id));if(match)match.scheduled_at=scheduled_at;
 toast('Data e horário atualizados.','ok');
}
function openPhaseModal(){if(!guardClosedCompetition('a configuração das fases'))return;
  if(!canOperate())return;
  const standings=calcStandings().slice(0,8);
  document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="phaseModal"><div class="modalbox config-modal"><button class="close" data-close>×</button><div class="eyebrow">2ª FASE</div><h2>Criar fase eliminatória</h2><p class="muted">A configuração abaixo segue o modelo da competição: quartas 1º×8º, 2º×7º, 3º×6º e 4º×5º; depois semifinal e final pelos vencedores.</p><label>Nome da fase<input id="phaseName" value="2ª Fase" placeholder="Ex.: 2ª Fase"></label><label>Definir fase<select id="phaseType"><option value="quartas">Quartas de Final</option><option value="semifinal">Semifinal</option><option value="final">Final</option></select></label><label>Forma de disputa<select id="phaseFormat"><option value="general_1_8">Classificação geral — 1º × 8º, 2º × 7º, 3º × 6º, 4º × 5º</option><option value="general_1_4">Classificação geral — 1º × 4º e 2º × 3º</option><option value="group_qualifiers">Classificados por grupo — cruzar posições dos grupos</option><option value="group_cross_1_4">Quartas entre Grupo A e B — 1ºA×4ºB, 2ºA×3ºB, 3ºA×2ºB, 4ºA×1ºB</option><option value="winners_qf">Vencedores das Quartas — Jogo 1 × Jogo 4 e Jogo 2 × Jogo 3</option><option value="winners_qf_13_24">Semifinal — Vencedor Jogo 01 × Jogo 03; Vencedor Jogo 02 × Jogo 04</option><option value="winner_semi">Vencedores das Semifinais — Jogo 1 × Jogo 2</option></select></label><label>Quantidade de classificados por grupo<input id="phaseQualifiers" type="number" min="1" max="32" value="${Number((state.competition?.phases||[]).find(p=>p?.type==='classificatoria')?.qualifiers_per_group)||2}"></label><label>Data/hora do primeiro jogo (opcional)<input id="phaseDate" type="datetime-local"></label><div class="grid2"><label>Intervalo entre jogos<input id="phaseInterval" type="number" min="1" max="720" value="2"></label><label>Unidade<select id="phaseIntervalUnit"><option value="hours">Horas</option><option value="days">Dias</option></select></label></div><div class="notice">Classificação geral disponível agora: <b>${standings.length}</b> equipe(s). Escolha a fórmula adequada ao número de classificados.</div><div class="modal-actions"><button class="secondary" data-close>Cancelar</button><button class="primary" data-phase-create>🏆 Criar jogos da fase</button></div></div></div>`);
}

async function createPhaseGames(){
  if(!canOperate())return;
  const phaseName=document.querySelector('#phaseName')?.value.trim()||'2ª Fase';
  const phaseType=document.querySelector('#phaseType')?.value||'quartas';
  const format=document.querySelector('#phaseFormat')?.value||({quartas:'general_1_8',semifinal:'winners_qf_13_24',final:'winner_semi'}[phaseType]||'general_1_8');
  const already=state.matches.some(m=>m.competition_id===state.competition.id&&m.phase_type===phaseType);
  if(already)return toast(`Já existem jogos cadastrados para ${roundLabel(phaseType)} nesta competição.`,`error`);
  const dt=document.querySelector('#phaseDate')?.value||'';
  let phaseCursor=dt?new Date(dt):null;
  if(dt&&Number.isNaN(phaseCursor.getTime()))return toast('Data e horário inicial inválidos.','error');
  const phaseInterval=Math.max(1,Number(document.querySelector('#phaseInterval')?.value)||2);
  const phaseIntervalUnit=document.querySelector('#phaseIntervalUnit')?.value||'hours';
  const standings=calcStandings();
  const base={competition_id:state.competition.id,phase_name:phaseName,phase_type:phaseType,status:'agendado',home_score:0,away_score:0};
  let pairs=[];
  if(format==='general_1_8'){
    if(standings.length<8)return toast('São necessárias pelo menos 8 equipes classificadas para montar 1º×8º, 2º×7º, 3º×6º e 4º×5º.','error');
    pairs=[
      {h:standings[0].team.id,a:standings[7].team.id,hs:'1º Classificado Geral',as:'8º Classificado Geral'},
      {h:standings[1].team.id,a:standings[6].team.id,hs:'2º Classificado Geral',as:'7º Classificado Geral'},
      {h:standings[2].team.id,a:standings[5].team.id,hs:'3º Classificado Geral',as:'6º Classificado Geral'},
      {h:standings[3].team.id,a:standings[4].team.id,hs:'4º Classificado Geral',as:'5º Classificado Geral'}
    ];
  }else if(format==='general_1_4'){
    if(standings.length<4)return toast('São necessárias pelo menos 4 equipes classificadas para montar 1º×4º e 2º×3º.','error');
    pairs=[{h:standings[0].team.id,a:standings[3].team.id,hs:'1º Classificado Geral',as:'4º Classificado Geral'},{h:standings[1].team.id,a:standings[2].team.id,hs:'2º Classificado Geral',as:'3º Classificado Geral'}];
  }else if(format==='group_qualifiers'){
    const q=Math.max(1,Math.min(32,Number(document.querySelector('#phaseQualifiers')?.value)||2));const groups=state.groups.slice().sort((a,b)=>a.position-b.position);const qualified=groups.map(g=>({g,rows:calcStandings(state.teams.filter(t=>String(t.group_id)===String(g.id)).map(t=>t.id)).slice(0,q)})).filter(x=>x.rows.length);if(qualified.length<2)return toast('São necessários pelo menos dois grupos com equipes classificadas.','error');const max=Math.min(...qualified.map(x=>x.rows.length));for(let pos=0;pos<max;pos++)for(let gi=0;gi<qualified.length;gi++)for(let gj=gi+1;gj<qualified.length;gj++)if(qualified[gi].rows[pos]&&qualified[gj].rows[pos])pairs.push({h:qualified[gi].rows[pos].team.id,a:qualified[gj].rows[pos].team.id,hs:`${pos+1}º ${qualified[gi].g.name}`,as:`${pos+1}º ${qualified[gj].g.name}`});if(!pairs.length)return toast('Não foi possível montar confrontos entre os grupos.','error');
  }else if(format==='group_cross_1_4'){
    const groups=state.groups.slice().sort((a,b)=>Number(a.position||0)-Number(b.position||0));
    if(groups.length<2)return toast('Cadastre pelo menos dois grupos para cruzar Grupo A e Grupo B.','error');
    const groupA=groups[0],groupB=groups[1];
    const teamsA=state.teams.filter(t=>String(t.group_id)===String(groupA.id));
    const teamsB=state.teams.filter(t=>String(t.group_id)===String(groupB.id));
    if(teamsA.length<4||teamsB.length<4)return toast('Cada um dos dois primeiros grupos precisa ter pelo menos 4 equipes.','error');
    pairs=[
      {hs:`1º ${groupA.name}`,as:`4º ${groupB.name}`},
      {hs:`2º ${groupA.name}`,as:`3º ${groupB.name}`},
      {hs:`3º ${groupA.name}`,as:`2º ${groupB.name}`},
      {hs:`4º ${groupA.name}`,as:`1º ${groupB.name}`}
    ];
  }else if(format==='winners_qf'){
    const qf=state.matches.filter(m=>m.competition_id===state.competition.id&&m.phase_type==='quartas').sort((a,b)=>(a.bracket_order||0)-(b.bracket_order||0));
    if(qf.length<4)return toast('Crie primeiro as 4 partidas das Quartas de Final.','error');
    pairs=[{hm:qf[0].id,am:qf[3].id,hs:'Vencedor Jogo 01',as:'Vencedor Jogo 04'},{hm:qf[1].id,am:qf[2].id,hs:'Vencedor Jogo 02',as:'Vencedor Jogo 03'}];
  }else if(format==='winners_qf_13_24'){
    const qf=state.matches.filter(m=>m.competition_id===state.competition.id&&m.phase_type==='quartas').sort((a,b)=>(a.bracket_order||0)-(b.bracket_order||0));
    if(qf.length<4)return toast('Crie primeiro as 4 partidas das Quartas de Final.','error');
    pairs=[
      {hm:qf[0].id,am:qf[2].id,hs:'Vencedor Jogo 01',as:'Vencedor Jogo 03'},
      {hm:qf[1].id,am:qf[3].id,hs:'Vencedor Jogo 02',as:'Vencedor Jogo 04'}
    ];
  }else{
    const semi=state.matches.filter(m=>m.competition_id===state.competition.id&&m.phase_type==='semifinal').sort((a,b)=>(a.bracket_order||0)-(b.bracket_order||0));
    if(semi.length<2)return toast('Crie primeiro as 2 partidas da Semifinal.','error');
    pairs=[
      {hm:semi[0].id,am:semi[1].id,hs:'Vencedor Semifinal 1',as:'Vencedor Semifinal 2',kind:'final'},
      {hm:semi[0].id,am:semi[1].id,hs:'Perdedor Semifinal 1',as:'Perdedor Semifinal 2',kind:'terceiro'}
    ];
  }
  const rows=pairs.map((x,i)=>{const scheduled_at=phaseCursor?phaseCursor.toISOString():null;if(phaseCursor)phaseCursor=nextScheduledDate(phaseCursor,phaseInterval,phaseIntervalUnit,'any');return {...base,scheduled_at,bracket_order:i+1,home_team_id:phaseType==='quartas'?null:(x.h||null),away_team_id:phaseType==='quartas'?null:(x.a||null),home_source:x.hs,away_source:x.as,source_home_match_id:x.hm||null,source_away_match_id:x.am||null,phase_name:x.kind==='terceiro'?'3º Lugar':base.phase_name};});
  if(!(await askConfirm(`Criar ${rows.length} jogo(s) de ${roundLabel(phaseType)}?`)))return;
  const res=await supabase.from('matches').insert(rows);
  if(res.error)return toast(res.error.message,'error');
  document.querySelector('#phaseModal')?.remove();await load();toast(`${rows.length} jogo(s) de ${roundLabel(phaseType)} criado(s) com sucesso.`);
}

async function ensureFinalMatch(){
  if(!state.competition)return;
  const matches=state.matches.filter(m=>m.competition_id===state.competition.id);
  const semi=matches.filter(m=>m.phase_type==='semifinal').sort((a,b)=>(a.bracket_order||0)-(b.bracket_order||0));
  const finalExists=matches.some(m=>m.phase_type==='final' && Number(m.bracket_order||1)===1);
  if(semi.length<2 || finalExists)return;
  const row={
    competition_id:state.competition.id,
    phase_name:'Final',
    phase_type:'final',
    bracket_order:1,
    home_team_id:null,
    away_team_id:null,
    home_source:'Vencedor Semifinal 1',
    away_source:'Vencedor Semifinal 2',
    source_home_match_id:semi[0].id,
    source_away_match_id:semi[1].id,
    scheduled_at:null,
    status:'agendado',
    home_score:0,
    away_score:0
  };
  const res=await supabase.from('matches').insert(row).select().single();
  if(res.error){console.error('Não foi possível criar a Final automaticamente:',res.error);return;}
  state.matches.push(res.data);
}

async function ensureThirdPlaceMatch(){
  if(!state.competition)return;
  const matches=state.matches.filter(m=>m.competition_id===state.competition.id);
  const semi=matches.filter(m=>m.phase_type==='semifinal').sort((a,b)=>(a.bracket_order||0)-(b.bracket_order||0));
  const final=matches.find(m=>m.phase_type==='final' && Number(m.bracket_order||1)===1);
  const thirdExists=matches.some(m=>m.phase_type==='final' && Number(m.bracket_order||0)===2);
  if(semi.length<2 || !final || thirdExists)return;
  const row={
    competition_id:state.competition.id,
    phase_name:'3º Lugar',
    phase_type:'final',
    bracket_order:2,
    home_team_id:null,
    away_team_id:null,
    home_source:'Perdedor Semifinal 1',
    away_source:'Perdedor Semifinal 2',
    source_home_match_id:semi[0].id,
    source_away_match_id:semi[1].id,
    scheduled_at:final.scheduled_at||null,
    status:'agendado',
    home_score:0,
    away_score:0
  };
  const res=await supabase.from('matches').insert(row).select().single();
  if(res.error){console.error('Não foi possível criar a disputa de 3º lugar:',res.error);return;}
  state.matches.push(res.data);
}

async function syncKnockoutBracket(){
  if(!state.competition||!state.matches.length)return;
  const matches=state.matches;
  const classificatoria=matches.filter(m=>m.competition_id===state.competition.id&&(!m.phase_type||m.phase_type==='classificatoria'));
  // Não define equipes das fases seguintes com classificação provisória.
  // Todos os jogos classificatórios precisam estar encerrados.
  const classificatoriaConcluida=classificatoria.length>0&&classificatoria.every(m=>m.status==='encerrado');
  const qf=matches.filter(m=>m.competition_id===state.competition.id&&m.phase_type==='quartas').sort((a,b)=>(a.bracket_order||0)-(b.bracket_order||0));
  const standings=classificatoriaConcluida?calcStandings():[];
  const rankingPairs=[
    [standings[0]?.team?.id||null,standings[7]?.team?.id||null],
    [standings[1]?.team?.id||null,standings[6]?.team?.id||null],
    [standings[2]?.team?.id||null,standings[5]?.team?.id||null],
    [standings[3]?.team?.id||null,standings[4]?.team?.id||null]
  ];
  const resolveSeed=source=>{
    const label=String(source||'').trim();
    const groupMatch=label.match(/^(\d+)[ºª]?\s+(.+)$/i);
    if(!groupMatch)return null;
    const position=Number(groupMatch[1]);
    const groupName=groupMatch[2].trim();
    if(/grupo/i.test(groupName)){
      const group=state.groups.find(g=>String(g.name||'').toLocaleLowerCase('pt-BR')===groupName.toLocaleLowerCase('pt-BR'));
      if(!group)return null;
      return calcStandings(state.teams.filter(t=>String(t.group_id)===String(group.id)).map(t=>t.id))[position-1]?.team?.id||null;
    }
    if(/classificado geral/i.test(groupName))return standings[position-1]?.team?.id||null;
    return null;
  };
  const updates=[];
  for(const m of qf){
    if(m.status!=='agendado')continue;
    let nextHome=null,nextAway=null;
    if(classificatoriaConcluida){
      const pair=rankingPairs[Math.max(0,Number(m.bracket_order||1)-1)]||[];
      nextHome=resolveSeed(m.home_source)||pair[0]||null;
      nextAway=resolveSeed(m.away_source)||pair[1]||null;
    }
    // Enquanto houver jogos classificatórios pendentes, deixa os confrontos como A definir.
    if(String(m.home_team_id||'')!==String(nextHome||'')||String(m.away_team_id||'')!==String(nextAway||'')){
      m.home_team_id=nextHome;m.away_team_id=nextAway;
      updates.push({id:m.id,home_team_id:nextHome,away_team_id:nextAway});
    }
  }
  const winnerOf=id=>{
    const m=matches.find(x=>String(x.id)===String(id));
    if(!m||m.status!=='encerrado'||m.home_score===m.away_score)return null;
    return Number(m.home_score)>Number(m.away_score)?m.home_team_id:m.away_team_id;
  };
  const loserOf=id=>{
    const m=matches.find(x=>String(x.id)===String(id));
    if(!m||m.status!=='encerrado'||m.home_score===m.away_score)return null;
    return Number(m.home_score)>Number(m.away_score)?m.away_team_id:m.home_team_id;
  };
  for(const m of matches.filter(x=>x.competition_id===state.competition.id&&(x.phase_type==='semifinal'||x.phase_type==='final'))){
    if(m.status!=='agendado')continue;
    const isThirdPlace=Number(m.bracket_order||1)===2 && m.phase_type==='final';
    const resolve=isThirdPlace?loserOf:winnerOf;
    const nextHome=m.source_home_match_id?resolve(m.source_home_match_id):m.home_team_id||null;
    const nextAway=m.source_away_match_id?resolve(m.source_away_match_id):m.away_team_id||null;
    const homeReady=!m.source_home_match_id||!!nextHome;
    const awayReady=!m.source_away_match_id||!!nextAway;
    const finalHome=homeReady?nextHome:null;
    const finalAway=awayReady?nextAway:null;
    if(String(m.home_team_id||'')!==String(finalHome||'')||String(m.away_team_id||'')!==String(finalAway||'')){
      m.home_team_id=finalHome;m.away_team_id=finalAway;
      updates.push({id:m.id,home_team_id:finalHome,away_team_id:finalAway});
    }
  }
  for(const u of updates){
    const {error}=await supabase.from('matches').update({home_team_id:u.home_team_id,away_team_id:u.away_team_id}).eq('id',u.id);
    if(error)console.warn('Não foi possível atualizar o confronto automaticamente:',error.message);
  }
}
async function resolvePhaseMatches(){
  await syncKnockoutBracket();
}

function calcStandings(teamIds=null){const rows=state.teams.filter(t=>!teamIds||teamIds.includes(t.id)).map(t=>({team:t,j:0,v:0,e:0,d:0,gp:0,gc:0,pts:0,live:[]}));const map=new Map(rows.map(r=>[r.team.id,r]));state.matches.filter(m=>(m.status==='encerrado'||m.status==='ao_vivo')&&(!m.phase_type||m.phase_type==='classificatoria')).forEach(m=>{const h=map.get(m.home_team_id),a=map.get(m.away_team_id);if(!h||!a)return;const hs=Number(m.home_score)||0,as=Number(m.away_score)||0;h.j++;a.j++;h.gp+=hs;h.gc+=as;a.gp+=as;a.gc+=hs;if(m.status==='ao_vivo'){h.live.push({home:true,hs,as,id:m.id});a.live.push({home:false,hs,as,id:m.id})}if(hs>as){h.v++;h.pts+=3;a.d++}else if(hs<as){a.v++;a.pts+=3;h.d++}else{h.e++;a.e++;h.pts++;a.pts++}});return rows.sort((a,b)=>b.pts-a.pts||(b.gp-b.gc)-(a.gp-a.gc)||b.gp-a.gp||a.team.name.localeCompare(b.team.name,'pt-BR'))}
function standingsTable(rows){const liveCount=rows.reduce((n,r)=>n+(r.live||[]).length,0);return `<div class="tablewrap"><table><tr><th>#</th><th>Equipe / placar ao vivo</th><th>J</th><th>V</th><th>E</th><th>D</th><th>GP</th><th>GC</th><th>SG</th><th>Pts</th></tr>${rows.map((r,i)=>`<tr><td><b>${i+1}</b></td><td>${flag(r.team.name)} ${esc(r.team.name)}${(r.live||[]).map(l=>` <span class="live-standings-score" title="Placar ao vivo">🔴 <b>${l.home?l.hs:l.as} x ${l.home?l.as:l.hs}</b></span>`).join('')}</td><td>${r.j}</td><td>${r.v}</td><td>${r.e}</td><td>${r.d}</td><td>${r.gp}</td><td>${r.gc}</td><td>${r.gp-r.gc}</td><td><b>${r.pts}</b>${(r.live||[]).length?'<small class="provisional-points">* provisório</small>':''}</td></tr>`).join('')}</table></div>${liveCount?'<p class="muted" style="margin-top:10px">🔴 Placar e classificação provisórios durante a partida; o placar ao vivo desaparece quando o jogo for encerrado.</p>':''}`}
function classificationTabs(active){return `<div class="class-tabs"><button class="${active==='grupo'?'active':''}" data-classification="grupo">Classificação por grupo</button><button class="${active==='geral'?'active':''}" data-classification="geral">Classificação geral</button></div>`}
function groupStandingsView(){const groups=state.groups.slice().sort((a,b)=>a.position-b.position).filter(g=>g.position <= (state.competition?.group_count||2));return `<section class="panel"><div class="panelhead"><div><h2>Classificação por grupo</h2><p class="muted"></p></div>${canOperate()?'<button class="primary" data-configure-competition>⚙️ Configurar grupos e fases</button>':''}</div>${classificationTabs('grupo')}${groups.map(g=>{const teams=state.teams.filter(t=>t.group_id===g.id);return `<div class="panel group-box"><h3>${esc(g.name)}</h3>${teams.length?standingsTable(calcStandings(teams.map(t=>t.id))):'<div class="empty">Nenhuma equipe neste grupo.</div>'}</div>`}).join('')}</section>`}
function classificationView(active='geral'){return active==='grupo'?groupStandingsView():standingsView()}
function openCompetitionConfig(){if(!canOperate())return;const c=state.competition||{}, phases=Array.isArray(c.phases)&&c.phases.length?c.phases:[{name:'Classificatória',type:'classificatoria'}];document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="competitionConfigModal"><div class="modalbox config-modal"><button class="close" data-close>×</button><div class="eyebrow">CAMPEONATO</div><h2>Configurar grupos e fases</h2><label>Quantidade de grupos<select id="cfgGroupCount">${[1,2,3,4,5,6,7,8].map(n=>`<option value="${n}" ${Number(c.group_count||2)===n?'selected':''}>${n}</option>`).join('')}</select></label><div class="phase-head"><b>Fases</b><button class="secondary" data-phase-add>+ Adicionar fase</button></div><div id="phaseList">${phases.map((p,i)=>phaseRow(p,i)).join('')}</div><div class="modal-actions"><button class="secondary" data-close>Cancelar</button><button class="primary" data-phase-save>Salvar configuração</button></div></div></div>`)}
function phaseRow(p,i){return `<div class="phase-row" data-phase-row><input data-phase-name value="${esc(p.name||'Fase '+(i+1))}" placeholder="Nome da fase"><select data-phase-type><option value="classificatoria" ${p.type==='classificatoria'?'selected':''}>Classificatória</option><option value="mata-mata" ${p.type==='mata-mata'?'selected':''}>Mata-mata</option></select><button class="smallbtn" data-phase-remove>Excluir</button></div>`}
async function saveCompetitionConfig(){if(!canOperate())return;const rows=[...document.querySelectorAll('[data-phase-row]')];const phases=rows.map((r,i)=>({name:r.querySelector('[data-phase-name]').value.trim()||`Fase ${i+1}`,type:r.querySelector('[data-phase-type]').value}));if(!phases.length)return toast('Inclua pelo menos uma fase.','error');const {error}=await supabase.from('competitions').update({group_count:Number(document.querySelector('#cfgGroupCount').value),phases}).eq('id',state.competition.id);if(error)return toast(error.message,'error');document.querySelector('#competitionConfigModal')?.remove();await load();toast('Configuração do campeonato salva.');}
function sponsorsView(){return `<section class="panel"><div class="panelhead"><div><h2>Patrocinadores</h2><p class="muted">Parceiros oficiais da competição.</p></div>${canOperate()?'<button class="primary" data-sponsor-new>+ Incluir patrocinador</button>':''}</div><div class="flags">${state.sponsors.filter(s=>s.active).sort((a,b)=>a.sort_order-b.sort_order).map(s=>`<div class="sponsor-card">${s.logo_url?`<img src="${esc(s.logo_url)}" alt="${esc(s.name)}">`:''}<b>${esc(s.name)}</b>${s.website?`<a href="${esc(s.website)}" target="_blank">Site</a>`:''}${canOperate()?`<button class="smallbtn" data-sponsor-edit="${s.id}">Alterar</button><button class="smallbtn" data-sponsor-delete="${s.id}">Excluir</button>`:''}</div>`).join('')}</div></section>`}

function moneyBRL(value){return Number(value||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}

function ensureFinanceCompactRowsV145(){
  if(document.getElementById('financeCompactRowsV145'))return;
  const st=document.createElement('style');
  st.id='financeCompactRowsV145';
  st.textContent=`
    .finance-report-block{margin-top:10px!important}
    .finance-report-table{width:100%!important;min-width:0!important;table-layout:fixed!important;border-collapse:collapse!important}
    .finance-report-table th,.finance-report-table td{padding:6px 7px!important;font-size:12px!important;line-height:1.2!important;vertical-align:middle!important;height:auto!important;min-height:0!important}
    .finance-report-table tbody tr{height:auto!important;min-height:0!important}
    .finance-report-table th{text-align:left;white-space:nowrap}
    .finance-actions-col{white-space:nowrap!important}
    .finance-actions-col .smallbtn{padding:5px 8px!important;font-size:11px!important;margin:1px!important}
    .finance-report-table td:first-child,.finance-report-table td:last-child{white-space:nowrap}
    .finance-report-table td:nth-child(2),.finance-report-table td:nth-child(3){overflow-wrap:anywhere}
    @media(max-width:700px){.finance-report-table th,.finance-report-table td{padding:5px 4px!important;font-size:10.5px!important;line-height:1.15!important}}
  `;
  document.head.appendChild(st);
}

function ensureFinanceActionsVisibleV155(){
  if(document.getElementById('financeActionsVisibleV155'))return;
  const st=document.createElement('style');st.id='financeActionsVisibleV155';
  st.textContent=`#financeReportTables .finance-actions-col{display:table-cell!important;visibility:visible!important;opacity:1!important;width:28%!important;min-width:150px!important;white-space:nowrap!important;text-align:center!important}#financeReportTables .finance-actions-col button{display:inline-flex!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important}#financeReportTables table{table-layout:fixed!important;width:100%!important}#financeReportTables th.finance-actions-col,#financeReportTables td.finance-actions-col{position:static!important}`;
  document.head.appendChild(st);
}

function financeView(){
  if(!isAdmin())return `<section class="panel"><h2>Acesso restrito</h2><p class="muted">Somente o administrador pode consultar e administrar o financeiro da Copa.</p></section>`;
  const rows=state.financeEntries||[];
  const received=rows.filter(x=>x.entry_type==='income'&&(x.status||'settled')==='settled');
  const receivable=rows.filter(x=>x.entry_type==='receivable'&&(x.status||'pending')==='pending');
  const paid=rows.filter(x=>x.entry_type==='expense'&&(x.status||'settled')==='settled');
  const payable=rows.filter(x=>x.entry_type==='payable'&&(x.status||'pending')==='pending');
  const sum=list=>list.reduce((s,x)=>s+Number(x.amount||0),0);
  const receivedTotal=sum(received), receivableTotal=sum(receivable), paidTotal=sum(paid), payableTotal=sum(payable);
  const balance=receivedTotal-paidTotal, projected=balance+receivableTotal-payableTotal;
  const metric=(icon,label,value,tone,detail)=>`<div class="finance-summary-card" style="background:${tone.bg};border:1px solid ${tone.border};border-radius:12px;padding:10px 12px;min-width:0;box-shadow:0 1px 4px #102b1b0b"><div style="display:flex;align-items:center;gap:7px;color:${tone.color};font-weight:700;line-height:1.1"><span style="font-size:19px;line-height:1">${icon}</span><span>${label}</span></div><div style="font-size:clamp(18px,2vw,24px);font-weight:800;color:${tone.color};margin-top:6px;line-height:1.05;overflow-wrap:anywhere">${moneyBRL(value)}</div><div style="font-size:11px;color:#64748b;margin-top:3px;line-height:1.15">${detail}</div></div>`;
  const reportTable=(heading,list,empty,icon,tone)=>`<section class="finance-report-block" style="border:1px solid #e2e8e5;border-radius:12px;overflow:hidden;background:#fff;margin-top:12px"><div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;background:${tone.bg};border-bottom:1px solid ${tone.border}"><div style="font-weight:800;color:${tone.color};font-size:15px">${icon} ${heading}</div><div style="font-weight:800;color:${tone.color};font-size:13px">${list.length} lançamento(s) · ${moneyBRL(sum(list))}</div></div><div><table class="finance-report-table" style="width:100%;table-layout:fixed;border-collapse:collapse"><colgroup><col style="width:12%"><col style="width:27%"><col style="width:20%"><col style="width:13%"><col style="width:28%"></colgroup><thead><tr><th>Data</th><th>Descrição</th><th>Pagador / Favorecido</th><th>Valor</th><th class="finance-actions-col" style="display:table-cell!important;visibility:visible!important;width:28%;min-width:150px;text-align:center">Ações</th></tr></thead><tbody>${list.length?list.map(x=>`<tr><td>${esc(x.entry_date||'—').split('-').reverse().join('/')}</td><td><span>${esc(x.description||'—')}${x.category?` — ${esc(x.category)}`:''}</span></td><td>${esc(x.related_party||'—')}</td><td><span class="finance-print-money"><span class="finance-print-currency">R$</span><span class="finance-print-number">${Number(x.amount||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})}</span></span></td><td class="finance-actions-col" style="display:table-cell!important;visibility:visible!important;white-space:nowrap;text-align:center;min-width:150px"><button type="button" class="smallbtn" style="display:inline-flex!important;visibility:visible!important;opacity:1!important;padding:6px 9px;margin:2px;background:#e8f2ec;color:#145c38;border:1px solid #b8d5c3;border-radius:6px;font-weight:700" data-finance-edit="${x.id}">✏️ Alterar</button> <button type="button" class="smallbtn" style="display:inline-flex!important;visibility:visible!important;opacity:1!important;padding:6px 9px;margin:2px;background:#fff0ef;color:#a52d27;border:1px solid #edc4c0;border-radius:6px;font-weight:700" data-finance-delete="${x.id}">🗑️ Excluir</button></td></tr>`).join(''):`<tr><td colspan="5" style="padding:12px;text-align:center;color:#64748b">${empty}</td></tr>`}</tbody></table></div></section>`;
  return `<section style="max-width:1240px;margin:0 auto;padding:clamp(12px,2.5vw,28px);background:#fff;border:1px solid #e1eae4;border-radius:20px;box-shadow:0 8px 28px #123b2410">
  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:18px;flex-wrap:wrap;margin-bottom:22px"><div><div style="font-size:12px;letter-spacing:1.5px;font-weight:800;color:#138044;margin-bottom:7px">GESTÃO FINANCEIRA</div><h2 style="font-size:clamp(24px,3vw,32px);line-height:1.15;margin:0;color:#103b27">💰 Financeiro da Copa</h2><p style="margin:9px 0 0;color:#64748b;max-width:680px">Acompanhe patrocínios, receitas, compromissos e despesas da competição selecionada.</p></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="primary" type="button" data-finance-categories style="padding:12px 18px;border-radius:12px;font-weight:800;white-space:nowrap">⚙️ Categorias</button><button class="primary" data-finance-new style="padding:12px 18px;border-radius:12px;font-weight:800;white-space:nowrap">＋ Novo lançamento</button><button class="primary" type="button" data-finance-print style="padding:12px 18px;border-radius:12px;font-weight:800;white-space:nowrap">▤ Imprimir relatórios</button></div></div>
  <div id="financePrintSummary">
  <div style="background:linear-gradient(110deg,#075b35,#087b45);color:white;border-radius:14px;padding:13px 17px;font-size:17px;font-weight:800;margin-bottom:14px">▤ Resumo financeiro</div>
  <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:0">
  ${metric('↙','Recebidos',receivedTotal,{bg:'#eaf7ed',border:'#a9d8b2',color:'#176b35'},`${received.length} lançamento(s) confirmados`)}
  ${metric('◷','A receber',receivableTotal,{bg:'#edf6ff',border:'#b6d5f2',color:'#15518a'},`${receivable.length} valor(es) pendente(s)`)}
  ${metric('✓','Despesas pagas',paidTotal,{bg:'#f3f5f4',border:'#d8e0dc',color:'#475569'},`${paid.length} pagamento(s) realizado(s)`)}
  ${metric('↗','A pagar',payableTotal,{bg:'#fff0ef',border:'#f0c0bd',color:'#a52d27'},`${payable.length} conta(s) pendente(s)`)}
  ${metric('▣','Saldo projetado',projected,{bg:'#eef7f2',border:'#b9d9c6',color:'#145c38'},'Inclui valores a receber e contas a pagar')}
  ${metric('⚖','Saldo atual',balance,{bg:'#eaf7ed',border:'#a9d8b2',color:'#176b35'},'Recebidos menos despesas pagas')}
  </div>
  </div>
  <div style="display:flex;justify-content:flex-start;align-items:center;gap:12px;flex-wrap:wrap;margin:28px 0 8px;padding:13px 16px;background:#f0f4f3;border-radius:12px"><div style="font-size:19px;font-weight:800;color:#183b2b">▥ Relatórios financeiros</div></div>
  <div id="financeReportTables" data-finance-report-root>
  ${reportTable('Valores recebidos',received,'Nenhum valor recebido registrado.','🟢',{bg:'#eff8f0',border:'#d5ead8',color:'#176b35'})}
  ${reportTable('Valores a receber',receivable,'Nenhum valor pendente a receber.','🔵',{bg:'#eff6fd',border:'#d2e4f5',color:'#15518a'})}
  ${reportTable('Valores a pagar',payable,'Nenhuma conta pendente a pagar.','🔴',{bg:'#fff2f1',border:'#f3d6d3',color:'#a52d27'})}
  ${reportTable('Despesas pagas',paid,'Nenhuma despesa paga registrada.','⚪',{bg:'#f4f6f5',border:'#e0e6e2',color:'#475569'})}
  </div>
  <div style="margin-top:18px;padding:13px 15px;border-left:4px solid #16804a;background:#f5faf7;border-radius:8px;color:#52645a;font-size:13px;line-height:1.5"><b>Como o saldo é calculado:</b> saldo atual = recebidos − despesas pagas. Saldo projetado = saldo atual + valores a receber − valores a pagar. Os lançamentos são vinculados ao campeonato selecionado.</div>
  </section>`;
}
function printFinanceReports(){
  const root=document.querySelector('[data-finance-report-root]');
  const summary=document.querySelector('#financePrintSummary');
  if(!root){toast('Relatórios financeiros não encontrados.','error');return;}
  const w=window.open('','_blank');
  if(!w){toast('O navegador bloqueou a janela de impressão. Permita pop-ups para este site.','error');return;}
  const competition=state.competition?.name||'Campeonato';
  const styles=`<style>
    @page{size:A4 portrait;margin:8mm}
    *{box-sizing:border-box!important}
    html,body{display:block!important;width:100%!important;min-width:0!important;max-width:100%!important;margin:0!important;padding:0!important;overflow:visible!important}
    body{font-family:Arial,Helvetica,sans-serif!important;color:#1f2937;font-size:10pt;line-height:1.35}
    .print-page{display:block!important;width:100%!important;min-width:0!important;max-width:100%!important;margin:0!important;padding:0!important;transform:none!important;zoom:1!important}
    h1{font-size:19pt;color:#103b27;margin:0 0 2px;line-height:1.05!important}
    .subtitle{font-size:10pt;color:#52645a;margin:0 0 7px!important;line-height:1.1!important}
    #finance-print-action{margin:0 0 6px!important;padding:6px 10px!important}
    #financePrintSummary{display:block;width:100%;margin:0 0 9px!important}
    #financePrintSummary>div:first-child{padding:5px 9px!important;font-size:12pt!important;line-height:1.05!important;margin-bottom:5px!important;border-radius:7px!important}
    #financePrintSummary>div:nth-child(2){display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:5px!important;margin-top:0!important}
    #financePrintSummary .finance-summary-card{padding:5px 8px!important;border-radius:7px!important;box-shadow:none!important;min-height:0!important;height:auto!important}
    #financePrintSummary .finance-summary-card>div:first-child{font-size:8.5pt!important;line-height:1.05!important;gap:5px!important}
    #financePrintSummary .finance-summary-card>div:first-child span:first-child{font-size:14px!important;line-height:1!important}
    #financePrintSummary .finance-summary-card>div:nth-child(2){font-size:12pt!important;margin-top:3px!important;line-height:1!important}
    #financePrintSummary .finance-summary-card>div:last-child{font-size:7pt!important;line-height:1.05!important;margin-top:2px!important}
    .finance-report-block{width:100%;max-width:100%;margin:0 0 13px;border:1px solid #d8e2dc;border-radius:7px;overflow:hidden;break-inside:avoid}
    .finance-report-block>div:first-child{padding:9px 11px!important}
    .finance-report-block>div:first-child>div:first-child{font-size:11pt!important}
    .finance-report-block>div:first-child>div:last-child{font-size:9.5pt!important}
    .finance-actions-col{display:none!important}
    .finance-report-table{width:100%!important;min-width:0!important;max-width:100%!important;border-collapse:collapse!important;table-layout:fixed!important}
    .finance-report-table th,.finance-report-table td{border-bottom:1px solid #e1e7e3;padding:8px 9px!important;font-size:9.5pt!important;line-height:1.3!important;vertical-align:middle!important;height:auto!important;min-height:0!important}
    .finance-report-table th{background:#f3f7f4;text-align:left;font-size:9pt!important}
    .finance-report-table tr{height:auto!important;min-height:0!important;break-inside:avoid}
    .finance-report-table td:nth-child(1),.finance-report-table td:nth-child(4){white-space:nowrap}
    .finance-report-table th:nth-child(4){text-align:right!important}
    .finance-report-table td:nth-child(4){text-align:initial!important;padding-left:9px!important;padding-right:14px!important}
    .finance-print-money{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:8px!important;width:100%!important;white-space:nowrap!important;font-weight:700!important;font-variant-numeric:tabular-nums!important}
    .finance-print-currency{flex:0 0 auto!important;text-align:left!important}
    .finance-print-number{flex:1 1 auto!important;text-align:right!important}
    .finance-report-table td:nth-child(2),.finance-report-table td:nth-child(3){overflow-wrap:anywhere}
    #finance-print-action{border:0;background:#087344;color:#fff;padding:10px 16px;border-radius:7px;font-size:11pt;font-weight:bold;margin:0 0 14px}
    #financePrintSummary,#financePrintSummary>div,.finance-report-block,.finance-report-table{max-width:none!important}
    @media screen{
      html,body{width:100%!important;min-width:0!important;max-width:100%!important}
      .print-page{width:100%!important;min-width:0!important;max-width:100%!important}
    }
    @media print{
      html,body{width:100%!important;min-width:0!important;max-width:100%!important;margin:0!important;padding:0!important;overflow:visible!important}
      .print-page{width:100%!important;min-width:0!important;max-width:100%!important;margin:0!important;padding:0!important}
      #finance-print-action{display:none!important}
      #financePrintSummary{width:100%!important;display:block!important}
      #financePrintSummary>div:nth-child(2){display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:5px!important}
      #financePrintSummary .finance-summary-card{padding:5px 8px!important;min-height:0!important}
      .finance-report-block{width:100%!important;break-inside:auto!important;page-break-inside:auto!important}
      .finance-report-table{width:100%!important;table-layout:fixed!important}
      .finance-report-table tr{break-inside:avoid!important;page-break-inside:avoid!important}
    }
  </style>`;
  // Monta uma cópia exclusiva para impressão e remove as ações do relatório.
  // A tela original permanece intacta, com Alterar e Excluir disponíveis ao administrador.
  const printRoot=document.createElement('div');
  printRoot.innerHTML=root.innerHTML;
  printRoot.querySelectorAll('.finance-actions-col').forEach(cell=>cell.remove());
  printRoot.querySelectorAll('.finance-report-table colgroup').forEach(group=>{
    const cols=[...group.querySelectorAll('col')];
    if(cols.length>4)cols.slice(4).forEach(col=>col.remove());
    // Redistribui toda a largura útil após retirar a coluna Ações:
    // Data 11%, Descrição 24%, Pagador/Favorecido 41%, Valor 24%.
    const widths=['11%','24%','41%','24%'];
    [...group.querySelectorAll('col')].forEach((col,index)=>{
      if(widths[index])col.style.width=widths[index];
    });
  });
  printRoot.querySelectorAll('.finance-report-table td[colspan]').forEach(cell=>{
    if(Number(cell.getAttribute('colspan'))>4)cell.setAttribute('colspan','4');
  });
  w.document.open();
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Relatório Financeiro</title>${styles}</head><body><div class="print-page"><button id="finance-print-action" onclick="window.print()">Imprimir / Salvar PDF</button><h1>Financeiro da Copa</h1><p class="subtitle">${esc(competition)}</p>${summary?summary.innerHTML:''}${printRoot.innerHTML}</div></body></html>`);
  w.document.close();
  w.focus();
}


const DEFAULT_FINANCE_CATEGORIES=['Patrocínio','Doação','Inscrição','Material esportivo','Arbitragem','Alimentação','Premiação','Estrutura','Transporte','Outros'];
function financeCategoryNames(){
  const custom=(state.financeCategories||[]).map(x=>String(x.name||'').trim()).filter(Boolean);
  return [...new Set([...DEFAULT_FINANCE_CATEGORIES,...custom])].sort((a,b)=>a.localeCompare(b,'pt-BR'));
}
function financeCategoriesModal(){
  if(!isAdmin())return;
  const rows=(state.financeCategories||[]).map(c=>`<tr><td style="padding:9px;border-bottom:1px solid #e5e7eb">${esc(c.name)}</td><td style="padding:9px;border-bottom:1px solid #e5e7eb;text-align:right;white-space:nowrap"><button class="smallbtn" data-fin-cat-edit="${c.id}">✏️ Alterar</button> <button class="smallbtn" data-fin-cat-delete="${c.id}" style="color:#a52d27">🗑️ Excluir</button></td></tr>`).join('');
  document.querySelector('#financeCategoryModal')?.remove();
  document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="financeCategoryModal"><div class="modalbox"><button class="close" data-close>×</button><div class="eyebrow">FINANCEIRO DA COPA</div><h2>Categorias financeiras</h2><p class="muted">Inclua, altere ou exclua categorias utilizadas nos lançamentos desta Copa.</p><label>Nome da nova categoria<input id="finCategoryName" maxlength="80" placeholder="Digite o nome da categoria"></label><div class="modal-actions"><button class="primary" data-fin-cat-add>＋ Incluir categoria</button></div><div style="max-height:45vh;overflow:auto;margin-top:14px"><table style="width:100%;border-collapse:collapse"><thead><tr><th style="text-align:left;padding:8px">Categoria</th><th style="text-align:right;padding:8px">Ações</th></tr></thead><tbody>${rows||'<tr><td colspan="2" style="padding:12px;text-align:center">Nenhuma categoria personalizada.</td></tr>'}</tbody></table></div><div class="modal-actions"><button class="secondary" data-close>Fechar</button></div></div></div>`);
}
async function saveFinanceCategory(id=''){if(!guardClosedCompetition('a alteração do Financeiro da Copa'))return;
  if(!isAdmin())return;
  const input=document.querySelector('#finCategoryName');
  const name=String(input?.value||'').trim();
  if(!name)return toast('Informe o nome da categoria.','error');
  if(name.length>80)return toast('O nome pode ter no máximo 80 caracteres.','error');
  const current=(state.financeCategories||[]).find(x=>String(x.id)===String(id));
  if(financeCategoryNames().some(n=>n.toLocaleLowerCase('pt-BR')===name.toLocaleLowerCase('pt-BR')&&n.toLocaleLowerCase('pt-BR')!==String(current?.name||'').toLocaleLowerCase('pt-BR')))
    return toast('Essa categoria já existe.','error');
  const confirmed=await askConfirm(id?'Confirma alterar o nome desta categoria?':'Confirma incluir esta nova categoria?');
  if(!confirmed)return;
  const payload={competition_id:state.competition.id,name};
  const res=id
    ?await supabase.from('competition_finance_categories').update({name}).eq('id',id).eq('competition_id',state.competition.id)
    :await supabase.from('competition_finance_categories').insert(payload);
  if(res.error)return toast('Não foi possível salvar a categoria. Verifique se executou o SQL de criação da tabela: '+res.error.message,'error');
  const fc=await supabase.from('competition_finance_categories').select('*').eq('competition_id',state.competition.id).order('name',{ascending:true});
  if(fc.error)return toast(fc.error.message,'error');
  state.financeCategories=fc.data||[];
  financeCategoriesModal();toast(id?'Categoria alterada.':'Categoria incluída.');
}
async function editFinanceCategory(id){
  if(!isAdmin())return;
  const item=(state.financeCategories||[]).find(x=>String(x.id)===String(id));
  if(!item)return;
  const name=prompt('Informe o novo nome da categoria:',item.name);
  if(name===null)return;
  const input=document.querySelector('#finCategoryName');
  if(input)input.value=String(name).trim();
  await saveFinanceCategory(id);
}
async function deleteFinanceCategory(id){if(!guardClosedCompetition('a exclusão de categorias financeiras'))return;
  if(!isAdmin())return;
  const item=(state.financeCategories||[]).find(x=>String(x.id)===String(id));
  if(!item)return;
  const used=(state.financeEntries||[]).some(x=>String(x.category||'').toLocaleLowerCase('pt-BR')===String(item.name).toLocaleLowerCase('pt-BR'));
  if(used)return toast('Esta categoria está vinculada a lançamentos financeiros. Altere esses lançamentos antes de excluí-la.','error');
  if(!(await askConfirm(`Confirma excluir a categoria "${item.name}"?`)))return;
  const {error}=await supabase.from('competition_finance_categories').delete().eq('id',id).eq('competition_id',state.competition.id);
  if(error)return toast(error.message,'error');
  state.financeCategories=(state.financeCategories||[]).filter(x=>String(x.id)!==String(id));
  financeCategoriesModal();toast('Categoria excluída.');
}

function financeModal(id=''){if(!guardClosedCompetition('a alteração do Financeiro da Copa'))return;
  if(!isAdmin())return;
  const item=id?(state.financeEntries||[]).find(x=>String(x.id)===String(id)):null;
  const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'});
  const type=item?.entry_type||'income';
  const pending=item?.status==='pending';
  document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="financeModal"><div class="modalbox"><button class="close" data-close>×</button><div class="eyebrow">FINANCEIRO DA COPA</div><h2>${item?'Alterar lançamento':'Novo lançamento'}</h2>
  <label>Tipo<select id="finType"><option value="income" ${type==='income'?'selected':''}>Valor recebido</option><option value="receivable" ${type==='receivable'?'selected':''}>Valor a receber</option><option value="expense" ${type==='expense'?'selected':''}>Despesa paga</option><option value="payable" ${type==='payable'?'selected':''}>Conta a pagar</option></select></label>
  <label>Situação<select id="finStatus"><option value="settled" ${!pending?'selected':''}>Recebido / Pago</option><option value="pending" ${pending?'selected':''}>Pendente</option></select></label>
  <label>Categoria<select id="finCategory">${financeCategoryNames().map(name=>`<option value="${esc(name)}" ${item?.category===name?'selected':''}>${esc(name)}</option>`).join('')}</select></label>
  <label>Descrição<input id="finDescription" maxlength="180" value="${esc(item?.description||'')}" placeholder="Ex.: Patrocínio, aluguel do campo, arbitragem"></label>
  <label>Pagador ou favorecido<input id="finParty" maxlength="160" value="${esc(item?.related_party||'')}" placeholder="Nome da empresa ou pessoa"></label>
  <label>Data do lançamento<input id="finDate" type="date" value="${esc(item?.entry_date||today)}"></label>
  <label>Data de vencimento (para pendências)<input id="finDueDate" type="date" value="${esc(item?.due_date||'')}"></label>
  <label>Valor (R$)<input id="finAmount" type="number" min="0.01" step="0.01" value="${item?Number(item.amount).toFixed(2):''}" placeholder="0,00"></label>
  <label>Observações<textarea id="finNotes" rows="2" maxlength="1000">${esc(item?.notes||'')}</textarea></label>
  <div class="modal-actions"><button class="secondary" data-close>Cancelar</button><button class="primary" data-finance-save="${id}">Salvar lançamento</button></div></div></div>`);
}
async function saveFinanceEntry(id=''){if(!guardClosedCompetition('a gravação do Financeiro da Copa'))return;
  if(!isAdmin())return toast('Somente o administrador pode lançar valores.','error');
  const amount=Number(document.querySelector('#finAmount')?.value);
  const description=document.querySelector('#finDescription')?.value.trim();
  const entryDate=document.querySelector('#finDate')?.value;
  if(!description)return toast('Informe a descrição da movimentação.','error');
  if(!Number.isFinite(amount)||amount<=0)return toast('Informe um valor maior que zero.','error');
  if(!entryDate)return toast('Informe a data.','error');
  const entryType=document.querySelector('#finType').value; const status=(entryType==='income'||entryType==='expense')?'settled':document.querySelector('#finStatus').value; const row={competition_id:state.competition?.id,entry_type:entryType,status,due_date:document.querySelector('#finDueDate').value||null,settled_date:status==='settled'?entryDate:null,category:document.querySelector('#finCategory').value,description,related_party:document.querySelector('#finParty').value.trim()||null,entry_date:entryDate,amount,notes:document.querySelector('#finNotes').value.trim()||null,created_by:state.session.user.id};
  const answer=await askConfirm(id?'Confirma alterar este lançamento financeiro?':'Confirma registrar este lançamento financeiro?');
  if(!answer)return;
  const res=id?await supabase.from('competition_finance_entries').update(row).eq('id',id).eq('competition_id',state.competition.id):await supabase.from('competition_finance_entries').insert(row);
  if(res.error)return toast('Não foi possível salvar. Execute o SQL V133 no Supabase e aguarde a atualização do esquema: '+res.error.message,'error');
  document.querySelector('#financeModal')?.remove();
  const fr=await supabase.from('competition_finance_entries').select('*').eq('competition_id',state.competition.id).order('entry_date',{ascending:false}).order('created_at',{ascending:false});
  if(fr.error)return toast(fr.error.message,'error');
  state.financeEntries=fr.data||[];render();toast('Movimentação financeira salva.');
}
async function deleteFinanceEntry(id){if(!guardClosedCompetition('a exclusão do Financeiro da Copa'))return;
  if(!isAdmin())return;
  if(!(await askConfirm('Confirma excluir definitivamente este lançamento financeiro?')))return;
  const {error}=await supabase.from('competition_finance_entries').delete().eq('id',id).eq('competition_id',state.competition.id);
  if(error)return toast(error.message,'error');
  state.financeEntries=(state.financeEntries||[]).filter(x=>String(x.id)!==String(id));render();toast('Lançamento excluído.');
}
function votingWindow(){
  const startRaw=state.competition?.voting_start_at||'2026-12-09T00:00:00-03:00';
  const endRaw=state.competition?.voting_end_at||'2026-12-20T11:30:00-03:00';
  const start=new Date(startRaw), end=new Date(endRaw), now=new Date();
  const fmt=d=>d.toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
  if(now<start)return {open:false,phase:'before',start,end,label:`A votação abrirá em ${fmt(start)}.`};
  if(now>end)return {open:false,phase:'after',start,end,label:`A votação foi encerrada em ${fmt(end)}.`};
  return {open:true,phase:'open',start,end,label:`Votação aberta até ${fmt(end)}.`};
}
function localDateTimeInputValue(value){
  const d=new Date(value); if(Number.isNaN(d.getTime()))return '';
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).reduce((o,p)=>(o[p.type]=p.value,o),{});
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
function openVotingConfig(){
  if(!isAdmin())return toast('Somente o administrador pode alterar o período da votação.','error');
  const win=votingWindow();
  document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="votingConfigModal"><div class="modalbox config-modal"><button class="close" data-close>×</button><div class="eyebrow">VOTAÇÃO PÚBLICA</div><h2>Configurar período da votação</h2><p class="muted">O administrador pode definir ou alterar a data e o horário de abertura e encerramento.</p><label>Data e hora de início<input id="voteStartAt" type="datetime-local" value="${localDateTimeInputValue(win.start.toISOString())}"></label><label>Data e hora de encerramento<input id="voteEndAt" type="datetime-local" value="${localDateTimeInputValue(win.end.toISOString())}"></label><div class="notice">O horário utilizado pelo sistema é o horário de Brasília (UTC−3).</div><div class="modal-actions"><button class="secondary" data-close>Cancelar</button><button class="primary" data-voting-config-save>💾 Salvar período</button></div></div></div>`);
}
async function saveVotingConfig(){
  if(!isAdmin())return toast('Somente o administrador pode alterar o período da votação.','error');
  const startValue=document.querySelector('#voteStartAt')?.value||'', endValue=document.querySelector('#voteEndAt')?.value||'';
  if(!startValue||!endValue)return toast('Informe a data e hora de início e de encerramento.','error');
  const start=new Date(startValue), end=new Date(endValue);
  if(Number.isNaN(start.getTime())||Number.isNaN(end.getTime()))return toast('Data ou horário inválido.','error');
  if(end<=start)return toast('O encerramento deve ser posterior ao início da votação.','error');
  if(!await askConfirm('Confirma ALTERAR o período da votação?'))return;
  const {data,error}=await supabase.from('competitions').update({voting_start_at:start.toISOString(),voting_end_at:end.toISOString()}).eq('id',state.competition.id).select().single();
  if(error)return toast(error.message,'error');
  state.competition=data||{...state.competition,voting_start_at:start.toISOString(),voting_end_at:end.toISOString()};
  const idx=state.competitions.findIndex(c=>c.id===state.competition.id); if(idx>=0)state.competitions[idx]=state.competition;
  document.querySelector('#votingConfigModal')?.remove(); render(); toast('Período da votação alterado com sucesso.');
}
function syncVotingResetState(){
  const cid=state.competition?.id;
  if(!cid)return;
  const serverReset=String(state.competition?.voting_reset_at||'');
  if(!serverReset)return;
  const key=`ouro_prata_voting_reset_${cid}`;
  const localReset=localStorage.getItem(key)||'';
  if(localReset!==serverReset){
    localStorage.removeItem(`ouro_prata_vote_${cid}_campeonato`);
    localStorage.setItem(key,serverReset);
  }
}
async function resetPublicVoting(){
  if(!isAdmin())return toast('Somente o administrador pode zerar a votação.','error');
  if(!await askConfirm('ATENÇÃO: esta ação zerará a votação pública de Melhor atleta do campeonato e atualizará o relatório. Confirma?'))return;
  const res=await supabase.rpc('reset_championship_votes',{p_competition_id:state.competition.id});
  if(res.error)return toast(res.error.message||'Não foi possível zerar a votação.','error');
  const data=res.data||{};
  if(!data.ok)return toast(data.message||'Não foi possível zerar a votação.','error');
  localStorage.removeItem(voteLocalKey('campeonato'));
  state.publicVotes=(state.publicVotes||[]).filter(v=>v.vote_type!=='campeonato');
  const fresh=await supabase.from('competitions').select('*').eq('id',state.competition.id).single();
  if(!fresh.error&&fresh.data){
    state.competition=fresh.data;
    const idx=state.competitions.findIndex(c=>c.id===state.competition.id);
    if(idx>=0)state.competitions[idx]=fresh.data;
  }
  syncVotingResetState();
  render();
  toast(`Votação zerada com sucesso. ${Number(data.deleted||0)} voto(s) apagado(s).`,'ok');
}
function voteDeviceId(){
  const key='ouro_prata_voting_device_id';
  let id=localStorage.getItem(key)||'';
  if(!id){
    const m=document.cookie.match(/(?:^|; )ouro_prata_voting_device_id=([^;]+)/); id=m?decodeURIComponent(m[1]):'';
  }
  if(!id){id=(crypto?.randomUUID?crypto.randomUUID():`${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`);localStorage.setItem(key,id);document.cookie=`ouro_prata_voting_device_id=${encodeURIComponent(id)}; max-age=31536000; path=/; SameSite=Lax`}
  else{localStorage.setItem(key,id)}
  return id;
}
function voteLocalKey(type){return `ouro_prata_vote_${state.competition?.id||'sem'}_${type}`}
function localVote(type){return localStorage.getItem(voteLocalKey(type))||''}
function finalMatch(){return state.matches.find(m=>m.phase_type==='final'&&Number(m.bracket_order||1)===1)||state.matches.find(m=>m.phase_type==='final'&&m.phase_name!=='3º Lugar')||null}
function publicVoteCounts(type){const out={};(state.publicVotes||[]).filter(v=>v.vote_type===type).forEach(v=>out[v.player_id]=Number(v.total)||0);return out}
function publicVotingCandidates(type){
  if(type==='campeonato')return state.players.slice().sort((a,b)=>String(a.full_name||a.name||'').localeCompare(String(b.full_name||b.name||''),'pt-BR'));
  const fm=finalMatch(); if(!fm?.home_team_id||!fm?.away_team_id)return [];
  const tids=new Set([String(fm.home_team_id),String(fm.away_team_id)]);
  const lineupStatus=getCurrentSubstitutionStatusMap(fm.id);
  const admin=isAdmin();
  return state.players.filter(p=>{
    if(!tids.has(String(p.team_id)))return false;
    // Na votação da final, atletas ausentes também ficam ocultos para todos os perfis.
    const status=String(lineupStatus[String(p.id)]||'').trim().toLowerCase();
    return ['titular','reserva'].includes(status);
  }).sort((a,b)=>String(a.full_name||a.name||'').localeCompare(String(b.full_name||b.name||''),'pt-BR'));
}
function publicVoteSearchText(p){return [p.full_name,p.name,p.nickname,teamName(p.team_id)].filter(Boolean).join(' ').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'')}
function publicVoteCard(type,title,description){
  const win=votingWindow(), counts=publicVoteCounts(type), candidates=publicVotingCandidates(type), chosen=localVote(type);
  // Os nomes dos atletas só são exibidos durante o período oficial de votação.
  const admin=isAdmin();
  const adminAfterClose=admin&&win.phase==='after';
  const candidatesVisible=win.open||admin;
  const closed=!win.open||!!chosen;
  const disabled=closed?'disabled':'';
  const search=candidatesVisible&&candidates.length?`<div class="public-vote-search"><span class="public-vote-search-icon">🔎</span><input type="search" inputmode="search" autocomplete="off" placeholder="Buscar atleta, sobrenome ou time..." aria-label="Buscar atleta, sobrenome ou time" data-vote-search="${type}"><button type="button" class="public-vote-search-clear" data-vote-search-clear="${type}" title="Limpar busca">×</button></div>`:'';
  const list=(candidatesVisible?candidates:[]).map(p=>`<button class="public-vote-option ${chosen===String(p.id)?'selected':''}" data-public-vote="${p.id}" data-public-vote-type="${type}" data-vote-search-text="${esc(publicVoteSearchText(p))}" ${disabled}><span class="public-vote-player">${p.photo_url?`<img src="${esc(p.photo_url)}" alt="">`:flag(teamName(p.team_id))}<span><b>${esc(p.full_name||p.name||'Atleta')}</b><small>${esc(teamName(p.team_id)||'')} · ${esc(cat(p.category)||'')}</small></span></span><strong>${counts[p.id]||0}</strong></button>`).join('');
  const phaseNotice=!win.open&&!admin?`<div class="empty">${win.phase==='before'?'Os nomes dos atletas serão exibidos somente durante o período de votação.':'Votação encerrada. O resultado está disponível exclusivamente em Relatórios.'}</div>`:'';
  const totalVotes=Object.values(counts).reduce((a,b)=>a+b,0);
  const publicClosedNotice='';
  return `<div class="public-vote-card"><div class="public-vote-card-head"><div><span class="eyebrow">${type==='campeonato'?'🏆 CAMPEONATO':'🏅 FINAL'}</span><h3>${title}</h3><p class="muted">${description}</p></div>${win.open||admin?`<span class="tag">${totalVotes} voto(s)</span>`:''}</div>${!win.open&&!admin?phaseNotice:''}${!candidatesVisible?'':type==='final'&&!candidates.length?`<div class="empty">A votação da final ficará disponível quando as duas equipes da final estiverem definidas.</div>`:candidates.length?`${search}<div class="public-vote-search-empty empty" data-vote-search-empty="${type}" hidden>Nenhum atleta ou time encontrado.</div><div class="public-vote-list" data-vote-list="${type}">${list}</div>`:`<div class="empty">Nenhum atleta disponível para votação.</div>`}${win.open&&!admin?`<small class="public-vote-status">${chosen?'Seu voto nesta categoria já foi registrado.':win.label}</small>`:''}</div>`
}
function matchVotingView(){
  const admin=isAdmin();
  const configs=state.matchVotingConfigs||[];
  const votes=state.matchPublicVotes||[];
  const matches=state.matches.slice().sort((a,b)=>new Date(b.scheduled_at||0)-new Date(a.scheduled_at||0));
  const dt=v=>v?new Date(v).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}):'—';
  const panels=matches.map(m=>{
    const cfg=configs.find(c=>String(c.match_id)===String(m.id));
    const teams=[state.teams.find(t=>String(t.id)===String(m.home_team_id)),state.teams.find(t=>String(t.id)===String(m.away_team_id))].filter(Boolean);
    const now=Date.now(),start=cfg?.opens_at?new Date(cfg.opens_at).getTime():Infinity,end=cfg?.closes_at?new Date(cfg.closes_at).getTime():-Infinity;
    const open=!!cfg?.active&&now>=start&&now<=end;
    const phase=!cfg?'Ainda não configurada':now<start?'Aguardando abertura':now>end?'Encerrada':cfg.active?'Aberta':'Inativa';
    const finished=String(m.status||'').toLowerCase()==='encerrado';
    const adminAfterClose=admin&&!open&&phase==='Encerrada';
    const candidatesVisible=open||admin;
    const cards=teams.map(team=>{
      const matchLineupRows=(state.lineups||[]).filter(l=>String(l.match_id)===String(m.id));
      const lineupStatus=getCurrentSubstitutionStatusMap(m.id);
      // Somente atletas explicitamente marcados como Titular ou Reserva na súmula
      // podem receber votos. Ausente, Suspenso e atletas sem situação definida são bloqueados.
      const roster=state.players.filter(p=>{
        if(String(p.team_id)!==String(team.id))return false;
        // A ausência impede a exibição do atleta na votação, inclusive para o administrador.
        const status=String(lineupStatus[String(p.id)]||'').trim().toLowerCase();
        return ['titular','reserva'].includes(status);
      }).sort((a,b)=>String(a.full_name||a.name||'').localeCompare(String(b.full_name||b.name||''),'pt-BR'));
      const localKey=`ouro_prata_match_vote_${state.competition.id}_${m.id}_${team.id}`;
      const already=false; // Supabase é a fonte da verdade; após reset, aparelhos podem votar novamente.
      const teamVotes=votes.filter(v=>String(v.match_id)===String(m.id)&&String(v.team_id)===String(team.id)&&!isExplicitlyAbsentFromMatchVote(m.id,v.player_id));
      const countByPlayer={};teamVotes.forEach(v=>{countByPlayer[String(v.player_id)]=(countByPlayer[String(v.player_id)]||0)+1});
      const adminMode=adminAfterClose;
      const radioDisabled=admin||already||!open;
      const choices=(candidatesVisible?roster:[]).map(p=>`<label class="match-vote-player"><input type="radio" name="mv-${m.id}-${team.id}" value="${p.id}" ${radioDisabled?'disabled':''}><span>${p.nickname?`<b>${esc(p.nickname)}</b> — `:''}${esc(p.full_name||p.name||'Atleta')}</span><strong class="match-vote-count">${countByPlayer[String(p.id)]||0} voto(s)</strong></label>`).join('');
      const action=!admin&&open
        ? `<button class="primary" data-match-vote="${m.id}" data-match-vote-team="${team.id}" ${already||!roster.length?'disabled':''}>${already?'Voto já registrado':'Confirmar voto nesta equipe'}</button>`
        : '';
      const hiddenNotice='';
      return `<div class="match-vote-team"><h4>${flag(team.name)} ${esc(team.name)}</h4>${hiddenNotice}${candidatesVisible?(choices||'<p class="muted">Nenhum atleta apto para votação: confira a Súmula / Escalação e marque os atletas como Titular ou Reserva.</p>'):''}${candidatesVisible?action:''}${already&&!adminMode?'<small class="public-vote-status">Este aparelho já votou nesta equipe nesta partida.</small>':''}</div>`;
    }).join('');
    const matchTotal=votes.filter(v=>String(v.match_id)===String(m.id)&&!isExplicitlyAbsentFromMatchVote(m.id,v.player_id)).length;
    if(!open&&!admin){
      return '';
    }
    return `<article class="match-voting-card" id="match-voting-${m.id}"><div class="match-voting-head"><div><h3>${esc(teamName(m.home_team_id))} x ${esc(teamName(m.away_team_id))}</h3><p class="muted">${dt(m.scheduled_at)} · ${esc(m.status||'')}</p><small>Votação pública: <b>${phase}</b>${cfg?` · ${dt(cfg.opens_at)} até ${dt(cfg.closes_at)}`:''}${open||admin?` · <b>Votos registrados: ${matchTotal}</b>`:''}</small></div>${admin?`<div class="panel-actions"><button class="secondary" data-match-voting-config="${m.id}">⚙️ ${cfg?'Alterar período':'Configurar período'}</button><button class="danger" data-match-voting-reset="${m.id}">🗑️ Zerar votos desta partida</button></div>`:''}</div><div class="match-voting-teams">${cards}</div></article>`;
  }).join('');
  return `<section class="panel"><div class="panelhead"><div><span class="eyebrow">VOTAÇÃO POR PARTIDA</span><h2>🗳️ Melhor atleta de cada partida</h2><p class="muted">A relação de atletas é carregada do cadastro das equipes. Os votos ficam registrados no banco de dados e aparecem em Relatórios.</p></div></div><div class="match-voting-list">${panels||'<div class="empty">Nenhuma partida cadastrada neste campeonato.</div>'}</div></section>`;
}
function openMatchVotingConfig(matchId){
  if(!isAdmin())return toast('Somente o administrador pode configurar a votação.','error');
  const m=state.matches.find(x=>String(x.id)===String(matchId));if(!m)return;
  const cfg=(state.matchVotingConfigs||[]).find(c=>String(c.match_id)===String(matchId));
  const start=cfg?.opens_at||new Date().toISOString(),end=cfg?.closes_at||new Date(Date.now()+86400000).toISOString();
  document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="matchVotingConfigModal"><div class="modalbox config-modal"><button class="close" data-close>×</button><div class="eyebrow">VOTAÇÃO POR PARTIDA</div><h2>${esc(teamName(m.home_team_id))} x ${esc(teamName(m.away_team_id))}</h2><label>Data e hora de início<input id="matchVoteStart" type="datetime-local" value="${localDateTimeInputValue(start)}" required></label><label>Data e hora de encerramento<input id="matchVoteEnd" type="datetime-local" value="${localDateTimeInputValue(end)}" required></label><label><input type="checkbox" id="matchVoteActive" ${cfg?.active===false?'':'checked'}> Ativar votação pública</label><div class="notice">O horário utilizado pelo sistema é o horário de Brasília (UTC−3).</div><div class="modal-actions"><button class="secondary" data-close>Cancelar</button><button class="primary" data-match-voting-save="${m.id}">💾 Salvar período</button></div></div></div>`);
}
async function saveMatchVotingConfig(matchId){
  if(!isAdmin())return toast('Somente o administrador pode configurar a votação.','error');
  const a=document.querySelector('#matchVoteStart')?.value,b=document.querySelector('#matchVoteEnd')?.value;
  if(!a||!b)return toast('Informe início e encerramento.','error');
  const start=new Date(a),end=new Date(b);if(!(end>start))return toast('O encerramento deve ser posterior ao início.','error');
  const payload={competition_id:state.competition.id,match_id:matchId,opens_at:start.toISOString(),closes_at:end.toISOString(),active:!!document.querySelector('#matchVoteActive')?.checked,updated_at:new Date().toISOString()};
  const {data,error}=await supabase.from('match_voting_configs').upsert(payload,{onConflict:'match_id'}).select().single();
  if(error)return toast('Não foi possível salvar. Execute o SQL da versão V43 no Supabase: '+error.message,'error');
  state.matchVotingConfigs=[...(state.matchVotingConfigs||[]).filter(c=>String(c.match_id)!==String(matchId)),data];
  document.querySelector('#matchVotingConfigModal')?.remove();render();toast('Período da votação por partida salvo.','ok');
}
async function refreshMatchVotes(){
  const refreshed=await supabase.from('match_public_votes').select('match_id,player_id,team_id');
  if(!refreshed.error)state.matchPublicVotes=refreshed.data||[];
}
async function submitMatchPublicVote(matchId,teamId){
  const radio=document.querySelector(`input[name="mv-${CSS.escape(String(matchId))}-${CSS.escape(String(teamId))}"]:checked`);
  if(!radio)return toast('Marque o botão ao lado de um atleta desta equipe.','error');
  const cfg=(state.matchVotingConfigs||[]).find(c=>String(c.match_id)===String(matchId));const now=Date.now();
  if(!cfg?.active||now<new Date(cfg.opens_at).getTime()||now>new Date(cfg.closes_at).getTime())return toast('A votação desta partida não está aberta.','error');
  const player=state.players.find(p=>String(p.id)===String(radio.value));if(!player||String(player.team_id)!==String(teamId))return toast('Atleta inválido para esta equipe.','error');
  const deviceId=voteDeviceId();
  const res=await supabase.rpc('register_match_public_vote',{p_competition_id:state.competition.id,p_match_id:matchId,p_team_id:teamId,p_player_id:player.id,p_device_id:deviceId});
  if(res.error)return toast('Não foi possível registrar o voto. Execute o SQL da versão V43 no Supabase: '+res.error.message,'error');
  if(!res.data?.ok)return toast(res.data?.message||'Voto não registrado.','error');
  localStorage.setItem(`ouro_prata_match_vote_${state.competition.id}_${matchId}_${teamId}`,'1');
  await refreshMatchVotes();render();toast('Voto registrado com sucesso!','ok');
}
async function submitMatchAdminVote(matchId,teamId){
  if(!isAdmin())return toast('Somente o administrador pode registrar voto em partida encerrada.','error');
  const m=state.matches.find(x=>String(x.id)===String(matchId));if(!m||String(m.status||'').toLowerCase()!=='encerrado')return toast('A votação administrativa só está disponível para partidas encerradas.','error');
  const radio=document.querySelector(`input[name="mv-${CSS.escape(String(matchId))}-${CSS.escape(String(teamId))}"]:checked`);
  if(!radio)return toast('Marque o botão ao lado do atleta escolhido.','error');
  const player=state.players.find(p=>String(p.id)===String(radio.value));if(!player||String(player.team_id)!==String(teamId))return toast('Atleta inválido para esta equipe.','error');
  const res=await supabase.rpc('register_match_admin_vote',{p_competition_id:state.competition.id,p_match_id:matchId,p_player_id:player.id,p_team_id:teamId});
  if(res.error)return toast('Não foi possível registrar o voto administrativo. Execute o SQL de correção V46 e confira o e-mail administrador: '+res.error.message,'error');
  if(!res.data?.ok)return toast(res.data?.message||'Voto administrativo não registrado.','error');
  await refreshMatchVotes();render();toast('Voto do administrador registrado para '+teamName(teamId)+'.','ok');
}
async function resetMatchVotes(matchId){
  if(!isAdmin())return toast('Somente o administrador pode zerar os votos.','error');
  const m=state.matches.find(x=>String(x.id)===String(matchId));if(!m)return toast('Partida não encontrada.','error');
  if(!await askConfirm(`Confirma zerar todos os votos de ${teamName(m.home_team_id)} x ${teamName(m.away_team_id)}? Os votos das demais partidas e da final serão preservados.`))return;
  const res=await supabase.rpc('reset_match_public_votes',{p_competition_id:state.competition.id,p_match_id:matchId});
  if(res.error)return toast('Não foi possível zerar os votos. Execute reset_match_votes_V46.sql no Supabase: '+res.error.message,'error');
  if(!res.data?.ok)return toast(res.data?.message||'Não foi possível zerar os votos.','error');
  state.matchPublicVotes=(state.matchPublicVotes||[]).filter(v=>String(v.match_id)!==String(matchId));
  render();toast(`Votação da partida zerada. ${Number(res.data.deleted||0)} voto(s) removido(s).`,'ok');
}
function publicVotingView(){
  const win=votingWindow();
  const admin=isAdmin();
  const adminButton=admin?'<div class="voting-admin-actions"><button class="secondary" data-voting-config>⚙️ Configurar período da votação da final</button></div>':'';
  const matchPanel=matchVotingView();
  if(!win.open&&!admin)return matchPanel;
  return `${matchPanel}<section class="panel public-voting-page"><div class="panelhead"><div><span class="eyebrow">VOTAÇÃO DA FINAL</span><h2>🏅 Melhor atleta da final</h2><p class="muted">Esta votação permanece separada da votação por partida. A votação de melhor atleta do campeonato foi removida.</p></div><div class="panel-actions"><span class="status ${win.open?'ao_vivo':''}">${win.open?'● VOTAÇÃO ABERTA':'○ '+(win.phase==='before'?'AGUARDANDO ABERTURA':'ENCERRADA')}</span>${adminButton}</div></div><div class="public-voting-period"><b>Período:</b> ${win.start.toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})} até ${win.end.toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})}.</div><div class="public-voting-grid">${publicVoteCard('final','Melhor atleta da final','Escolha 01 atleta entre os atletas das duas equipes classificadas para a final.')}</div></section>`;
}
async function submitPublicVote(type,playerId,button){
  const win=votingWindow(); if(!win.open)return toast(win.label,'error');
  if(localVote(type))return toast('Você já registrou seu voto nesta categoria.','error');
  const deviceId=voteDeviceId();
  document.querySelectorAll(`[data-public-vote-type="${type}"]`).forEach(b=>b.disabled=true);
  const res=await supabase.rpc('register_championship_vote',{p_competition_id:state.competition.id,p_player_id:playerId,p_vote_type:type,p_device_id:deviceId});
  if(res.error)return render(),toast(res.error.message||'Não foi possível registrar o voto.','error');
  const data=res.data||{}; if(!data.ok)return render(),toast(data.message||'Não foi possível registrar o voto.','error');
  localStorage.setItem(voteLocalKey(type),String(playerId));
  state.publicVotes=(await supabase.rpc('get_championship_vote_counts',{p_competition_id:state.competition.id})).data||state.publicVotes;
  render(); toast('Voto registrado com sucesso.','ok');
}


function copaSelectionWindow(type){
 const cfg=(state.selectionConfigs||[]).find(x=>x.selection_type===type);if(!cfg)return {cfg,open:false,label:'Período ainda não configurado.'};
 const now=Date.now(),a=new Date(cfg.opens_at).getTime(),b=new Date(cfg.closes_at).getTime();
 if(!cfg.active)return {cfg,open:false,label:'Votação desativada pelo administrador.'};
 if(now<a)return {cfg,open:false,label:`Abre em ${fmtDate(cfg.opens_at)}.`};if(now>b)return {cfg,open:false,label:`Encerrada em ${fmtDate(cfg.closes_at)}.`};return {cfg,open:true,label:`Aberta até ${fmtDate(cfg.closes_at)}.`};
}
function copaSelectionAdminCandidates(type){return state.players.filter(p=>{const c=String(p.category||'').trim().toLowerCase();return type==='diamante'?c==='diamante':c==='ouro'||c==='prata'}).sort((a,b)=>String(a.full_name||a.name||'').localeCompare(String(b.full_name||b.name||''),'pt-BR'));}
function copaSelectionCandidates(type){/* V229: público recebe diretamente do RPC os atletas liberados no banco, sem depender do carregamento geral de players/RLS. Administrador continua vendo a lista completa para configurar. */if(!isAdmin())return (state.copaSelectionPublicCandidates||[]).filter(p=>p.selection_type===type).sort((a,b)=>String(a.full_name||a.name||'').localeCompare(String(b.full_name||b.name||''),'pt-BR'));const base=copaSelectionAdminCandidates(type);const eligibility=(state.copaSelectionEligibility||[]).filter(x=>x.selection_type===type&&x.enabled!==false);const allowed=new Set(eligibility.map(x=>String(x.player_id)));return base.filter(p=>allowed.has(String(p.id)));}
function copaEligibilityAdminPanel(type){if(!isAdmin())return '';const selected=new Set((state.copaSelectionEligibility||[]).filter(x=>x.selection_type===type&&x.enabled!==false).map(x=>String(x.player_id)));const players=copaSelectionAdminCandidates(type);return `<details class="copa-eligibility-admin"><summary>⚙️ Administrar atletas aptos a receber votos (${selected.size} marcados)</summary><p class="muted">Marque somente os atletas que poderão receber votos nesta seleção. A lista pública mostrará apenas os marcados.</p><div class="copa-list">${players.map(p=>`<label class="copa-player"><input type="checkbox" data-copa-eligible="${type}" value="${esc(p.id)}" ${selected.has(String(p.id))?'checked':''}><span><b>${esc(p.full_name||p.name||'—')}</b><small>${esc(p.nickname||'')} · ${esc(p.position||'Posição não informada')} · ${esc(cat(p.category))} · ${esc(teamName(p.team_id))}</small></span></label>`).join('')||'<div class="empty">Nenhum atleta cadastrado nesta categoria.</div>'}</div><div class="copa-actions"><b>${players.length} atleta(s) disponíveis para marcação</b><button class="primary" data-copa-eligibility-save="${type}">Salvar atletas aptos</button></div></details>`;}

function copaIsGoalkeeper(player){
 const pos=String(player?.position||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 return /(^|[^a-z])(goleiro|goleira|goalkeeper)([^a-z]|$)/.test(pos)||/^(gol|gk|gr)$/.test(pos);
}
function copaSelectionView(){
 const device=voteDeviceId();
 const panels=[['ouro_prata','Seleção Ouro + Prata'],['diamante','Seleção Diamante']].map(([type,label])=>{
  const win=copaSelectionWindow(type),players=copaSelectionCandidates(type),ballots=(state.selectionBallots||[]).filter(x=>x.selection_type===type),already=ballots.some(x=>x.device_id===device),counts={};
  ballots.forEach(b=>(Array.isArray(b.player_ids)?b.player_ids:[]).forEach(id=>{const key=String(id);counts[key]=(counts[key]||0)+1;}));
  const rows=players.map(p=>`<label class="copa-player"><input type="checkbox" name="copa-${type}" value="${esc(p.id)}" data-copa-goalkeeper="${copaIsGoalkeeper(p)?'1':'0'}" ${!win.open||already?'disabled':''}><span><b>${esc(p.full_name||p.name||'—')}</b><small>${esc(p.nickname||'')} · ${esc(p.position||'Posição não informada')} · ${esc(cat(p.category))} · ${esc(teamName(p.team_id))}</small></span><em>${counts[p.id]||0} voto(s)</em></label>`).join('');
  return `<article class="panel copa-card"><div class="panelhead"><div><h2>${label}</h2><p class="muted">${win.label}</p></div>${isAdmin()?`<button class="secondary" data-copa-config="${type}">⚙️ Período</button>`:''}</div><p class="muted">${players.length} atletas aptos a receber votos · ${ballots.length} votos registrados</p>${copaEligibilityAdminPanel(type)}${already?'<div class="notice">Este dispositivo já votou nesta seleção.</div>':win.open?`<div style="background:#ffe3e3;color:#8f1d1d;border:1px solid #f5b7b7;border-radius:8px;padding:10px 12px;margin:8px 0 12px;font-weight:700;">Marque exatamente 11 atletas, sendo obrigatoriamente 1 goleiro:</div><div style="background:#ffe3e3;color:#8f1d1d;border:1px solid #f5b7b7;border-radius:8px;padding:10px 12px;margin:8px 0 12px;font-weight:700;">Procurar fazer a Votação por posição do Atleta</div><div class="copa-list">${rows||'<div class="empty">Nenhum atleta elegível.</div>'}</div><div class="copa-actions"><b data-copa-count="${type}">0 de 11 selecionados · 0/1 goleiro</b><button class="primary" data-copa-submit="${type}" disabled>Confirmar seleção</button></div>`:'<div class="notice">Votação indisponível no momento.</div>'}${isAdmin()?`<details><summary>Apuração — administrador</summary><ol>${Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,11).map(([id,n])=>`<li>${esc(playerName(id))}: ${n}</li>`).join('')||'<li>Sem votos.</li>'}</ol></details>`:''}</article>`;
 }).join('');
 return `<section class="panel"><div class="panelhead"><div><span class="eyebrow">VOTAÇÃO PÚBLICA</span><h2>🏅 Seleção da Copa</h2><p class="muted">Escolha 11 atletas em cada seleção. Os votos são independentes.</p></div>${isAdmin()?'<button class="danger" data-copa-reset>🗑️ Zerar Votação</button>':''}</div><div class="copa-grid">${panels}</div><p class="muted">O controle usa identificador persistente do navegador e validação no banco. Limpar os dados do navegador ou usar outro navegador/dispositivo pode gerar novo identificador.</p></section>`;
}
async function saveCopaEligibility(type){if(!isAdmin())return toast('Somente o administrador pode definir os atletas aptos.','error');const ids=[...document.querySelectorAll(`[data-copa-eligible="${type}"]:checked`)].map(x=>x.value);if(!await askConfirm(`Confirma liberar ${ids.length} atleta(s) para receber votos na seleção ${type==='diamante'?'Diamante':'Ouro + Prata'}?`))return;const base={competition_id:state.competition.id,selection_type:type,enabled:true};const del=await supabase.from('copa_selection_eligible_players').delete().eq('competition_id',state.competition.id).eq('selection_type',type);if(del.error)return toast('Não foi possível atualizar a lista: '+del.error.message,'error');if(ids.length){const ins=await supabase.from('copa_selection_eligible_players').insert(ids.map(player_id=>({...base,player_id})));if(ins.error)return toast('Falha ao salvar atletas aptos: '+ins.error.message,'error');}const r=await supabase.from('copa_selection_eligible_players').select('selection_type,player_id,enabled').eq('competition_id',state.competition.id);if(!r.error)state.copaSelectionEligibility=r.data||[];const pub=await supabase.rpc('get_public_copa_selection_candidates',{p_competition_id:state.competition.id});state.copaSelectionPublicCandidates=pub.error?[]:(pub.data||[]);render();toast('Lista de atletas aptos atualizada.','ok');}
function openCopaConfig(type){if(!isAdmin())return toast('Somente o administrador pode configurar.','error');const c=(state.selectionConfigs||[]).find(x=>x.selection_type===type),a=c?.opens_at||new Date().toISOString(),b=c?.closes_at||new Date(Date.now()+7*86400000).toISOString();document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="copaConfigModal"><div class="modalbox config-modal"><button class="close" data-close>×</button><h2>Configurar ${type==='diamante'?'Seleção Diamante':'Seleção Ouro + Prata'}</h2><label>Abertura<input id="copaStart" type="datetime-local" value="${localDateTimeInputValue(a)}"></label><label>Encerramento<input id="copaEnd" type="datetime-local" value="${localDateTimeInputValue(b)}"></label><label><input id="copaActive" type="checkbox" ${c?.active===false?'':'checked'}> Ativa</label><div class="modal-actions"><button class="secondary" data-close>Cancelar</button><button class="primary" data-copa-save="${type}">Salvar período</button></div></div></div>`);}
async function saveCopaConfig(type){if(!isAdmin())return toast('Somente o administrador pode salvar o período.','error');const a=document.querySelector('#copaStart')?.value,b=document.querySelector('#copaEnd')?.value;if(!a||!b)return toast('Informe as duas datas.','error');const start=new Date(a),end=new Date(b);if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start)return toast('Verifique as datas: o encerramento deve ser posterior à abertura.','error');try{const {data,error}=await supabase.from('copa_selection_configs').upsert({competition_id:state.competition.id,selection_type:type,opens_at:start.toISOString(),closes_at:end.toISOString(),active:!!document.querySelector('#copaActive')?.checked,updated_at:new Date().toISOString()},{onConflict:'competition_id,selection_type'}).select().single();if(error)return toast('Não foi possível salvar o período: '+error.message,'error');if(!data)return toast('O banco não confirmou o salvamento. Verifique as permissões da tabela copa_selection_configs.','error');state.selectionConfigs=[...(state.selectionConfigs||[]).filter(x=>x.selection_type!==type),data];document.querySelector('#copaConfigModal')?.remove();render();toast('Período salvo com sucesso.','ok');}catch(err){toast('Erro ao salvar o período: '+(err?.message||err),'error');console.error('V108 saveCopaConfig',err);}}
async function resetCopaSelectionVotes(){
 if(!isAdmin())return toast('Somente o administrador pode zerar a votação.','error');
 if(!state.competition?.id)return toast('Selecione um campeonato.','error');
 if(!window.confirm('ATENÇÃO! Confirma zerar os votos das duas seleções (Ouro + Prata e Diamante) deste campeonato? Esta ação não pode ser desfeita.'))return;
 const {data,error}=await supabase.rpc('reset_copa_selection_votes',{p_competition_id:state.competition.id});
 if(error)return toast('Não foi possível zerar. Verifique se o SQL V110 foi executado no Supabase: '+error.message,'error');
 if(!data?.ok)return toast(data?.message||'A votação não foi zerada.','error');
 state.selectionBallots=[];
 render();
 toast('Votação da Seleção da Copa zerada com sucesso.','ok');
}

async function submitCopaSelection(type){const ids=[...document.querySelectorAll(`input[name="copa-${type}"]:checked`)].map(x=>x.value);if(ids.length!==11)return toast(`Selecione exatamente 11 atletas (selecionados: ${ids.length}).`,'error');const selectedPlayers=copaSelectionCandidates(type).filter(p=>ids.includes(String(p.id)));const goalkeepers=selectedPlayers.filter(copaIsGoalkeeper);if(goalkeepers.length!==1)return toast(`A seleção deve conter exatamente 1 goleiro. Atualmente: ${goalkeepers.length}.`,'error');const win=copaSelectionWindow(type);if(!win.open)return toast('Votação não está aberta.','error');const allowed=new Set(copaSelectionCandidates(type).map(p=>String(p.id)));if(new Set(ids).size!==11||ids.some(id=>!allowed.has(String(id))))return toast('Seleção inválida.','error');const {data,error}=await supabase.rpc('register_copa_selection_ballot',{p_competition_id:state.competition.id,p_selection_type:type,p_player_ids:ids,p_device_id:voteDeviceId()});if(error)return toast('Falha ao registrar. Execute o SQL V107: '+error.message,'error');if(!data?.ok)return toast(data?.message||'Voto não registrado.','error');const r=await supabase.from('copa_selection_ballots').select('selection_type,player_ids,device_id,created_at').eq('competition_id',state.competition.id);if(!r.error)state.selectionBallots=r.data||[];render();toast('Seleção de 11 atletas registrada!','ok');}
function ensureCopaStyles(){if(document.getElementById('copaV114Styles'))return;const x=document.createElement('style');x.id='copaV107Styles';x.textContent='.copa-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:16px}.copa-list{max-height:560px;overflow:auto;display:grid;gap:7px}.copa-player{display:flex;align-items:center;gap:9px;border:1px solid var(--border,#ddd);border-radius:9px;padding:9px}.copa-player input{width:18px;height:18px}.copa-player span{flex:1;min-width:0;display:grid}.copa-player small{color:var(--muted,#666)}.copa-player em{font-size:12px;white-space:nowrap}.copa-actions{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap}';document.head.appendChild(x);}

function mediaView(){const approved=state.media.filter(x=>!x.status||String(x.status).toLowerCase()==='aprovado'||String(x.status).toLowerCase()==='approved');const pending=state.media.filter(x=>['pendente','pending'].includes(String(x.status||'').toLowerCase()));const photos=approved.filter(x=>x.category==='foto'),videos=approved.filter(x=>x.category==='video'),files=approved.filter(x=>!['foto','video'].includes(x.category));return `<section class="panel"><div class="panelhead"><div><h2>Fotos / Arquivos / Vídeos</h2><p class="muted">Envie fotos, vídeos, arquivos ou documentos para análise. O material só será publicado após aprovação.</p></div>${canOperate()?'<button class="primary" data-media-new>+ Adicionar material oficial</button>':''}</div><div class="panel media-public-submit"><h3>📤 Enviar material para aprovação</h3><p class="muted">O público pode encaminhar fotos, vídeos, arquivos e documentos relacionados ao campeonato.</p><label>Seu nome (opcional)<input id="publicMediaName" maxlength="100" placeholder="Nome de quem está enviando"></label><label>Título do material<input id="publicMediaTitle" maxlength="160" placeholder="Título / descrição curta"></label><label>Tipo de material<select id="publicMediaCategory"><option value="foto">Foto</option><option value="video">Vídeo</option><option value="arquivo">Arquivo</option><option value="documento">Documento</option></select></label><label>Selecionar arquivo (opcional se informar um link)<input id="publicMediaFile" type="file" multiple accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.odt,.ods"></label><label>Link do YouTube, Facebook ou Instagram<input id="publicMediaUrl" type="url" maxlength="1000" placeholder="Cole aqui o link da publicação ou vídeo"></label><label>Descrição (opcional)<input id="publicMediaDesc" maxlength="500" placeholder="Informações adicionais"></label><button class="primary" data-public-media-submit>📨 Enviar para aprovação</button><small class="muted">O envio não publica o material automaticamente.</small></div>${canOperate()?`<div class="panel"><h3>⏳ Aguardando aprovação (${pending.length})</h3>${pending.length?pending.map(x=>`<div class="media-approval-row"><div><b>${esc(x.title||'Material enviado')}</b><div>${esc(x.uploader_name||'Público')} · ${esc(x.category||'arquivo')}</div><a href="${esc(x.file_url)}" target="_blank" rel="noopener">Visualizar arquivo</a></div><div class="media-approval-actions"><button class="smallbtn primary" data-media-approve="${x.id}">✅ Aprovar e publicar</button><button class="smallbtn danger" data-media-reject="${x.id}">✖ Recusar</button></div></div>`).join(''):'<div class="empty">Nenhum material pendente.</div>'}</div>`:''}<h3>Fotos aprovadas</h3><div class="media-grid">${photos.length?photos.map(mediaCard).join(''):'<div class="empty">Nenhuma foto cadastrada.</div>'}</div><h3>Vídeos aprovados</h3><div class="media-grid video-grid">${videos.length?videos.map(mediaCard).join(''):'<div class="empty">Nenhum vídeo cadastrado.</div>'}</div><h3>Arquivos e documentos aprovados</h3><div class="media-list">${files.length?files.map(mediaCard).join(''):'<div class="empty">Nenhum arquivo cadastrado.</div>'}</div></section>`}
function mediaCard(x){const isExternal=x.mime_type==='text/uri-list',isImg=x.mime_type?.startsWith('image/'),isVideo=x.mime_type?.startsWith('video/');return `<div class="media-card">${isExternal?'🔗':isImg?`<img class="media-thumb" src="${esc(x.file_url)}" alt="${esc(x.title)}" loading="lazy">`:isVideo?`<video src="${esc(x.file_url)}" controls preload="metadata"></video>`:'📄'}<b>${esc(x.title)}</b>${isExternal?'<small>Link externo</small>':''}${x.description?`<small>${esc(x.description)}</small>`:''}<a class="smallbtn" href="${esc(x.file_url)}" target="_blank">Abrir</a>${canOperate()?`<button class="smallbtn" data-media-delete="${x.id}">Excluir</button>`:''}</div>`}
function reportBrandHeader(){return `<div class="report-brand"><img src="${logoCopaNacoes}" alt="Copa das Nações"><div><div class="report-brand-kicker">CAMPEONATO</div><h2>${esc(state.competition?.name||'Copa das Nações')}</h2><p>${esc(state.competition?.season||'')} • Ouro / Prata / Diamante</p></div></div>`}
function athleteReportFilters(){return ''}
function athleteReportRow(p){const birth=p.birth_date||'';return `<tr data-athlete-report-row><td data-sort="${esc(String(p.registration_number??''))}"><b>${esc(p.registration_number??'—')}</b></td><td data-sort="${esc(p.full_name||p.name||'')}"><b>${esc(p.full_name||p.name||'—')}</b></td><td data-sort="${esc(p.nickname||'')}">${esc(p.nickname||'—')}</td><td data-sort="${esc(p.position||'')}">${esc(p.position||'—')}</td><td data-sort="${esc(birth)}">${birth?new Date(birth+'T00:00:00').toLocaleDateString('pt-BR'):'—'}</td><td data-sort="${esc(cat(p.category))}">${esc(cat(p.category))}</td><td data-sort="${esc(String(p.shirt_number??''))}"><b>${esc(p.shirt_number??'—')}</b></td><td data-sort="${esc(teamName(p.team_id)||'')}">${flag(teamName(p.team_id))} ${esc(teamName(p.team_id)||'—')}</td></tr>`}
function athleteReportTable(players, caption=''){const cols=['Nº','Nome Completo','Apelido','Posição','Data Nascimento','Categoria','Camisa','Time'];const rows=players.map(athleteReportRow).join('');return `<div class="report-table-block" data-athlete-report-block>${caption?`<h3 class="report-team-title">${caption}</h3>`:''}<div class="tablewrap"><table class="report-athlete-table"><thead><tr>${cols.map((c,i)=>`<th class="report-sortable" data-sort-col="${i}" title="Clique para classificar">${c}<span class="report-sort-indicator"></span></th>`).join('')}</tr></thead><tbody>${rows||'<tr class="report-no-match"><td colspan="8" class="muted">Nenhum atleta encontrado.</td></tr>'}</tbody></table></div></div>`}
function athleteReportByTeamContinuous(){const cols=['Nº','Nome Completo','Apelido','Posição','Data Nascimento','Categoria','Camisa','Time'];const orderedPlayers=state.teams.flatMap(t=>state.players.filter(p=>String(p.team_id)===String(t.id)).slice().sort((a,b)=>Number(a.registration_number||0)-Number(b.registration_number||0)));const rows=orderedPlayers.map(athleteReportRow).join('');return `<div class="report-table-block report-athletes-by-team-continuous" data-athlete-report-block><div class="tablewrap"><table class="report-athlete-table report-athletes-by-team-table"><thead><tr>${cols.map((c,i)=>`<th class="report-sortable" data-sort-col="${i}" title="Clique para classificar">${c}<span class="report-sort-indicator"></span></th>`).join('')}</tr></thead><tbody>${rows||'<tr class="report-no-match"><td colspan="8" class="muted">Nenhum atleta cadastrado.</td></tr>'}</tbody></table></div></div>`}
/* V22.5.1 - Corrige duplicação Ouro/Prata/Diamante no cabeçalho dos relatórios */
function reportsView(){if(!canOperate()&&['selecao_copa','votos_atletas','votos_partidas','votacao_final'].includes(state.reportType))state.reportType='jogos';if(!state.reportType||state.reportType==='votos_campeonato')state.reportType='jogos';const buttons=['coletanea','jogos','sumula','atletas','atletas_equipe','equipes','cartoes','artilheiros','votos_partidas','votacao_final','selecao_copa','votos_atletas','classificacao','grupos'].filter(x=>canOperate()||!['selecao_copa','votos_atletas','votos_partidas','votacao_final'].includes(x));const rawCname=state.competition?.name||'Campeonato';const cname=rawCname.replace(/\s*Ouro\s*\/\s*Prata\s*\/\s*Diamante\b/gi,'').replace(/\s{2,}/g,' ').trim();const year=state.competition?.season||'';const championshipHeader=`<div class="report-championship-header"><div class="report-championship-title">${esc(cname)} Ouro/Prata/Diamante ${esc(year)}</div></div>`;return `<section class="reports-page">${championshipHeader}<div class="report-tabs">${buttons.map(x=>`<button class="${state.reportType===x?'active':''}" data-report="${x}">${({coletanea:'📚 Coletânea completa',jogos:'Jogos',sumula:'Súmula do Jogo',atletas:'Atletas',atletas_equipe:'Atletas por equipe',equipes:'Equipes',cartoes:'Cartões',artilheiros:'Artilheiros',votos_partidas:'Votação por partida',votacao_final:'Votação melhor atleta final',selecao_copa:'Seleção da Copa',votos_atletas:'Banco de votos',classificacao:'Classificação',grupos:'Classificação por grupo'})[x]}</button>`).join('')}</div>${state.reportType?reportContent(state.reportType):''}</section>`}
async function loadReportMatch(id){if(!id){state.reportMatchId=null;state.selectedMatch=null;state.events=[];state.lineups=[];render();return}const mr=await supabase.from('matches').select('*').eq('id',id).maybeSingle();if(mr.error||!mr.data){toast(mr.error?.message||'Partida não encontrada.','error');return}state.reportMatchId=id;state.selectedMatch=mr.data;const [ev,lu]=await Promise.all([supabase.from('match_events').select('*').eq('match_id',id).order('created_at',{ascending:true}),supabase.from('match_lineups').select('*').eq('match_id',id)]);state.events=ev.data||[];state.lineups=lu.data||[];render()}
function cartoesReport(){
 const matchesById=new Map(state.matches.map(m=>[String(m.id),m]));
 const map={};
 state.allEvents.filter(e=>['cartao_amarelo','cartao_vermelho'].includes(String(e.type||'').toLowerCase())&&e.player_id).forEach(e=>{
  const type=String(e.type).toLowerCase(),key=String(e.player_id)+'|'+type;
  if(!map[key])map[key]={total:0,reset:0};
  map[key].total++;
  const match=matchesById.get(String(e.match_id));
  const phase=String(match?.phase_type||'classificatoria').toLowerCase();
  // Amarelos: acumulados até as quartas, zerados para a semifinal.
  // Vermelhos: acumulados somente antes das quartas; vermelho nas quartas permanece válido.
  const resetForYellow=type==='cartao_amarelo'&&['classificatoria','quartas'].includes(phase);
  const resetForRed=type==='cartao_vermelho'&&phase==='classificatoria';
  if(resetForYellow||resetForRed)map[key].reset++;
 });
 const rows=Object.entries(map).sort((a,b)=>{const aid=a[0].split('|')[0],bid=b[0].split('|')[0];return playerName(aid).localeCompare(playerName(bid),'pt-BR')||a[0].localeCompare(b[0]);}).map(([k,counts])=>{
  const [id,t]=k.split('|'),tid=state.players.find(p=>String(p.id)===id)?.team_id;
  const atleta=playerName(id),equipe=teamName(tid),tipo=t==='cartao_amarelo'?'Amarelo':'Vermelho';
  const saldo=Math.max(0,counts.total-counts.reset),ajuste=counts.reset?`-${counts.reset}`:'0';
  return `<tr data-cartao-row class="${t==='cartao_amarelo'?'cartao-row-amarelo':'cartao-row-vermelho'}"><td data-sort="${esc(atleta)}">${esc(atleta)}</td><td data-sort="${esc(equipe)}">${flag(equipe)} ${esc(equipe)}</td><td data-sort="${tipo}">${tipo}</td><td data-sort="${counts.total}">${counts.total}</td><td data-sort="${-counts.reset}">${ajuste}</td><td data-sort="${saldo}"><b>${saldo}</b></td></tr>`;
 }).join('');
 const headers=['Atleta','Equipe','Tipo','Quantidade','Zerados','Total atual'];
 return `<div class="cartoes-report-block"><div class="tablewrap"><table class="report-compact-table cartoes-report-table"><thead><tr>${headers.map((c,i)=>`<th class="cartoes-sortable" data-cartoes-sort="${i}" title="Clique para classificar">${c}<span class="cartoes-sort-indicator"></span></th>`).join('')}</tr></thead><tbody>${rows||'<tr><td colspan="6" class="muted">Nenhum cartão registrado.</td></tr>'}</tbody></table></div><p class="muted" style="margin-top:8px;font-size:12px">Amarelos: cartões da fase classificatória e das quartas são zerados para a semifinal. Vermelhos: cartões da fase classificatória são zerados; vermelho recebido nas quartas continua válido.</p></div>`;
}

function teamTournamentStats(){
  const map=new Map(state.teams.map(t=>[t.id,{team:t,gp:0,gc:0,games:0,phaseGoals:{}}]));
  state.matches.filter(m=>m.status==='encerrado').forEach(m=>{
    const h=map.get(m.home_team_id),a=map.get(m.away_team_id); if(!h||!a)return;
    h.games++;a.games++;h.gp+=Number(m.home_score)||0;h.gc+=Number(m.away_score)||0;a.gp+=Number(m.away_score)||0;a.gc+=Number(m.home_score)||0;
    const ph=m.phase_type&&m.phase_type!=='classificatoria'?roundLabel(m.phase_type):'Classificatória';
    h.phaseGoals[ph]=(h.phaseGoals[ph]||0)+(Number(m.home_score)||0);a.phaseGoals[ph]=(a.phaseGoals[ph]||0)+(Number(m.away_score)||0);
  });
  return [...map.values()].sort((a,b)=>b.gp-a.gp||a.gc-b.gc||a.team.name.localeCompare(b.team.name));
}
function scorersAllPhases(){
  const map={};
  state.allEvents.filter(e=>e.type==='gol'&&e.player_id).forEach(e=>map[e.player_id]=(map[e.player_id]||0)+1);
  return map;
}
function isExplicitlyAbsentFromMatchVote(matchId,playerId){
  const statusMap=getCurrentSubstitutionStatusMap(matchId)||{};
  const raw=String(statusMap[String(playerId)]||'').trim().toLowerCase();
  const normalized=raw.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[\s-]+/g,'_');
  return ['ausente','nao_compareceu','nao_compareceu_a_partida'].includes(normalized);
}
function votesFromMatchParticipantsOnly(rows){
  return (rows||[]).filter(v=>!isExplicitlyAbsentFromMatchVote(v.match_id,v.player_id));
}
function votesByAthleteReport(){
  const matchVotes=votesFromMatchParticipantsOnly(state.matchPublicVotes||[]);
  const matchCounts=new Map(),grouped=new Map(),leaders=new Map(),computedCounts=new Map();
  matchVotes.forEach(v=>{
    const id=String(v.player_id||'');if(!id)return;
    matchCounts.set(id,(matchCounts.get(id)||0)+1);
    const key=[v.match_id,v.team_id,id].map(String).join('|');
    grouped.set(key,(grouped.get(key)||0)+1);
  });
  // Voto computado: o atleta mais votado de cada equipe em cada partida recebe 1;
  // em caso de empate na liderança, cada atleta empatado recebe 1.
  for(const [key,count] of grouped){
    const parts=key.split('|'),teamMatch=parts.slice(0,2).join('|');
    leaders.set(teamMatch,Math.max(leaders.get(teamMatch)||0,count));
  }
  for(const [key,count] of grouped){
    const parts=key.split('|'),playerId=parts[2],teamMatch=parts.slice(0,2).join('|');
    if(count===leaders.get(teamMatch))computedCounts.set(playerId,(computedCounts.get(playerId)||0)+1);
  }
  const finalCounts={};(state.publicVotes||[]).filter(v=>v.vote_type==='final').forEach(v=>finalCounts[String(v.player_id)]=(finalCounts[String(v.player_id)]||0)+(Number(v.total)||0));
  const rows=state.players.map(p=>{const id=String(p.id),partida=matchCounts.get(id)||0,computados=computedCounts.get(id)||0,final=finalCounts[id]||0;return {p,partida,computados,final,total:partida+final}}).sort((a,b)=>b.total-a.total||String(a.p.full_name||a.p.name||'').localeCompare(String(b.p.full_name||b.p.name||''),'pt-BR'));
  const total=rows.reduce((sum,r)=>sum+r.total,0),voted=rows.filter(r=>r.total>0).length,computedTotal=rows.reduce((sum,r)=>sum+r.computados,0);
  return `<div class="report-voting-summary"><span>Total de votos registrados: <b>${total.toLocaleString('pt-BR')}</b></span><span>Votos computados: <b>${computedTotal.toLocaleString('pt-BR')}</b></span><span>Atletas que receberam votos: <b>${voted}</b></span><span>Atletas cadastrados: <b>${rows.length}</b></span></div><div class="tablewrap"><table class="report-compact-table report-voting-table"><colgroup><col style="width:4%"><col style="width:22%"><col style="width:13%"><col style="width:18%"><col style="width:13%"><col style="width:10%"><col style="width:10%"><col style="width:10%"></colgroup><thead><tr><th>#</th><th><button type="button" class="vote-sort-trigger" data-vote-sort="1">Atleta ↕</button></th><th><button type="button" class="vote-sort-trigger" data-vote-sort="2">Apelido ↕</button></th><th><button type="button" class="vote-sort-trigger" data-vote-sort="3">Equipe ↕</button></th><th><button type="button" class="vote-sort-trigger" data-vote-sort="4">Votos por partida ↕</button></th><th><button type="button" class="vote-sort-trigger" data-vote-sort="5">Votos computados ↕</button></th><th><button type="button" class="vote-sort-trigger" data-vote-sort="6">Votos da final ↕</button></th><th><button type="button" class="vote-sort-trigger" data-vote-sort="7">Total ↕</button></th></tr></thead><tbody>${rows.map((r,i)=>`<tr><td>${i+1}</td><td>${esc(r.p.full_name||r.p.name||'—')}</td><td>${esc(r.p.nickname||'—')}</td><td>${flag(teamName(r.p.team_id))} ${esc(teamName(r.p.team_id))}</td><td>${r.partida}</td><td><b>${r.computados}</b></td><td>${r.final}</td><td><b>${r.total}</b></td></tr>`).join('')||'<tr><td colspan="8" class="muted">Nenhum atleta cadastrado.</td></tr>'}</tbody></table></div><p class="muted">Votos por partida mostra a quantidade de votos públicos recebidos. Votos computados considera 1 voto para o atleta mais votado de cada equipe em cada partida; em caso de empate, cada atleta empatado recebe 1. Votos da final mantém a contagem da votação final. O Total permanece como a soma dos votos públicos por partida e da final, sem somar novamente os votos computados. Atletas sem votos aparecem com zero.</p>`;
}
function votesByMatchReport(){
  const votes=votesFromMatchParticipantsOnly(state.matchPublicVotes||[]),grouped=new Map(),leaders=new Map();
  votes.forEach(v=>{const key=[v.match_id,v.team_id,v.player_id].map(String).join('|');if(!grouped.has(key))grouped.set(key,{match:state.matches.find(m=>String(m.id)===String(v.match_id)),matchId:String(v.match_id),teamId:v.team_id,playerId:v.player_id,total:0});grouped.get(key).total++});
  for(const r of grouped.values()){const key=[r.matchId,String(r.teamId)].join('|');leaders.set(key,Math.max(leaders.get(key)||0,r.total));}
  const rows=[...grouped.values()].map(r=>({...r,computed:r.total>0&&r.total===leaders.get([r.matchId,String(r.teamId)].join('|'))?1:0})).sort((a,b)=>new Date(b.match?.scheduled_at||0)-new Date(a.match?.scheduled_at||0)||teamName(a.teamId).localeCompare(teamName(b.teamId),'pt-BR')||b.total-a.total||playerName(a.playerId).localeCompare(playerName(b.playerId),'pt-BR'));
  const total=votes.length,computedTotal=rows.reduce((sum,r)=>sum+r.computed,0),votedPlayers=new Set(votes.map(v=>String(v.player_id))).size,matchesWithVotes=new Set(votes.map(v=>String(v.match_id))).size;
  const body=rows.map((r,i)=>`<tr><td>${i+1}</td><td>${esc(teamName(r.match?.home_team_id))} × ${esc(teamName(r.match?.away_team_id))}</td><td data-sort="${r.match?.scheduled_at||''}">${fmtDate(r.match?.scheduled_at)}</td><td>${flag(teamName(r.teamId))} ${esc(teamName(r.teamId))}</td><td>${esc(state.players.find(p=>String(p.id)===String(r.playerId))?.nickname?`${state.players.find(p=>String(p.id)===String(r.playerId)).nickname} — `:'')}${esc(playerName(r.playerId))}</td><td><b>${r.total}</b></td><td><b>${r.computed}</b></td></tr>`).join('');
  const sortableHeaders=['Partida','Data','Equipe','Atleta (apelido)','Votos do público','Votos computados'];
  const headers=sortableHeaders.map((label,i)=>`<th><button type="button" class="vote-sort-trigger" data-vote-sort="${i+1}">${label} ↕</button></th>`).join('');
  return `<div class="report-voting-summary"><span>Votos individuais registrados: <b>${total}</b></span><span>Votos computados (1 por equipe/partida): <b>${computedTotal}</b></span><span>Atletas votados: <b>${votedPlayers}</b></span><span>Partidas com votos: <b>${matchesWithVotes}</b></span></div><p class="muted">A apuração é separada por partida e equipe. O atleta com mais votos naquela equipe recebe 1 voto computado, mesmo que tenha recebido 5, 6 ou 7 votos do público. Em caso de empate na liderança, cada atleta empatado recebe 1. Clique no título de qualquer coluna para ordenar.</p><div class="tablewrap"><table class="report-compact-table report-voting-table"><thead><tr><th>#</th>${headers}</tr></thead><tbody>${body||'<tr><td colspan="7" class="muted">Ainda não há votos por partida registrados. Confira se o SQL V43/V46 foi executado no Supabase.</td></tr>'}</tbody></table></div>`;
}

function bindVoteBankColumnSorting(){
  const table=document.querySelector('.report-voting-table');
  if(!table||!table.querySelector('[data-vote-sort]'))return;
  const normalize=value=>String(value||'').replace(/[↕↑↓]/g,'').trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  table.querySelectorAll('[data-vote-sort]').forEach(button=>{
    button.style.cssText='border:0;background:transparent;color:inherit;font:inherit;font-weight:700;padding:4px 2px;cursor:pointer;text-align:inherit;white-space:normal';
    button.title='Clique para ordenar esta coluna';
    button.addEventListener('click',()=>{
      const column=Number(button.dataset.voteSort);
      const tbody=table.querySelector('tbody');
      if(!tbody)return;
      const previous=button.dataset.direction||'desc';
      const direction=previous==='asc'?'desc':'asc';
      table.querySelectorAll('[data-vote-sort]').forEach(other=>{
        other.dataset.direction='';
        other.textContent=other.textContent.replace(/[↑↓]/g,'↕');
      });
      button.dataset.direction=direction;
      button.textContent=button.textContent.replace(/[↕↑↓]/g,'')+(direction==='asc'?' ↑':' ↓');
      const rows=[...tbody.querySelectorAll('tr')].filter(row=>row.children.length>1);
      rows.sort((a,b)=>{
        const av=normalize(a.children[column]?.dataset.sort||a.children[column]?.textContent);
        const bv=normalize(b.children[column]?.dataset.sort||b.children[column]?.textContent);
        const an=Number(av.replace(/[^0-9,.-]/g,'').replace(',','.'));
        const bn=Number(bv.replace(/[^0-9,.-]/g,'').replace(',','.'));
        const numeric=av!==''&&bv!==''&&Number.isFinite(an)&&Number.isFinite(bn)&&/^[-+]?\d+(?:[.,]\d+)?$/.test(av.replace(/\s/g,''))&&/^[-+]?\d+(?:[.,]\d+)?$/.test(bv.replace(/\s/g,''));
        const comparison=numeric?an-bn:av.localeCompare(bv,'pt-BR',{numeric:true,sensitivity:'base'});
        return (direction==='asc'?1:-1)*comparison;
      });
      rows.forEach(row=>tbody.appendChild(row));
      // Reindexa a primeira coluna após a ordenação.
      rows.forEach((row,index)=>{if(row.children[0])row.children[0].textContent=String(index+1)});
    });
  });
}


async function buildCopaCollectionReport(){
  const competitionName=state.competition?.name||'2ª Copa das Nações Sul-Americana';
  const season=state.competition?.season||'2026';
  const matches=state.matches.slice().sort((a,b)=>new Date(a.scheduled_at||0)-new Date(b.scheduled_at||0));
  const playerRows=state.players.slice().sort((a,b)=>String(a.full_name||a.name||'').localeCompare(String(b.full_name||b.name||''),'pt-BR'));
  const teamRows=state.teams.slice().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'pt-BR'));
  const officials=state.referees.slice().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'pt-BR'));
  const sponsors=state.sponsors.filter(s=>s.active).slice().sort((a,b)=>(a.sort_order||0)-(b.sort_order||0)||String(a.name||'').localeCompare(String(b.name||''),'pt-BR'));
  const [evRes,luRes]=matches.length?await Promise.all([
    supabase.from('match_events').select('*').in('match_id',matches.map(m=>m.id)).order('created_at',{ascending:true}),
    supabase.from('match_lineups').select('*').in('match_id',matches.map(m=>m.id))
  ]):[{data:[]},{data:[]}];
  if(evRes.error||luRes.error){toast('Não foi possível carregar todas as súmulas: '+(evRes.error?.message||luRes.error?.message),'error');return '<div class="empty">Falha ao carregar os dados das súmulas.</div>';}
  const allEvents=evRes.data||[],allLineups=luRes.data||[];
  const oldEvents=state.events,oldLineups=state.lineups,oldSelected=state.selectedMatch;
  const matchSheets=matches.map(m=>{
    state.selectedMatch=m;
    state.events=allEvents.filter(e=>String(e.match_id)===String(m.id));
    state.lineups=allLineups.filter(l=>String(l.match_id)===String(m.id));
    return `<section class="collection-section collection-match-sheet"><h2>Súmula — ${esc(teamName(m.home_team_id))} × ${esc(teamName(m.away_team_id))}</h2>${sumulaReport(m)}</section>`;
  }).join('');
  state.events=oldEvents;state.lineups=oldLineups;state.selectedMatch=oldSelected;
  const gamesBody=matches.length?`<table class="report-compact-table"><thead><tr><th>Data</th><th>Fase</th><th>Mandante</th><th>Placar</th><th>Visitante</th><th>Status</th></tr></thead><tbody>${matches.map(m=>`<tr><td>${fmtDate(m.scheduled_at)}</td><td>${esc(roundLabel(m.phase_type)||'—')}</td><td>${flag(teamName(m.home_team_id))} ${esc(teamName(m.home_team_id))}</td><td><b>${m.home_score??0} × ${m.away_score??0}</b></td><td>${flag(teamName(m.away_team_id))} ${esc(teamName(m.away_team_id))}</td><td>${esc(matchStatusLabel(m.status))}</td></tr>`).join('')}</tbody></table>`:'<p>Nenhum jogo cadastrado.</p>';
  const officialsBody=officials.length?`<ol>${officials.map(r=>`<li>${esc(r.name)}</li>`).join('')}</ol>`:'<p>Nenhum nome de arbitragem cadastrado.</p>';
  const teamsBody=teamRows.length?`<ol>${teamRows.map(t=>`<li>${flag(t.name)} ${esc(t.name)}${state.groups.find(g=>g.id===t.group_id)?` — ${esc(state.groups.find(g=>g.id===t.group_id).name)}`:''}</li>`).join('')}</ol>`:'<p>Nenhuma equipe cadastrada.</p>';
  const athletesBody=playerRows.length?`<table class="report-compact-table"><thead><tr><th>Atleta</th><th>Apelido</th><th>Equipe</th><th>Categoria</th><th>Posição</th></tr></thead><tbody>${playerRows.map(p=>`<tr><td>${esc(p.full_name||p.name||'—')}</td><td>${esc(p.nickname||'—')}</td><td>${esc(teamName(p.team_id)||'—')}</td><td>${esc(cat(p.category)||'—')}</td><td>${esc(p.position||'—')}</td></tr>`).join('')}</tbody></table>`:'<p>Nenhum atleta cadastrado.</p>';
  const sponsorsBody=sponsors.length?`<div class="collection-sponsors">${sponsors.map(s=>`<div>${s.logo_url?`<img src="${esc(s.logo_url)}" alt="${esc(s.name)}">`:''}<b>${esc(s.name)}</b></div>`).join('')}</div>`:'<p>Nenhum patrocinador ativo cadastrado.</p>';
  const section=(n,t,b)=>`<section class="collection-section"><h2>${n}. ${t}</h2>${b}</section>`;
  const collection=`<div class="copa-collection" id="copaCollectionDocument">
    <section class="collection-cover">
      <div class="collection-logos"><img src="${logoOuroPrata}" alt="Logo Ouro e Prata"><img src="${logoCopaNacoes}" alt="Logo Copa das Nações"></div>
      <div class="collection-kicker">PUBLICAÇÃO OFICIAL • MEMÓRIA ESPORTIVA</div>
      <h1>${esc(competitionName)}</h1><h2>${esc(season)} • OURO / PRATA / DIAMANTE</h2>
      <div class="collection-cover-rule"></div><p>COLETÂNEA OFICIAL</p><p>Resultados • Súmulas • Atletas • Arbitragem • Classificações</p><div class="collection-cover-footer">Desenvolvido por Luckmann</div>
    </section>
    ${section('01','Arbitragem',officialsBody)}
    ${section('02','Equipes participantes',teamsBody)}
    ${section('03','Atletas — ordem alfabética',athletesBody)}
    ${section('04','Jogos e resultados',gamesBody)}
    ${section('05','Súmulas dos jogos',matchSheets||'<p>Nenhuma súmula disponível.</p>')}
    ${section('06','Artilheiros',reportContent('artilheiros'))}
    ${section('07','Classificação dos grupos',reportContent('grupos'))}
    ${section('08','Classificação geral',reportContent('classificacao'))}
    ${section('09','Cartões — ordem alfabética dos atletas',reportContent('cartoes'))}
    ${section('10','Patrocinadores',sponsorsBody)}
  </div>`;
  document.querySelector('#collectionPrintHost')?.remove();
  const host=document.createElement('div');host.id='collectionPrintHost';host.innerHTML=collection;document.body.appendChild(host);
  return `<div class="report-preview"><div class="report-title-row"><h2>Coletânea oficial — ${esc(season)}</h2><button class="primary no-print" data-collection-print>🖨️ Imprimir / Salvar PDF</button></div><p class="muted">Documento completo organizado em capa e 10 seções.</p><div class="collection-preview">${collection}</div></div>`;
}
function reportContent(type){if(!canOperate()&&['selecao_copa','votos_atletas','votos_partidas','votacao_final'].includes(type))type='jogos';let title=({jogos:'Relatório de jogos',sumula:'Súmula do Jogo',atletas:'Relatório de atletas',atletas_equipe:'Atletas por equipe',equipes:'Relatório de equipes',cartoes:'Cartões',artilheiros:'Artilheiros',votos_partidas:'Votação por partida',votos_atletas:'Banco de votos',votacao_final:'Votação melhor atleta final',selecao_copa:'Seleção da Copa',classificacao:'Classificação',grupos:'Classificação por grupo'})[type];let body='';if(type==='coletanea')return '<div class="report-preview"><div class="report-title-row"><h2>Coletânea oficial</h2><button class="primary" data-build-collection>📚 Montar coletânea completa</button></div><p class="muted">Gera a capa e todas as seções solicitadas com os dados atuais do campeonato.</p><div id="collectionBuildResult"></div></div>';if(type==='sumula'){body=`<div class="sumula-selector no-print"><label>Selecione a partida<select id="reportMatchSelect"><option value="">Selecione...</option>${state.matches.map(x=>`<option value="${x.id}" ${x.id===state.reportMatchId?'selected':''}>${esc(teamName(x.home_team_id))} × ${esc(teamName(x.away_team_id))} • ${fmtDate(x.scheduled_at)}</option>`).join('')}</select></label></div>${sumulaReport(state.reportMatchId?state.selectedMatch:null)}`}if(type==='jogos')body=matchesTable(false,null,'report');if(type==='atletas'||type==='atletas_equipe'){const players=state.players.slice();body=`${type==='atletas_equipe'?athleteReportByTeamContinuous():athleteReportTable(players)}`}if(type==='equipes'){const stats=teamTournamentStats().slice().sort((a,b)=>a.gc-b.gc||b.gp-a.gp||a.team.name.localeCompare(b.team.name));body=`<div class="tablewrap"><table class="report-compact-table"><thead><tr><th>#</th><th>Equipe</th><th>Grupo</th><th>J</th><th>GP</th><th>GC</th><th>Média GC</th><th>SG</th></tr></thead><tbody>${stats.map((r,i)=>`<tr><td>${i+1}</td><td>${flag(r.team.name)} ${esc(r.team.name)}</td><td>${esc(state.groups.find(g=>g.id===r.team.group_id)?.name||'—')}</td><td>${r.games}</td><td><b>${r.gp}</b></td><td><b>${r.gc}</b></td><td><b>${r.games?((r.gc/r.games).toFixed(2)).replace('.',','):'0,00'}</b></td><td>${r.gp-r.gc}</td></tr>`).join('')}</tbody></table></div>`;}if(type==='artilheiros'){const map=scorersAllPhases();const totalGols=Object.values(map).reduce((total,gols)=>total+(Number(gols)||0),0);body=`<div class="tablewrap"><table class="report-compact-table"><thead><tr><th>#</th><th>Atleta</th><th>Equipe</th><th>Gols</th></tr></thead><tbody>${Object.entries(map).sort((a,b)=>b[1]-a[1]||playerName(a[0]).localeCompare(playerName(b[0]))).map(([id,n],i)=>`<tr><td>${i+1}</td><td>${esc(playerName(id))}</td><td>${flag(teamName(state.players.find(p=>p.id===id)?.team_id))} ${esc(teamName(state.players.find(p=>p.id===id)?.team_id))}</td><td><b>${n}</b></td></tr>`).join('')||'<tr><td colspan="4" class="muted">Nenhum gol registrado.</td></tr>'}</tbody><tfoot><tr><td colspan="3" style="text-align:right;font-weight:700">TOTAL DE GOLS</td><td><b>${totalGols}</b></td></tr></tfoot></table></div>`}

function copaSelectionReport(){
  const ballots=state.selectionBallots||[];
  const totals={ouro_prata:new Map(),diamante:new Map()};
  ballots.forEach(ballot=>{const type=ballot.selection_type;if(!totals[type]||!Array.isArray(ballot.player_ids))return;ballot.player_ids.forEach(id=>{const key=String(id);totals[type].set(key,(totals[type].get(key)||0)+1);});});
  const renderCategory=(type,label)=>{
    const rows=[...(totals[type]||new Map()).entries()].map(([id,votes])=>{const player=state.players.find(p=>String(p.id)===id);return player?{player,votes}:null;}).filter(Boolean).sort((a,b)=>b.votes-a.votes||String(a.player.full_name||a.player.name||'').localeCompare(String(b.player.full_name||b.player.name||''),'pt-BR'));
    const total=rows.reduce((sum,row)=>sum+row.votes,0);
    return `<section class="copa-selection-report-category"><h3>${label}</h3><div class="report-voting-summary"><span>Atletas votados: <b>${rows.length}</b></span><span>Total de votos: <b>${total}</b></span></div><div class="tablewrap"><table class="report-compact-table"><thead><tr><th>#</th><th>Nome</th><th>Apelido</th><th>Equipe</th><th>Posição</th><th>Quantidade de votos</th></tr></thead><tbody>${rows.map((row,index)=>`<tr><td>${index+1}</td><td>${esc(row.player.full_name||row.player.name||'—')}</td><td>${esc(row.player.nickname||'—')}</td><td>${flag(teamName(row.player.team_id))} ${esc(teamName(row.player.team_id))}</td><td>${esc(row.player.position||'—')}</td><td><b>${row.votes}</b></td></tr>`).join('')||'<tr><td colspan="6" class="muted">Nenhum voto registrado nesta categoria.</td></tr>'}</tbody></table></div></section>`;
  };
  return `<div class="report-voting-summary"><span>Votos Ouro + Prata: <b>${ballots.filter(x=>x.selection_type==='ouro_prata').length}</b></span><span>Votos Diamante: <b>${ballots.filter(x=>x.selection_type==='diamante').length}</b></span><span>Total de participações: <b>${ballots.length}</b></span></div>${renderCategory('ouro_prata','Seleção Ouro + Prata')}${renderCategory('diamante','Seleção Diamante')}<p class="muted">Cada voto confirmado corresponde a uma seleção de 11 atletas. A quantidade exibida para cada atleta representa o número de cédulas em que ele foi escolhido.</p>`;
}

function votingReport(type){const rows=(state.publicVotes||[]).filter(v=>v.vote_type===type).map(v=>{const p=state.players.find(x=>String(x.id)===String(v.player_id));return {p,votes:Number(v.total||0)}}).filter(x=>x.p).sort((a,b)=>b.votes-a.votes||playerName(a.p.id).localeCompare(playerName(b.p.id)));const total=rows.reduce((a,x)=>a+x.votes,0);return `<div class="report-voting-summary"><span>Total de votos: <b>${total}</b></span><span>Participantes votados: <b>${rows.length}</b></span></div><div class="tablewrap"><table class="report-compact-table report-voting-table"><thead><tr><th>#</th><th>Atleta</th><th>Equipe</th><th>Categoria</th><th>Votos</th><th>%</th></tr></thead><tbody>${rows.map((x,i)=>{const pct=total?((x.votes*100)/total).toFixed(1).replace('.',','):'0,0';return `<tr><td>${i+1}</td><td>${esc(playerName(x.p.id))}</td><td>${flag(teamName(x.p.team_id))} ${esc(teamName(x.p.team_id))}</td><td>${esc(cat(x.p.category)||'')}</td><td><b>${x.votes}</b></td><td>${pct}%</td></tr>`}).join('')||'<tr><td colspan="6" class="muted">Nenhum voto registrado.</td></tr>'}</tbody></table></div>`}
if(type==='votos_campeonato')return '';if(type==='votos_partidas')body=votesByMatchReport();if(type==='votacao_final')body=votingReport('final');if(type==='selecao_copa')body=copaSelectionReport();if(type==='votos_atletas')body=votesByAthleteReport();if(type==='cartoes')body=cartoesReport();if(type==='classificacao')body=standingsTable(calcStandings());if(type==='grupos'){const activeTeamIds=new Set(state.matches.flatMap(m=>[m.home_team_id,m.away_team_id].filter(Boolean)));const activeGroups=state.groups.slice().sort((a,b)=>a.position-b.position).filter(g=>state.teams.some(t=>t.group_id===g.id&&activeTeamIds.has(t.id)));body=activeGroups.map(g=>{const teamIds=state.teams.filter(t=>t.group_id===g.id&&activeTeamIds.has(t.id)).map(t=>t.id);return `<h3>${esc(g.name)}</h3>${standingsTable(calcStandings(teamIds))}`}).join('')||'<div class="empty">Nenhum grupo com jogos cadastrados.</div>';}const printBtn='<button class="primary no-print" data-report-print>🖨️ Imprimir / Salvar PDF</button>';return `<div class="report-preview"><div class="report-title-row"><h2>${title}</h2>${printBtn}</div>${body}</div>`}
function ensureSuspendedReportStyle(){if(document.getElementById('report-suspended-style'))return;const st=document.createElement('style');st.id='report-suspended-style';st.textContent='.report-suspended-label{color:#b42318;font-weight:800;white-space:nowrap}';document.head.appendChild(st)}
function sumulaReport(m){ensureSuspendedReportStyle();if(!m)return '<div class="empty">Selecione uma partida para gerar a súmula.</div>';const h=teamName(m.home_team_id),a=teamName(m.away_team_id);const ref=(id)=>state.referees.find(r=>r.id===id)?.name||'—';const status=matchStatusLabel(m.status);const typeLabel=e=>({gol:'⚽ Gol',gol_contra:'🥅 Gol Contra',cartao_amarelo:'🟨 Cartão Amarelo',cartao_vermelho:'🟥 Cartão Vermelho',substituicao:'🔄 Substituição',incidente:'Incidente'})[e.type]||e.type;const eventRows=state.events.slice().sort((x,y)=>{const hx=x.half==='2T'?2:1,hy=y.half==='2T'?2:1;return hx-hy||(((x.minute||0)*60+(x.second||0))-((y.minute||0)*60+(y.second||0)))}).map(e=>{const team=teamName(e.team_id);const player=e.player_id?playerName(e.player_id):'';let detail=e.description||(e.player_id?matchPlayerLabel(e.player_id,m.id):player)||'—';if(e.type==='substituicao'&&e.related_player_id)detail=e.description||`Sai: ${matchPlayerLabel(e.player_id,m.id)||'—'} • Entra: ${matchPlayerLabel(e.related_player_id,m.id)||'—'}`;const halfLabel=e.half==='2T'?'2º T':'1º T';return `<tr><td><b>${halfLabel} • ${String(e.minute||0).padStart(2,'0')}:${String(e.second||0).padStart(2,'0')}</b></td><td>${typeLabel(e)}</td><td>${esc(team)}</td><td>${esc(detail)}</td></tr>`}).join('');const lineupRows=(teamId)=>state.players.filter(p=>p.team_id===teamId).sort((x,y)=>(Number(matchShirtNumber(x.id,m.id))||999)-(Number(matchShirtNumber(y.id,m.id))||999)).map(p=>{const lineup=state.lineups.find(x=>String(x.player_id)===String(p.id));const suspended=lineup?.status==='suspenso';const playerLabel=`${esc(p.full_name||p.name)}${suspended?' <strong class="report-suspended-label">(SUSPENSO)</strong>':''}`;return `<tr><td><b>${matchShirtNumber(p.id,m.id)??'—'}</b></td><td>${playerLabel}</td><td>${esc(p.nickname||'—')}</td><td>${esc(cat(p.category))}</td><td>${age(p.birth_date)}</td></tr>`}).join('');return `<div class="report-preview sumula-print"><div class="sumula-match"><div><b>${flag(h)} ${esc(h)}</b><strong>${m.home_score||0} × ${m.away_score||0}</strong><b>${esc(a)} ${flag(a)}</b></div><p><b>Status:</b> ${status} &nbsp; <b>Data:</b> ${fmtDate(m.scheduled_at)} &nbsp; <b>Campo:</b> ${esc(m.field_name||'—')}</p></div><div class="sumula-officials"><b>Arbitragem:</b> Árbitro: ${esc(ref(m.referee_id))} • Assistente 1: ${esc(ref(m.assistant_1_id))} • Assistente 2: ${esc(ref(m.assistant_2_id))} • Mesário: ${esc(ref(m.fourth_official_id))}</div><div class="sumula-grid sumula-grid-stacked"><div><h3>${flag(h)} ${esc(h)}</h3><table class="sumula-roster-table"><colgroup><col style="width:5%"><col style="width:40%"><col style="width:20%"><col style="width:23%"><col style="width:12%"></colgroup><tr><th>Nº</th><th>NOME COMPLETO</th><th>APELIDO</th><th>CATEGORIA</th><th>IDADE</th></tr>${lineupRows(m.home_team_id)}</table></div><div><h3>${flag(a)} ${esc(a)}</h3><table class="sumula-roster-table"><colgroup><col style="width:5%"><col style="width:40%"><col style="width:20%"><col style="width:23%"><col style="width:12%"></colgroup><tr><th>Nº</th><th>NOME COMPLETO</th><th>APELIDO</th><th>CATEGORIA</th><th>IDADE</th></tr>${lineupRows(m.away_team_id)}</table></div></div><h3>Eventos da partida</h3><table><tr><th>Tempo</th><th>Evento</th><th>Equipe</th><th>Detalhes</th></tr>${eventRows||'<tr><td colspan="4">Nenhuma ocorrência registrada.</td></tr>'}</table></div>`}
function matchCard(m){const h=teamName(m.home_team_id),a=teamName(m.away_team_id);return `<div class="matchmini"><div>${flag(h)} <b>${esc(h)}</b></div><div class="scoremini">${m.home_score}<span>×</span>${m.away_score}</div><div><b>${esc(a)}</b> ${flag(a)}</div><button class="smallbtn" data-open-match="${m.id}">Súmula</button></div>`}
function ensureLiveFunctionStyles(){if(document.getElementById('live-function-tabs-style'))return;const st=document.createElement('style');st.id='live-function-tabs-style';st.textContent=`.live-function-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0 16px;padding:6px;background:#eaf2ed;border:1px solid #d5e3da;border-radius:14px;position:sticky;top:6px;z-index:20}.live-function-tab{min-height:54px;padding:12px 10px;border:1px solid #cbdcd1;border-radius:10px;background:#fff;color:#07543b;font-weight:800;font-size:clamp(13px,1.5vw,17px);cursor:pointer}.live-function-tab.active{background:#087448;color:#fff;border-color:#087448;box-shadow:0 3px 10px #064e3526}.live-function-panel[hidden]{display:none!important}.live-function-panel{min-width:0}.live-occurrences-panel,.live-lineup-panel{margin-top:10px}.live-function-panel .sheet-content-stack{display:grid;gap:14px}@media(max-width:600px){.live-function-tabs{gap:5px;padding:4px}.live-function-tab{min-height:48px;padding:8px 4px;font-size:12px;border-radius:8px}}`;document.head.appendChild(st)}
function liveSheet(){
  ensureLiveFunctionStyles();
  const m=state.selectedMatch;
  if(!m)return '';
  const h=teamName(m.home_team_id),a=teamName(m.away_team_id);
  const official=(id,label)=>{const r=state.referees.find(x=>x.id===id);return r?`<span><b>${label}:</b> ${esc(r.name)}</span>`:''};
  const publicMode=!canLiveOperate();
  const publicInfo=publicMode?`<div class="public-match-info"><span>📅 ${fmtDate(m.scheduled_at)}</span><span>📍 ${esc(m.field_name||'Campo não informado')}</span><span>⚽ ${m.status==='ao_vivo'?'Partida em andamento':matchStatusLabel(m.status)}</span></div>`:'';
  const activeFunction=['jogo','ocorrencias','sumula'].includes(state.liveFunction)?state.liveFunction:'jogo';
  const functionTabs=`<nav class="live-function-tabs" aria-label="Funções do jogo ao vivo"><button type="button" class="live-function-tab ${activeFunction==='jogo'?'active':''}" data-live-function="jogo">⚽ Jogo</button><button type="button" class="live-function-tab ${activeFunction==='ocorrencias'?'active':''}" data-live-function="ocorrencias">📝 Ocorrências</button><button type="button" class="live-function-tab ${activeFunction==='sumula'?'active':''}" data-live-function="sumula">📋 Súmula / Escalação</button></nav>`;
  return `<div class="live-sheet ${publicMode?'public-live-sheet':''}">
    ${functionTabs}
    <section class="live-function-panel" data-live-panel="jogo" ${activeFunction!=='jogo'?'hidden':''}>
    <div class="sheet-head">
      <div>
        <span class="status">${m.reopened_at&&m.status==='agendado'?'REABERTA':m.status.toUpperCase()}</span>
        <div class="match-goals">
          <div class="goal-team"><div class="goal-buttons">${!publicMode?`<button class="goalbtn" data-score-dec="${m.home_team_id}">−</button>`:''}<strong>${m.home_score||0}</strong>${!publicMode?`<button class="goalbtn" data-score-inc="${m.home_team_id}">+</button>`:''}</div><b>${flag(h)} ${esc(h)}</b></div>
          <div class="goal-x">×</div>
          <div class="goal-team"><div class="goal-buttons">${!publicMode?`<button class="goalbtn" data-score-dec="${m.away_team_id}">−</button>`:''}<strong>${m.away_score||0}</strong>${!publicMode?`<button class="goalbtn" data-score-inc="${m.away_team_id}">+</button>`:''}</div><b>${flag(a)} ${esc(a)}</b></div>
        </div>
        ${publicInfo}
        <div class="officials">${official(m.referee_id,'Árbitro')}${official(m.assistant_1_id,'Assistente 1')}${official(m.assistant_2_id,'Assistente 2')}${official(m.fourth_official_id,'Mesário')}</div>
      </div>
      <div class="clock"><div class="digital-wall-clock" id="digitalWallClock">${new Date().toLocaleTimeString('pt-BR',{hour12:false})}</div><div id="matchClock">${matchClock(m)}</div><small>${state.timerHalf==='2T'?'2º TEMPO':state.timerHalf==='1T'?'1º TEMPO':m.status==='encerrado'?'ENCERRADO':'PARADO'}</small></div>
    </div>
    ${controlBar(m)}
    ${correctionPanel(m)}
    </section>
    <section class="live-function-panel live-occurrences-panel" data-live-panel="ocorrencias" ${activeFunction!=='ocorrencias'?'hidden':''}>
      <div class="sheet-content-stack">${publicMode?'':eventPanel(m)}${eventTimeline(m)}</div>
    </section>
    <section class="live-function-panel live-lineup-panel" data-live-panel="sumula" ${activeFunction!=='sumula'?'hidden':''}>
      <div class="sheet-content-stack">${lineupPanel(m)}<div class="live-voting-shortcut"><button type="button" class="primary" data-live-match-voting="${m.id}">🗳️ Acessar votação de melhor atleta desta partida</button></div>${canLiveOperate()?`<div class="save-lineup-bar"><button class="secondary save-lineup-btn" data-action="saveLineup" ${m.status==='encerrado'?'disabled':''}>💾 Salvar situação dos atletas</button></div>`:''}</div>
    </section>
  </div>`;
}
let digitalClockInterval=null;
function updateDigitalWallClock(){
  const el=document.querySelector('#digitalWallClock');
  if(el)el.textContent=new Date().toLocaleTimeString('pt-BR',{hour12:false});
}
function startDigitalWallClock(){
  stopDigitalWallClock();
  const el=document.getElementById('digitalWallClock');
  if(!el)return;
  el.style.cssText='display:block!important;visibility:visible!important;opacity:1!important;position:relative!important;width:100%!important;min-height:26px!important;margin:0 0 7px!important;padding:4px 6px!important;box-sizing:border-box!important;background:#e8f5ed!important;border:1px solid #9bcbb0!important;border-radius:7px!important;color:#075b36!important;font-family:Arial,sans-serif!important;font-size:20px!important;font-weight:900!important;line-height:1.25!important;letter-spacing:2px!important;text-align:center!important;font-variant-numeric:tabular-nums!important;';
  updateDigitalWallClock();
  digitalClockInterval=setInterval(updateDigitalWallClock,1000);
}
function stopDigitalWallClock(){
  if(digitalClockInterval)clearInterval(digitalClockInterval);
  digitalClockInterval=null;
}
function ensureDigitalWallClockStyles(){
  if(document.getElementById('digitalWallClockStyles'))return;
  const style=document.createElement('style');
  style.id='digitalWallClockStyles';
  style.textContent=`#digitalWallClock.digital-wall-clock{display:block!important;visibility:visible!important;opacity:1!important;min-height:26px!important;margin:0 0 7px!important;padding:4px 6px!important;box-sizing:border-box!important;background:#e8f5ed!important;border:1px solid #9bcbb0!important;border-radius:7px!important;color:#075b36!important;font-family:Arial,sans-serif!important;font-size:20px!important;font-weight:900!important;line-height:1.25!important;letter-spacing:2px!important;text-align:center!important;font-variant-numeric:tabular-nums!important}.clock #matchClock{font-variant-numeric:tabular-nums}`;
  document.head.appendChild(style);
}
function matchClock(m){if(state.timerHalf)return fmtSec(elapsedSeconds(m));if(m?.status==='encerrado')return fmtSec((m.second_half_elapsed_seconds||0)+(m.first_half_elapsed_seconds||0));return '00:00'}
function liveRuntimeKey(matchId){return `ouro_prata_live_runtime_v71_${state.competition?.id||'sem_competicao'}_${matchId}`}
function saveLiveRuntimeState(){
  const matchId=state.selectedMatch?.id;if(!matchId)return;
  const snapshot={version:1,matchId:String(matchId),timerHalf:state.timerHalf||null,timerStartedAt:state.timerStartedAt||null,eventClockSeconds:Number(state.eventClockSeconds)||0,eventHalf:state.eventHalf||'1T',eventType:state.eventType||'gol',eventTimerStartedAt:state.eventTimerStartedAt||null,savedAt:new Date().toISOString()};
  try{localStorage.setItem(liveRuntimeKey(matchId),JSON.stringify(snapshot))}catch(e){console.warn('Não foi possível preservar o estado ao vivo neste dispositivo.',e)}
}
function restoreLiveRuntimeState(matchId,match){
  let snapshot=null;try{snapshot=JSON.parse(localStorage.getItem(liveRuntimeKey(matchId))||'null')}catch{}
  if(!snapshot||String(snapshot.matchId)!==String(matchId))return;
  state.timerHalf=snapshot.timerHalf==='1T'||snapshot.timerHalf==='2T'?snapshot.timerHalf:null;
  state.timerStartedAt=snapshot.timerStartedAt||null;
  state.eventClockSeconds=Math.max(0,Number(snapshot.eventClockSeconds)||0);
  state.eventHalf=snapshot.eventHalf==='2T'?'2T':'1T';
  state.eventType=snapshot.eventType||'gol';
  state.eventTimerStartedAt=snapshot.eventTimerStartedAt||null;
  if(match?.status==='encerrado'){state.timerStartedAt=null;state.eventTimerStartedAt=null;state.timerHalf=null;}
  if(state.timerStartedAt&&Number.isNaN(new Date(state.timerStartedAt).getTime()))state.timerStartedAt=null;
  if(state.eventTimerStartedAt&&Number.isNaN(new Date(state.eventTimerStartedAt).getTime()))state.eventTimerStartedAt=null;
}
function fmtSec(s){const min=Math.floor(s/60),sec=s%60;return String(min).padStart(2,'0')+':'+String(sec).padStart(2,'0')}
function controlBar(m){if(!canLiveOperate())return `<div class="public-live-banner">🔴 <b>Acompanhamento ao vivo</b></div>`;const disabled=m.status==='encerrado';return `<div class="controlbar"><button class="${state.timerHalf==='1T'?'primary half-active':''}" ${disabled?'disabled':''} data-action="start1">▶ Iniciar 1º tempo</button><button class="${state.timerHalf==='2T'?'primary half-active':''}" ${disabled?'disabled':''} data-action="start2">▶ Iniciar 2º tempo</button><button ${disabled?'disabled':''} data-action="pause">⏸ Pausar</button><button ${disabled?'disabled':''} data-minute-adjust="1">+ 1 min</button><button ${disabled?'disabled':''} data-clock-adjust="1">+ 1 seg</button><button ${disabled?'disabled':''} data-minute-adjust="-1">− 1 min</button><button ${disabled?'disabled':''} data-clock-adjust="-1">− 1 seg</button><button ${disabled?'disabled':''} data-action="resetMatchClock">↺ Zerar tempo</button><button class="danger" ${disabled?'disabled':''} data-action="finish">■ Encerrar partida</button></div>`}
function correctionPanel(m){if(!canLiveOperate()||!m.reopened_at||m.status!=='agendado')return '';return `<div class="panel correction"><div class="panelhead"><div><h3>🔧 Correção da partida</h3><p class="muted">Partida reaberta. Você pode corrigir o resultado e os eventos.</p></div></div><div class="eventform"><label>Placar ${esc(teamName(m.home_team_id))}<input id="corrHome" type="number" min="0" value="${m.home_score||0}"></label><label>Placar ${esc(teamName(m.away_team_id))}<input id="corrAway" type="number" min="0" value="${m.away_score||0}"></label><button class="primary" data-action="saveScoreCorrection">💾 Salvar resultado</button></div></div>`}
function eventPanel(m){
  const locked=m.status==='encerrado';
  const disabled=locked||!canLiveOperate();
  const types=[['gol','⚽','Gol'],['gol_contra','🥅','Gol Contra'],['cartao_amarelo','🟨','Cartão Amarelo'],['cartao_vermelho','🟥','Cartão Vermelho'],['substituicao','🔄','Substituição']];
  return `<div class="eventpanel ${locked?'eventpanel-locked':''}">
    ${locked?'<div class="notice event-locked-notice">🔒 <b>Partida encerrada.</b> Não é permitido incluir ou alterar ocorrências. Para correções, utilize <b>Reabrir partida</b>.</div>':''}
    ${!locked&&!canLiveOperate()?'<div class="notice">🔒 Faça login com perfil autorizado para registrar ocorrências.</div>':''}
    <div class="event-section"><label>Tempo da ocorrência</label>
      <div class="event-clock-layout">
        <div class="event-half-selector"><button type="button" class="smallbtn event-half-btn ${state.eventHalf==='1T'?'event-half-active':''}" data-event-half="1T" ${disabled?'disabled':''}>1º Tempo</button><button type="button" class="smallbtn event-half-btn ${state.eventHalf==='2T'?'event-half-active':''}" data-event-half="2T" ${disabled?'disabled':''}>2º Tempo</button></div>
        <span class="event-clock" id="eventClock">${fmtSec(state.eventClockSeconds)}</span>
        <div class="event-timer-actions"><button type="button" class="smallbtn primary" data-event-timer="toggle" ${disabled?'disabled':''}>${state.eventTimerStartedAt?'⏸ Pausar':'▶ Cronômetro'}</button><button type="button" class="smallbtn primary" data-event-timer="reset" ${disabled?'disabled':''}>↺ Zerar</button></div>
      </div>
      <div class="event-adjust-group"><button type="button" class="smallbtn" data-event-clock-adjust="60" ${disabled?'disabled':''}>+ 1 min</button><button type="button" class="smallbtn" data-event-clock-adjust="1" ${disabled?'disabled':''}>+ 1 seg</button><button type="button" class="smallbtn" data-event-clock-adjust="-60" ${disabled?'disabled':''}>− 1 min</button><button type="button" class="smallbtn" data-event-clock-adjust="-1" ${disabled?'disabled':''}>− 1 seg</button></div>
      <small class="muted">Tempo selecionado: <b>${state.eventHalf==='2T'?'2º tempo':'1º tempo'}</b> • o cronômetro da ocorrência zera após o registro.</small>
    </div>
    <div class="event-section"><label>Tipo de ocorrência</label><div class="event-type-grid">${types.map(([v,icon,label],i)=>`<button type="button" class="event-type-btn ${(state.eventType||'gol')===v?'selected':''}" data-event-type="${v}" ${disabled?'disabled':''}><span>${icon}</span><b>${label}</b></button>`).join('')}</div><select id="eventType" class="event-type-hidden" aria-hidden="true"><option value="gol" ${(state.eventType||'gol')==='gol'?'selected':''}>Gol</option><option value="gol_contra" ${(state.eventType||'gol')==='gol_contra'?'selected':''}>Gol Contra</option><option value="cartao_amarelo" ${(state.eventType||'gol')==='cartao_amarelo'?'selected':''}>Cartão Amarelo</option><option value="cartao_vermelho" ${(state.eventType||'gol')==='cartao_vermelho'?'selected':''}>Cartão Vermelho</option><option value="substituicao" ${(state.eventType||'gol')==='substituicao'?'selected':''}>Substituição</option></select></div>
    <div class="event-section"><label>Equipe e atleta</label><div class="event-fields-grid">
      <div><small>Equipe</small><select id="eventTeam" ${disabled?'disabled':''}><option value="">Selecione a equipe</option><option value="${m.home_team_id}">${esc(teamName(m.home_team_id))}</option><option value="${m.away_team_id}">${esc(teamName(m.away_team_id))}</option></select></div>
      <div id="normalEventPlayer"><small>Atleta</small><select id="eventPlayer" ${disabled?'disabled':''}><option value="">Selecione o atleta</option></select></div>
      <div id="substitutionPlayers" class="substitution-grid" style="display:none"><div><small>Sai</small><select id="eventSubOut" ${disabled?'disabled':''}><option value="">Selecione o atleta</option></select></div><div><small>Entra</small><select id="eventSubIn" ${disabled?'disabled':''}><option value="">Selecione o atleta</option></select></div></div>
    </div></div>
    <input id="eventMinute" type="hidden" value="${Math.floor(state.eventClockSeconds/60)}"/>
    <div class="event-form-actions"><button class="primary event-save-btn" ${disabled?'disabled':''} data-action="event">💾 Registrar ocorrência</button></div>
  </div>`
}
function elapsedSeconds(m){const half=state.timerHalf;let base=0;if(half==='1T')base=m?.first_half_elapsed_seconds||0;else if(half==='2T')base=m?.second_half_elapsed_seconds||0;else return 0;return base+(state.timerStartedAt?Math.max(0,Math.floor((Date.now()-new Date(state.timerStartedAt).getTime())/1000)):0)}
function eventElapsedSeconds(){return state.eventClockSeconds+(state.eventTimerStartedAt?Math.max(0,Math.floor((Date.now()-new Date(state.eventTimerStartedAt).getTime())/1000)):0)}
function currentMinute(){return Math.floor(eventElapsedSeconds()/60)}
function currentSecond(){return eventElapsedSeconds()%60}
function currentClock(){return fmtSec(eventElapsedSeconds())}
function adjustEventClock(delta){if(!canLiveOperate()||state.selectedMatch?.status==='encerrado')return;state.eventClockSeconds=Math.max(0,state.eventClockSeconds+delta);saveLiveRuntimeState();updateEventClockDom()}
function updateEventClockDom(){const t=fmtSec(state.eventClockSeconds);document.querySelectorAll('#eventClock,.sub-clock-inline .event-clock').forEach(el=>el.textContent=t);const mi=document.querySelector('#eventMinute');if(mi)mi.value=Math.floor(state.eventClockSeconds/60)}
function toggleEventTimer(){if(!canLiveOperate()||state.selectedMatch?.status==='encerrado')return;if(state.eventTimerStartedAt){state.eventClockSeconds+=Math.max(0,Math.floor((Date.now()-new Date(state.eventTimerStartedAt).getTime())/1000));state.eventTimerStartedAt=null;stopEventTicker()}else{state.eventTimerStartedAt=new Date().toISOString();startEventTicker()}saveLiveRuntimeState();render()}
function resetEventTimer(){if(!canLiveOperate()||state.selectedMatch?.status==='encerrado')return;if(!window.confirm('Confirma zerar o cronômetro do tempo de ocorrência?'))return;state.eventTimerStartedAt=null;stopEventTicker();state.eventClockSeconds=0;saveLiveRuntimeState();render()}
function startEventTicker(){stopEventTicker();state.eventTimerInterval=setInterval(()=>{const base=state.eventClockSeconds;const running=state.eventTimerStartedAt?Math.max(0,Math.floor((Date.now()-new Date(state.eventTimerStartedAt).getTime())/1000)):0;const t=fmtSec(base+running);document.querySelectorAll('#eventClock,.sub-clock-inline .event-clock').forEach(el=>el.textContent=t);const mi=document.querySelector('#eventMinute');if(mi)mi.value=Math.floor((base+running)/60)},1000)}
function stopEventTicker(){if(state.eventTimerInterval)clearInterval(state.eventTimerInterval);state.eventTimerInterval=null}
function matchShirtNumber(playerId,matchId=state.selectedMatch?.id){const p=state.players.find(x=>String(x.id)===String(playerId));const l=(state.lineups||[]).find(x=>String(x.player_id)===String(playerId)&&String(x.match_id)===String(matchId));return l?.match_shirt_number??p?.shirt_number??null}
function matchPlayerLabel(playerId,matchId=state.selectedMatch?.id){const p=state.players.find(x=>String(x.id)===String(playerId));if(!p)return 'Atleta';const n=matchShirtNumber(playerId,matchId);return `${n!==null&&n!==''?`Nº ${String(n).padStart(2,'0')} - `:''}${p.full_name||p.name||'Atleta'}`}
function eventTimeline(m=state.selectedMatch){
  const editable=canLiveOperate() && m?.status!=='encerrado';
  const events=state.events.slice().sort((a,b)=>{const ha=a.half==='2T'?2:1,hb=b.half==='2T'?2:1;return ha-hb||(((a.minute||0)*60+(a.second||0))-((b.minute||0)*60+(b.second||0)))});
  const typeOptions=(value)=>['gol','gol_contra','cartao_amarelo','cartao_vermelho','substituicao'].map(t=>`<option value="${t}" ${value===t?'selected':''}>${esc(eventLabel(t))}</option>`).join('');
  const row=(e)=>{
    const editing=state.editingEventId===e.id;
    const half=e.half==='2T'?'2T':'1T';
    if(editing){
      const teamPlayers=state.players.filter(p=>p.team_id===e.team_id).sort((a,b)=>(Number(a.shirt_number)||999)-(Number(b.shirt_number)||999));
      const playerOpts=teamPlayers.map(p=>`<option value="${p.id}" ${e.player_id===p.id?'selected':''}>${matchShirtNumber(p.id,m.id)?`#${String(matchShirtNumber(p.id,m.id)).padStart(2,'0')} - `:''}${esc(p.full_name||p.name)}</option>`).join('');
      const relatedOpts=teamPlayers.map(p=>`<option value="${p.id}" ${e.related_player_id===p.id?'selected':''}>${matchShirtNumber(p.id,m.id)?`#${String(matchShirtNumber(p.id,m.id)).padStart(2,'0')} - `:''}${esc(p.full_name||p.name)}</option>`).join('');
      return `<div class="eventrow eventrow-editing"><span class="eventicon">${eventIcon(e.type)}</span><div class="event-edit-inline"><select id="evtType-${e.id}">${typeOptions(e.type)}</select><select id="evtHalf-${e.id}"><option value="1T" ${half==='1T'?'selected':''}>1º Tempo</option><option value="2T" ${half==='2T'?'selected':''}>2º Tempo</option></select><select id="evtTeam-${e.id}"><option value="">Equipe</option><option value="${m.home_team_id}" ${e.team_id===m.home_team_id?'selected':''}>${esc(teamName(m.home_team_id))}</option><option value="${m.away_team_id}" ${e.team_id===m.away_team_id?'selected':''}>${esc(teamName(m.away_team_id))}</option></select>${e.type==='substituicao'?`<select id="evtPlayer-${e.id}"><option value="">Sai</option>${playerOpts}</select><select id="evtRelatedPlayer-${e.id}"><option value="">Entra</option>${relatedOpts}</select>`:`<select id="evtPlayer-${e.id}"><option value="">Atleta</option>${playerOpts}</select>`}<input id="evtMinute-${e.id}" type="number" min="0" max="150" value="${e.minute??0}" placeholder="Min"><input id="evtSecond-${e.id}" type="number" min="0" max="59" value="${e.second??0}" placeholder="Seg"></div><span class="event-actions"><button type="button" class="smallbtn" data-event-edit-cancel="${e.id}">Cancelar</button><button type="button" class="smallbtn danger" data-event-delete="${e.id}">🗑️ Excluir</button><button type="button" class="smallbtn primary" data-event-save="${e.id}">💾 Salvar</button></span></div>`;
    }
    return `<div class="eventrow"><span class="eventicon">${eventIcon(e.type)}</span><div><b>${esc(eventLabel(e.type))}</b> <span class="muted">${half==='2T'?'2º T':'1º T'} • ${String(e.minute??0).padStart(2,'0')}:${String(e.second??0).padStart(2,'0')}</span><div>${esc(e.description||`${e.type==='substituicao'?'Sai: ':''}${e.player_id?matchPlayerLabel(e.player_id,m.id):''}${e.related_player_id?` → Entra: ${matchPlayerLabel(e.related_player_id,m.id)}`:''}`)}</div></div><span class="event-actions"><span class="muted">${esc(teamName(e.team_id))}</span>${editable?`<button type="button" class="smallbtn" data-event-edit="${e.id}">✏️ Alterar</button><button type="button" class="smallbtn danger" data-event-delete="${e.id}">🗑️ Excluir</button>`:''}</span></div>`;
  };
  const home=events.filter(e=>e.team_id===m?.home_team_id), away=events.filter(e=>e.team_id===m?.away_team_id), other=events.filter(e=>e.team_id!==m?.home_team_id&&e.team_id!==m?.away_team_id);
  const column=(teamId,items)=>{const renderHalf=(half,label)=>{const list=items.filter(e=>(e.half==='2T'?'2T':'1T')===half);return `<div class="event-half-group"><div class="event-half-title">${label}</div>${list.length?list.map(row).join(''):`<div class="empty team-events-empty">Nenhum evento.</div>`}</div>`};return `<div class="team-events-column"><div class="team-events-head">${flag(teamName(teamId))} <b>${esc(teamName(teamId))}</b></div>${renderHalf('1T','1º Tempo')}${renderHalf('2T','2º Tempo')}</div>`};
  return `<div class="timeline match-events-below"><div class="panelhead"><h3>Eventos da partida</h3><span class="tag">${events.length} eventos</span></div><div class="match-events-grid">${column(m.home_team_id,home)}${column(m.away_team_id,away)}${other.length?column('',other):''}</div></div>`;
}
function eventIcon(t){return {gol:'⚽',gol_contra:'🥅',cartao_amarelo:'🟨',cartao_vermelho:'🟥',substituicao:'🔄',incidente:'📝'}[t]||'•'}
function eventLabel(t){return {gol:'Gol',gol_contra:'Gol Contra',cartao_amarelo:'Cartão amarelo',cartao_vermelho:'Cartão vermelho',substituicao:'Substituição',incidente:'Incidente'}[t]||t}
function lineupStatusLabel(st){return st==='titular'?'Titular':st==='suspenso'?'Suspenso':st==='nao_compareceu'?'Ausente':'Reserva'}
function lineupCategorySummaryHtml(tid){const ps=state.players.filter(p=>p.team_id===tid);const rows={Prata:{titular:0,reserva:0,nao_compareceu:0,suspenso:0},Ouro:{titular:0,reserva:0,nao_compareceu:0,suspenso:0},Diamante:{titular:0,reserva:0,nao_compareceu:0,suspenso:0}};ps.forEach(p=>{const category=String(cat(p.category)||'').trim();const key=Object.keys(rows).find(k=>category.toLocaleLowerCase('pt-BR')===k.toLocaleLowerCase('pt-BR'));if(!key)return;const st=state.lineups.find(x=>x.player_id===p.id)?.status||'nao_compareceu';rows[key][st]=(rows[key][st]||0)+1});const n=v=>String(v||0).padStart(2,'0');return `<div class="lineup-category-summary" data-lineup-category-counts="${esc(tid)}"><div class="lineup-category-summary-title"><span>Categoria</span><span>Titular</span><span>Reserva</span><span>Ausente</span><span>Suspenso</span></div>${Object.keys(rows).map(k=>`<div class="lineup-category-summary-row"><b>${k}</b><span>${n(rows[k].titular)}</span><span>${n(rows[k].reserva)}</span><span>${n(rows[k].nao_compareceu)}</span><span>${n(rows[k].suspenso)}</span></div>`).join('')}</div>`}
function updateLineupCounts(teamEl){if(!teamEl)return;const tid=teamEl.dataset.lineupTeam;const box=teamEl.querySelector('[data-lineup-category-counts]');if(!tid||!box)return;const ps=[...teamEl.querySelectorAll('[data-player-row]')].map(row=>({id:row.dataset.playerRow,category:row.querySelector('.lineup-category')?.textContent?.trim()||'',status:row.querySelector('[data-lineup-status]')?.dataset.status||'nao_compareceu'}));const rows={Prata:{titular:0,reserva:0,nao_compareceu:0,suspenso:0},Ouro:{titular:0,reserva:0,nao_compareceu:0,suspenso:0},Diamante:{titular:0,reserva:0,nao_compareceu:0,suspenso:0}};ps.forEach(p=>{const key=Object.keys(rows).find(k=>p.category.toLocaleLowerCase('pt-BR')===k.toLocaleLowerCase('pt-BR'));if(key)rows[key][p.status]=(rows[key][p.status]||0)+1});const n=v=>String(v||0).padStart(2,'0');box.innerHTML=`<div class="lineup-category-summary-title"><span>Categoria</span><span>Titular</span><span>Reserva</span><span>Ausente</span><span>Suspenso</span></div>${Object.keys(rows).map(k=>`<div class="lineup-category-summary-row"><b>${k}</b><span>${n(rows[k].titular)}</span><span>${n(rows[k].reserva)}</span><span>${n(rows[k].nao_compareceu)}</span><span>${n(rows[k].suspenso)}</span></div>`).join('')}`}
function lineupPanel(m){const editable=canLiveOperate()&&m.status!=='encerrado';const teamBlocks=[m.home_team_id,m.away_team_id].map(tid=>{const ps=state.players.filter(p=>p.team_id===tid).sort((a,b)=>(a.shirt_number||999)-(b.shirt_number||999));return `<div class="lineupteam" data-lineup-team="${esc(tid)}"><div class="lineupteam-head"><div class="lineupteam-title"><h4>${flag(teamName(tid))} ${esc(teamName(tid))}</h4></div><span class="tag">${ps.length} atletas</span></div><div class="lineup-category-summary-wrap"><div class="lineup-category-summary-caption">Resumo por categoria</div>${lineupCategorySummaryHtml(tid)}</div><div class="lineup-list">${ps.length?ps.map(p=>{const l=state.lineups.find(x=>x.player_id===p.id);const st=l?.status||'nao_compareceu';const suspended=st==='suspenso';const present=!['nao_compareceu','suspenso'].includes(st);const nm=esc(p.full_name||p.name||'');const category=esc(cat(p.category)||'—');const matchShirt=l?.match_shirt_number??p.shirt_number;const situationLabel=lineupStatusLabel(st);return `<div class="playerline lineup-player-row ${present?'is-present':'is-absent'} ${suspended?'is-suspended':''}" data-player-row="${p.id}"><label class="presence-control"><input type="checkbox" data-lineup-present="${p.id}" ${present?'checked':''} ${suspended||!editable?'disabled':''}><span class="presence-box"></span><span class="player-name-wrap"><b>${matchShirt?`${esc(matchShirt)} `:''}${nm}</b></span></label><span class="lineup-nickname" title="Apelido">${esc(p.nickname||p.apelido||'—')}</span><span class="lineup-category" title="Categoria">${category}</span><button type="button" class="statusbtn ${suspended?'status-suspenso':st==='nao_compareceu'?'status-nao_compareceu':st==='titular'?'status-titular':'status-reserva'}" data-lineup-status="${p.id}" data-status="${st}" ${!editable?'disabled':''}>${situationLabel}</button><button type="button" class="smallbtn verify-player-btn" data-player-data="${p.id}" data-player-match="${esc(m.id)}" title="Verificar dados do atleta">📋</button></div>`}).join(''):'<div class="muted">Nenhum atleta cadastrado.</div>'}</div></div>`}).join('');return `<div class="lineuppanel ${m.status==='encerrado'?'lineup-locked':''}"><div class="panelhead"><div><h3>Súmula / escalação</h3><p class="muted">${m.status==='encerrado'?'Partida encerrada: escalação bloqueada. Reabra a partida para fazer correções.':'Defina a situação de cada atleta: Titular, Reserva, Ausente ou Suspenso. Atletas suspensos ficam bloqueados para ocorrências ao vivo.'}</p></div></div><div class="lineup-columns">${teamBlocks}</div></div>`}
function lineupStatusModal(id){const btn=document.querySelector(`[data-lineup-status="${id}"]`);if(!btn)return;const current=btn.dataset.status||'nao_compareceu';document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="lineupStatusModal"><div class="modalbox lineup-status-modal"><button class="close" data-close>×</button><div class="eyebrow">ESCALAÇÃO</div><h2>Escolha a situação</h2><div class="status-options"><button class="status-option ${current==='titular'?'selected':''}" data-lineup-choice="${id}" data-status="titular">🟢 Titular</button><button class="status-option ${current==='reserva'?'selected':''}" data-lineup-choice="${id}" data-status="reserva">⚪ Reserva</button><button class="status-option ${current==='nao_compareceu'?'selected':''}" data-lineup-choice="${id}" data-status="nao_compareceu">🔴 Ausente</button><button class="status-option ${current==='suspenso'?'selected':''} status-option-suspenso" data-lineup-choice="${id}" data-status="suspenso">⛔ Suspenso</button></div></div></div>`)}
function playerDataModal(id){const p=state.players.find(x=>String(x.id)===String(id));if(!p)return;const m=state.selectedMatch;const lineup=m?state.lineups.find(x=>String(x.player_id)===String(id)&&String(x.match_id)===String(m.id)):null;const matchShirt=lineup?.match_shirt_number??p.shirt_number??'';const editable=!!m&&canLiveOperate()&&m.status!=='encerrado';const birth=p.birth_date?new Date(p.birth_date+'T00:00:00').toLocaleDateString('pt-BR'):'—';document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="playerDataModal"><div class="modalbox player-data-modal"><button class="close" data-close>×</button><div class="eyebrow">VERIFICAÇÃO DO ATLETA</div><h2>${esc(p.full_name||p.name||'Atleta')}</h2><div class="player-data-grid"><div><small>Nº cadastro</small><b>${esc(p.registration_number??'—')}</b></div><div><small>Camisa no cadastro</small><b>${esc(p.shirt_number??'—')}</b></div><div><small>Apelido</small><b>${esc(p.nickname||'—')}</b></div><div><small>Posição</small><b>${esc(p.position||'—')}</b></div><div><small>Data nascimento</small><b>${birth}</b></div><div><small>Categoria</small><b>${esc(cat(p.category)||'—')}</b></div><div><small>Equipe</small><b>${flag(teamName(p.team_id))} ${esc(teamName(p.team_id)||'—')}</b></div></div>${m?`<div class="match-shirt-editor"><label for="matchShirtNumber"><b>Número da camisa nesta partida</b></label><input id="matchShirtNumber" type="number" min="0" max="999" value="${esc(matchShirt)}" ${editable?'':'disabled'}><small class="muted">Esta alteração vale somente para este jogo e não modifica o cadastro do atleta.</small>${editable?`<div class="modal-actions"><button class="primary" data-save-match-shirt="${esc(id)}">💾 Salvar camisa da partida</button></div>`:''}</div>`:''}${p.photo_url?`<img class="player-data-photo" src="${esc(p.photo_url)}" alt="">`:''}<div class="modal-actions"><button class="secondary" data-close>Fechar</button></div></div></div>`)}
async function saveMatchShirtNumber(playerId){const m=state.selectedMatch;if(!m||!canLiveOperate())return toast('Acesso operacional necessário.','error');if(m.status==='encerrado')return toast('Partida encerrada. Reabra para alterar.','error');const input=document.querySelector('#matchShirtNumber');if(!input)return;const raw=String(input.value??'').trim();if(raw!==''&&(!/^\d{1,3}$/.test(raw)||Number(raw)<0))return toast('Informe um número de camisa válido.','error');const existing=state.lineups.find(x=>String(x.match_id)===String(m.id)&&String(x.player_id)===String(playerId));const value=raw===''?null:Number(raw);let result;if(existing){result=await supabase.from('match_lineups').update({match_shirt_number:value}).eq('match_id',m.id).eq('player_id',playerId)}else{result=await supabase.from('match_lineups').insert({match_id:m.id,player_id:playerId,status:'nao_compareceu',starter_position:null,match_shirt_number:value})}if(result.error)return toast('Não foi possível salvar o número desta partida: '+result.error.message,'error');await loadMatchDetails(m.id,false);document.querySelector('#playerDataModal')?.remove();playerDataModal(playerId);toast('Número da camisa salvo somente para esta partida.','ok')}
function votePanel(m){const candidates=state.players.filter(p=>state.lineups.some(l=>l.match_id===m.id&&l.player_id===p.id&&l.status==='titular'));const counts=state.votes.reduce((a,v)=>(a[v.player_id]=(a[v.player_id]||0)+1,a),{});return `<div class="votepanel"><h3>Melhor jogador da partida</h3>${candidates.length?candidates.sort((a,b)=>(counts[b.id]||0)-(counts[a.id]||0)).map(p=>`<button class="vote" data-vote="${p.id}" ${!state.session?'disabled':''}>⭐ ${esc(p.name)} <b>${counts[p.id]||0}</b></button>`).join(''):'<div class="muted">Defina a escalação titular para liberar os candidatos.</div>'}</div>`}
function standingsView(){const rows=state.teams.map(t=>({team:t,j:0,v:0,e:0,d:0,gp:0,gc:0,pts:0,live:[]}));const map=new Map(rows.map(r=>[r.team.id,r]));const matches=state.matches.filter(m=>m.status==='encerrado'||m.status==='ao_vivo');matches.forEach(m=>{const h=map.get(m.home_team_id),a=map.get(m.away_team_id);if(!h||!a)return;const hs=Number(m.home_score)||0,as=Number(m.away_score)||0;h.j++;a.j++;h.gp+=hs;h.gc+=as;a.gp+=as;a.gc+=hs;if(m.status==='ao_vivo'){h.live.push({home:true,hs,as,id:m.id});a.live.push({home:false,hs,as,id:m.id})}if(hs>as){h.v++;h.pts+=3;a.d++}else if(hs<as){a.v++;a.pts+=3;h.d++}else{h.e++;a.e++;h.pts++;a.pts++}});rows.sort((a,b)=>b.pts-a.pts||(b.gp-b.gc)-(a.gp-a.gc)||b.gp-a.gp||a.team.name.localeCompare(b.team.name));const liveCount=state.matches.filter(m=>m.status==='ao_vivo').length;return `<section class="panel"><div class="panelhead"><div><h2>Classificação geral</h2><p class="muted">Atualizada automaticamente durante os jogos ao vivo. A pontuação da partida em andamento é provisória.</p></div><span class="tag">${state.matches.filter(m=>m.status==='encerrado').length} jogos concluídos${liveCount?` • 🔴 ${liveCount} ao vivo`:''}</span></div>${classificationTabs('geral')}<div class="tablewrap"><table><tr><th>#</th><th>Time / placar ao vivo</th><th>J</th><th>V</th><th>E</th><th>D</th><th>GP</th><th>GC</th><th>SG</th><th>Pts</th></tr>${rows.map((r,i)=>`<tr><td><b>${i+1}</b></td><td>${flag(r.team.name)} ${esc(r.team.name)}${r.live.map(l=>` <span class="live-standings-score" title="Placar ao vivo">🔴 <b>${l.home?l.hs:l.as} x ${l.home?l.as:l.hs}</b></span>`).join('')}</td><td>${r.j}</td><td>${r.v}</td><td>${r.e}</td><td>${r.d}</td><td>${r.gp}</td><td>${r.gc}</td><td>${r.gp-r.gc}</td><td><b>${r.pts}</b>${r.live.length?'<small class="provisional-points">* provisório</small>':''}</td></tr>`).join('')}</table></div>${liveCount?'<p class="muted" style="margin-top:10px">🔴 Os placares aparecem somente enquanto a partida estiver ao vivo e desaparecem quando ela for encerrada. * Pontos e posição durante o jogo são provisórios.</p>':''}</section>`}
function athleteConsultModal(){document.body.insertAdjacentHTML('beforeend',`<style id="athleteConsultModalStyles">#athleteConsultModal{z-index:9999!important;padding:12px!important;overflow:auto!important;-webkit-overflow-scrolling:touch!important}#athleteConsultModal .modalbox.wide{width:min(980px,96vw)!important;max-width:96vw!important;max-height:94vh!important;overflow:hidden!important;display:flex!important;flex-direction:column!important;box-sizing:border-box!important}#athleteConsultModal .modalbox.wide>h2{flex:0 0 auto!important}#athleteConsultSearch{flex:0 0 auto!important}#athleteConsultResults{width:100%!important;min-width:0!important;min-height:0!important;flex:1 1 auto!important;overflow-y:auto!important;overflow-x:hidden!important;max-height:calc(94vh - 145px)!important;-webkit-overflow-scrolling:touch!important;padding-right:3px!important}#athleteConsultResults .tablewrap{width:100%!important;max-width:100%!important;overflow-x:auto!important;overflow-y:visible!important;-webkit-overflow-scrolling:touch!important}#athleteConsultResults table{width:100%!important;min-width:0!important;border-collapse:collapse!important}#athleteConsultResults th,#athleteConsultResults td{white-space:normal!important;word-break:normal!important;overflow-wrap:anywhere!important} @media(max-width:600px){#athleteConsultModal{padding:8px!important}#athleteConsultModal .modalbox.wide{width:calc(100vw - 16px)!important;max-width:calc(100vw - 16px)!important;max-height:94vh!important}#athleteConsultResults{max-height:calc(94vh - 135px)!important}#athleteConsultResults th,#athleteConsultResults td{padding:8px 6px!important;font-size:12px!important}#athleteConsultResults th:nth-child(1),#athleteConsultResults td:nth-child(1){width:10%!important}#athleteConsultResults th:nth-child(2),#athleteConsultResults td:nth-child(2){width:30%!important}#athleteConsultResults th:nth-child(3),#athleteConsultResults td:nth-child(3){width:25%!important}#athleteConsultResults th:nth-child(4),#athleteConsultResults td:nth-child(4){width:20%!important}#athleteConsultResults th:nth-child(5),#athleteConsultResults td:nth-child(5){width:15%!important}}</style><div class="modal" id="athleteConsultModal"><div class="modalbox wide athlete-consult-modal"><button class="close" data-close>×</button><div class="eyebrow">ATLETAS</div><h2>Consultar atletas</h2><input id="athleteConsultSearch" placeholder="Digite nome, nº de cadastro, apelido ou time" autocomplete="off"><div id="athleteConsultResults"></div></div></div>`);const input=document.querySelector('#athleteConsultSearch');const renderResults=()=>{const q=(input?.value||'').trim().toLowerCase();const rows=state.players.filter(p=>!q||[p.registration_number,p.full_name,p.name,p.nickname,teamName(p.team_id)].some(v=>String(v||'').toLowerCase().includes(q))).sort((a,b)=>(Number(a.registration_number)||999999)-(Number(b.registration_number)||999999));const box=document.querySelector('#athleteConsultResults');if(!box)return;box.innerHTML=rows.length?`<div class="tablewrap"><table><tr><th>Nº</th><th>Nome</th><th>Time</th><th>Categoria</th><th>Camisa</th></tr>${rows.map(p=>`<tr><td><b>${esc(p.registration_number??'—')}</b></td><td>${esc(p.full_name||p.name||'—')}</td><td>${flag(teamName(p.team_id))} ${esc(teamName(p.team_id)||'—')}</td><td>${esc(cat(p.category)||'—')}</td><td>${esc(p.shirt_number??'—')}</td></tr>`).join('')}</table></div>`:`<div class="empty">Nenhum atleta encontrado.</div>`};input?.addEventListener('input',renderResults);renderResults();setTimeout(()=>input?.focus(),50)}
function athleteInscritosModal(){const grouped=state.teams.map(t=>({team:t,players:state.players.filter(p=>p.team_id===t.id)})).filter(x=>x.players.length);document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="athleteInscritosModal"><div class="modalbox wide athlete-inscritos-modal"><button class="close" data-close>×</button><div class="eyebrow">ATLETAS</div><h2>Atletas inscritos</h2><p class="muted">${state.players.length} atleta(s) inscrito(s) neste campeonato.</p>${grouped.length?grouped.map(g=>`<div class="athlete-inscritos-group"><h3>${flag(g.team.name)} ${esc(g.team.name)} <span class="tag">${g.players.length}</span></h3><div class="tablewrap"><table><tr><th>Nº</th><th>Atleta</th><th>Categoria</th><th>Camisa</th></tr>${g.players.slice().sort((a,b)=>(Number(a.registration_number)||999999)-(Number(b.registration_number)||999999)).map(p=>`<tr><td>${esc(p.registration_number??'—')}</td><td>${esc(p.full_name||p.name||'—')}</td><td>${esc(cat(p.category)||'—')}</td><td>${esc(p.shirt_number??'—')}</td></tr>`).join('')}</table></div></div>`).join(''):`<div class="empty">Nenhum atleta inscrito.</div>`}</div></div>`)}
function list(title,items,type){
  const data = type==='team' ? state.teams : type==='player' ? state.players : type==='referee' ? state.referees : [];
  if(type==='player'){
    const sortKey=window.__ouroAthleteListSort?.key||'registration_number';const sortDir=window.__ouroAthleteListSort?.dir||1;
    const sortValue=(r,key)=>{if(key==='registration_number'||key==='shirt_number')return Number(r[key])||0;if(key==='birth_date')return r.birth_date||'';if(key==='team')return teamName(r.team_id)||'';if(key==='category')return cat(r.category)||'';return String(key==='full_name'?(r.full_name||r.name||''):r[key]||'').toLocaleLowerCase('pt-BR');};
    const sorted=data.slice().sort((a,b)=>{const av=sortValue(a,sortKey),bv=sortValue(b,sortKey);return (av<bv?-1:av>bv?1:0)*sortDir;});
    const rows=sorted.map(r=>`<tr><td><b>${esc(r.registration_number??'—')}</b></td><td><b>${r.photo_url?`<img class="avatar-sm" src="${esc(r.photo_url)}" alt="">`:''}${esc(r.full_name||r.name)}</b></td><td>${esc(r.nickname||'—')}</td><td>${esc(r.position||'—')}</td><td>${r.birth_date?new Date(r.birth_date+'T00:00:00').toLocaleDateString('pt-BR'):'—'}</td><td>${esc(cat(r.category))}</td><td><b>${esc(r.shirt_number??'—')}</b></td><td>${esc(teamName(r.team_id)||'—')}</td>${canLiveOperate()?`<td class="actions"><button class="smallbtn" data-edit-crud="player" data-id="${r.id}">✏️ Alterar</button><button class="danger smallbtn" data-delete-crud="player" data-id="${r.id}">🗑️ Excluir</button></td>`:''}</tr>`).join('');
    return `<section class="panel"><div class="panelhead athlete-panel-head"><div><h2>${title}</h2></div><div class="athlete-actions"><span class="tag athlete-count">${items.length} registros</span><button class="primary" data-athlete-consult>🔎 Consultar</button>${canLiveOperate()?'<button class="primary" data-crud="player">➕ Incluir</button>':''}${canLiveOperate()?'<button class="primary" data-player-export>📋 Transferir Atletas</button>':''}</div></div>${data.length?`<div class="tablewrap"><table class="athlete-list-sort"><thead><tr>${[['Nº','registration_number'],['Nome Completo','full_name'],['Apelido','nickname'],['Posição','position'],['Data Nascimento','birth_date'],['Categoria','category'],['Camisa','shirt_number'],['Time','team']].map(([label,key])=>`<th data-athlete-list-sort="${key}" title="Clique para classificar" style="cursor:pointer;user-select:none">${label} <span>${sortKey===key?(sortDir===1?'▲':'▼'):'↕'}</span></th>`).join('')}${canLiveOperate()?'<th>Ações</th>':''}</tr></thead><tbody>${rows}</tbody></table></div>`:`<div class="empty">Nenhum registro cadastrado.</div>`}</section>`;
  }
  if(type==='referee'){
    const sortKey=window.__ouroRefereeSort?.key||'name';const sortDir=window.__ouroRefereeSort?.dir||1;
    const val=(r,key)=>String(key==='details'?(r.registration||'Árbitro'):(r.name||'')).toLocaleLowerCase('pt-BR');
    const sorted=data.slice().sort((a,b)=>{const av=val(a,sortKey),bv=val(b,sortKey);return (av<bv?-1:av>bv?1:0)*sortDir;});
    const rows=sorted.map(r=>`<tr><td><b>${esc(r.name)}</b></td><td>${esc(r.registration||'Árbitro')}</td>${canLiveOperate()?`<td class="actions"><button class="smallbtn" data-edit-crud="referee" data-id="${r.id}">✏️ Alterar</button><button class="danger smallbtn" data-delete-crud="referee" data-id="${r.id}">🗑️ Excluir</button></td>`:''}</tr>`).join('');
    return `<section class="panel"><div class="panelhead"><h2>${title}</h2><div class="panelhead"><span class="tag">${items.length} registros</span>${canLiveOperate()?'<button class="primary" data-crud="referee">➕ Incluir</button>':''}</div></div>${data.length?`<div class="tablewrap"><table><thead><tr><th data-referee-sort="name" title="Clique para classificar" style="cursor:pointer;user-select:none">Nome <span>${sortKey==='name'?(sortDir===1?'▲':'▼'):'↕'}</span></th><th data-referee-sort="details" title="Clique para classificar" style="cursor:pointer;user-select:none">Detalhes <span>${sortKey==='details'?(sortDir===1?'▲':'▼'):'↕'}</span></th>${canLiveOperate()?'<th>Ações</th>':''}</tr></thead><tbody>${rows}</tbody></table></div>`:`<div class="empty">Nenhum registro cadastrado.</div>`}</section>`;
  }
  const rows = data.map(r=>{
    const label = type==='team' ? flag(r.name)+' '+esc(r.name) : esc(r.name);
    const detail = type==='team' ? esc(r.country||'Seleção') : esc(r.registration||'Árbitro');
    return `<tr><td><b>${label}</b></td><td>${detail}</td>${canLiveOperate()?`<td class="actions"><button class="smallbtn" data-edit-crud="${type}" data-id="${r.id}">✏️ Alterar</button><button class="danger smallbtn" data-delete-crud="${type}" data-id="${r.id}">🗑️ Excluir</button></td>`:''}</tr>`
  }).join('');
  return `<section class="panel"><div class="panelhead"><h2>${title}</h2><div class="panelhead"><span class="tag">${items.length} registros</span>${canLiveOperate()&&type?`<button class="primary" data-crud="${type}">➕ Incluir</button>`:''}</div></div>${data.length?`<div class="tablewrap"><table><tr><th>Nome</th><th>Detalhes</th>${canLiveOperate()?'<th>Ações</th>':''}</tr>${rows}</table></div>`:`<div class="empty">Nenhum registro cadastrado.</div>`}</section>`
}

async function openPlayerExportModal(){
  if(!canLiveOperate()) return toast('Acesso operacional necessário.','error');

  const competitions=state.competitions||[];
  if(competitions.length<2){
    return toast('Cadastre pelo menos dois campeonatos para transferir atletas.','error');
  }

  document.querySelector('#playerExportModal')?.remove();

  const counts=await Promise.all(
    competitions.map(async c=>{
      const tr=await supabase
        .from('teams')
        .select('id')
        .eq('competition_id',c.id);

      if(tr.error) return {c,n:0};

      const ids=(tr.data||[]).map(x=>x.id);
      if(!ids.length) return {c,n:0};

      const pr=await supabase
        .from('players')
        .select('id',{count:'exact',head:true})
        .in('team_id',ids);

      return {c,n:pr.error?0:(pr.count||0)};
    })
  );

  const current=state.competition?.id||'';
  const currentCount=counts.find(x=>x.c.id===current)?.n||0;

  const sourceDefault=
    currentCount>0
      ? current
      : (counts.find(x=>x.n>0)?.c.id||current);

  const destDefault=
    sourceDefault===current
      ? (competitions.find(c=>c.id!==sourceDefault)?.id||'')
      : current;

  const sourceOptions=competitions.map(c=>`
    <option value="${c.id}" ${c.id===sourceDefault?'selected':''}>
      ${esc(c.name)}${c.season?` • ${esc(c.season)}`:''}
    </option>
  `).join('');

  const destOptions=competitions
    .filter(c=>c.id!==sourceDefault)
    .map(c=>`
      <option value="${c.id}" ${c.id===destDefault?'selected':''}>
        ${esc(c.name)}${c.season?` • ${esc(c.season)}`:''}
      </option>
    `).join('');

  document.body.insertAdjacentHTML('beforeend',`
    <style id="playerExportStyles">
      #playerExportModal{
        z-index:9999;
        padding:12px;
        overflow:auto;
      }

      #playerExportModal .modalbox.wide{
        width:min(1400px,98vw);
        max-width:98vw;
        max-height:94vh;
        overflow:hidden;
        display:flex;
        flex-direction:column;
      }

      #playerExportRows{
        width:100%;
        max-width:100%;
        overflow-x:auto;
        overflow-y:auto;
        max-height:58vh;
        border:1px solid #ddd;
        border-radius:8px;
      }

      #playerExportRows table{
        width:max-content;
        min-width:1050px;
        border-collapse:collapse;
      }

      #playerExportRows th,
      #playerExportRows td{
        white-space:nowrap;
        padding:8px;
      }

      #playerExportRows select{
        min-width:210px;
      }

      @media(max-width:800px){
        #playerExportModal .modalbox.wide{
          width:98vw;
          max-width:98vw;
        }

        #playerExportRows{
          max-height:55vh;
        }

        #playerExportRows table{
          min-width:950px;
        }

        #playerExportRows select{
          min-width:180px;
        }
      }
    </style>

    <div class="modal" id="playerExportModal">
      <div class="modalbox wide">

        <button class="close" data-close>×</button>

        <div class="eyebrow">
          TRANSFERÊNCIA DE ATLETAS ENTRE CAMPEONATOS
        </div>

        <h2>📋 Transferir atletas</h2>

        <p class="muted">
          Os atletas serão <b>copiados</b> para o campeonato de destino e permanecerão no campeonato de origem. Os atletas ficarão sem seleção no destino. Depois, você poderá vinculá-los pelo cadastro de atletas dentro do campeonato.
        </p>

        <div class="formgrid">

          <div>
            <label>Campeonato de origem</label>
            <select id="playerExportSource" data-player-export-source>
              ${sourceOptions}
            </select>
          </div>

          <div>
            <label>Campeonato de destino</label>
            <select id="playerExportCompetition" data-player-export-competition>
              <option value="">Selecione o campeonato</option>
              ${destOptions}
            </select>
          </div>

        </div>

        <div class="modal-actions">
          <button class="secondary" type="button" data-export-check-all>
            ☑️ Marcar todos
          </button>

          <button class="secondary" type="button" data-export-uncheck-all>
            ⬜ Desmarcar todos
          </button>
        </div>

        <div id="playerExportRows" class="tablewrap">
          <div class="empty">Carregando atletas...</div>
        </div>

        <div id="playerExportTransferStatus" role="status" style="display:none"></div>

        <div class="modal-actions">
          <button class="secondary" type="button" data-close>
            ❌ Cancelar
          </button>

          <button class="primary" type="button" data-export-players>
            📤 Transferir atletas marcados
          </button>
        </div>

      </div>
    </div>
  `);

  await loadPlayerExportTeams();
}

async function loadPlayerExportTeams(){
  const sourceId=document.querySelector('#playerExportSource')?.value||'';
  const destId=document.querySelector('#playerExportCompetition')?.value||'';
  const box=document.querySelector('#playerExportRows');
  if(!box)return;
  if(!sourceId){box.innerHTML='<div class="empty">Selecione o campeonato de origem.</div>';return}
  if(!destId){box.innerHTML='<div class="empty">Selecione o campeonato de destino.</div>';return}
  if(sourceId===destId){box.innerHTML='<div class="empty">Origem e destino devem ser campeonatos diferentes.</div>';return}

  const [src,dst]=await Promise.all([
    supabase.from('teams').select('id,name,country').eq('competition_id',sourceId).order('name'),
    supabase.from('teams').select('id,name,country').eq('competition_id',destId).order('name')
  ]);
  if(src.error)return toast('Erro ao carregar times da origem: '+src.error.message,'error');
  if(dst.error)return toast('Erro ao carregar times do destino: '+dst.error.message,'error');
  const sourceTeams=src.data||[],destTeams=dst.data||[];
  if(!sourceTeams.length){box.innerHTML='<div class="empty">O campeonato de origem não possui times cadastrados.</div>';return}
  

  const sourceIds=sourceTeams.map(t=>t.id);
  const pr=await supabase.from('players').select('*').in('team_id',sourceIds);
  if(pr.error)return toast('Erro ao carregar atletas da origem: '+pr.error.message,'error');
  const players=pr.data||[];
  if(!players.length){box.innerHTML='<div class="empty">Nenhum atleta cadastrado no campeonato de origem.</div>';return}

  const teamMap=new Map(sourceTeams.map(t=>[String(t.id),t.name]));
  const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('pt-BR');
  const rows=players.slice().sort((a,b)=>(teamMap.get(String(a.team_id))||'').localeCompare(teamMap.get(String(b.team_id))||'','pt-BR')||(Number(a.registration_number)||999999)-(Number(b.registration_number)||999999)||(a.full_name||a.name||'').localeCompare(b.full_name||b.name||'','pt-BR')).map(p=>{
    const sourceTeam=sourceTeams.find(t=>String(t.id)===String(p.team_id));
    return `<tr>
      <td><input type="checkbox" data-export-player="${esc(p.id)}" checked></td>
      <td><b>${esc(p.registration_number??'—')}</b></td>
      <td>${esc(p.full_name||p.name)}</td>
      <td>${esc(p.nickname||'—')}</td>
      <td>${esc(cat(p.category))}</td>
      <td><b>${esc(p.shirt_number??'—')}</b></td>
      <td>${esc(sourceTeam?.name||'—')}</td>
      <td><span class="muted">Aguardando vínculo no destino</span></td>
    </tr>`;
  }).join('');
  box.innerHTML=`<p class="muted">Os atletas serão copiados sem seleção no campeonato de destino. Depois, acesse Atletas e use Alterar para vinculá-los à seleção desejada. Todos vêm marcados; desmarque os que não deseja copiar.</p><table><tr><th>Transferir</th><th>Nº Cadastro</th><th>Nome completo</th><th>Apelido</th><th>Categoria</th><th>Camisa</th><th>Seleção de origem</th><th>Vínculo no destino</th></tr>${rows}</table>`;
}

async function exportSelectedPlayers(){
  const modal=document.querySelector('#playerExportModal');
  const status=modal?.querySelector('#playerExportTransferStatus');
  const button=modal?.querySelector('[data-export-players]');
  const report=(message,kind='info')=>{
    if(status){status.style.display='block';status.style.padding='10px';status.style.marginTop='10px';status.style.borderRadius='8px';status.style.background=kind==='error'?'#fee2e2':kind==='ok'?'#dcfce7':'#e0f2fe';status.style.color='#111827';status.textContent=message;}
    if(kind==='error')toast(message,'error');
    else if(kind==='ok')toast(message,'ok');
  };
  try{
  if(!canLiveOperate()){report('Transferência bloqueada: seu perfil não possui permissão operacional.','error');return;}
  const sourceId=document.querySelector('#playerExportSource')?.value||'';
  const destCompetitionId=document.querySelector('#playerExportCompetition')?.value||'';
  if(!sourceId)return toast('Selecione o campeonato de origem.','error');
  if(!destCompetitionId)return toast('Selecione o campeonato de destino.','error');
  if(sourceId===destCompetitionId)return toast('Origem e destino devem ser diferentes.','error');

  const checked=[...document.querySelectorAll('[data-export-player]:checked')];
  if(!checked.length)return toast('Marque pelo menos um atleta.','error');

  report('Validando campeonatos e atletas selecionados...');
  const [sourceTeamsRes,destTeamsRes]=await Promise.all([
    supabase.from('teams').select('id,name,country').eq('competition_id',sourceId),
    supabase.from('teams').select('id,name,country').eq('competition_id',destCompetitionId)
  ]);
  if(sourceTeamsRes.error)return toast('Erro ao confirmar as seleções de origem: '+sourceTeamsRes.error.message,'error');
  if(destTeamsRes.error)return toast('Erro ao confirmar as seleções de destino: '+destTeamsRes.error.message,'error');
  const sourceTeams=sourceTeamsRes.data||[],destTeams=destTeamsRes.data||[];
  const sourceTeamIds=sourceTeams.map(t=>t.id);
  if(!sourceTeamIds.length)return toast('O campeonato de origem não possui seleções cadastradas.','error');

  const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('pt-BR');
  const playerIds=checked.map(cb=>cb.dataset.exportPlayer);
  const playersRes=await supabase.from('players').select('*').in('id',playerIds).in('team_id',sourceTeamIds);
  if(playersRes.error)return toast('Erro ao localizar os atletas: '+playersRes.error.message,'error');
  const byId=new Map((playersRes.data||[]).map(p=>[String(p.id),p]));
  const selected=checked.map(cb=>byId.get(String(cb.dataset.exportPlayer))).filter(Boolean);
  if(selected.length!==checked.length)return toast('Alguns atletas selecionados não foram encontrados na origem. Atualize a lista e tente novamente.','error');

  const planned=selected.map(p=>({p}));
  if(!planned.length)return toast('Nenhum atleta válido para transferir.','error');

  const destTeamIds=destTeams.map(t=>t.id);
  const [existingLinkedRes,existingPendingRes]=await Promise.all([
    destTeamIds.length?supabase.from('players').select('id,full_name,name').in('team_id',destTeamIds):Promise.resolve({data:[],error:null}),
    supabase.from('players').select('id,full_name,name').is('team_id',null).eq('competition_id',destCompetitionId)
  ]);
  if(existingLinkedRes.error)return toast('Erro ao verificar atletas já vinculados no destino: '+existingLinkedRes.error.message,'error');
  if(existingPendingRes.error)return toast('Erro ao verificar atletas aguardando seleção no destino: '+existingPendingRes.error.message,'error');
  const existing=new Set([...(existingLinkedRes.data||[]),...(existingPendingRes.data||[])].map(x=>normalize(x.full_name||x.name||'')));
  const rows=[],duplicates=[];
  for(const x of planned){
    const fullName=String(x.p.full_name||x.p.name||'').trim();
    if(!fullName)continue;
    if(x.p.registration_number===null||x.p.registration_number===undefined||!Number.isFinite(Number(x.p.registration_number))){
      return toast(`O atleta ${fullName} está sem número de cadastro. Corrija o cadastro antes de transferir.`,'error');
    }
    const key=normalize(fullName);
    if(existing.has(key)){duplicates.push(fullName);continue;}
    const row={
      team_id:null,
      competition_id:destCompetitionId,
      // registration_number é NOT NULL no schema real de public.players.
      // A transferência preserva o número privado já atribuído ao atleta.
      registration_number:Number(x.p.registration_number),
      name:String(x.p.name||fullName).trim(),
      full_name:String(x.p.full_name||fullName).trim(),
      nickname:x.p.nickname??null,
      birth_date:x.p.birth_date??null,
      category:x.p.category??null,
      shirt_number:Number.isFinite(Number(x.p.shirt_number))?Number(x.p.shirt_number):null,
      position:x.p.position??null,
      active:x.p.active!==false,
      photo_url:x.p.photo_url??null,
      photo_path:x.p.photo_path??null,
      skill_level:x.p.skill_level??null
    };
    rows.push(row);existing.add(key);
  }
  if(!rows.length)return toast(`Nenhum atleta novo para copiar. ${duplicates.length} já estava(m) cadastrado(s) no destino.`,'error');
  const msg=`Copiar ${rows.length} atleta(s) para o campeonato de destino sem vincular a uma seleção? Depois, você poderá escolher a seleção no cadastro de atletas. Os atletas permanecerão também no campeonato de origem.${duplicates.length?` ${duplicates.length} duplicado(s) serão ignorado(s).`:''}`;
  if(!(await askConfirm(msg)))return;

  // Só iniciar o estado de processamento depois da confirmação explícita.
  if(button){button.disabled=true;button.textContent='Gravando no banco...';}
  const cancelButton=modal?.querySelector('[data-close]');
  if(cancelButton){cancelButton.disabled=true;cancelButton.title='Aguarde a conclusão da transferência';}
  report('Confirmação recebida. Gravando os atletas no campeonato de destino...');

  report(`Enviando ${rows.length} atleta(s) em uma única gravação ao Supabase...`);
  // Uma única operação de INSERT evita que a interface fique presa entre gravações individuais.
  // .select() exige confirmação de retorno do banco antes de informar sucesso.
  const insertResult=await supabase.from('players').insert(rows).select('id');
  if(insertResult.error){
    report('O Supabase recusou a transferência: '+insertResult.error.message,'error');
    return;
  }
  const insertedCount=(insertResult.data||[]).length;
  if(insertedCount!==rows.length){
    report(`O banco retornou ${insertedCount} confirmação(ões) para ${rows.length} atleta(s) enviados. Atualize a lista e confira o destino antes de repetir.`,'error');
    return;
  }
  const successMessage=`Transferência confirmada pelo Supabase: ${insertedCount} atleta(s) copiado(s).${duplicates.length?` ${duplicates.length} duplicado(s) ignorado(s).`:''}`;
  report(successMessage,'ok');
  // Fecha a janela somente após confirmação da gravação e atualiza os dados.
  await load();
  document.querySelector('#playerExportModal')?.remove();
  }catch(err){
    const message=err?.message||String(err||'Erro inesperado sem descrição.');
    report('Falha inesperada durante a transferência: '+message,'error');
  }finally{
    if(button){button.disabled=false;button.textContent='📤 Transferir atletas marcados';}
  }
}

async function adjustScore(teamId,delta){if(!canLiveOperate()||!state.selectedMatch)return;const m=state.selectedMatch;if(m.status==='encerrado')return;const field=teamId===m.home_team_id?'home_score':'away_score';const value=Math.max(0,Number(m[field]||0)+delta);await updateMatch({[field]:value});}
async function adjustClock(deltaSeconds){if(!canLiveOperate()||!state.selectedMatch)return;const m=state.selectedMatch;if(m.status==='encerrado')return;const half=state.timerHalf||'1T';const field=half==='2T'?'second_half_elapsed_seconds':'first_half_elapsed_seconds';const current=elapsedSeconds(m);const value=Math.max(0,current+deltaSeconds);const running=!!state.timerStartedAt;state.timerStartedAt=running?new Date().toISOString():null;saveLiveRuntimeState();await updateMatch({[field]:value});if(running)startTicker();}
async function adjustMinute(delta){return adjustClock(delta*60)}
async function adjustSecond(delta){return adjustClock(delta)}

async function updateMatch(values){if(!canLiveOperate()||!state.selectedMatch)return toast('Acesso operacional necessário.','error');const id=state.selectedMatch.id;const {data,error}=await supabase.from('matches').update(values).eq('id',id).select('*').single();if(error)return toast(error.message,'error');state.selectedMatch=data;const idx=state.matches.findIndex(x=>x.id===id);if(idx>=0)state.matches[idx]=data;else state.matches.push(data);render();return data;}
function captureMatchStartLineup(){const m=state.selectedMatch;if(!m)return;const map={};(state.lineups||[]).filter(l=>l.match_id===m.id).forEach(l=>{map[String(l.player_id)]=String(l.status||'nao_compareceu')});document.querySelectorAll('[data-player-row]').forEach(row=>{const id=row.dataset.playerRow;const btn=row.querySelector('[data-lineup-status]');if(id&&btn)map[String(id)]=String(btn.dataset.status||'nao_compareceu')});state.matchStartLineupMatchId=m.id;state.matchStartLineup=map}
function getInitialSubstitutionStatusMap(matchId){const map={};if(state.matchStartLineupMatchId===matchId&&state.matchStartLineup&&Object.keys(state.matchStartLineup).length){Object.assign(map,state.matchStartLineup);return map}(state.lineups||[]).filter(l=>l.match_id===matchId).forEach(l=>{map[String(l.player_id)]=String(l.status||'nao_compareceu')});return map}
function getCurrentSubstitutionStatusMap(matchId){const map=getInitialSubstitutionStatusMap(matchId);/* Única exceção à escalação inicial: atleta que começou como Ausente pode ser convertido para Reserva. Titular/Reserva definidos no início continuam sendo o parâmetro da partida. */(state.lineups||[]).filter(l=>l.match_id===matchId&&String(map[String(l.player_id)]||'')==='nao_compareceu'&&String(l.status||'')==='reserva').forEach(l=>{map[String(l.player_id)]='reserva'});document.querySelectorAll('[data-lineup-status]').forEach(btn=>{const id=String(btn.dataset.lineupStatus||'');if(id&&String(map[id]||'')==='nao_compareceu'&&String(btn.dataset.status||'')==='reserva')map[id]='reserva'});const eventSource=(state.events||[]).some(e=>String(e.match_id)===String(matchId))?state.events:(state.allEvents||[]);
const events=eventSource.filter(e=>String(e.match_id)===String(matchId)&&e.type==='substituicao'&&e.player_id&&e.related_player_id).slice().sort((a,b)=>{const ha=a.half==='2T'?2:1,hb=b.half==='2T'?2:1;return ha-hb||(((Number(a.minute)||0)*60+(Number(a.second)||0))-((Number(b.minute)||0)*60+(Number(b.second)||0)))||String(a.created_at||'').localeCompare(String(b.created_at||''))});events.forEach(e=>{const out=String(e.player_id),inn=String(e.related_player_id);if(map[out]==='titular'&&map[inn]==='reserva'){map[out]='reserva';map[inn]='titular'}});return map}
async function startHalf(half){if(!canLiveOperate())return toast('Entre com perfil autorizado.','error');const m=state.selectedMatch;if(!m||m.status==='encerrado')return;if(state.timerHalf&&state.timerHalf!==half&&!window.confirm(`Confirma a troca para iniciar o ${half==='1T'?'1º':'2º'} tempo?`))return;if(state.timerHalf===half&&state.timerStartedAt){toast(half==='1T'?'1º tempo já está em andamento.':'2º tempo já está em andamento.');return}if(state.matchStartLineupMatchId!==m.id||!Object.keys(state.matchStartLineup||{}).length)captureMatchStartLineup();const now=new Date().toISOString();let values={status:'ao_vivo'};if(state.timerStartedAt&&state.timerHalf&&state.timerHalf!==half){const elapsed=Math.max(0,Math.floor((Date.now()-new Date(state.timerStartedAt).getTime())/1000));const oldField=state.timerHalf==='2T'?'second_half_elapsed_seconds':'first_half_elapsed_seconds';values[oldField]=(m[oldField]||0)+elapsed}if(half==='1T')values.first_half_started_at=now;else values.second_half_started_at=now;state.timerHalf=half;state.timerStartedAt=now;const eventWasRunning=!!state.eventTimerStartedAt;stopEventTicker();state.eventHalf=half;state.eventClockSeconds=0;state.eventTimerStartedAt=eventWasRunning?now:null;saveLiveRuntimeState();await updateMatch(values);stopTicker();startTicker()}
async function pause(){if(!canLiveOperate()||!state.selectedMatch)return;const m=state.selectedMatch;if(!state.timerStartedAt){stopTicker();return}const elapsed=Math.max(0,Math.floor((Date.now()-new Date(state.timerStartedAt).getTime())/1000));const field=state.timerHalf==='2T'?'second_half_elapsed_seconds':'first_half_elapsed_seconds';const values={[field]:(m[field]||0)+elapsed};state.timerStartedAt=null;stopTicker();state.timerHalf=state.timerHalf||'1T';saveLiveRuntimeState();await updateMatch(values);render();toast('Cronômetro pausado e tempo salvo.');}
async function resetMatchClock(){if(!canLiveOperate()||!state.selectedMatch)return;const m=state.selectedMatch;if(m.status==='encerrado')return toast('Partida encerrada. Reabra para corrigir o tempo.','error');const half=state.timerHalf||'1T';if(!(await askConfirm('Zerar o tempo do '+(half==='2T'?'2º':'1º')+' tempo?')))return;stopTicker();state.timerStartedAt=null;state.timerHalf=half;const field=half==='2T'?'second_half_elapsed_seconds':'first_half_elapsed_seconds';saveLiveRuntimeState();await updateMatch({[field]:0});render();toast('Tempo zerado.');}
async function finishMatch(){if(!canLiveOperate())return toast('Entre com perfil autorizado.','error');if(!(await confirmLeaveLineup()))return;if(!confirm('Encerrar esta partida e confirmar o placar?'))return;if(state.timerStartedAt)await pause();await updateMatch({status:'encerrado',finished_at:new Date().toISOString()});state.timerStartedAt=null;stopTicker();state.timerHalf=null;state.eventTimerStartedAt=null;stopEventTicker();saveLiveRuntimeState();await loadMatchDetails(state.selectedMatch.id,false);await loadCompetitionData();await resolvePhaseMatches();await loadCompetitionData();render()}
async function addEvent(){
  if(!canLiveOperate())return toast('Acesso operacional necessário.','error');
  const m=state.selectedMatch;if(!m)return;if(m.status==='encerrado')return toast('Partida encerrada: não é permitido registrar ocorrências.','error');
  const type=document.querySelector('#eventType')?.value;
  const team_id=document.querySelector('#eventTeam')?.value||null;
  const player_id=type==='substituicao'?document.querySelector('#eventSubOut')?.value||null:document.querySelector('#eventPlayer')?.value||null;
  const related_player_id=type==='substituicao'?document.querySelector('#eventSubIn')?.value||null:null;
  const suspendedIds=new Set((state.lineups||[]).filter(l=>l.match_id===m.id&&l.status==='suspenso').map(l=>String(l.player_id)));
  const elapsed=eventElapsedSeconds();
  const minute=Math.floor(elapsed/60);
  const second=elapsed%60;
  const half=state.eventHalf||'1T';
  if(!team_id)return toast('Selecione a equipe.','error');
  if(type==='substituicao'){
    if(!player_id||!related_player_id)return toast('Informe quem sai e quem entra.','error');
    if(player_id===related_player_id)return toast('O atleta que sai não pode ser o mesmo que entra.','error');
    if(suspendedIds.has(String(player_id))||suspendedIds.has(String(related_player_id)))return toast('Atleta suspenso não pode participar de ocorrências ou substituições nesta partida.','error');
    const lineupStatus=new Map(Object.entries(getCurrentSubstitutionStatusMap(m.id)));
    if(lineupStatus.get(String(player_id))!=='titular')return toast('Quem sai deve ser um atleta Titular.','error');
    if(lineupStatus.get(String(related_player_id))!=='reserva')return toast('Quem entra deve ser um atleta Reserva.','error');
  }
  else if(!player_id)return toast('Selecione o atleta.','error');
  if(player_id&&suspendedIds.has(String(player_id)))return toast('Atleta suspenso: ocorrência bloqueada.','error');
  if(!(await askConfirm(type==='substituicao'?'Salvar esta substituição?':'Salvar esta ocorrência?')))return;
  const payload={match_id:m.id,team_id,player_id,related_player_id,minute,second,half,added_minute:null,description:type==='substituicao'?`Sai: ${matchPlayerLabel(player_id,m.id)} • Entra: ${matchPlayerLabel(related_player_id,m.id)}`:matchPlayerLabel(player_id,m.id),type,created_by:state.session.user.id};
  const {error}=await supabase.from('match_events').insert(payload);if(error)return toast(error.message,'error');
  if(type==='substituicao'){
    // A condição Titular/Reserva da Súmula permanece como foi cadastrada no início da partida.
    // A elegibilidade das próximas substituições é calculada pelos eventos já registrados.
  }
  if(type==='gol'||type==='gol_contra'){const scoringTeam=type==='gol_contra'?(team_id===m.home_team_id?m.away_team_id:m.home_team_id):team_id;const field=scoringTeam===m.home_team_id?'home_score':'away_score';await supabase.from('matches').update({[field]:(m[field]||0)+1}).eq('id',m.id)}
  await loadMatchDetails(m.id,false);const fresh=await supabase.from('matches').select('*').eq('id',m.id).maybeSingle();if(fresh.data){state.selectedMatch=fresh.data;const idx=state.matches.findIndex(x=>x.id===m.id);if(idx>=0)state.matches[idx]=fresh.data;}state.eventType='gol';render();toast(type==='substituicao'?'Substituição salva.':'Ocorrência salva.');
}

async function saveLineup(){if(!canLiveOperate()){toast('Acesso operacional necessário.','error');return false}const m=state.selectedMatch;if(!m)return false;if(m.status==='encerrado'){toast('Partida encerrada: a súmula/escalação está bloqueada. Reabra a partida para alterar.','error');return false}if(!validateLineupStarterLimit())return false;const rows=[...document.querySelectorAll('[data-lineup-status]')].map((b,i)=>{const id=b.dataset.lineupStatus;const status=b.dataset.status||'nao_compareceu';const previous=state.lineups.find(x=>String(x.player_id)===String(id));return {match_id:m.id,player_id:id,status,starter_position:status==='titular'?i+1:null,match_shirt_number:previous?.match_shirt_number??null}});const del=await supabase.from('match_lineups').delete().eq('match_id',m.id);if(del.error){toast(del.error.message,'error');return false}const {error}=rows.length?await supabase.from('match_lineups').insert(rows):{error:null};if(error){toast(error.message,'error');return false}state.lineupDirty=false;await loadMatchDetails(m.id);toast('Situação dos atletas salva.');return true}
async function vote(player_id){if(!state.session)return openAuth();const {error}=await supabase.from('match_votes').insert({match_id:state.selectedMatch.id,player_id,voter_id:state.session.user.id,vote_type:'melhor_jogador'});if(error)return toast(error.message,'error');toast('Voto registrado.','ok');}
async function reopenMatch(id){if(!guardClosedCompetition('a reabertura de jogos'))return;if(!canOperate())return;const ok=await askConfirm('Reabrir esta partida para correção? O placar e os eventos serão preservados.');if(!ok)return;const {error}=await supabase.from('matches').update({status:'agendado',finished_at:null,reopened_at:new Date().toISOString(),reopened_by:state.session.user.id}).eq('id',id);if(error)return toast(error.message,'error');toast('Partida reaberta. Agora você pode alterar resultado e eventos.');await load();}
async function saveScoreCorrection(){if(!canOperate())return;const m=state.selectedMatch;if(!m?.reopened_at)return toast('Reabra a partida antes de corrigir o resultado.','error');const home=Math.max(0,Number(document.querySelector('#corrHome')?.value)||0),away=Math.max(0,Number(document.querySelector('#corrAway')?.value)||0);const {error}=await supabase.from('matches').update({home_score:home,away_score:away}).eq('id',m.id);if(error)return toast(error.message,'error');await loadMatchDetails(m.id,false);await load();toast('Resultado corrigido.');}
function eventEditModal(id){const e=state.events.find(x=>x.id===id),m=state.selectedMatch;if(!e||!m)return;const players=state.players.filter(p=>p.team_id===m.home_team_id||p.team_id===m.away_team_id);document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="eventEditModal"><div class="modalbox"><button class="close" data-close>×</button><div class="eyebrow">CORRIGIR EVENTO</div><h2>${esc(eventLabel(e.type))}</h2><select id="eeType"><option value="gol" ${e.type==='gol'?'selected':''}>⚽ Gol</option><option value="gol_contra" ${e.type==='gol_contra'?'selected':''}>🥅 Gol Contra</option><option value="substituicao" ${e.type==='substituicao'?'selected':''}>🔄 Substituição</option><option value="cartao_amarelo" ${e.type==='cartao_amarelo'?'selected':''}>🟨 Cartão amarelo</option><option value="cartao_vermelho" ${e.type==='cartao_vermelho'?'selected':''}>🟥 Cartão vermelho</option></select><select id="eeTeam"><option value="">Equipe</option><option value="${m.home_team_id}" ${e.team_id===m.home_team_id?'selected':''}>${esc(teamName(m.home_team_id))}</option><option value="${m.away_team_id}" ${e.team_id===m.away_team_id?'selected':''}>${esc(teamName(m.away_team_id))}</option></select><select id="eePlayer"><option value="">Atleta</option>${players.map(p=>`<option value="${p.id}" ${e.player_id===p.id?'selected':''}>${matchShirtNumber(p.id,m.id)?`#${String(matchShirtNumber(p.id,m.id)).padStart(2,'0')} - `:''}${esc(p.full_name||p.name)} - ${esc(teamName(p.team_id))}</option>`).join('')}</select>${e.type==='substituicao'?`<select id="eeRelatedPlayer"><option value="">Entra</option>${players.map(p=>`<option value="${p.id}" ${e.related_player_id===p.id?'selected':''}>${matchShirtNumber(p.id,m.id)?`#${String(matchShirtNumber(p.id,m.id)).padStart(2,'0')} - `:''}${esc(p.full_name||p.name)} - ${esc(teamName(p.team_id))}</option>`).join('')}</select>`:''}<input id="eeMinute" type="number" min="0" max="150" value="${e.minute??0}"><div class="modal-actions"><button class="secondary" data-close>Cancelar</button><button class="primary" data-event-update="${id}">💾 Salvar</button></div></div></div>`)}
async function saveEventInline(id){
  if(!canLiveOperate())return toast('Acesso operacional necessário.','error');
  const m=state.selectedMatch,e=state.events.find(x=>x.id===id);
  if(m?.status==='encerrado')return toast('Partida encerrada: reabra a partida antes de alterar ocorrências.','error');
  if(!m||!e)return;
  if(e.type==='substituicao'){
    const out=document.querySelector('#evtPlayer-'+id)?.value||'';
    const team_id=document.querySelector('#evtTeam-'+id)?.value||null;
    const minute=Math.max(0,Number(document.querySelector('#evtMinute-'+id)?.value)||0);
    const second=Math.min(59,Math.max(0,Number(document.querySelector('#evtSecond-'+id)?.value)||0));
    const half=document.querySelector('#evtHalf-'+id)?.value||e.half||'1T';
    const related=document.querySelector('#evtRelatedPlayer-'+id)?.value||e.related_player_id||null;
    if(!team_id)return toast('Selecione a equipe.','error');
    if(!out||!related)return toast('Informe quem sai e quem entra.','error');
    if(out===related)return toast('O atleta que sai não pode ser o mesmo que entra.','error');
    if(!(await askConfirm('Salvar esta substituição?')))return;
    const {error}=await supabase.from('match_events').update({team_id,player_id:out,related_player_id:related,minute,second,half,type:'substituicao',description:`Sai: ${matchPlayerLabel(out,m.id)} • Entra: ${matchPlayerLabel(related,m.id)}`}).eq('id',id);
    if(error)return toast(error.message,'error');
    state.editingEventId=null;state.editingSubId=null;
    await loadMatchDetails(m.id,false);render();toast('Substituição salva com sucesso.');return;
  }
  const type=document.querySelector(`#evtType-${id}`)?.value||e.type;
  const team_id=document.querySelector(`#evtTeam-${id}`)?.value||null;
  const player_id=document.querySelector(`#evtPlayer-${id}`)?.value||null;
  const minute=Math.max(0,Number(document.querySelector(`#evtMinute-${id}`)?.value)||0);
  const second=Math.min(59,Math.max(0,Number(document.querySelector(`#evtSecond-${id}`)?.value)||0));
  const half=document.querySelector(`#evtHalf-${id}`)?.value||e.half||'1T';
  if(!team_id)return toast('Selecione a equipe.','error');
  if(!player_id)return toast('Selecione o atleta.','error');
  if(!(await askConfirm('Salvar as alterações deste evento?')))return;
  const {error}=await supabase.from('match_events').update({type,team_id,player_id,minute,second,half,description:matchPlayerLabel(player_id,m.id)}).eq('id',id);
  if(error)return toast(error.message,'error');
  state.editingEventId=null;
  await loadMatchDetails(m.id,false);
  render();
  toast('Evento salvo com sucesso.');
}
async function updateEvent(id){return saveEventInline(id)}
async function deleteEvent(id){if(!canLiveOperate())return;const m=state.selectedMatch;if(!m)return;if(m.status==='encerrado')return toast('Partida encerrada: reabra a partida antes de excluir ocorrências.','error');const ok=await askConfirm('Excluir este evento?');if(!ok)return;const e=state.events.find(x=>x.id===id);const {error}=await supabase.from('match_events').delete().eq('id',id);if(error)return toast(error.message,'error');if(e?.type==='gol'||e?.type==='gol_contra'){const {data}=await supabase.from('match_events').select('team_id,type').eq('match_id',m.id).in('type',['gol','gol_contra']);let home=0,away=0;(data||[]).forEach(x=>{const scoring=x.type==='gol_contra'?(x.team_id===m.home_team_id?m.away_team_id:m.home_team_id):x.team_id;if(scoring===m.home_team_id)home++;if(scoring===m.away_team_id)away++;});await supabase.from('matches').update({home_score:home,away_score:away}).eq('id',m.id)}await loadMatchDetails(m.id,false);const fresh=await supabase.from('matches').select('*').eq('id',m.id).maybeSingle();if(fresh.data){state.selectedMatch=fresh.data;const idx=state.matches.findIndex(x=>x.id===m.id);if(idx>=0)state.matches[idx]=fresh.data;}render();toast('Evento excluído.');}
async function markNotStarted(id){if(!guardClosedCompetition('a alteração do status dos jogos'))return;if(!canOperate())return;const {error}=await supabase.from('matches').update({status:'agendado'}).eq('id',id);if(error)return toast(error.message,'error');toast('Partida marcada como não iniciada.');await load();}
function sponsorModal(id=null){const c=id?state.sponsors.find(x=>x.id===id):null;document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="sponsorModal"><div class="modalbox"><button class="close" data-close>×</button><div class="eyebrow">PATROCINADOR</div><h2>${c?'Alterar':'Novo'} patrocinador</h2><input id="spName" value="${esc(c?.name||'')}" placeholder="Nome"><div class="file-field"><label>Logo do patrocinador</label><input id="spLogoFile" type="file" accept="image/*"><small class="muted">Selecione a imagem da logo. Não é necessário informar URL.</small>${c?.logo_url?`<img class="sponsor-logo-preview" src="${esc(c.logo_url)}" alt="Logo atual">`:''}</div><input id="spSite" value="${esc(c?.website||'')}" placeholder="Site"><input id="spContact" value="${esc(c?.contact||'')}" placeholder="Contato"><div class="modal-actions"><button class="secondary" data-close>Cancelar</button><button class="primary" data-sponsor-save="${id||''}">Salvar</button></div></div></div>`)}
async function saveSponsor(id=''){if(!guardClosedCompetition('a inclusão ou alteração de patrocinadores'))return;if(!canOperate())return;const current=id?state.sponsors.find(x=>x.id===id):null;const name=document.querySelector('#spName').value.trim();if(!name)return toast('Informe o nome.','error');const file=document.querySelector('#spLogoFile')?.files?.[0];let logo_url=current?.logo_url||null,logo_path=current?.logo_path||null;if(file){const target=id||crypto.randomUUID();const path=`${state.competition.id}/sponsors/${target}-${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;const up=await supabase.storage.from('ouro-prata-arquivos').upload(path,file,{upsert:true});if(up.error)return toast(up.error.message,'error');logo_path=path;logo_url=supabase.storage.from('ouro-prata-arquivos').getPublicUrl(path).data.publicUrl;}const row={competition_id:state.competition.id,name,logo_url,logo_path,website:document.querySelector('#spSite').value.trim()||null,contact:document.querySelector('#spContact').value.trim()||null};const answer=await askConfirm(id?'Confirma ALTERAR este patrocinador?':'Confirma SALVAR este patrocinador?');if(!answer)return;const res=id?await supabase.from('sponsors').update(row).eq('id',id):await supabase.from('sponsors').insert(row);if(res.error)return toast(res.error.message,'error');document.querySelector('#sponsorModal')?.remove();await load();toast(id?'Patrocinador alterado com sucesso.':'Patrocinador salvo com sucesso.');}
async function deleteSponsor(id){if(!guardClosedCompetition('a exclusão de patrocinadores'))return;if(!(await askConfirm('Excluir este patrocinador?')))return;const {error}=await supabase.from('sponsors').delete().eq('id',id);if(error)return toast(error.message,'error');await load();}
function mediaModal(){document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="mediaModal"><div class="modalbox"><button class="close" data-close>×</button><div class="eyebrow">BIBLIOTECA</div><h2>Adicionar foto ou arquivo</h2><input id="mdTitle" placeholder="Título"><select id="mdCategory"><option value="foto">Foto</option><option value="video">Vídeo</option><option value="arquivo">Arquivo</option><option value="documento">Documento</option></select><input id="mdFile" type="file" accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"><label>Ou link do YouTube, Facebook ou Instagram<input id="mdUrl" type="url" maxlength="1000" placeholder="Cole o link aqui"></label><input id="mdDesc" placeholder="Descrição"><div class="modal-actions"><button class="secondary" data-close>Cancelar</button><button class="primary" data-media-save>Enviar</button></div></div></div>`)}
function validSocialVideoUrl(raw){try{const u=new URL(String(raw||'').trim());const host=u.hostname.toLowerCase().replace(/^www\\./,'');return u.protocol==='https:'&&(['youtube.com','youtu.be','m.youtube.com','facebook.com','fb.watch','m.facebook.com','instagram.com'].some(d=>host===d||host.endsWith('.'+d)))}catch{return false}}
async function saveExternalMediaLink({url,title,category='video',description='',uploaderName='',official=false}){const clean=String(url||'').trim();if(!validSocialVideoUrl(clean))return toast('Informe um link HTTPS válido do YouTube, Facebook ou Instagram.','error');if(!title)return toast('Informe o título do material.','error');if(!state.competition?.id)return toast('Selecione um campeonato antes de enviar.','error');const row={competition_id:state.competition.id,title,category:category==='foto'?'video':category,file_url:clean,storage_path:null,mime_type:'text/uri-list',description:description||null,status:official?'Aprovado':'Pendente',uploader_name:uploaderName||null,approved_by:official?(state.session?.user?.id||null):null,approved_at:official?new Date().toISOString():null};const {error}=await supabase.from('media_files').insert(row);if(error)return toast(`Não foi possível registrar o link: ${error.message}`,'error');await load();toast(official?'Link publicado.':'Link enviado para aprovação do administrador.','ok');return true}
async function uploadMediaRequest({file,title,category,description='',uploaderName='',status='Pendente',official=false}){if(!file||!title)return toast('Selecione um arquivo e informe o título.','error');const max=200*1024*1024;if(file.size>max)return toast('O arquivo excede o limite de 200 MB.','error');if(!state.competition?.id)return toast('Selecione um campeonato antes de enviar.','error');if(!official){try{const form=new FormData();form.append('file',file,file.name);form.append('competition_id',state.competition.id);form.append('title',title);form.append('category',category);form.append('description',description||'');form.append('uploader_name',uploaderName||'');const response=await fetch(`${SUPABASE_URL}/functions/v1/public-media-upload`,{method:'POST',headers:{apikey:SUPABASE_KEY},body:form});let result={};try{result=await response.json()}catch{}if(!response.ok||!result.ok)return toast(`Falha no envio: ${result.error||`HTTP ${response.status}`}`,'error');await load();toast('Material enviado para aprovação do administrador.','ok');return true}catch(err){return toast(`Falha ao conectar ao serviço seguro de envio: ${err?.message||err}`,'error')}}const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,'_');const path=`${state.competition.id}/media/${Date.now()}-${crypto.randomUUID()}-${safeName}`;const up=await supabase.storage.from('ouro-prata-arquivos').upload(path,file,{upsert:false});if(up.error)return toast(`Falha no envio do arquivo: ${up.error.message}`,'error');const pub=supabase.storage.from('ouro-prata-arquivos').getPublicUrl(path).data.publicUrl;const row={competition_id:state.competition.id,title,category,file_url:pub,storage_path:path,mime_type:file.type||null,description:description||null,status:'Aprovado',uploader_name:uploaderName||null,approved_by:state.session?.user?.id||null,approved_at:new Date().toISOString()};const ins=await supabase.from('media_files').insert(row);if(ins.error){await supabase.storage.from('ouro-prata-arquivos').remove([path]);return toast(`Falha ao registrar no banco: ${ins.error.message}`,'error')}return true}
async function saveMedia(){if(!guardClosedCompetition('a inclusão ou alteração de arquivos'))return;const file=document.querySelector('#mdFile')?.files?.[0];const url=document.querySelector('#mdUrl')?.value.trim()||'';const title=document.querySelector('#mdTitle')?.value.trim()||file?.name||url;const category=document.querySelector('#mdCategory').value;const description=document.querySelector('#mdDesc').value.trim();const ok=url?await saveExternalMediaLink({url,title,category,description,official:true}):await uploadMediaRequest({file,title,category,description,status:'Aprovado',official:true});if(!ok)return;document.querySelector('#mediaModal')?.remove();await load();render()}
async function submitPublicMedia(){const input=document.querySelector('#publicMediaFile');const files=[...(input?.files||[])];const externalUrl=document.querySelector('#publicMediaUrl')?.value.trim()||'';if(!files.length&&externalUrl){const title=document.querySelector('#publicMediaTitle')?.value.trim()||externalUrl;const category=document.querySelector('#publicMediaCategory')?.value||'video';const description=document.querySelector('#publicMediaDesc')?.value.trim()||'';const uploaderName=document.querySelector('#publicMediaName')?.value.trim()||'';if(!validSocialVideoUrl(externalUrl))return toast('Informe um link HTTPS válido do YouTube, Facebook ou Instagram.','error');if(!state.competition?.id)return toast('Selecione um campeonato antes de enviar.','error');try{const form=new FormData();form.append('external_url',externalUrl);form.append('competition_id',state.competition.id);form.append('title',title);form.append('category',category);form.append('description',description);form.append('uploader_name',uploaderName);const response=await fetch(`${SUPABASE_URL}/functions/v1/public-media-upload`,{method:'POST',headers:{apikey:SUPABASE_KEY},body:form});let result={};try{result=await response.json()}catch{}if(!response.ok||!result.ok)return toast(`Falha no envio do link: ${result.error||`HTTP ${response.status}`}`,'error');await load();render();document.querySelector('#publicMediaUrl')?.value&&(document.querySelector('#publicMediaUrl').value='');document.querySelector('#publicMediaTitle')?.value&&(document.querySelector('#publicMediaTitle').value='');document.querySelector('#publicMediaDesc')?.value&&(document.querySelector('#publicMediaDesc').value='');toast('Link enviado para aprovação do administrador.','ok');return}catch(err){return toast(`Falha ao conectar ao serviço seguro de envio: ${err?.message||err}`,'error')}}if(!files.length)return toast('Selecione um arquivo ou informe um link do YouTube, Facebook ou Instagram.','error');if(externalUrl)return toast('Envie arquivos ou um link por vez.','error');if(files.length>30)return toast('Selecione no máximo 30 arquivos por envio.','error');const title=document.querySelector('#publicMediaTitle')?.value.trim()||files[0]?.name;const category=document.querySelector('#publicMediaCategory')?.value||'arquivo';const description=document.querySelector('#publicMediaDesc')?.value.trim()||'';const uploaderName=document.querySelector('#publicMediaName')?.value.trim()||'';if(files.some(f=>f.size>200*1024*1024))return toast('Cada arquivo deve ter no máximo 200 MB.','error');if(category==='foto'&&files.some(f=>!f.type.startsWith('image/')))return toast('Na categoria Foto, selecione somente imagens.','error');if(category==='video'&&files.some(f=>!f.type.startsWith('video/')))return toast('Na categoria Vídeo, selecione somente vídeos.','error');try{const form=new FormData();files.forEach(file=>form.append('files',file,file.name));form.append('competition_id',state.competition?.id||'');form.append('title',title);form.append('category',category);form.append('description',description);form.append('uploader_name',uploaderName);const response=await fetch(`${SUPABASE_URL}/functions/v1/public-media-upload`,{method:'POST',headers:{apikey:SUPABASE_KEY},body:form});let result={};try{result=await response.json()}catch{}if(!response.ok||!result.ok)return toast(`Falha no envio: ${result.error||`HTTP ${response.status}`}`,'error');await load();render();toast(`${result.count||files.length} arquivo(s) enviado(s). Ficará(ão) disponível(is) após aprovação do administrador.`,'ok')}catch(err){toast(`Falha ao conectar ao serviço seguro de envio: ${err?.message||err}`,'error')}}
async function moderateMedia(id,approve){if(!canOperate())return toast('Somente administrador ou equipe autorizada pode aprovar materiais.','error');const item=state.media.find(x=>String(x.id)===String(id));if(!item)return toast('Material não encontrado.','error');if(!approve&&!await askConfirm('Recusar e excluir este material enviado?'))return;const update=approve?{status:'Aprovado',approved_by:state.session?.user?.id||null,approved_at:new Date().toISOString()}:{status:'Recusado',approved_by:state.session?.user?.id||null,approved_at:new Date().toISOString()};const res=await supabase.from('media_files').update(update).eq('id',id).eq('competition_id',state.competition.id);if(res.error)return toast(`Não foi possível atualizar: ${res.error.message}`,'error');if(!approve&&item.storage_path)await supabase.storage.from('ouro-prata-arquivos').remove([item.storage_path]);if(!approve){const del=await supabase.from('media_files').delete().eq('id',id);if(del.error)return toast(del.error.message,'error')}await load();toast(approve?'Material aprovado e publicado.':'Material recusado.','ok')}
async function deleteMedia(id){const x=state.media.find(m=>m.id===id);if(!(await askConfirm('Excluir este arquivo?')))return;if(x?.storage_path)await supabase.storage.from('ouro-prata-arquivos').remove([x.storage_path]);const {error}=await supabase.from('media_files').delete().eq('id',id);if(error)return toast(error.message,'error');await load();}
function crudModal(type,id=null){if(!guardClosedCompetition('a edição de cadastros'))return;
  if(!canOperate()) return;
  const current = id ? (type==='team'?state.teams:type==='player'?state.players:type==='referee'?state.referees:state.matches).find(x=>x.id===id) : null;
  const common=`<button class="close" data-close>×</button><div class="eyebrow">${current?'ALTERAR':'INCLUIR'} CADASTRO</div>`;
  const val=(key='')=>esc(current?.[key]??'');
  let body='';
  if(type==='team') body=`${common}<h2>${current?'Alterar time':'Novo time'}</h2><input id="fName" value="${val('name')}" placeholder="Nome do time" required><input id="fCountry" value="${val('country')}" placeholder="País / seleção"><select id="fGroup"><option value="">Sem grupo</option>${state.groups.slice().sort((a,b)=>a.position-b.position).map(g=>`<option value="${g.id}" ${current?.group_id===g.id?'selected':''}>${esc(g.name)}</option>`).join('')}</select><div class="modal-actions"><button class="secondary" data-close>❌ Cancelar</button><button class="primary" data-save-crud="team" data-id="${id||''}">💾 Salvar</button></div>`;
  if(type==='player') body=`${common}<h2>${current?'Alterar atleta':'Novo atleta'}</h2>${current?`<input value="Nº de cadastro: ${esc(current.registration_number??'—')}" readonly title="Número gerado automaticamente e não pode ser alterado.">`:'<input value="Nº de cadastro: automático" readonly title="O número será gerado automaticamente ao salvar.">'}<input id="fFullName" value="${val('full_name')||val('name')}" placeholder="Nome completo" required><input id="fNickname" value="${val('nickname')}" placeholder="Apelido"><input id="fBirthDate" type="date" value="${val('birth_date')}"><select id="fTeam"><option value="">Aguardando vínculo com seleção</option>${state.teams.map(t=>`<option value="${t.id}" ${current?.team_id===t.id?'selected':''}>${flag(t.name)} ${esc(t.name)}</option>`).join('')}</select><select id="fCategory"><option value="">Categoria</option><option value="ouro" ${current?.category==='ouro'?'selected':''}>Ouro</option><option value="prata" ${current?.category==='prata'?'selected':''}>Prata</option><option value="diamante" ${current?.category==='diamante'?'selected':''}>Diamante</option></select><select id="fPosition"><option value="">Posição</option>${['Goleiro','Lateral Direito','Lateral Esquerdo','Zagueiro','Meio-Campo','Atacante'].map(x=>`<option ${current?.position===x?'selected':''}>${x}</option>`).join('')}</select><input id="fNumber" type="number" min="1" max="99" value="${current?.shirt_number??''}" placeholder="Número"><div class="file-field"><label>Foto do atleta</label><input id="fPhotoFile" type="file" accept="image/*"><small class="muted">Selecione um arquivo de foto. Não é necessário informar URL.</small>${current?.photo_url?`<img class="player-photo-preview" src="${esc(current.photo_url)}" alt="Foto atual">`:''}</div><div class="modal-actions"><button class="secondary" data-close>❌ Cancelar</button><button class="primary" data-save-crud="player" data-id="${id||''}">💾 Salvar</button></div>`;
  if(type==='referee') body=`${common}<h2>${current?'Alterar árbitro':'Novo árbitro'}</h2><input id="fName" value="${val('name')}" placeholder="Nome do árbitro" required><input id="fReg" value="${val('registration')}" placeholder="Registro"><input id="fPhone" value="${val('phone')}" placeholder="Telefone"><div class="modal-actions"><button class="secondary" data-close>❌ Cancelar</button><button class="primary" data-save-crud="referee" data-id="${id||''}">💾 Salvar</button></div>`;
  if(type==='match') { const isKnockout=!!current?.phase_type&&current.phase_type!=='classificatoria'; const home=current?.home_team_id?teamName(current.home_team_id):(current?.home_source||'A definir'); const away=current?.away_team_id?teamName(current.away_team_id):(current?.away_source||'A definir'); const refereeOptions=state.referees.slice().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'pt-BR',{sensitivity:'base'})).map(r=>`<option value="${r.id}">${esc(r.name)}</option>`).join(''); const crewSelect=(idField,label,value)=>`<label>${label}<select id="${idField}"><option value="">${label}</option>${state.referees.slice().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'pt-BR',{sensitivity:'base'})).map(r=>`<option value="${r.id}" ${value===r.id?'selected':''}>${esc(r.name)}</option>`).join('')}</select></label>`; body=isKnockout?`${common}<h2>Alterar partida — fase seguinte</h2><div class="notice"><b>${esc(home)} × ${esc(away)}</b><br><small class="muted">É possível alterar data, horário, árbitro, assistentes, mesário e campo. Os confrontos e as equipes permanecem vinculados à fase.</small></div><label>Data e horário<input id="fDate" type="datetime-local" value="${current?.scheduled_at?new Date(current.scheduled_at).toISOString().slice(0,16):''}"></label>${crewSelect('fRef','Árbitro',current?.referee_id)}${crewSelect('fAssistant1','Assistente 1',current?.assistant_1_id)}${crewSelect('fAssistant2','Assistente 2',current?.assistant_2_id)}${crewSelect('fFourth','Mesário',current?.fourth_official_id)}<label>Campo<input id="fField" value="${val('field_name')}" placeholder="Campo"></label><div class="modal-actions"><button class="secondary" data-close>❌ Cancelar</button><button class="primary" data-save-crud="match" data-id="${id||''}">💾 Salvar</button></div>`:`${common}<h2>${current?'Alterar jogo':'Novo jogo'}</h2><select id="fHome">${state.teams.map(t=>`<option value="${t.id}" ${current?.home_team_id===t.id?'selected':''}>${flag(t.name)} ${esc(t.name)}</option>`).join('')}</select><select id="fAway">${state.teams.map(t=>`<option value="${t.id}" ${current?.away_team_id===t.id?'selected':''}>${flag(t.name)} ${esc(t.name)}</option>`).join('')}</select><select id="fMatchGroup"><option value="">Sem grupo</option>${state.groups.slice().sort((a,b)=>a.position-b.position).map(g=>`<option value="${g.id}" ${current?.group_id===g.id?'selected':''}>${esc(g.name)}</option>`).join('')}</select><select id="fRef"><option value="">Árbitro</option>${state.referees.slice().sort((a,b)=>String(a.name||"").localeCompare(String(b.name||""),"pt-BR",{sensitivity:"base"})).map(r=>`<option value="${r.id}" ${current?.referee_id===r.id?'selected':''}>${esc(r.name)}</option>`).join('')}</select><select id="fAssistant1"><option value="">Assistente 1</option>${state.referees.slice().sort((a,b)=>String(a.name||"").localeCompare(String(b.name||""),"pt-BR",{sensitivity:"base"})).map(r=>`<option value="${r.id}" ${current?.assistant_1_id===r.id?'selected':''}>${esc(r.name)}</option>`).join('')}</select><select id="fAssistant2"><option value="">Assistente 2</option>${state.referees.slice().sort((a,b)=>String(a.name||"").localeCompare(String(b.name||""),"pt-BR",{sensitivity:"base"})).map(r=>`<option value="${r.id}" ${current?.assistant_2_id===r.id?'selected':''}>${esc(r.name)}</option>`).join('')}</select><select id="fFourth"><option value="">Mesário</option>${state.referees.map(r=>`<option value="${r.id}" ${current?.fourth_official_id===r.id?'selected':''}>${esc(r.name)}</option>`).join('')}</select><input id="fDate" type="datetime-local" value="${current?.scheduled_at?new Date(current.scheduled_at).toISOString().slice(0,16):''}"><input id="fField" value="${val('field_name')}" placeholder="Campo"><div class="modal-actions"><button class="secondary" data-close>❌ Cancelar</button><button class="primary" data-save-crud="match" data-id="${id||''}">💾 Salvar</button></div>`; }
  document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="crudModal"><div class="modalbox">${body}</div></div>`);
  const modal=document.querySelector('#crudModal');
  modal?.querySelectorAll('[data-close]').forEach(btn=>btn.addEventListener('click',()=>modal.remove()));
  const saveBtn=modal?.querySelector('[data-save-crud]');
  if(saveBtn) saveBtn.addEventListener('click',()=>saveCrud(saveBtn.dataset.saveCrud,saveBtn.dataset.id||''));
}
async function saveCrud(type,id=''){if(!guardClosedCompetition('a gravação de cadastros'))return;
  if(!canOperate())return;
  let row={};
  if(type==='team') row={competition_id:state.competition.id,name:document.querySelector('#fName').value.trim(),country:document.querySelector('#fCountry').value.trim()||null,group_id:document.querySelector('#fGroup').value||null};
  if(type==='player'){const existing=id?state.players.find(x=>x.id===id):null;const full=document.querySelector('#fFullName').value.trim();row={team_id:document.querySelector('#fTeam').value||null,name:full,full_name:full,nickname:document.querySelector('#fNickname').value.trim()||null,birth_date:document.querySelector('#fBirthDate').value||null,category:document.querySelector('#fCategory').value||null,shirt_number:Number(document.querySelector('#fNumber').value)||null,position:document.querySelector('#fPosition').value||null};const photo=document.querySelector('#fPhotoFile')?.files?.[0];if(photo){const target=id||crypto.randomUUID();const path=`${state.competition.id}/players/${target}-${Date.now()}-${photo.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;const up=await supabase.storage.from('ouro-prata-arquivos').upload(path,photo,{upsert:true});if(up.error)return toast(up.error.message,'error');row.photo_path=path;row.photo_url=supabase.storage.from('ouro-prata-arquivos').getPublicUrl(path).data.publicUrl;}else if(existing){row.photo_url=existing.photo_url||null;row.photo_path=existing.photo_path||null;}}
  if(type==='referee') row={name:document.querySelector('#fName').value.trim(),registration:document.querySelector('#fReg').value.trim()||null,phone:document.querySelector('#fPhone').value.trim()||null};
  if(type==='match'){const existing=id?state.matches.find(x=>x.id===id):null;const dt=document.querySelector('#fDate')?.value||'';if(existing?.phase_type&&existing.phase_type!=='classificatoria'){row={scheduled_at:dt?new Date(dt).toISOString():null,referee_id:document.querySelector('#fRef')?.value||null,assistant_1_id:document.querySelector('#fAssistant1')?.value||null,assistant_2_id:document.querySelector('#fAssistant2')?.value||null,fourth_official_id:document.querySelector('#fFourth')?.value||null,field_name:document.querySelector('#fField')?.value.trim()||null};}else{const h=document.querySelector('#fHome').value,a=document.querySelector('#fAway').value;if(h===a)return toast('O mandante e o visitante devem ser diferentes.','error');row={competition_id:state.competition.id,group_id:document.querySelector('#fMatchGroup').value||null,home_team_id:h,away_team_id:a,referee_id:document.querySelector('#fRef').value||null,assistant_1_id:document.querySelector('#fAssistant1').value||null,assistant_2_id:document.querySelector('#fAssistant2').value||null,fourth_official_id:document.querySelector('#fFourth').value||null,scheduled_at:dt?new Date(dt).toISOString():null,field_name:document.querySelector('#fField').value.trim()||null};}}
  if(!row.name && ['team','player','referee'].includes(type))return toast('Informe o nome.','error');
  const table={team:'teams',player:'players',referee:'referees',match:'matches'}[type];
  const answer=await askConfirm(id?'Confirma ALTERAR este cadastro?':'Confirma SALVAR este cadastro?'); if(!answer)return;
  const result=id?await supabase.from(table).update(row).eq('id',id):await supabase.from(table).insert(row);
  if(result.error)return toast(result.error.message,'error');
  document.querySelector('#crudModal')?.remove();toast(id?'Cadastro alterado com sucesso.':'Cadastro salvo com sucesso.');await load();
}
async function deleteMatch(id){if(!guardClosedCompetition('a exclusão de jogos'))return;
  if(!isAdmin())return toast('Somente o Administrador pode excluir jogos.','error');
  const match=state.matches.find(m=>String(m.id)===String(id));
  if(!match)return toast('Jogo não encontrado. Atualize a página e tente novamente.','error');
  const home=match.home_team_id?teamName(match.home_team_id):(match.home_source||'A definir');
  const away=match.away_team_id?teamName(match.away_team_id):(match.away_source||'A definir');
  if(!await askConfirm(`Confirma EXCLUIR o jogo ${home} × ${away}? Serão excluídos também os eventos, escalações e votos vinculados. Esta ação não pode ser desfeita.`))return;
  for(const table of ['match_events','match_lineups','match_votes']){
    const child=await supabase.from(table).delete().eq('match_id',id);
    if(child.error)return toast(`Não foi possível excluir dados vinculados (${table}): ${child.error.message}`,'error');
  }
  const {error}=await supabase.from('matches').delete().eq('id',id).eq('competition_id',String(state.competition.id));
  if(error)return toast(`Não foi possível excluir o jogo: ${error.message}`,'error');
  if(String(state.selectedMatch?.id)===String(id)){state.selectedMatch=null;state.events=[];state.lineups=[];}
  await load();
  toast('Jogo e dados vinculados excluídos com sucesso.','ok');
}
async function deleteCrud(type,id){
  if(!guardClosedCompetition('a exclusão de cadastros'))return;
  if(!canOperate())return;
  const table={team:'teams',player:'players',referee:'referees',match:'matches'}[type];
  const label=type==='team'?teamName(id):type==='player'?playerName(id):type==='referee'?(state.referees.find(x=>x.id===id)?.name||'este árbitro'):'este jogo';
  const ok=await askConfirm(`Deseja EXCLUIR ${label}? Esta ação não pode ser desfeita.`); if(!ok)return;
  const {error}=await supabase.from(table).delete().eq('id',id);if(error)return toast(error.message,'error');toast('Cadastro excluído com sucesso.');await load();
}
function askConfirm(message){return new Promise(resolve=>{
  const old=document.querySelector('#confirmModal');if(old)old.remove();
  document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="confirmModal" style="position:fixed!important;inset:0!important;z-index:100500!important;display:flex!important;align-items:center!important;justify-content:center!important;background:rgba(0,0,0,.48)!important"><div class="modalbox" style="position:relative!important;z-index:100501!important;max-height:85vh!important;overflow:auto!important"><div class="eyebrow">CONFIRMAÇÃO</div><h2>Confirmação</h2><p>${esc(message)}</p><div class="modal-actions"><button class="secondary" id="confirmNo" type="button">NÃO</button><button class="danger" id="confirmYes" type="button">SIM</button></div></div></div>`);
  const finish=value=>{document.querySelector('#confirmModal')?.remove();resolve(value)};
  document.querySelector('#confirmNo').onclick=()=>finish(false);
  document.querySelector('#confirmYes').onclick=()=>finish(true);
})}

async function authSubmit(){const email=document.querySelector('#authEmail')?.value.trim(),password=document.querySelector('#authPassword')?.value;if(!email||!password)return toast('Informe e-mail e senha.','error');let res;if(state.authMode==='signup')res=await supabase.auth.signUp({email,password});else res=await supabase.auth.signInWithPassword({email,password});if(res.error)return toast(res.error.message,'error');if(state.authMode==='signup')toast('Usuário criado. Se a confirmação de e-mail estiver ativa, confirme o e-mail antes de entrar.','ok');else toast('Login realizado.','ok');await load();}
async function logout(){await supabase.auth.signOut();state.session=null;state.profile=null;state.moderator=null;state.moderatorRequests=[];render()}
function openAuth(){document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="authModal"><div class="modalbox"><button class="close" data-close>×</button><div class="eyebrow">ACESSO AO SISTEMA</div><h2>${state.authMode==='signup'?'Criar usuário':'Entrar'}</h2><p class="muted">Para operar a súmula, use um usuário com perfil autorizado no Supabase.</p><input id="authEmail" type="email" placeholder="E-mail"><input id="authPassword" type="password" placeholder="Senha"><button class="primary wide" data-auth-submit>${state.authMode==='signup'?'Criar usuário':'Entrar'}</button><button class="linkbtn" data-toggle-auth>${state.authMode==='signup'?'Já tenho cadastro':'Criar novo usuário'}</button></div></div>`)}
function toast(msg,type='ok'){document.querySelectorAll('.toast').forEach(x=>x.remove());document.body.insertAdjacentHTML('beforeend',`<div class="toast ${type}">${esc(msg)}</div>`);setTimeout(()=>document.querySelector('.toast')?.remove(),3500)}
function startTicker(){stopTicker();state.timerInterval=setInterval(()=>{const el=document.querySelector('#matchClock');if(el)el.textContent=matchClock(state.selectedMatch);const ev=document.querySelector('#eventClock');if(ev)ev.textContent=currentClock();const mi=document.querySelector('#eventMinute');if(mi)mi.value=currentMinute()},1000)}
function stopTicker(){if(state.timerInterval)clearInterval(state.timerInterval);state.timerInterval=null}

function ensureSumulaStyles(){if(document.getElementById('sumulaStyles'))return;const s=document.createElement('style');s.id='sumulaStyles';s.textContent=`
.sumula-header{display:flex;align-items:center;gap:18px;border-bottom:3px solid #08643f;padding:12px 0 16px;margin-bottom:16px}.sumula-header img{width:82px;height:82px;object-fit:contain}.sumula-header h2,.sumula-header h3{margin:2px 0}.sumula-match{text-align:center;padding:14px;border:1px solid #ddd;border-radius:12px}.sumula-match>div{display:flex;justify-content:center;align-items:center;gap:28px;font-size:20px}.sumula-match strong{font-size:28px}.sumula-officials{margin:14px 0;padding:10px;border:1px solid #ddd;border-radius:10px}.sumula-grid{display:grid;grid-template-columns:1fr 1fr;gap:18px}.sumula-grid table,.sumula-print>table{width:100%;border-collapse:collapse}.sumula-grid th,.sumula-grid td,.sumula-print>table th,.sumula-print>table td{border:1px solid #ddd;padding:6px;text-align:left}.sumula-signatures{display:flex;justify-content:space-around;text-align:center;margin-top:38px;gap:40px}.sumula-selector{margin-bottom:16px}.sumula-selector select{display:block;width:100%;max-width:700px;padding:10px;border:1px solid #bbb;border-radius:8px}.no-print{margin-top:22px}.event-half-selector{display:flex;gap:7px;margin:7px 0 8px}.event-half-selector .smallbtn{min-width:105px}.event-half-group{margin-bottom:8px}.event-half-title{padding:5px 8px;background:#edf5f1;color:#15553f;font-weight:900;border-radius:7px;margin-bottom:5px}.event-edit-inline{display:flex;flex-wrap:wrap;gap:6px}.event-edit-inline input{width:70px}.event-edit-inline select{min-width:110px}.report-games-wrap{width:100%;overflow-x:auto!important}.report-games-table{width:100%;min-width:760px;table-layout:fixed;border-collapse:collapse}.report-games-table th,.report-games-table td{vertical-align:middle}.report-games-table th:nth-child(1),.report-games-table td:nth-child(1){width:15%}.report-games-table th:nth-child(2),.report-games-table td:nth-child(2){width:14%;white-space:nowrap}.report-games-table th:nth-child(3),.report-games-table td:nth-child(3){width:20%}.report-games-table th:nth-child(4),.report-games-table td:nth-child(4){width:20%}.report-games-table th:nth-child(5),.report-games-table td:nth-child(5){width:12%;text-align:center;white-space:nowrap}.report-games-table th:nth-child(6),.report-games-table td:nth-child(6){width:19%;white-space:nowrap}.report-games-table .report-games-team{white-space:nowrap}.report-games-table tbody tr{height:46px}.report-games-table .report-games-match{white-space:nowrap}.report-games-table .report-games-match span{display:inline-block;margin:0 5px;font-weight:700}@media(max-width:700px){.report-games-wrap{overflow-x:auto!important}.report-games-table{min-width:680px}.report-games-table th,.report-games-table td{font-size:11px;padding:7px 6px}.report-games-table tbody tr{height:42px}}@media(min-width:701px){.report-games-table th,.report-games-table td{padding:9px 10px}.report-games-table tbody tr:nth-child(even){background:#fafcfb}}.report-voting-summary{display:flex;gap:18px;flex-wrap:wrap;margin:0 0 10px;padding:9px 11px;border:1px solid #dfe9e4;border-radius:9px;background:#f7faf8;color:#48675c;font-size:12px}.report-voting-table th:nth-child(1),.report-voting-table td:nth-child(1){width:5%;text-align:center}.report-voting-table th:nth-child(5),.report-voting-table td:nth-child(5),.report-voting-table th:nth-child(6),.report-voting-table td:nth-child(6){text-align:center;white-space:nowrap}.report-voting-table th,.report-voting-table td{padding:6px 8px}@media print{.sumula-print .no-print,.sumula-selector,.report-buttons,.app-header,.sidebar{display:none!important}.sumula-print{box-shadow:none!important;border:0!important}.sumula-grid{grid-template-columns:1fr 1fr}}
`;document.head.appendChild(s)}
function ensureCustomStyles(){if(document.querySelector('#ouroCustomStyles'))return;document.head.insertAdjacentHTML('beforeend',`<style id="ouroCustomStyles">.voting-admin-actions{display:flex;gap:8px;flex-wrap:wrap}.public-voting-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:stretch}.public-vote-card{min-width:0;display:flex;flex-direction:column;height:100%}.public-vote-search{display:flex;align-items:center;gap:7px;margin:10px 0;padding:6px 9px;border:1px solid #cbdad3;border-radius:10px;background:#fff}.public-vote-search:focus-within{border-color:#0b754d;box-shadow:0 0 0 2px #0b754d1c}.public-vote-search-icon{font-size:18px;flex:0 0 auto}.public-vote-search input{width:100%;min-width:0;border:0;outline:0;background:transparent;font-size:14px}.public-vote-search-clear{border:0;background:transparent;color:#6c7e76;font-size:20px;line-height:1;cursor:pointer;padding:2px 4px}.public-vote-search-empty{margin:4px 0 8px}.public-vote-option[data-search-hidden="1"]{display:none!important}.public-vote-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:stretch}.public-vote-option{width:100%;min-width:0;min-height:82px;box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;text-align:left}.public-vote-player{min-width:0;flex:1;display:flex;align-items:center;gap:9px}.public-vote-player>img,.public-vote-player>.team-flag{width:32px;height:24px;object-fit:cover;flex:0 0 auto}.public-vote-player>span{min-width:0;display:flex;flex-direction:column;gap:3px}.public-vote-player b,.public-vote-player small{overflow-wrap:anywhere}.public-vote-option>strong{width:42px;min-width:42px;text-align:center;font-size:18px}.public-vote-option.selected{outline:2px solid #0b754d}.public-vote-status{display:block;margin-top:auto;padding-top:10px}@media(max-width:760px){.public-voting-grid{grid-template-columns:1fr}.public-vote-list{grid-template-columns:1fr}}.match-goals{display:flex;align-items:center;justify-content:center;gap:18px;margin:12px 0 8px}.goal-team{display:flex;flex-direction:column;align-items:center;gap:7px;min-width:120px}.goal-buttons{display:flex;align-items:center;gap:5px}.goalbtn{width:34px;height:34px;border:1px solid #cbd5d1;border-radius:7px;background:#f5f8f6;font-size:20px;font-weight:700;cursor:pointer}.half-active{background:#087443!important;color:#fff!important;border-color:#087443!important}.goal-buttons strong{min-width:38px;text-align:center;font-size:25px}.goal-x{font-size:22px;font-weight:700}.officials{display:flex;flex-wrap:wrap;gap:7px;margin-top:8px}.officials span{padding:5px 9px;border-radius:8px;background:#f1f5f3;color:#173f32!important;font-size:12px;font-weight:700}.live-sheet .officials span{color:#173f32!important;background:#e7efeb!important}.compact-playerline{display:flex;align-items:center;justify-content:space-between;gap:6px}.statusbtn{width:108px;min-width:108px;border:0;border-radius:8px;padding:7px 5px;font-size:12px;cursor:pointer}.status-titular{background:#dff3e7;color:#17633e}.status-reserva{background:#edf1ef;color:#376052}.status-nao_compareceu{background:#fde4e4;color:#8b3030}.status-suspenso{background:#e53935!important;color:#fff!important;border-color:#c62828!important}.status-option-suspenso{background:#fde4e4;color:#b71c1c;border-color:#e0a0a0}.lineup-player-row.is-suspended{background:#ffdddd!important;border:1px solid #e53935;border-radius:9px}.lineup-player-row.is-suspended .player-name-wrap b{color:#b71c1c}.status-options{display:grid;gap:10px;margin-top:15px}.status-option{padding:13px;border:1px solid #d5ded9;border-radius:10px;background:#f7faf8;text-align:left;font-size:15px;cursor:pointer}.status-option.selected{border-color:#168458;background:#e5f4ed}.phase-row{display:grid;grid-template-columns:1fr 170px auto;gap:8px;margin:8px 0}.panel-actions{display:flex;gap:8px;flex-wrap:wrap}.games-main-actions{align-items:center;justify-content:flex-end}.games-main-actions .primary{min-height:48px;padding:12px 18px;font-weight:800}.phase-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px;margin:12px 0}.games-section-block{margin:16px 0;padding:12px;border:1px solid #dfe9e4;border-radius:14px;background:#fff}.games-section-block> .phase-head{margin:0 0 8px}.games-next-phases{margin-top:18px;padding-top:6px;border-top:3px solid #0b6b49}.knockout-block{background:#f8fbf9}.knockout-block+.knockout-block{margin-top:12px}.phase-card{border:1px solid #dfe9e4;border-radius:12px;padding:12px;background:#f8fbf9}.phase-card h3{margin:7px 0 3px}.phase-mini-list{margin-top:9px;display:grid;gap:5px;font-size:12px;color:#46675b}.phase-head{display:flex;align-items:center;justify-content:space-between;margin:14px 0 8px}.event-clock{display:flex;align-items:center;justify-content:center;width:100%;min-width:220px;min-height:78px;box-sizing:border-box;padding:8px 16px;border-radius:12px;background:#0b4d37;color:white;font-size:clamp(38px,5vw,54px);line-height:1.1;font-weight:800;font-variant-numeric:tabular-nums}.event-timer-actions .smallbtn{min-height:58px;padding:12px 22px;font-size:clamp(18px,2.2vw,24px);font-weight:600}.group-box{margin-top:12px}.dashboard-stats{grid-template-columns:repeat(5,minmax(0,1fr))!important}.dashboard-stats .card{min-width:0}@media(max-width:1100px){.dashboard-stats{grid-template-columns:repeat(3,minmax(0,1fr))!important}}@media(max-width:700px){.dashboard-stats{grid-template-columns:repeat(2,minmax(0,1fr))!important}}@media(max-width:480px){.dashboard-stats{grid-template-columns:1fr!important}}.config-modal{max-width:650px}.class-tabs{display:flex;gap:8px;margin:12px 0}.class-tabs button{border:1px solid #d4ded9;background:#f4f8f6;border-radius:9px;padding:9px 14px;cursor:pointer}.class-tabs button.active{background:#0b6b49;color:#fff;border-color:#0b6b49}.avatar-sm{width:34px;height:34px;object-fit:cover;border-radius:50%;vertical-align:middle;margin-right:8px}.player-photo-preview{display:block;width:80px;height:80px;object-fit:cover;border-radius:10px;margin-top:8px}.file-field{display:flex;flex-direction:column;gap:5px}.video-grid video{width:100%;max-height:220px;border-radius:10px}.eventform{grid-template-columns:repeat(3,minmax(0,1fr))}.subform{display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:center}.event-clock-box{grid-column:1/-1;display:flex;align-items:center;gap:6px;flex-wrap:wrap}.eventform>.primary{grid-column:1/-1}.controlbar{flex-wrap:wrap}.controlbar button{white-space:nowrap}.save-lineup-bar{display:flex;align-items:center;width:100%;margin:7px 0 12px}.save-lineup-btn{width:180px;min-width:180px;box-sizing:border-box;white-space:nowrap;background:#087443!important;color:#fff!important;border-color:#087443!important}.save-lineup-btn:hover{background:#075d3e!important;border-color:#075d3e!important;color:#fff!important}@media(max-width:700px){.save-lineup-bar .save-lineup-btn{width:260px!important;max-width:100%!important;min-width:0!important}.live-sheet .controlbar [data-action="finish"]{grid-column:1 / -1!important;width:100%!important;min-width:0!important;white-space:nowrap!important}}@media(min-width:700px) and (max-width:1800px) and (orientation:landscape) and (pointer:coarse){.save-lineup-bar .save-lineup-btn{width:260px!important;max-width:100%!important;min-width:0!important}}.eventform{gap:6px}.event-clock-box{padding:5px 0}.subform{grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto auto;min-height:48px}.sub-clock-inline{display:flex;align-items:center;gap:5px}.sub-clock-inline .event-clock{min-width:62px;height:34px;font-size:12px}.subform .smallbtn{white-space:nowrap}.app-logo{width:54px!important;height:54px!important;object-fit:contain!important}.eventpanel{border-radius:16px!important;overflow:hidden}.eventpanel .panelhead{background:linear-gradient(90deg,#075d3e,#0b754d);color:#fff;padding:14px 16px;margin:-1px -1px 14px}.eventpanel .panelhead .muted{color:#d8eee5}.eventpanel .panelhead .tag{background:#fff;color:#075d3e}.event-section{background:#f7faf8;border:1px solid #e0e9e4;border-radius:12px;padding:12px;margin:10px 0}.event-section>label{display:block;font-weight:800;color:#24483b;margin-bottom:8px}.event-clock-layout{display:grid;grid-template-columns:auto minmax(86px,1fr) auto;gap:10px;align-items:center;width:100%;min-width:0}.event-half-selector{display:flex;gap:7px;flex-wrap:nowrap;margin:0}.event-half-selector .event-half-btn{white-space:nowrap}.event-adjust-group,.event-timer-actions{display:flex;gap:6px;flex-wrap:wrap}.event-adjust-group{margin-top:8px;justify-content:flex-start}.event-adjust-group .smallbtn,.event-timer-actions .smallbtn{min-height:38px}.event-clock{min-width:86px!important;height:46px!important;font-size:21px!important}.event-type-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}.event-type-btn{min-height:78px;border:1px solid #d5e0da;border-radius:10px;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;cursor:pointer;font-size:12px}.event-type-btn span{font-size:25px}.event-type-btn.selected{background:#087447;color:#fff;border-color:#087447;box-shadow:0 2px 8px #075d3e2b}.event-type-hidden{position:absolute!important;width:1px!important;height:1px!important;opacity:0!important;pointer-events:none!important}.event-fields-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.event-fields-grid>div>small,.substitution-grid small{display:block;font-weight:700;color:#557268;margin:0 0 4px}.substitution-grid{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:10px}.event-form-actions{display:flex;gap:8px;margin-top:12px}.event-save-btn{flex:1}.eventpanel-locked{opacity:.96}.event-locked-notice{border-color:#e8c7c7;background:#fff3f3;color:#8b3030}.timeline{border-radius:16px;overflow:hidden}.timeline>h3{background:linear-gradient(90deg,#075d3e,#0b754d);color:#fff;padding:14px 16px;margin:0}.sheet-content-stack{display:flex;flex-direction:column;gap:16px;width:100%;min-width:0}.match-events-below{width:100%;min-width:0;border:1px solid #dfe9e4;background:#fff}.match-events-below .panelhead{padding:12px 16px;margin:0;background:linear-gradient(90deg,#075d3e,#0b754d);color:#fff}.match-events-below .panelhead .tag{background:#fff;color:#075d3e}.match-events-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;padding:12px}.team-events-column{min-width:0;border:1px solid #dfe9e4;border-radius:12px;overflow:hidden;background:#fff}.team-events-head{padding:10px 12px;background:#f0f7f3;color:#14583f;font-size:15px;border-bottom:1px solid #dfe9e4}.team-events-empty{padding:20px!important;text-align:center}.team-events-column .eventrow{border-bottom:1px solid #edf2ef}.team-events-column .eventrow:last-child{border-bottom:0}.team-events-column .event-actions{flex-wrap:wrap}.team-events-column .event-actions>.muted{white-space:nowrap}.lineuppanel{width:100%;min-width:0}.lineuppanel .lineupteam{min-width:0}.lineuppanel .playerline{min-width:0}.lineuppanel .playerline>span{min-width:0;overflow-wrap:anywhere}.eventrow{padding:12px 14px!important}.event-actions{gap:5px!important}.event-actions .smallbtn{min-height:34px}/* V80: mantém ações visíveis ao alterar eventos em tablet na orientação vertical */
.eventrow.eventrow-editing{display:flex!important;flex-wrap:wrap!important;align-items:flex-start!important;gap:10px!important;width:100%!important;min-width:0!important;box-sizing:border-box!important;overflow:visible!important}
.eventrow.eventrow-editing .event-edit-inline{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;flex:1 1 100%!important;width:100%!important;min-width:0!important;overflow:visible!important}
.eventrow.eventrow-editing .event-edit-inline select,
.eventrow.eventrow-editing .event-edit-inline input{display:block!important;width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important}
.eventrow.eventrow-editing .event-actions{display:flex!important;flex:1 1 100%!important;flex-wrap:wrap!important;justify-content:flex-end!important;align-items:center!important;gap:8px!important;width:100%!important;min-width:0!important;overflow:visible!important;visibility:visible!important;opacity:1!important}
.eventrow.eventrow-editing .event-actions button{display:inline-flex!important;align-items:center!important;justify-content:center!important;flex:1 1 105px!important;min-width:90px!important;min-height:42px!important;white-space:normal!important;visibility:visible!important;opacity:1!important}
@media(max-width:900px){
.eventrow.eventrow-editing .event-edit-inline{grid-template-columns:repeat(2,minmax(0,1fr))!important}
.eventrow.eventrow-editing .event-actions{justify-content:stretch!important}
}
@media(max-width:560px){
.eventrow.eventrow-editing .event-edit-inline{grid-template-columns:minmax(0,1fr)!important}
.eventrow.eventrow-editing .event-actions button{flex:1 1 100%!important;width:100%!important}
}
@media(max-width:1000px){.match-columns{grid-template-columns:repeat(2,minmax(0,1fr))}.live-sheet .sheet-head{grid-template-columns:1fr}.hero{grid-template-columns:1fr!important}.hero-score{min-height:80px!important}.lineup-columns{grid-template-columns:1fr}}@media(max-width:600px){.match-columns{grid-template-columns:1fr}.match-col-teams{grid-template-columns:minmax(0,1fr) auto minmax(0,1fr)}.match-col-actions .smallbtn{min-width:0}.media-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}.media-card .media-thumb,.media-card video{height:90px!important}.hero{padding:14px!important}}@media(max-width:900px){.event-type-grid{grid-template-columns:repeat(3,1fr)}.event-clock-layout{grid-template-columns:1fr}.event-fields-grid{grid-template-columns:1fr}.substitution-grid{grid-column:auto;grid-template-columns:1fr}.event-timer-actions{justify-content:center}}@media(max-width:560px){.event-type-grid{grid-template-columns:repeat(2,1fr)}.app-logo{width:46px!important;height:46px!important}}.reports-page{background:transparent;border:0;border-radius:0;padding:0;box-shadow:none;width:100%;max-width:none}.report-preview{width:100%;max-width:none}.match-columns{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.match-column-card{border:1px solid #dce8e2;border-radius:14px;background:#fff;padding:13px;box-shadow:0 3px 12px rgba(10,72,48,.06);min-width:0}.match-column-card.is-live{border-color:#1b8d62;box-shadow:0 0 0 2px rgba(27,141,98,.08)}.match-col-head{display:flex;justify-content:space-between;align-items:center;gap:7px;margin-bottom:10px}.match-col-date{font-size:12px;color:#61776e;margin-bottom:12px}.match-col-teams{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:8px;text-align:center}.match-col-teams>div{min-width:0;overflow-wrap:anywhere}.match-col-teams>strong{font-size:20px;white-space:nowrap}.match-col-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:12px}.match-col-actions .smallbtn{flex:1;min-width:110px}.live-sheet .sheet-head{display:grid;grid-template-columns:minmax(0,1fr) 150px;gap:18px;align-items:center}.lineup-columns{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px}.media-grid{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))!important;gap:10px!important}.media-card{padding:9px!important;border-radius:12px!important}.media-card .media-thumb{width:100%!important;height:105px!important;object-fit:cover!important;border-radius:8px!important;display:block!important;margin-bottom:8px!important}.media-card video{width:100%!important;height:105px!important;object-fit:cover!important;border-radius:8px!important}.media-card b,.media-card small{display:block;overflow-wrap:anywhere}.dashboard-stats .card{border-radius:14px!important;padding:14px!important}.dashboard-stats{gap:10px!important}.hero{display:grid!important;grid-template-columns:minmax(0,1fr) 180px!important;gap:18px!important;align-items:center!important}.hero-score{display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;min-height:100px!important;border:1px solid #dce8e2!important;border-radius:14px!important;background:#f7fbf9!important}.hero-score small{margin-top:4px}.panelhead{gap:14px}.games-section-block{box-shadow:0 3px 12px rgba(10,72,48,.04)}.sponsor-card img{max-width:120px!important;max-height:80px!important;width:auto!important;height:auto!important;object-fit:contain!important;display:block;margin:0 auto 8px}.report-brand{display:flex;align-items:center;gap:16px;padding:6px 4px 14px;border-bottom:3px solid #0b6b49}.report-brand img{width:92px;height:92px;object-fit:contain}.report-brand-kicker{font-size:11px;font-weight:900;letter-spacing:.12em;color:#6b7d75}.report-brand h2{margin:4px 0;font-size:24px;color:#124c39}.report-brand p{margin:0;color:#6b7d75}.report-tabs{display:flex;flex-wrap:wrap;gap:7px;margin:14px 0 18px}.report-tabs button{border:1px solid #d3e0da;background:#f6faf8;color:#194d3b;border-radius:9px;padding:9px 13px;font-weight:700;cursor:pointer}.report-tabs button.active{background:#0b6b49;color:#fff;border-color:#0b6b49}.report-title-row{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}.report-title-row h2{margin:0;color:#173f32}.report-filter-help{margin:0 0 10px;padding:8px 10px;border:1px solid #dfe9e4;border-radius:9px;background:#f7faf8;color:#557268;font-size:11px}.athlete-report-tools{display:none!important}.athlete-report-filters,.athlete-report-sort{display:none!important}.report-team-title{margin:14px 0 7px;color:#15553f}.report-athlete-table,.report-compact-table{width:100%;border-collapse:collapse}.report-athlete-table th,.report-athlete-table td,.report-compact-table th,.report-compact-table td{padding:5px 7px;border-bottom:1px solid #e4ece8;text-align:left;line-height:1.15}.report-athlete-table .report-sortable{cursor:pointer;user-select:none;white-space:nowrap}.report-athlete-table .report-sortable:hover{background:#dfeee7}.report-sort-indicator{font-size:10px}.report-filter-row th{padding:3px 4px;background:#f7faf8}.report-col-filter{width:100%;box-sizing:border-box;border:1px solid #cad9d2;border-radius:6px;background:#fff;padding:5px 5px;font-size:10px;min-width:55px}.report-athlete-table th,.report-compact-table th{background:#edf5f1;color:#285747;font-size:11px}.report-athlete-table td,.report-compact-table td{font-size:12px}.report-athlete-table tbody tr:nth-child(even),.report-compact-table tbody tr:nth-child(even){background:#fafcfb}.report-table-block{margin-bottom:12px}.cartoes-filter-help{margin:0 0 8px;padding:8px 10px;border:1px solid #dfe9e4;border-radius:9px;background:#f7faf8;color:#557268;font-size:11px}.cartoes-report-table .cartoes-sortable{cursor:pointer;user-select:none;white-space:nowrap}.cartoes-report-table .cartoes-sortable:hover{background:#dfeee7}.cartoes-sort-indicator{font-size:10px}.cartoes-filter-row th{padding:3px 4px;background:#f7faf8}.cartoes-col-filter{width:100%;box-sizing:border-box;border:1px solid #cad9d2;border-radius:6px;background:#fff;padding:5px 5px;font-size:10px;min-width:55px}.cartoes-report-table th,.cartoes-report-table td{font-size:12px}.cartoes-filter-empty td{text-align:center}.report-preview{min-width:0}.report-preview .tablewrap{overflow-x:auto}.sumula-print .report-brand{margin-bottom:10px}@media(max-width:900px){.reports-page{padding:12px}}@media(max-width:560px){.lineup-category-summary{font-size:8px}.lineup-category-summary-title,.lineup-category-summary-row{grid-template-columns:minmax(48px,1.1fr) repeat(4,minmax(34px,1fr));gap:2px}.lineup-category-summary-title{font-size:7px}.lineup-category-summary-row{font-size:8px}.lineup-counts{gap:3px 7px;font-size:9px}.lineupteam-head{padding:9px}.lineupteam-head h4{font-size:14px}.report-brand{gap:9px}.report-brand img{width:56px;height:56px}.report-brand h2{font-size:16px}.report-brand p{font-size:11px}.report-tabs{gap:5px}.report-tabs button{padding:7px 9px;font-size:11px}.report-athlete-table th,.report-athlete-table td{padding:4px 5px;font-size:10px}.report-athlete-table{min-width:760px}.report-col-filter{font-size:9px;padding:4px 3px}}.report-voting-summary{display:flex;gap:18px;flex-wrap:wrap;margin:0 0 10px;padding:9px 11px;border:1px solid #dfe9e4;border-radius:9px;background:#f7faf8;color:#48675c;font-size:12px}.report-voting-table th:nth-child(1),.report-voting-table td:nth-child(1){width:5%;text-align:center}.report-voting-table th:nth-child(5),.report-voting-table td:nth-child(5),.report-voting-table th:nth-child(6),.report-voting-table td:nth-child(6){text-align:center;white-space:nowrap}.report-voting-table th,.report-voting-table td{padding:6px 8px}
.copa-collection{color:#173f32;background:#fff}.collection-cover{min-height:250mm;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:22mm 16mm;page-break-after:always;border:10px solid #0b6b49;background:linear-gradient(145deg,#f8fbf9,#e9f3ed)}.collection-logos{display:flex;align-items:center;justify-content:center;gap:28px;margin-bottom:22mm}.collection-logos img{width:125px;height:125px;object-fit:contain}.collection-kicker{font-weight:900;letter-spacing:.16em;color:#0b6b49;font-size:12px}.collection-cover h1{font-size:34px;line-height:1.2;margin:16px 0;color:#123f30}.collection-cover h2{font-size:18px;margin:0}.collection-cover-rule{width:65%;height:5px;background:#b99b38;margin:22px auto}.collection-cover>p{font-weight:800}.collection-qr{margin:18px auto;text-align:center;break-inside:avoid}.collection-qr-code{width:170px;height:170px;margin:8px auto;background:#fff;padding:8px;border:1px solid #dce8e2}.collection-qr-code img{width:100%;height:100%;object-fit:contain}.collection-section{padding:12mm 4mm;page-break-before:always;break-before:page}.collection-section h2{color:#0b6b49;border-bottom:3px solid #0b6b49;padding-bottom:8px;margin:0 0 16px}.collection-section .report-preview{margin:0}.collection-section .report-title-row button{display:none}.collection-section .sumula-print{margin-top:8px}.collection-sponsors{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.collection-sponsors>div{text-align:center;border:1px solid #dce8e2;border-radius:12px;padding:12px}.collection-sponsors img{max-width:100%;height:90px;object-fit:contain;display:block;margin:0 auto 8px}.collection-preview{max-height:650px;overflow:auto;border:1px solid #dce8e2;border-radius:12px;padding:12px}.collection-preview .collection-cover{min-height:550px}.collection-preview .collection-section{padding:25px 10px}
@media print{@page{size:A4 portrait;margin:4mm 4mm 5mm 4mm}html,body,#app,.layout{width:100%!important;max-width:none!important;min-width:0!important;margin:0!important;padding:0!important}.layout{display:block!important;grid-template-columns:none!important}.layout>main,main{width:100%!important;max-width:none!important;min-width:0!important;margin:0!important;padding:0!important;grid-column:1/-1!important}aside,.app-header,.report-tabs,.athlete-report-tools,.no-print{display:none!important}.reports-page{border:0;box-shadow:none;padding:0;width:100%;max-width:none}.report-brand img{width:70px;height:70px}.report-preview{width:100%;max-width:none}.report-athlete-table th,.report-athlete-table td,.report-compact-table th,.report-compact-table td{padding:2px 3px;font-size:7.5px;line-height:1.05}.report-athlete-table,.report-compact-table{width:100%;table-layout:auto}.report-athlete-table th:first-child,.report-athlete-table td:first-child{width:5%;white-space:nowrap}.report-athlete-table th:nth-child(2),.report-athlete-table td:nth-child(2){width:24%}.report-athlete-table th:nth-child(3),.report-athlete-table td:nth-child(3){width:13%}.report-athlete-table th:nth-child(4),.report-athlete-table td:nth-child(4){width:12%}.report-athlete-table th:nth-child(5),.report-athlete-table td:nth-child(5){width:13%}.report-athlete-table th:nth-child(6),.report-athlete-table td:nth-child(6){width:11%}.report-athlete-table th:nth-child(7),.report-athlete-table td:nth-child(7){width:7%}.report-athlete-table th:nth-child(8),.report-athlete-table td:nth-child(8){width:15%}.report-athlete-table .report-col-filter{font-size:7px;padding:2px;min-width:0}.report-preview{margin:0!important;padding:0!important}.reports-page{margin:0!important;padding:0!important;position:relative;left:0!important;right:0!important}.report-preview{margin-left:0!important;margin-right:0!important}.report-brand{padding:2px 0 7px;margin:0 0 6px}.report-brand img{width:52px;height:52px}.report-brand h2{font-size:15px}.report-brand p{font-size:8px}.report-title-row{margin-bottom:5px}.report-title-row h2{font-size:13px}.report-team-title{font-size:11px;margin:6px 0 3px}.report-filter-help{font-size:7px;padding:4px 5px;margin-bottom:5px}.report-tabs{display:none}.tablewrap{overflow:visible!important}.sumula-print .sumula-match{padding:7px}.sumula-print .sumula-match>div{font-size:13px;gap:12px}.sumula-print .sumula-match strong{font-size:18px}.sumula-print .sumula-officials{margin:6px 0;padding:5px;font-size:8px}.sumula-print .sumula-grid{gap:7px}.sumula-print .sumula-grid th,.sumula-print .sumula-grid td,.sumula-print>table th,.sumula-print>table td{padding:2px 3px;font-size:7.5px}.sumula-signatures{margin-top:18px;gap:15px;font-size:8px}}
.lineup-columns{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;width:100%;min-width:0}.lineupteam{border:1px solid #dfe9e4;border-radius:14px;overflow:hidden;background:#fff;min-width:0}.lineupteam-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding:11px 13px;background:#f0f7f3;border-bottom:1px solid #dfe9e4}.lineupteam-title{min-width:0}.lineupteam-head h4{margin:0;color:#15553f;font-size:17px}.lineup-counts{display:flex;flex-wrap:wrap;gap:5px 12px;margin-top:5px;color:#557268;font-size:11px;font-weight:700}.lineup-category-summary{margin:0;border-bottom:1px solid #dfe9e4;background:#f8fbf9;padding:7px 8px;font-size:10px}.lineup-category-summary-title,.lineup-category-summary-row{display:grid;grid-template-columns:minmax(72px,1.15fr) repeat(4,minmax(48px,1fr));align-items:center;gap:4px;text-align:center}.lineup-category-summary-title{color:#557268;font-size:9px;font-weight:900;text-transform:uppercase;margin-bottom:3px}.lineup-category-summary-title span:first-child,.lineup-category-summary-row b{text-align:left}.lineup-category-summary-row{padding:2px 0;color:#173f32}.lineup-category-summary-row b{font-weight:900}.lineup-category-summary-row span{font-weight:800}.lineup-category-summary-row span:not(:first-child){font-variant-numeric:tabular-nums}.lineup-counts span{white-space:nowrap}.lineup-counts b{color:#173f32;font-weight:900}.lineup-list{width:100%;min-width:0}.lineup-player-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(76px,112px) 68px 108px 38px;align-items:center;gap:7px;padding:8px 9px;border-bottom:1px solid #edf2ef;min-width:0}.lineup-nickname{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;color:#527064;font-size:12px;font-weight:600}.lineup-category{display:flex;align-items:center;justify-content:center;min-width:0;padding:5px 4px;border-radius:7px;background:#edf5f1;color:#277255;font-size:10px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-transform:capitalize}.lineup-player-row:last-child{border-bottom:0}.presence-control{display:flex;align-items:center;gap:8px;min-width:0;cursor:pointer}.presence-control input{position:absolute;opacity:0;pointer-events:none}.presence-box{width:22px;height:22px;min-width:22px;border:2px solid #687b73;border-radius:4px;background:#fff;position:relative}.presence-control input:checked+.presence-box{background:#1594df;border-color:#1594df}.presence-control input:checked+.presence-box:after{content:'✓';position:absolute;color:#fff;font-size:17px;font-weight:900;left:2px;top:-2px}.player-name-wrap{min-width:0;display:flex;align-items:baseline;gap:7px;flex-wrap:wrap}.player-name-wrap b{font-size:14px;color:#173f32;overflow-wrap:anywhere}.player-name-wrap small{font-size:10px;font-weight:800;text-transform:lowercase;color:#277255;white-space:nowrap}.is-absent .player-name-wrap b{color:#8b6f6f;text-decoration:none}.starter-toggle{width:108px;min-width:108px;border:1px solid #cbd9d2;border-radius:9px;padding:8px 7px;background:#f4f7f5;color:#41685a;font-weight:800;cursor:pointer}.starter-toggle.active{background:#5ac06a;color:#fff;border-color:#4aad59}.starter-toggle:disabled{opacity:.48;cursor:not-allowed}.verify-player-btn{width:38px!important;min-width:38px;padding:7px 4px!important}.player-data-modal{max-width:650px;max-height:calc(100dvh - 32px);overflow-y:auto;overscroll-behavior:contain}.match-shirt-editor{display:block;margin:14px 0;padding:14px;border:2px solid #1594df;border-radius:12px;background:#f0f8ff}.match-shirt-editor label{display:block;margin-bottom:8px;color:#174b70}.match-shirt-editor input{display:block;width:100%;min-height:46px;padding:10px 12px;border:2px solid #1594df;border-radius:9px;background:#fff;color:#173f32;font-size:20px;font-weight:800}.match-shirt-editor small{display:block;margin-top:7px}.player-data-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:15px 0}.player-data-grid>div{padding:10px;border:1px solid #dfe9e4;border-radius:9px;background:#f7faf8}.player-data-grid small{display:block;color:#688077;font-size:10px;margin-bottom:3px}.player-data-photo{width:110px;height:110px;object-fit:cover;border-radius:12px;display:block;margin:10px auto}.sumula-print .report-title-row{border-bottom:0}.sumula-print .report-title-row h2{font-size:22px}.sumula-grid-stacked{grid-template-columns:1fr!important}.lineup-locked{opacity:.96}.starter-toggle.absent{background:#f1eeee;color:#8b6f6f;border-color:#dfcccc}.lineup-locked .verify-player-btn{opacity:1}
/* V14 - ajuste responsivo para celulares */
@media(max-width:700px){
  html,body,#app{width:100%!important;max-width:100%!important;min-width:0!important;overflow-x:hidden!important}
  .layout{display:grid!important;grid-template-columns:58px minmax(0,1fr)!important;width:100%!important;max-width:100%!important;min-width:0!important}
  .layout>aside{width:58px!important;min-width:58px!important;box-sizing:border-box!important;padding:10px 4px!important;overflow:hidden!important}
  .layout>aside .brand span,.layout>aside .sidefoot,.layout>aside nav button span{display:none!important}
  .layout>aside .brand{justify-content:center!important;padding:4px 0 12px!important;font-size:20px!important}
  .layout>aside nav{width:100%!important;gap:3px!important}
  .layout>aside nav button{width:100%!important;min-height:42px!important;height:42px!important;padding:7px 3px!important;justify-content:center!important;border-radius:9px!important}
  .layout>aside nav button i{font-size:20px!important;margin:0!important}
  .layout>main{width:100%!important;min-width:0!important;max-width:none!important;overflow-x:hidden!important;padding:8px!important;box-sizing:border-box!important}
  .app-header{min-width:0!important;flex-wrap:wrap!important;gap:8px!important;padding:8px!important}
  .app-header .brand{min-width:0!important;max-width:100%!important}
  .app-header .brand>div{min-width:0!important}
  .app-header .brand h1{font-size:16px!important;line-height:1.15!important;overflow-wrap:anywhere!important}
  .app-header .brand-subtitle{font-size:10px!important;overflow-wrap:anywhere!important}
  .header-actions{width:100%!important;max-width:100%!important;flex-wrap:wrap!important;gap:6px!important}
  .competition-switch{max-width:100%!important;flex:1 1 100%!important}
  .competition-switch select{width:100%!important;max-width:100%!important}
  .panel,.games-section-block,.public-portal-banner,.hero{width:100%!important;max-width:100%!important;min-width:0!important;box-sizing:border-box!important}
  .panelhead,.phase-head{flex-wrap:wrap!important}
  .panel-actions{width:100%!important}
  .panel-actions>*{flex:1 1 auto!important;min-width:120px!important}
  .match-columns{grid-template-columns:1fr!important;width:100%!important;min-width:0!important;gap:9px!important}
  .match-column-card{width:100%!important;min-width:0!important;box-sizing:border-box!important;padding:10px!important}
  .match-col-head{flex-wrap:wrap!important}
  .match-col-teams{grid-template-columns:minmax(0,1fr) auto minmax(0,1fr)!important;gap:5px!important}
  .match-col-teams>div{display:flex!important;align-items:center!important;justify-content:center!important;gap:4px!important;min-width:0!important;font-size:13px!important;line-height:1.15!important;word-break:normal!important;overflow-wrap:anywhere!important}
  .match-col-teams>div b{font-size:13px!important;line-height:1.15!important;word-break:break-word!important}
  .match-col-teams>strong{font-size:18px!important}
  .match-col-actions{width:100%!important}
  .match-col-actions .smallbtn{min-width:0!important;flex:1 1 100%!important}
  .team-flag{width:28px!important;height:auto!important;flex:0 0 auto!important}
  .hero{grid-template-columns:1fr!important}
  .hero-score{min-height:70px!important}
  .lineup-columns{grid-template-columns:1fr!important;gap:10px!important}
  .media-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}
  .media-card{min-width:0!important}
  .media-card .media-thumb,.media-card video{height:90px!important}
  .tablewrap{width:100%!important;max-width:100%!important;overflow-x:auto!important}
  table{max-width:100%!important}
}
@media(max-width:430px){
  .layout{grid-template-columns:52px minmax(0,1fr)!important}
  .layout>aside{width:52px!important;min-width:52px!important}
  .layout>aside nav button{min-height:39px!important;height:39px!important}
  .layout>aside nav button i{font-size:18px!important}
  .layout>main{padding:6px!important}
  .match-col-teams>div,.match-col-teams>div b{font-size:12px!important}
  .match-col-teams>strong{font-size:17px!important}
  .media-grid{gap:7px!important}
}
@media(max-width:760px){.lineup-columns{grid-template-columns:1fr 1fr;gap:8px}.lineupteam-head{padding:8px}.lineupteam-head h4{font-size:13px}.lineup-player-row{grid-template-columns:minmax(0,1fr) 54px 78px 32px;gap:4px;padding:7px 5px}.lineup-category{font-size:8px;padding:4px 2px}.player-name-wrap{gap:3px}.player-name-wrap b{font-size:11px}.player-name-wrap small{font-size:8px}.starter-toggle{width:78px;min-width:78px;padding:7px 3px;font-size:10px}.verify-player-btn{width:32px!important;min-width:32px!important;font-size:11px!important}.presence-box{width:18px;height:18px;min-width:18px}.presence-control{gap:5px}.player-data-grid{grid-template-columns:1fr 1fr}}@media(max-width:430px){.lineup-columns{grid-template-columns:1fr 1fr}.lineup-player-row{grid-template-columns:minmax(0,1fr) 48px 66px 28px}.lineup-category{font-size:7px;padding:3px 2px}.starter-toggle{width:66px;min-width:66px;font-size:9px}.verify-player-btn{width:28px!important;min-width:28px!important;padding:5px 2px!important}.player-name-wrap b{font-size:10px}.player-name-wrap small{font-size:7px}.lineupteam-head h4{font-size:11px}.lineupteam-head .tag{font-size:8px}}.competition-switch{display:flex;align-items:center;gap:7px;font-size:10px;font-weight:800;color:#71847b}.competition-switch select{border:1px solid #d7e2dc;border-radius:9px;padding:8px 10px;background:#fff;max-width:300px}.competition-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}.competition-card{border:1px solid #dfe9e4;border-radius:14px;padding:16px;background:#fff;box-shadow:0 5px 18px #0b5d3b0d}.competition-card.selected{border-color:#0b6542;box-shadow:0 0 0 2px #0b65421c}.competition-card-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.competition-card h3{margin:7px 0 8px}.competition-actions{display:flex;gap:7px;margin-top:13px}.competition-actions .smallbtn{flex:1}@media(max-width:700px){.competition-switch{max-width:180px}.competition-switch select{max-width:160px}}

aside nav button{min-height:36px!important;height:36px!important;padding:7px 10px!important;margin:0!important;line-height:1.05!important}
aside nav{gap:2px!important}
.moderator-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px}
.moderator-card{border:1px solid #dfe9e4;border-radius:14px;padding:16px;background:#fff}
.moderator-card h3{margin-top:0}
.moderator-card input{width:100%;box-sizing:border-box;margin:6px 0}
.moderator-status{display:flex;align-items:center;gap:12px;flex-wrap:wrap;border-radius:12px;padding:12px 14px;margin-bottom:14px;border:1px solid #dfe9e4;background:#fff}
.moderator-status span{font-weight:800;font-size:12px}
.moderator-status.approved span{color:#0b6542}
.moderator-status.pending span{color:#9a6500}
.lineup-category-summary-wrap{width:100%;min-width:0;border-bottom:1px solid #dfe9e4;background:#f8fbf9}.lineup-category-summary-caption{padding:6px 8px 2px;color:#245b48;font-size:10px;font-weight:900;text-transform:uppercase;letter-spacing:.02em}.lineup-category-summary{border-bottom:0!important}.lineup-category-summary-title span,.lineup-category-summary-row span,.lineup-category-summary-row b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lineup-columns{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;gap:12px!important;width:100%!important;min-width:0!important}.lineupteam{min-width:0!important;width:100%!important}@media(max-width:600px){.lineup-columns{grid-template-columns:1fr!important;gap:10px!important}.lineup-category-summary-title,.lineup-category-summary-row{grid-template-columns:minmax(58px,1.15fr) repeat(4,minmax(38px,1fr))!important;gap:2px!important}.lineup-category-summary-title{font-size:7px!important}.lineup-category-summary-row{font-size:8px!important}.lineup-category-summary-caption{font-size:9px!important}}@media(min-width:601px) and (max-width:1100px){.lineup-columns{grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;gap:10px!important}.lineup-player-row{grid-template-columns:minmax(0,1fr) 58px 92px 34px!important;gap:5px!important;padding:7px 6px!important}.lineup-category{font-size:9px!important}.statusbtn{width:92px!important;min-width:92px!important;font-size:10px!important;padding:6px 3px!important}.verify-player-btn{padding:5px!important}}@media(min-width:1101px){.lineup-columns{grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important}}
@media(max-width:600px){
.lineup-player-row{grid-template-columns:minmax(0,1fr) minmax(58px,82px) 52px 92px 32px!important;gap:4px!important;padding:7px 5px!important}
.lineup-nickname{font-size:10px}
.lineup-category{font-size:9px;padding:4px 2px}
}
</style>`)}
function ensureMobileFixV15(){
  if(document.querySelector('#ouroMobileFixV15'))return;
  document.head.insertAdjacentHTML('beforeend',`<style id="ouroMobileFixV15">
/* V15 - correção forte de layout para celular/portrait */
@media (max-width:900px), (orientation:portrait){
  html,body,#app{width:100%!important;min-width:0!important;max-width:100%!important;overflow-x:hidden!important}
  .layout{display:grid!important;grid-template-columns:56px minmax(0,1fr)!important;width:100vw!important;min-width:0!important;max-width:100vw!important}
  .layout>aside{width:56px!important;min-width:56px!important;max-width:56px!important;box-sizing:border-box!important;overflow:hidden!important}
  .layout>main{width:calc(100vw - 56px)!important;min-width:0!important;max-width:calc(100vw - 56px)!important;box-sizing:border-box!important;overflow-x:hidden!important;padding:8px!important}
  .app-header,.panel,.games-section-block,.games-next-phases,.public-portal-banner,.hero,.sheet-content-stack,.match-events-below,.lineuppanel,.reports-page,.report-preview{width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important}
  .match-columns{display:grid!important;grid-template-columns:1fr!important;width:100%!important;min-width:0!important;max-width:100%!important;gap:10px!important}
  .match-column-card{display:block!important;width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important;padding:12px!important;overflow:hidden!important}
  .match-col-head,.match-col-date,.match-col-teams,.match-col-actions{width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important}
  .match-col-head{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:6px!important;flex-wrap:wrap!important}
  .match-col-teams{display:grid!important;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr)!important;align-items:center!important;gap:8px!important;text-align:center!important}
  .match-col-teams>div{display:flex!important;align-items:center!important;justify-content:center!important;gap:5px!important;min-width:0!important;width:100%!important;font-size:14px!important;line-height:1.25!important;white-space:normal!important;word-break:normal!important;overflow-wrap:normal!important}
  .match-col-teams>div b{display:inline!important;min-width:0!important;font-size:14px!important;line-height:1.25!important;white-space:normal!important;word-break:normal!important;overflow-wrap:break-word!important}
  .match-col-teams>strong{font-size:20px!important;white-space:nowrap!important}
  .team-flag{width:30px!important;height:auto!important;flex:0 0 auto!important}
  .match-col-actions{display:flex!important;flex-wrap:wrap!important;gap:6px!important;margin-top:10px!important}
  .match-col-actions .smallbtn{flex:1 1 100%!important;min-width:0!important}
  .phase-head{width:100%!important;min-width:0!important;flex-wrap:wrap!important}
  .phase-head>div{min-width:0!important;max-width:100%!important}
  .phase-head h3,.phase-head p{white-space:normal!important;overflow-wrap:break-word!important}
  .games-section-block{overflow:hidden!important}
  .games-section-block .tablewrap{width:100%!important;max-width:100%!important;overflow-x:auto!important}
  .lineup-columns{grid-template-columns:1fr!important;width:100%!important}
  .media-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;width:100%!important}
  .media-card{min-width:0!important;max-width:100%!important;overflow:hidden!important}
  .media-card b,.media-card small{white-space:normal!important;overflow-wrap:break-word!important;word-break:normal!important}
  .header-actions,.panel-actions{width:100%!important;min-width:0!important;max-width:100%!important;flex-wrap:wrap!important}
}
@media (max-width:480px){
  .layout{grid-template-columns:50px minmax(0,1fr)!important}
  .layout>aside{width:50px!important;min-width:50px!important;max-width:50px!important}
  .layout>main{width:calc(100vw - 50px)!important;max-width:calc(100vw - 50px)!important;padding:6px!important}
  .match-column-card{padding:10px!important}
  .match-col-teams{gap:5px!important}
  .match-col-teams>div,.match-col-teams>div b{font-size:13px!important}
  .match-col-teams>strong{font-size:18px!important}
  .team-flag{width:26px!important}
}

/* V81: botões para iniciar cada tempo no mesmo tamanho dos seletores 1º/2º Tempo */
.live-sheet .controlbar button[data-action="start1"],
.live-sheet .controlbar button[data-action="start2"]{
  min-height:54px!important;
  padding:12px 22px!important;
  font-size:clamp(18px,2.2vw,23px)!important;
  font-weight:700!important;
  border-radius:10px!important;
  line-height:1.2!important;
}
 
@media(max-width:700px){
 .event-clock-layout{grid-template-columns:minmax(0,1fr) auto!important;gap:8px!important}
 .event-half-selector{grid-column:1/-1;justify-content:flex-start}
 .event-clock{grid-column:1;grid-row:2;min-width:82px!important}
 .event-timer-actions{grid-column:2;grid-row:2;justify-content:flex-end}
}
@media(max-width:420px){
 .event-half-selector .event-half-btn{min-width:0!important;padding:9px 12px!important;font-size:16px!important}
 .event-timer-actions{gap:4px!important}
 .event-timer-actions .smallbtn{padding:8px 10px!important;font-size:14px!important}
}

/* V83: visor do cronômetro de ocorrência mais estreito */
.event-clock-layout{grid-template-columns:auto minmax(150px,260px) auto!important;justify-content:space-between!important}
.event-clock-layout .event-clock{width:100%!important;min-width:0!important;max-width:260px!important;justify-self:center!important;padding-left:10px!important;padding-right:10px!important}
@media(max-width:700px){
 .event-clock-layout{grid-template-columns:minmax(0,1fr) auto!important}
 .event-clock-layout .event-clock{width:100%!important;max-width:190px!important;min-width:0!important;justify-self:start!important}
}

/* V86: atalho da votação da partida abaixo da súmula/escalação */
.live-voting-shortcut{display:flex;justify-content:flex-end;align-items:center;margin:10px 0 14px;width:100%}
.live-voting-shortcut button{min-height:44px;padding:10px 18px;font-weight:700}
.match-voting-card{scroll-margin-top:18px}
@media(max-width:600px){.live-voting-shortcut{justify-content:stretch}.live-voting-shortcut button{width:100%;white-space:normal}}

/* V90: corrigir escalação em celular — equipes empilhadas para liberar largura aos nomes */
@media (max-width:600px){
  .lineup-columns{
    grid-template-columns:minmax(0,1fr)!important;
    gap:10px!important;
  }
  .lineupteam{
    width:100%!important;
    min-width:0!important;
  }
  .lineup-player-row{
    grid-template-columns:minmax(0,1fr) 58px 62px 88px 30px!important;
    gap:4px!important;
    padding:7px 5px!important;
    min-width:0!important;
  }
  .presence-control{min-width:0!important;gap:5px!important}
  .presence-control .player-name-wrap{min-width:0!important;flex:1 1 auto!important}
  .player-name-wrap b{
    white-space:normal!important;
    overflow-wrap:anywhere!important;
    word-break:normal!important;
    font-size:11px!important;
    line-height:1.2!important;
  }
  .lineup-nickname{
    min-width:0!important;
    max-width:58px!important;
    font-size:9px!important;
    white-space:nowrap!important;
    overflow:hidden!important;
    text-overflow:ellipsis!important;
  }
  .lineup-category{
    width:62px!important;
    min-width:62px!important;
    max-width:62px!important;
    box-sizing:border-box!important;
    font-size:8px!important;
    padding:5px 2px!important;
    white-space:nowrap!important;
  }
  .lineup-player-row .statusbtn{
    width:88px!important;
    min-width:88px!important;
    max-width:88px!important;
    box-sizing:border-box!important;
    font-size:9px!important;
    padding:7px 2px!important;
    white-space:nowrap!important;
  }
  .verify-player-btn{
    width:30px!important;
    min-width:30px!important;
    padding:5px 1px!important;
  }
}


/* V93 FINAL: largura mínima real para a coluna do nome em celular vertical */
@media (max-width:600px) and (orientation:portrait){
  .lineuppanel .lineup-columns{
    display:grid!important;
    grid-template-columns:minmax(0,1fr)!important;
    width:100%!important;
    min-width:0!important;
  }
  .lineuppanel .lineupteam{
    width:100%!important;
    min-width:0!important;
    max-width:100%!important;
  }
  .lineuppanel .lineup-player-row{
    display:grid!important;
    grid-template-columns:minmax(130px,1fr) 48px 62px 88px 30px!important;
    grid-auto-columns:auto!important;
    align-items:center!important;
    gap:4px!important;
    width:100%!important;
    min-width:0!important;
    height:auto!important;
    min-height:52px!important;
    padding:7px 5px!important;
    box-sizing:border-box!important;
  }
  .lineuppanel .lineup-player-row>.presence-control{
    grid-column:1!important;
    display:flex!important;
    flex-direction:row!important;
    align-items:center!important;
    gap:5px!important;
    width:100%!important;
    min-width:0!important;
    max-width:none!important;
    overflow:visible!important;
  }
  .lineuppanel .lineup-player-row>.lineup-nickname{grid-column:2!important}
  .lineuppanel .lineup-player-row>.lineup-category{grid-column:3!important}
  .lineuppanel .lineup-player-row>.statusbtn{grid-column:4!important}
  .lineuppanel .lineup-player-row>.verify-player-btn{grid-column:5!important}
  .lineuppanel .presence-control input{position:absolute!important}
  .lineuppanel .presence-control .presence-box{
    display:block!important;
    flex:0 0 18px!important;
    width:18px!important;
    min-width:18px!important;
  }
  .lineuppanel .presence-control .player-name-wrap{
    display:block!important;
    flex:1 1 auto!important;
    width:auto!important;
    min-width:0!important;
    max-width:none!important;
    overflow:visible!important;
  }
  .lineuppanel .presence-control .player-name-wrap b{
    display:block!important;
    width:auto!important;
    min-width:0!important;
    font-size:11px!important;
    line-height:1.25!important;
    white-space:normal!important;
    overflow-wrap:break-word!important;
    word-break:normal!important;
  }
  .lineuppanel .lineup-nickname{
    width:48px!important;min-width:0!important;max-width:48px!important;
    white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;
    font-size:9px!important;
  }
  .lineuppanel .lineup-category{
    width:62px!important;min-width:0!important;max-width:62px!important;
    padding:5px 2px!important;font-size:8px!important;
    white-space:nowrap!important;overflow:hidden!important;
  }
  .lineuppanel .lineup-player-row>.statusbtn{
    width:88px!important;min-width:0!important;max-width:88px!important;
    padding:7px 2px!important;font-size:9px!important;white-space:nowrap!important;
  }
  .lineuppanel .lineup-player-row>.verify-player-btn{
    width:30px!important;min-width:0!important;max-width:30px!important;
    padding:5px 1px!important;
  }
}

</style>`);
}

function ensureMobileFixV16(){
  if(document.querySelector('#ouroMobileFixV16'))return;
  document.head.insertAdjacentHTML('beforeend',`<style id="ouroMobileFixV16">
/* V16 - Ver partida / Central ao vivo otimizado para celular */
@media (max-width:700px), (orientation:portrait){
  .live-sheet,.public-live-sheet{width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important;overflow:hidden!important}
  .live-sheet .sheet-head{display:grid!important;grid-template-columns:1fr!important;width:100%!important;min-width:0!important;max-width:100%!important;gap:10px!important;box-sizing:border-box!important}
  .live-sheet .sheet-head>div:first-child{width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important}
  .live-sheet .match-goals{display:grid!important;grid-template-columns:minmax(0,1fr) 34px minmax(0,1fr)!important;align-items:center!important;justify-items:stretch!important;width:100%!important;min-width:0!important;max-width:100%!important;gap:5px!important;margin:10px 0!important;box-sizing:border-box!important}
  .live-sheet .goal-team{display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;width:100%!important;min-width:0!important;max-width:100%!important;gap:6px!important;box-sizing:border-box!important}
  .live-sheet .goal-team>b{display:flex!important;align-items:center!important;justify-content:center!important;gap:5px!important;width:100%!important;min-width:0!important;max-width:100%!important;text-align:center!important;font-size:14px!important;line-height:1.2!important;white-space:normal!important;word-break:normal!important;overflow-wrap:break-word!important}
  .live-sheet .goal-team .team-flag{width:30px!important;height:auto!important;flex:0 0 auto!important}
  .live-sheet .goal-buttons{display:flex!important;align-items:center!important;justify-content:center!important;gap:4px!important;width:100%!important;min-width:0!important}
  .live-sheet .goal-buttons strong{font-size:28px!important;min-width:30px!important;line-height:1!important}
  .live-sheet .goalbtn{width:32px!important;height:32px!important;padding:0!important}
  .live-sheet .goal-x{font-size:22px!important;text-align:center!important}
  .live-sheet .clock{width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important;margin:0!important}
  .live-sheet .clock>div{width:100%!important;box-sizing:border-box!important;font-size:34px!important}
  .live-sheet .officials{width:100%!important;min-width:0!important;box-sizing:border-box!important;justify-content:center!important}
  .live-sheet .public-match-info{display:grid!important;grid-template-columns:1fr!important;gap:5px!important;width:100%!important;min-width:0!important;box-sizing:border-box!important;text-align:center!important}
  .live-sheet .controlbar{display:grid!important;grid-template-columns:1fr 1fr!important;width:100%!important;min-width:0!important;box-sizing:border-box!important;gap:6px!important}
  .live-sheet .controlbar button{width:100%!important;min-width:0!important;white-space:normal!important}
  .live-sheet .sheet-content-stack{width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important}
  .live-sheet .lineuppanel,.live-sheet .eventpanel,.live-sheet .timeline,.live-sheet .match-events-below{width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important;overflow:hidden!important}
}
@media (max-width:430px){
  .live-sheet .match-goals{grid-template-columns:minmax(0,1fr) 28px minmax(0,1fr)!important;gap:3px!important}
  .live-sheet .goal-team>b{font-size:12px!important}
  .live-sheet .goal-team .team-flag{width:26px!important}
  .live-sheet .goal-buttons strong{font-size:25px!important}
  .live-sheet .goalbtn{width:29px!important;height:29px!important;font-size:17px!important}
  .live-sheet .clock>div{font-size:30px!important}
}
</style>`);
}

function ensureMediaCompactV17(){
  if(document.querySelector('#ouroMediaCompactV17'))return;
  document.head.insertAdjacentHTML('beforeend',`<style id="ouroMediaCompactV17">
/* V17 - Fotos/Arquivos compactos: miniaturas menores; abertura preserva a imagem original */
.media-grid{
  grid-template-columns:repeat(auto-fill,minmax(125px,1fr))!important;
  gap:10px!important;
  align-items:start!important;
}
.media-grid:not(.video-grid) .media-card{
  width:100%!important;
  max-width:160px!important;
  justify-self:start!important;
  box-sizing:border-box!important;
}
.media-card .media-thumb{
  width:100%!important;
  height:88px!important;
  object-fit:cover!important;
  display:block!important;
  border-radius:8px!important;
}
.media-card video{
  width:100%!important;
  height:88px!important;
  object-fit:cover!important;
  border-radius:8px!important;
}
.media-card b,.media-card small{
  display:block!important;
  overflow-wrap:anywhere!important;
}
@media(max-width:700px),(orientation:portrait){
  /* No celular, mantém o layout que já foi aprovado na V15/V16. */
  .media-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important}
  .media-grid:not(.video-grid) .media-card{max-width:100%!important}
  .media-card .media-thumb,.media-card video{height:90px!important}
}
@media(min-width:1200px){
  .media-grid:not(.video-grid){grid-template-columns:repeat(auto-fill,minmax(125px,150px))!important}
}
</style>`);
}

function ensureTabletPortraitV19(){
  if(document.querySelector('#ouroTabletPortraitV19'))return;
  document.head.insertAdjacentHTML('beforeend',`<style id="ouroTabletPortraitV19">
/* V19 - tablet vertical: mantém a densidade de tablet, sem aplicar o layout de celular */
@media (min-width:601px) and (max-width:1100px) and (orientation:portrait){
  html,body,#app{width:100%!important;min-width:0!important;max-width:100%!important;overflow-x:hidden!important}
  .layout{display:grid!important;grid-template-columns:64px minmax(0,1fr)!important;width:100vw!important;min-width:0!important;max-width:100vw!important}
  .layout>aside{width:64px!important;min-width:64px!important;max-width:64px!important;box-sizing:border-box!important;overflow:hidden!important;padding:10px 5px!important}
  .layout>aside .brand span,.layout>aside .sidefoot,.layout>aside nav button span{display:none!important}
  .layout>aside .brand{justify-content:center!important;padding:4px 0 12px!important}
  .layout>aside nav{width:100%!important;gap:4px!important}
  .layout>aside nav button{width:100%!important;min-height:44px!important;height:44px!important;padding:7px 3px!important;justify-content:center!important;border-radius:9px!important}
  .layout>aside nav button i{font-size:21px!important;margin:0!important}
  .layout>main{width:calc(100vw - 64px)!important;min-width:0!important;max-width:calc(100vw - 64px)!important;box-sizing:border-box!important;overflow-x:hidden!important;padding:14px!important}

  .app-header{width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important;display:flex!important;align-items:center!important;justify-content:space-between!important;gap:16px!important;flex-wrap:wrap!important}
  .app-header>.brand{min-width:0!important;flex:1 1 430px!important}
  .app-header .header-actions{display:flex!important;align-items:center!important;justify-content:flex-end!important;gap:8px!important;flex:1 1 360px!important;min-width:0!important;max-width:100%!important;flex-wrap:wrap!important}
  .competition-switch{max-width:100%!important;flex:1 1 240px!important;min-width:180px!important}
  .competition-switch select{width:100%!important;max-width:100%!important}

  .panel,.games-section-block,.games-next-phases,.public-portal-banner,.hero,.sheet-content-stack,.match-events-below,.lineuppanel,.reports-page,.report-preview{width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important}
  .hero{grid-template-columns:minmax(0,1fr) 180px!important}
  .match-columns{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;width:100%!important;min-width:0!important;max-width:100%!important;gap:12px!important}
  .match-column-card{width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important;overflow:hidden!important}
  .match-col-teams{display:grid!important;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr)!important;align-items:center!important;gap:8px!important;width:100%!important;min-width:0!important}
  .match-col-teams>div,.match-col-teams>div b{min-width:0!important;white-space:normal!important;word-break:normal!important;overflow-wrap:break-word!important;font-size:14px!important;line-height:1.25!important}
  .match-col-actions{display:flex!important;flex-wrap:wrap!important;gap:6px!important}
  .match-col-actions .smallbtn{flex:1 1 140px!important;min-width:0!important}

  .phase-cards{grid-template-columns:repeat(2,minmax(0,1fr))!important;width:100%!important}
  .games-section-block{overflow:hidden!important}
  .games-section-block .tablewrap{width:100%!important;max-width:100%!important;overflow-x:auto!important}
  .lineup-columns{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;gap:12px!important;width:100%!important}
  .lineupteam{min-width:0!important;max-width:100%!important}
  .lineup-player-row{grid-template-columns:minmax(0,1fr) 82px 32px!important;min-width:0!important}
  .player-name-wrap{min-width:0!important}
  .player-name-wrap b{font-size:12px!important;overflow-wrap:anywhere!important}
  .starter-toggle{width:82px!important;min-width:82px!important;font-size:10px!important}

  .media-grid{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;width:100%!important;gap:10px!important}
  .media-grid:not(.video-grid) .media-card{width:100%!important;max-width:100%!important;justify-self:stretch!important}
  .media-card{min-width:0!important;max-width:100%!important;overflow:hidden!important}
  .media-card .media-thumb,.media-card video{width:100%!important;height:88px!important}

  .dashboard-stats{grid-template-columns:repeat(3,minmax(0,1fr))!important}
  .header-actions,.panel-actions{min-width:0!important;max-width:100%!important}

  .live-sheet .sheet-head{grid-template-columns:minmax(0,1fr) 150px!important}
  .live-sheet .match-goals{display:grid!important;grid-template-columns:minmax(0,1fr) 40px minmax(0,1fr)!important;align-items:center!important;width:100%!important;min-width:0!important}
  .live-sheet .goal-team{min-width:0!important}
  .live-sheet .goal-team>b{white-space:normal!important;word-break:normal!important;overflow-wrap:break-word!important;font-size:15px!important}
  .live-sheet .clock{width:100%!important}
}
</style>`);
}

function ensureTabletPortraitV20(){
  if(document.querySelector('#ouroTabletPortraitV20'))return;
  document.head.insertAdjacentHTML('beforeend',`<style id="ouroTabletPortraitV20">
/* V20 - tablet vertical: sobrescreve as regras gerais de portrait/mobile anteriores */
@media (min-width:500px) and (max-width:1100px) and (orientation:portrait){
  .save-lineup-bar .save-lineup-btn{width:calc((100% - 6px)/2)!important;min-width:0!important}

  html,body,#app{width:100%!important;min-width:0!important;max-width:none!important;overflow-x:hidden!important}
  .layout{display:grid!important;grid-template-columns:72px minmax(0,1fr)!important;width:100%!important;min-width:0!important;max-width:none!important;align-items:stretch!important}
  .layout>aside{width:72px!important;min-width:72px!important;max-width:72px!important;padding:10px 6px!important;box-sizing:border-box!important;overflow:hidden!important}
  .layout>aside .brand span,.layout>aside .sidefoot,.layout>aside nav button span{display:none!important}
  .layout>aside .brand{display:flex!important;justify-content:center!important;align-items:center!important;padding:4px 0 14px!important}
  .layout>aside nav{display:flex!important;flex-direction:column!important;width:100%!important;gap:6px!important}
  .layout>aside nav button{width:100%!important;height:48px!important;min-height:48px!important;padding:7px 3px!important;justify-content:center!important;border-radius:10px!important}
  .layout>aside nav button i{font-size:23px!important;margin:0!important}
  .layout>main{width:100%!important;min-width:0!important;max-width:none!important;box-sizing:border-box!important;padding:16px!important;overflow-x:hidden!important}
  .layout>main>*{width:100%!important;min-width:0!important;max-width:none!important;box-sizing:border-box!important}
  .app-header{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(300px,420px)!important;align-items:center!important;gap:18px!important;width:100%!important;min-width:0!important;padding:10px!important;box-sizing:border-box!important}
  .app-header .brand,.app-header .header-actions{min-width:0!important;max-width:none!important;width:100%!important}
  .app-header .header-actions{display:flex!important;justify-content:flex-end!important;align-items:center!important;gap:8px!important;flex-wrap:wrap!important}
  .competition-switch{min-width:0!important;max-width:100%!important;flex:1 1 240px!important}
  .competition-switch select{width:100%!important;max-width:100%!important}
  .panel,.games-section-block,.games-next-phases,.hero,.sheet-content-stack,.match-events-below,.lineuppanel,.reports-page,.report-preview,.public-portal-banner{width:100%!important;min-width:0!important;max-width:none!important;box-sizing:border-box!important}
  .hero{display:grid!important;grid-template-columns:minmax(0,1fr) 220px!important;gap:18px!important}
  .match-columns{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:14px!important;width:100%!important;min-width:0!important;max-width:none!important}
  .match-column-card{display:block!important;width:100%!important;min-width:0!important;max-width:none!important;box-sizing:border-box!important;overflow:hidden!important}
  .match-col-head,.match-col-date,.match-col-teams,.match-col-actions{width:100%!important;min-width:0!important;max-width:none!important;box-sizing:border-box!important}
  .match-col-teams{display:grid!important;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr)!important;align-items:center!important;gap:8px!important;text-align:center!important}
  .match-col-teams>div{display:flex!important;align-items:center!important;justify-content:center!important;gap:6px!important;min-width:0!important;overflow:hidden!important;font-size:14px!important;line-height:1.25!important;white-space:normal!important;word-break:normal!important;overflow-wrap:break-word!important}
  .match-col-teams>div b{min-width:0!important;white-space:normal!important;word-break:normal!important;overflow-wrap:break-word!important}
  .match-col-teams>strong{white-space:nowrap!important;font-size:21px!important}
  .team-flag{width:30px!important;height:auto!important;flex:0 0 auto!important}
  .match-col-actions{display:flex!important;flex-wrap:wrap!important;gap:7px!important;margin-top:10px!important}
  .match-col-actions .smallbtn{flex:1 1 130px!important;min-width:0!important}
  .phase-cards{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:12px!important;width:100%!important}
  .phase-card{min-width:0!important;max-width:none!important}
  .lineup-columns{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:14px!important;width:100%!important}
  .lineupteam{min-width:0!important;max-width:none!important}
  /* V22.5 - súmula/escalação no tablet vertical: 4 colunas reais (nome | categoria | situação | consulta) */
  .lineup-player-row{grid-template-columns:minmax(0,1fr) 64px 82px 34px!important;min-width:0!important;gap:5px!important;padding:8px 6px!important}
  .lineup-category{width:100%!important;min-width:0!important;box-sizing:border-box!important;font-size:9px!important;padding:5px 3px!important}
  .statusbtn{width:82px!important;min-width:82px!important;box-sizing:border-box!important;font-size:10px!important;padding:7px 3px!important;white-space:nowrap!important}
  .verify-player-btn{width:34px!important;min-width:34px!important;padding:6px 2px!important}
  .player-name-wrap{min-width:0!important}
  .player-name-wrap b{font-size:12px!important;overflow-wrap:anywhere!important;line-height:1.2!important}
  .starter-toggle{width:82px!important;min-width:82px!important;font-size:10px!important}
  .lineup-category-summary{font-size:9px!important;padding:6px 5px!important}.lineup-category-summary-title,.lineup-category-summary-row{grid-template-columns:minmax(58px,1.15fr) repeat(4,minmax(42px,1fr))!important;gap:3px!important}.lineup-category-summary-title{font-size:8px!important}.lineup-category-summary-row{font-size:9px!important}  .media-grid{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:10px!important;width:100%!important}
  .media-grid:not(.video-grid) .media-card{width:100%!important;max-width:none!important;justify-self:stretch!important}
  .media-card{min-width:0!important;max-width:none!important}
  .media-card .media-thumb,.media-card video{width:100%!important;height:90px!important}
  .dashboard-stats{grid-template-columns:repeat(3,minmax(0,1fr))!important}
  .live-sheet .sheet-head{display:grid!important;grid-template-columns:minmax(0,1fr) 170px!important}
  .live-sheet .match-goals{display:grid!important;grid-template-columns:minmax(0,1fr) 42px minmax(0,1fr)!important;width:100%!important}
  .live-sheet .goal-team>b{font-size:15px!important;white-space:normal!important;word-break:normal!important;overflow-wrap:break-word!important}
  .live-sheet .controlbar{display:flex!important;flex-wrap:wrap!important}
}
</style>`);
}

function ensureTabletPortraitV22(){
  if(document.querySelector('#ouroTabletPortraitV22'))return;
  document.head.insertAdjacentHTML('beforeend',`<style id="ouroTabletPortraitV22">
/* V22.2 - tablet vertical: menu compacto + conteúdo sem sobreposição */
@media (min-width:500px) and (max-width:1100px) and (orientation:portrait){
  html,body,#app{width:100%!important;min-width:0!important;max-width:none!important;overflow-x:hidden!important}

  /* A barra lateral original é FIXED; portanto o conteúdo precisa reservar o mesmo espaço. */
  .layout{display:block!important;width:100%!important;min-width:0!important;max-width:none!important}
  .layout>aside{
    position:fixed!important;
    left:0!important;
    top:0!important;
    bottom:0!important;
    z-index:10!important;
    width:180px!important;
    min-width:180px!important;
    max-width:180px!important;
    box-sizing:border-box!important;
    overflow:visible!important;
    padding:12px 8px!important;
  }
  .layout>aside .brand{
    display:flex!important;
    justify-content:flex-start!important;
    align-items:center!important;
    gap:6px!important;
    padding:4px 4px 12px!important;
    font-size:15px!important;
    white-space:nowrap!important;
  }
  .layout>aside .brand span{
    display:inline!important;
    visibility:visible!important;
    opacity:1!important;
    white-space:nowrap!important;
    margin-left:2px!important;
  }
  .layout>aside .sidefoot{
    display:block!important;
    visibility:visible!important;
    opacity:1!important;
    left:12px!important;
    width:calc(100% - 24px)!important;
    font-size:10px!important;
    line-height:1.35!important;
    overflow-wrap:anywhere!important;
  }
  .layout>aside .sidefoot .sidefoot-credit{display:inline!important;font-size:12px!important;line-height:1.15!important;font-weight:400!important;white-space:nowrap!important;}
  .layout>aside nav{
    display:grid!important;
    grid-template-columns:1fr!important;
    width:100%!important;
    gap:3px!important;
  }
  .layout>aside nav button{
    display:flex!important;
    align-items:center!important;
    justify-content:flex-start!important;
    width:100%!important;
    height:auto!important;
    min-height:38px!important;
    padding:7px 7px!important;
    gap:7px!important;
    border-radius:9px!important;
    box-sizing:border-box!important;
    text-align:left!important;
    font-size:12px!important;
  }
  .layout>aside nav button span{
    display:inline!important;
    visibility:visible!important;
    opacity:1!important;
    flex:1 1 auto!important;
    min-width:0!important;
    white-space:normal!important;
    overflow:visible!important;
    line-height:1.15!important;
  }
  .layout>aside nav button i{
    display:block!important;
    flex:0 0 18px!important;
    width:18px!important;
    min-width:18px!important;
    margin:0!important;
    font-size:18px!important;
    line-height:1!important;
    text-align:center!important;
  }

  /* Conteúdo começa depois do menu fixo e não fica escondido atrás dele. */
  .layout>main{
    display:block!important;
    margin-left:180px!important;
    width:calc(100% - 180px)!important;
    min-width:0!important;
    max-width:calc(100% - 180px)!important;
    box-sizing:border-box!important;
    padding:14px 14px 20px!important;
    overflow-x:hidden!important;
  }
  .layout>main>*{box-sizing:border-box!important;min-width:0!important;max-width:100%!important}

  .app-header{
    display:flex!important;
    flex-wrap:wrap!important;
    align-items:center!important;
    justify-content:space-between!important;
    gap:10px!important;
    width:100%!important;
    min-width:0!important;
    max-width:100%!important;
    box-sizing:border-box!important;
    margin-bottom:16px!important;
  }
  .app-header>.brand{flex:1 1 220px!important;width:auto!important;min-width:0!important;max-width:100%!important}
  .app-header .header-actions{display:flex!important;flex:1 1 220px!important;width:auto!important;min-width:0!important;max-width:100%!important;align-items:center!important;justify-content:flex-end!important;gap:6px!important;flex-wrap:wrap!important}
  .competition-switch{flex:1 1 190px!important;width:auto!important;min-width:0!important;max-width:100%!important}
  .competition-switch select{width:100%!important;max-width:100%!important}

  .panel,.games-section-block,.games-next-phases,.hero,.sheet-content-stack,.match-events-below,.lineuppanel,.reports-page,.report-preview,.public-portal-banner{width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important}
  .hero{display:grid!important;grid-template-columns:minmax(0,1fr) 170px!important;gap:12px!important}
  .match-columns{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:10px!important;width:100%!important;min-width:0!important}
  .phase-cards{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:10px!important;width:100%!important;min-width:0!important}
  .lineup-columns{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:10px!important;width:100%!important;min-width:0!important}
  .media-grid{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px!important;width:100%!important;min-width:0!important}
  .media-grid:not(.video-grid) .media-card{width:100%!important;max-width:100%!important;min-width:0!important}
  .media-card{min-width:0!important;max-width:100%!important}
  .live-sheet,.public-live-sheet{width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important}
}

  /* V89: compactar somente as colunas Categoria e Situação na escalação em tablet vertical */
  @media (orientation:portrait) and (min-width:601px) and (max-width:1100px){
    .lineup-columns{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important}
    .lineup-player-row{
      grid-template-columns:minmax(0,1fr) 46px 58px 64px 26px!important;
      gap:3px!important;padding:6px 4px!important;min-width:0!important;
    }
    .lineup-category{
      width:58px!important;min-width:0!important;max-width:58px!important;
      box-sizing:border-box!important;font-size:8px!important;
      padding:4px 1px!important;white-space:nowrap!important;
      overflow:hidden!important;text-overflow:ellipsis!important;
    }
    .lineup-player-row .statusbtn{
      width:64px!important;min-width:64px!important;max-width:64px!important;
      box-sizing:border-box!important;font-size:8px!important;
      padding:5px 1px!important;white-space:nowrap!important;
      overflow:hidden!important;text-overflow:clip!important;
    }
    .lineup-nickname{font-size:8px!important;min-width:0!important;overflow:hidden!important;text-overflow:ellipsis!important}
    .player-name-wrap b{font-size:10px!important;overflow-wrap:anywhere!important}
    .verify-player-btn{width:26px!important;min-width:26px!important;padding:4px 1px!important}
  }

</style>`);
}

function ensureTabletLandscapePanelStyles(){
  if(document.querySelector('#ouroTabletLandscapePanelFix'))return;
  document.head.insertAdjacentHTML('beforeend',`<style id="ouroTabletLandscapePanelFix">
  /* V22.5 - painel lateral no tablet horizontal: não remontar botões nem sobrepor o rodapé. */
  @media (min-width:700px) and (max-width:1800px) and (orientation:landscape) and (pointer:coarse){
    html,body,#app{width:100%!important;min-width:0!important;max-width:none!important;overflow-x:hidden!important}
    .layout:not(.reports-layout){
      display:block!important;
      width:100%!important;
      min-width:0!important;
      max-width:none!important;
      position:relative!important;
    }
    .layout:not(.reports-layout)>aside{
      position:fixed!important;
      left:0!important;
      top:0!important;
      bottom:0!important;
      width:262px!important;
      min-width:262px!important;
      max-width:262px!important;
      height:100vh!important;
      max-height:100vh!important;
      margin:0!important;
      padding:12px 10px!important;
      box-sizing:border-box!important;
      display:flex!important;
      flex-direction:column!important;
      overflow:hidden!important;
      z-index:1000!important;
    }
    .layout:not(.reports-layout)>aside .brand{
      flex:0 0 auto!important;
      width:100%!important;
      box-sizing:border-box!important;
      margin:0!important;
      padding:4px 6px 12px!important;
      white-space:nowrap!important;
    }
    .layout:not(.reports-layout)>aside nav{
      flex:1 1 auto!important;
      min-height:0!important;
      width:100%!important;
      display:flex!important;
      flex-direction:column!important;
      gap:3px!important;
      overflow-y:auto!important;
      overflow-x:hidden!important;
      padding:0 2px!important;
      box-sizing:border-box!important;
      scrollbar-width:thin!important;
    }
    .layout:not(.reports-layout)>aside nav button{
      flex:0 0 36px!important;
      width:100%!important;
      height:36px!important;
      min-height:36px!important;
      max-height:36px!important;
      margin:0!important;
      padding:6px 8px!important;
      box-sizing:border-box!important;
      display:flex!important;
      align-items:center!important;
      justify-content:flex-start!important;
      gap:8px!important;
      white-space:nowrap!important;
      overflow:hidden!important;
      font-size:12px!important;
      line-height:1!important;
    }
    .layout:not(.reports-layout)>aside nav button i{
      flex:0 0 19px!important;
      width:19px!important;
      min-width:19px!important;
      margin:0!important;
      font-size:18px!important;
      line-height:1!important;
      text-align:center!important;
    }
    .layout:not(.reports-layout)>aside nav button span{
      display:inline!important;
      flex:1 1 auto!important;
      min-width:0!important;
      white-space:nowrap!important;
      overflow:hidden!important;
      text-overflow:ellipsis!important;
    }
    .layout:not(.reports-layout)>aside .sidefoot{
      position:static!important;
      flex:0 0 auto!important;
      width:100%!important;
      max-width:100%!important;
      margin:10px 0 0!important;
      padding:8px 2px 4px!important;
      box-sizing:border-box!important;
      font-size:10px!important;
      line-height:1.3!important;
      overflow:hidden!important;
    }
    .layout:not(.reports-layout)>aside .sidefoot-credit{
      display:block!important;
      margin-top:5px!important;
      font-size:12px!important;
      line-height:1.2!important;
      white-space:nowrap!important;
      overflow:hidden!important;
      text-overflow:ellipsis!important;
    }
    .layout:not(.reports-layout)>main{
      width:calc(100% - 262px)!important;
      min-width:0!important;
      max-width:calc(100% - 262px)!important;
      margin-left:262px!important;
      box-sizing:border-box!important;
      overflow-x:hidden!important;
    }
  }
  </style>`);
}

function ensureMediaTabletLandscapeStyles(){
  if(document.querySelector('#ouroMediaTabletLandscape'))return;
  document.head.insertAdjacentHTML('beforeend',`<style id="ouroMediaTabletLandscape">
  /* V22.5 - tablet horizontal: Fotos, vídeos e arquivos sempre lado a lado. */
  @media (min-width:700px) and (max-width:1400px) and (orientation:landscape){
    .media-grid,.media-list{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:10px!important;width:100%!important;min-width:0!important;align-items:start!important}
    .media-grid:not(.video-grid) .media-card,.media-list .media-card{width:100%!important;max-width:none!important;min-width:0!important;justify-self:stretch!important;box-sizing:border-box!important}
    .media-card{min-width:0!important;overflow:hidden!important}
    .media-card .media-thumb,.media-card video{width:100%!important;height:105px!important;object-fit:cover!important}
    .media-card b,.media-card small{overflow-wrap:anywhere!important}
  }
  /* Alguns tablets Android reportam viewport diferente; pointer:coarse garante o ajuste sem alterar desktop. */
  @media (min-width:700px) and (max-width:1400px) and (orientation:landscape) and (pointer:coarse){
    .media-grid,.media-list{grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:12px!important}
    .media-card .media-thumb,.media-card video{height:115px!important}
  }
  </style>`)
}

function ensureMediaTabletLandscapeV23(){
  if(document.querySelector('#ouroMediaTabletLandscapeV23'))return;
  document.head.insertAdjacentHTML('beforeend',`<style id="ouroMediaTabletLandscapeV23">
  /* V23 - tablet horizontal: garante Fotos, Vídeos e Arquivos lado a lado em tablets Android. */
  @media (min-width:700px) and (max-width:1800px) and (orientation:landscape) and (pointer:coarse){
    .layout main .panel .media-grid,
    .layout main .panel .media-list{
      display:grid!important;
      grid-template-columns:repeat(4,minmax(0,1fr))!important;
      gap:12px!important;
      width:100%!important;
      min-width:0!important;
      max-width:100%!important;
      align-items:stretch!important;
    }
    .layout main .panel .media-grid .media-card,
    .layout main .panel .media-list .media-card{
      display:flex!important;
      flex-direction:column!important;
      width:100%!important;
      min-width:0!important;
      max-width:none!important;
      justify-self:stretch!important;
      box-sizing:border-box!important;
      overflow:hidden!important;
    }
    .layout main .panel .media-card .media-thumb,
    .layout main .panel .media-card video{
      width:100%!important;
      height:120px!important;
      min-height:120px!important;
      object-fit:cover!important;
      display:block!important;
      flex:0 0 120px!important;
    }
    .layout main .panel .media-card b,
    .layout main .panel .media-card small{
      display:block!important;
      min-width:0!important;
      overflow-wrap:anywhere!important;
      word-break:break-word!important;
    }
  }
  </style>`);
}

function ensureDatabaseStyles(){if(document.querySelector('#ouroDatabaseStyles'))return;document.head.insertAdjacentHTML('beforeend',`<style id="ouroDatabaseStyles">.database-panel{min-width:0}.database-info{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:10px 12px;margin:12px 0;border:1px solid #dfe9e4;border-radius:10px;background:#f7faf8;color:#46675b}.database-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.database-card{width:100%;min-width:0;display:flex;align-items:center;gap:10px;text-align:left;padding:13px;border:1px solid #d9e6df;border-radius:12px;background:#fff;cursor:pointer;transition:.15s}.database-card:hover{border-color:#0b754d;box-shadow:0 3px 12px rgba(10,72,48,.08)}.database-icon{width:40px;height:40px;display:flex;align-items:center;justify-content:center;border-radius:10px;background:#e8f4ee;font-size:21px;flex:0 0 auto}.database-card-body{min-width:0;display:flex;flex-direction:column;gap:2px;flex:1}.database-card-body b{color:#214d3d;font-size:13px;overflow-wrap:anywhere}.database-card-body strong{font-size:20px;color:#0b6b49}.database-card-body small{color:#6a8178;font-size:10px}.database-arrow{font-size:24px;color:#7a9388}.database-note{margin-top:14px;padding:12px;border-radius:10px;background:#f7faf8;border:1px solid #dfe9e4;color:#506d61;font-size:12px;line-height:1.45}@media(max-width:950px){.database-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:560px){.database-grid{grid-template-columns:1fr}.database-info{font-size:11px}}</style>`)}
function ensureAthleteToolbarStyles(){if(document.querySelector('#ouroAthleteToolbarStyles'))return;document.head.insertAdjacentHTML('beforeend',`<style id="ouroAthleteToolbarStyles">.athlete-panel-head{align-items:center!important;gap:12px!important}.athlete-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap}.athlete-actions button{min-height:44px;white-space:nowrap}.athlete-actions .athlete-count{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 16px;border-radius:10px;background:#08734d;color:#fff;font-weight:700;white-space:nowrap}.athlete-consult-modal,.athlete-inscritos-modal{max-width:980px}.athlete-inscritos-group{margin:12px 0 16px}.athlete-inscritos-group h3{display:flex;align-items:center;gap:8px;margin:0 0 7px;color:#15553f}.athlete-inscritos-group h3 .tag{margin-left:auto}@media(max-width:700px){.athlete-panel-head{display:block!important}.athlete-actions{justify-content:flex-start;margin-top:10px}.athlete-actions button{flex:1 1 auto;min-width:125px}}@media(max-width:499px){.athlete-actions{gap:5px}.athlete-actions button{min-width:0;font-size:11px;padding:8px 7px!important}.athlete-actions .athlete-count{flex:1 1 100%;width:100%;min-height:38px}}</style>`)}


function ensureReportsFlowScrollFix(){
  if(document.querySelector('#ouroReportsFlowScrollFix'))return;
  document.head.insertAdjacentHTML('beforeend',`<style id="ouroReportsFlowScrollFix">
    /* V49: rolagem natural, sem fixar altura nem ocultar o conteúdo dos relatórios */
    html:has(.layout.reports-layout),
    body:has(.layout.reports-layout),
    #app:has(.layout.reports-layout){
      height:auto!important;
      min-height:100%!important;
      overflow-y:auto!important;
      overflow-x:hidden!important;
    }
    .layout.reports-layout{
      min-height:100dvh!important;
      height:auto!important;
      overflow:visible!important;
      align-items:start!important;
    }
    .layout.reports-layout>aside{
      align-self:stretch!important;
    }
    .layout.reports-layout>main.reports-mode{
      height:auto!important;
      min-height:100dvh!important;
      max-height:none!important;
      overflow:visible!important;
      padding:0 0 36px!important;
      touch-action:pan-y!important;
      -webkit-overflow-scrolling:touch!important;
    }
    .layout.reports-layout>main.reports-mode>.reports-page{
      height:auto!important;
      min-height:0!important;
      overflow:visible!important;
      padding:0 12px 36px!important;
      box-sizing:border-box!important;
    }
    .layout.reports-layout .report-tabs{
      display:flex!important;
      flex-wrap:wrap!important;
      align-items:stretch!important;
      gap:8px!important;
      width:100%!important;
      overflow:visible!important;
      white-space:normal!important;
    }
    .layout.reports-layout .report-tabs button{
      flex:1 1 170px!important;
      min-width:145px!important;
      max-width:100%!important;
      white-space:normal!important;
      overflow-wrap:anywhere!important;
    }
    .layout.reports-layout .report-preview{
      height:auto!important;
      max-height:none!important;
      overflow:visible!important;
      margin-bottom:24px!important;
    }
    .layout.reports-layout .report-preview .tablewrap{
      max-height:none!important;
      overflow-x:auto!important;
      overflow-y:visible!important;
      -webkit-overflow-scrolling:touch!important;
    }
    @media(max-width:760px){
      .layout.reports-layout>main.reports-mode>.reports-page{padding:0 8px 36px!important}
      .layout.reports-layout .report-tabs button{flex:1 1 135px!important;min-width:120px!important}
    }
  </style>`);
}

function ensureReportsCleanStyles(){
  if(document.querySelector('#ouroReportsCleanStyles'))return;
  document.head.insertAdjacentHTML('beforeend',`<style id="ouroReportsCleanStyles">
  /* V22.5 FINAL - Relatórios totalmente isolado do layout das demais telas. */
  .layout.reports-layout{
    display:grid!important;
    grid-template-columns:262px minmax(0,1fr)!important;
    grid-template-rows:1fr!important;
    width:100%!important;
    min-width:0!important;
    max-width:100%!important;
    gap:0!important;
    column-gap:0!important;
    margin:0!important;
    padding:0!important;
    align-items:stretch!important;
  }
  .layout.reports-layout>aside{
    grid-column:1!important;
    grid-row:1!important;
    position:relative!important;
    inset:auto!important;
    width:262px!important;
    min-width:262px!important;
    max-width:262px!important;
    margin:0!important;
    box-sizing:border-box!important;
    z-index:10!important;
  }
  .layout.reports-layout>main.reports-mode{
    grid-column:2!important;
    grid-row:1!important;
    display:block!important;
    position:relative!important;
    width:100%!important;
    min-width:0!important;
    max-width:none!important;
    height:auto!important;
    margin:0!important;
    padding:0!important;
    box-sizing:border-box!important;
    overflow-x:hidden!important;
    overflow-y:visible!important;
  }
  .layout.reports-layout>main.reports-mode>.reports-page{
    display:block!important;
    position:relative!important;
    left:auto!important;
    right:auto!important;
    top:auto!important;
    transform:none!important;
    width:100%!important;
    min-width:0!important;
    max-width:none!important;
    margin:0!important;
    padding:0!important;
    box-sizing:border-box!important;
    background:transparent!important;
    border:0!important;
    box-shadow:none!important;
  }
  .layout.reports-layout .app-header{display:none!important}
  .layout.reports-layout .report-championship-header{
    display:block!important;
    width:100%!important;
    min-width:0!important;
    max-width:none!important;
    margin:0!important;
    padding:8px 14px 6px!important;
    box-sizing:border-box!important;
  }
  .layout.reports-layout .report-tabs{
    display:grid!important;
    grid-template-columns:repeat(4,minmax(0,1fr))!important;
    grid-auto-rows:minmax(40px,auto)!important;
    gap:7px!important;
    width:100%!important;
    min-width:0!important;
    max-width:none!important;
    margin:0!important;
    padding:0 14px 14px!important;
    box-sizing:border-box!important;
  }
  .layout.reports-layout .report-tabs button{
    display:flex!important;
    align-items:center!important;
    justify-content:center!important;
    width:100%!important;
    min-width:0!important;
    max-width:none!important;
    min-height:40px!important;
    padding:8px 9px!important;
    box-sizing:border-box!important;
    white-space:normal!important;
    text-align:center!important;
    line-height:1.15!important;
  }
  .report-athlete-table th,.report-athlete-table td,.report-compact-table th,.report-compact-table td{padding:3px 5px!important;line-height:1.05!important}
  .report-athlete-table th,.report-compact-table th{font-size:10px!important}
  .report-athlete-table td,.report-compact-table td{font-size:11px!important}
  .report-filter-row,.report-col-filter,.cartoes-filter-row,.cartoes-col-filter,.report-filter-help,.cartoes-filter-help{display:none!important}
  .report-athlete-table .report-sortable,.cartoes-report-table .cartoes-sortable{cursor:pointer;user-select:none}
  @media (min-width:500px) and (max-width:1100px) and (orientation:portrait){
    /* Em retrato, Relatórios deve seguir exatamente o mesmo enquadramento
       das demais telas do tablet: menu fixo à esquerda + conteúdo à direita. */
    .layout.reports-layout{
      display:block!important;
      width:100%!important;
      min-width:0!important;
      max-width:none!important;
      margin:0!important;
      padding:0!important;
    }
    .layout.reports-layout>aside{
      position:fixed!important;
      left:0!important;
      top:0!important;
      bottom:0!important;
      width:180px!important;
      min-width:180px!important;
      max-width:180px!important;
      margin:0!important;
      padding:12px 8px!important;
      box-sizing:border-box!important;
      overflow:visible!important;
      z-index:10!important;
    }
    .layout.reports-layout>main.reports-mode{
      display:block!important;
      margin-left:180px!important;
      width:calc(100% - 180px)!important;
      min-width:0!important;
      max-width:calc(100% - 180px)!important;
      padding:14px 14px 20px!important;
      box-sizing:border-box!important;
      overflow-x:hidden!important;
      overflow-y:visible!important;
    }
    .layout.reports-layout>main.reports-mode>.reports-page{
      width:100%!important;
      min-width:0!important;
      max-width:100%!important;
      margin:0!important;
      padding:0!important;
      box-sizing:border-box!important;
    }
    .layout.reports-layout .report-championship-header{
      padding:0 0 8px!important;
      width:100%!important;
    }
    .layout.reports-layout .report-tabs{
      grid-template-columns:repeat(2,minmax(0,1fr))!important;
      gap:7px!important;
      padding:0 0 14px!important;
      width:100%!important;
    }
    .layout.reports-layout .report-tabs button{
      min-height:42px!important;
      padding:8px 7px!important;
    }
  }
  @media(max-width:499px){
    /* V22.5 - celular: Relatórios volta ao mesmo enquadramento compacto das demais abas. */
    .layout.reports-layout{
      display:grid!important;
      grid-template-columns:50px minmax(0,1fr)!important;
      grid-template-rows:1fr!important;
      width:100vw!important;
      min-width:0!important;
      max-width:100vw!important;
      margin:0!important;
      padding:0!important;
      gap:0!important;
      overflow:hidden!important;
    }
    .layout.reports-layout>aside{
      grid-column:1!important;
      grid-row:1!important;
      position:relative!important;
      left:auto!important;
      top:auto!important;
      bottom:auto!important;
      width:50px!important;
      min-width:50px!important;
      max-width:50px!important;
      height:100vh!important;
      margin:0!important;
      padding:8px 4px!important;
      box-sizing:border-box!important;
      overflow:hidden!important;
      z-index:10!important;
    }
    .layout.reports-layout>aside .brand{
      display:flex!important;
      justify-content:center!important;
      align-items:center!important;
      padding:4px 0 10px!important;
    }
    .layout.reports-layout>aside .brand span,
    .layout.reports-layout>aside .sidefoot,
    .layout.reports-layout>aside nav button span{
      display:none!important;
    }
    .layout.reports-layout>aside nav{
      display:flex!important;
      flex-direction:column!important;
      width:100%!important;
      gap:4px!important;
    }
    .layout.reports-layout>aside nav button{
      width:100%!important;
      min-width:0!important;
      min-height:44px!important;
      height:44px!important;
      padding:6px 2px!important;
      justify-content:center!important;
      border-radius:8px!important;
    }
    .layout.reports-layout>aside nav button i{
      margin:0!important;
      font-size:21px!important;
    }
    .layout.reports-layout>main.reports-mode{
      grid-column:2!important;
      grid-row:1!important;
      display:block!important;
      width:calc(100vw - 50px)!important;
      min-width:0!important;
      max-width:calc(100vw - 50px)!important;
      height:100vh!important;
      margin:0!important;
      padding:6px!important;
      box-sizing:border-box!important;
      overflow-x:hidden!important;
      overflow-y:auto!important;
    }
    .layout.reports-layout>main.reports-mode>.reports-page{
      width:100%!important;
      min-width:0!important;
      max-width:100%!important;
      margin:0!important;
      padding:0!important;
      box-sizing:border-box!important;
    }
    .layout.reports-layout .report-championship-header{
      width:100%!important;
      padding:4px 2px 6px!important;
      margin:0!important;
      box-sizing:border-box!important;
    }
    .layout.reports-layout .report-championship-title{
      font-size:14px!important;
      line-height:1.2!important;
      white-space:normal!important;
      overflow-wrap:anywhere!important;
      word-break:normal!important;
      text-align:left!important;
    }
    .layout.reports-layout .report-tabs{
      display:grid!important;
      grid-template-columns:repeat(2,minmax(0,1fr))!important;
      gap:5px!important;
      width:100%!important;
      min-width:0!important;
      max-width:100%!important;
      padding:0 0 8px!important;
      margin:0!important;
      box-sizing:border-box!important;
    }
    .layout.reports-layout .report-tabs button{
      width:100%!important;
      min-width:0!important;
      max-width:100%!important;
      min-height:42px!important;
      padding:6px 4px!important;
      font-size:11px!important;
      line-height:1.1!important;
      white-space:normal!important;
      overflow-wrap:anywhere!important;
      text-align:center!important;
      box-sizing:border-box!important;
    }
  }
  @media(min-width:700px) and (orientation:landscape){
    /* V22.5 FIX DEFINITIVO - Relatórios: menu lateral realmente fixo.
       Não usar sticky/grid aqui: o menu sai do fluxo e fica preso à viewport;
       somente a coluna de Relatórios recebe rolagem. */
    html:has(.layout.reports-layout),
    body:has(.layout.reports-layout),
    #app:has(.layout.reports-layout){
      width:100%!important;
      height:100%!important;
      min-height:100%!important;
      overflow:hidden!important;
    }
    .layout.reports-layout{
      display:block!important;
      position:relative!important;
      width:100vw!important;
      height:100vh!important;
      min-width:0!important;
      max-width:none!important;
      margin:0!important;
      padding:0!important;
      overflow:hidden!important;
    }
    .layout.reports-layout>aside{
      position:fixed!important;
      left:0!important;
      top:0!important;
      bottom:0!important;
      width:262px!important;
      min-width:262px!important;
      max-width:262px!important;
      height:100vh!important;
      max-height:100vh!important;
      margin:0!important;
      box-sizing:border-box!important;
      overflow:hidden!important;
      z-index:1000!important;
    }
    .layout.reports-layout>main.reports-mode{
      position:relative!important;
      display:block!important;
      width:calc(100vw - 262px)!important;
      min-width:0!important;
      max-width:calc(100vw - 262px)!important;
      height:100vh!important;
      max-height:100vh!important;
      margin:0 0 0 262px!important;
      padding:0!important;
      box-sizing:border-box!important;
      overflow-x:auto!important;
      overflow-y:auto!important;
      overscroll-behavior:contain!important;
      -webkit-overflow-scrolling:touch!important;
    }
    .layout.reports-layout>main.reports-mode>.reports-page{
      width:100%!important;
      min-width:0!important;
      max-width:none!important;
      margin:0!important;
      padding:0!important;
      box-sizing:border-box!important;
    }
  }
  @media (min-width:700px) and (orientation:landscape){
    /* V22.5 - somente Relatórios no tablet horizontal: igualar a estrutura
       da barra lateral das demais abas e impedir sobreposição do rodapé. */
    .layout.reports-layout>aside{
      display:flex!important;
      flex-direction:column!important;
      align-items:stretch!important;
      justify-content:flex-start!important;
      padding:12px 10px!important;
      overflow:hidden!important;
    }
    .layout.reports-layout>aside .brand{
      flex:0 0 auto!important;
      width:100%!important;
      box-sizing:border-box!important;
      margin:0!important;
      padding:4px 6px 12px!important;
    }
    .layout.reports-layout>aside nav{
      flex:1 1 auto!important;
      min-height:0!important;
      width:100%!important;
      display:flex!important;
      flex-direction:column!important;
      gap:3px!important;
      overflow-y:auto!important;
      overflow-x:hidden!important;
      padding:0 2px!important;
      box-sizing:border-box!important;
    }
    .layout.reports-layout>aside nav button{
      flex:0 0 36px!important;
      width:100%!important;
      height:36px!important;
      min-height:36px!important;
      max-height:36px!important;
      margin:0!important;
      padding:6px 8px!important;
      box-sizing:border-box!important;
      display:flex!important;
      align-items:center!important;
      justify-content:flex-start!important;
      gap:8px!important;
      white-space:nowrap!important;
      overflow:hidden!important;
      font-size:12px!important;
      line-height:1!important;
    }
    .layout.reports-layout>aside nav button i{
      flex:0 0 19px!important;
      width:19px!important;
      min-width:19px!important;
      margin:0!important;
      font-size:18px!important;
      line-height:1!important;
      text-align:center!important;
    }
    .layout.reports-layout>aside nav button span{
      display:inline!important;
      flex:1 1 auto!important;
      min-width:0!important;
      white-space:nowrap!important;
      overflow:hidden!important;
      text-overflow:ellipsis!important;
    }
    .layout.reports-layout>aside .sidefoot{
      position:static!important;
      flex:0 0 auto!important;
      width:100%!important;
      max-width:100%!important;
      margin:10px 0 0!important;
      padding:8px 2px 4px!important;
      box-sizing:border-box!important;
      font-size:10px!important;
      line-height:1.3!important;
      overflow:hidden!important;
    }
    .layout.reports-layout>aside .sidefoot-credit{
      display:block!important;
      margin-top:5px!important;
      font-size:12px!important;
      line-height:1.2!important;
      white-space:nowrap!important;
      overflow:hidden!important;
      text-overflow:ellipsis!important;
    }
  }
  .report-voting-summary{display:flex;gap:18px;flex-wrap:wrap;margin:0 0 10px;padding:9px 11px;border:1px solid #dfe9e4;border-radius:9px;background:#f7faf8;color:#48675c;font-size:12px}.report-voting-table th:nth-child(1),.report-voting-table td:nth-child(1){width:5%;text-align:center}.report-voting-table th:nth-child(5),.report-voting-table td:nth-child(5),.report-voting-table th:nth-child(6),.report-voting-table td:nth-child(6){text-align:center;white-space:nowrap}.report-voting-table th,.report-voting-table td{padding:6px 8px}@media print{
    .layout.reports-layout{display:block!important;width:100%!important;min-width:0!important;max-width:none!important;margin:0!important;padding:0!important}
    .layout.reports-layout>aside,.layout.reports-layout .app-header,.layout.reports-layout .report-tabs,.layout.reports-layout .no-print{display:none!important}
    .layout.reports-layout>main.reports-mode,.layout.reports-layout>main.reports-mode>.reports-page{display:block!important;width:100%!important;min-width:0!important;max-width:none!important;margin:0!important;padding:0!important;position:static!important;box-sizing:border-box!important}
    .report-championship-header{display:block!important;width:100%!important;margin:0 0 4mm!important;padding:0 0 3mm!important;border-bottom:1px solid #888!important}
    .report-championship-title{font-size:13pt!important;font-weight:800!important;line-height:1.2!important;text-align:center!important}
    .report-athlete-table,.report-compact-table{width:100%!important;max-width:100%!important;border-collapse:collapse!important;table-layout:auto!important}
    .report-athlete-table th,.report-athlete-table td,.report-compact-table th,.report-compact-table td{padding:2px 3px!important;line-height:1.05!important;font-size:8pt!important}
    .report-team-title{font-size:10pt!important;margin:4mm 0 2mm!important}
    .tablewrap{width:100%!important;max-width:100%!important;overflow:visible!important}
  }
  </style>`);
}


function ensureEventHalfStyles(){if(document.getElementById('event-half-styles'))return;const st=document.createElement('style');st.id='event-half-styles';st.textContent='.event-half-selector{display:flex;gap:10px;flex-wrap:wrap}.event-half-btn{transition:all .15s ease;min-width:150px!important;min-height:54px!important;padding:12px 22px!important;font-size:clamp(18px,2.2vw,23px)!important;font-weight:700!important;border-radius:10px!important}.event-half-btn.event-half-active{background:#087f5b!important;color:#fff!important;border-color:#087f5b!important;box-shadow:0 0 0 2px rgba(8,127,91,.12) inset}.event-half-btn.event-half-active:hover{background:#066b4d!important;color:#fff!important}.event-half-btn:disabled{opacity:.55}';document.head.appendChild(st)}

function ensureYoutubeTopAreaFix(){
 let st=document.getElementById('youtube-top-area-fix');
 if(!st){st=document.createElement('style');st.id='youtube-top-area-fix';document.head.appendChild(st);}
 st.textContent=`
 body>#youtubePersistentPlayer{position:fixed!important;top:96px!important;right:10px!important;left:auto!important;bottom:auto!important;width:250px!important;min-width:0!important;max-width:calc(100vw - 300px)!important;height:auto!important;max-height:none!important;margin:0!important;z-index:99999!important;box-sizing:border-box!important;display:block!important;background:#064b37!important;color:#fff!important;padding:7px!important;border-radius:12px!important;box-shadow:0 4px 16px #0004!important}
 body>#youtubePersistentPlayer[hidden]{display:none!important}
 body>#youtubePersistentPlayer .youtube-persistent-head{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:6px!important;margin:0 0 5px!important;font-size:10px!important}
 body>#youtubePersistentPlayer .youtube-persistent-head strong{font-size:10px!important;line-height:1.2!important}
 body>#youtubePersistentPlayer .youtube-persistent-head button{font-size:10px!important;line-height:1.15!important;padding:5px 6px!important;max-width:110px!important;white-space:normal!important}
 body>#youtubePersistentPlayer #youtubePersistentFrameSlot{display:block!important;width:100%!important;height:auto!important;aspect-ratio:16/9!important;max-height:none!important;overflow:hidden!important}
 body>#youtubePersistentPlayer #youtubePersistentFrameSlot iframe{display:block!important;width:100%!important;height:100%!important;min-height:0!important;max-height:none!important;border:0!important}
 body>#youtubePersistentPlayer.youtube-on-live-tab{position:absolute!important;top:0!important;left:0!important;right:0!important;width:100%!important;max-width:100%!important;z-index:2!important;box-sizing:border-box!important;border-radius:0 0 12px 12px!important}
 body>#youtubePersistentPlayer.youtube-on-live-tab #youtubePersistentFrameSlot{aspect-ratio:16/9!important;width:100%!important}
 @media(max-width:900px){body>#youtubePersistentPlayer{top:96px!important;right:8px!important;width:200px!important;max-width:calc(100vw - 290px)!important}body>#youtubePersistentPlayer.youtube-on-live-tab{top:0!important;left:0!important;right:0!important;width:100%!important;max-width:100%!important}}
 @media(max-width:560px){body>#youtubePersistentPlayer{top:92px!important;right:6px!important;width:160px!important;max-width:calc(100vw - 220px)!important}body>#youtubePersistentPlayer.youtube-on-live-tab{top:0!important;left:0!important;right:0!important;width:100%!important;max-width:100%!important}}
 `;
}
function ensureYoutubePlayerFixV5(){let st=document.getElementById('youtubePlayerFixV5');if(!st){st=document.createElement('style');st.id='youtubePlayerFixV5';document.head.appendChild(st)}st.textContent=`
/* V5: player pequeno, sem cobrir os controles do jogo nem a barra lateral */
body > #youtubePersistentPlayer,
body > #youtubePersistentPlayer.youtube-on-live-tab{
 position:fixed!important;top:98px!important;right:8px!important;left:auto!important;bottom:auto!important;
 width:220px!important;min-width:0!important;max-width:calc(100vw - 300px)!important;
 height:auto!important;max-height:none!important;box-sizing:border-box!important;
 z-index:30!important;margin:0!important;padding:5px!important;border-radius:10px!important;
}
body > #youtubePersistentPlayer #youtubePersistentFrameSlot{display:block!important;width:100%!important;height:auto!important;aspect-ratio:16/9!important;overflow:hidden!important}
body > #youtubePersistentPlayer #youtubePersistentFrameSlot iframe{display:block!important;width:100%!important;height:100%!important;min-height:0!important;border:0!important}
body > #youtubePersistentPlayer .youtube-persistent-head{font-size:9px!important;gap:3px!important;margin:0 0 3px!important}
body > #youtubePersistentPlayer .youtube-persistent-head strong{font-size:9px!important}
body > #youtubePersistentPlayer .youtube-persistent-head button{font-size:9px!important;padding:2px 4px!important}.youtube-persistent-actions{display:flex!important;align-items:center!important;gap:4px!important;flex-wrap:wrap!important}.youtube-persistent-head{flex-wrap:wrap!important}
@media(max-width:900px){body > #youtubePersistentPlayer,body > #youtubePersistentPlayer.youtube-on-live-tab{top:98px!important;right:6px!important;width:190px!important;max-width:calc(100vw - 300px)!important}}
@media(max-width:600px){body > #youtubePersistentPlayer,body > #youtubePersistentPlayer.youtube-on-live-tab{top:98px!important;right:5px!important;width:145px!important;max-width:calc(100vw - 290px)!important}}
`;}

function ensureYoutubeCentralFlowStyles(){if(document.getElementById('youtube-central-flow-v9'))return;const st=document.createElement('style');st.id='youtube-central-flow-v9';st.textContent='main>#youtubePersistentPlayer.youtube-on-live-tab{position:relative!important;top:auto!important;right:auto!important;bottom:auto!important;left:auto!important;width:100%!important;max-width:100%!important;min-width:0!important;margin:0 0 14px!important;z-index:1!important;box-sizing:border-box!important;background:#fff!important;color:#17352b!important;border-radius:0 0 12px 12px!important;box-shadow:0 2px 8px #0002!important;padding:10px!important;transform:none!important}main>#youtubePersistentPlayer.youtube-on-live-tab .youtube-persistent-head{display:flex!important;align-items:center!important;justify-content:space-between!important;flex-wrap:wrap!important;gap:8px!important;font-size:14px!important;margin-bottom:8px!important}main>#youtubePersistentPlayer.youtube-on-live-tab .youtube-persistent-head button{font-size:12px!important;padding:7px 10px!important;max-width:none!important}main>#youtubePersistentPlayer.youtube-on-live-tab #youtubePersistentFrameSlot{width:100%!important;height:auto!important;aspect-ratio:16/9!important}main>#youtubePersistentPlayer.youtube-on-live-tab #youtubePersistentFrameSlot iframe{width:100%!important;height:100%!important}';document.head.appendChild(st)}
function ensureYoutubeTabletLandscapeHeightV17(){if(document.getElementById('youtube-tablet-landscape-height-v17'))return;const st=document.createElement('style');st.id='youtube-tablet-landscape-height-v17';st.textContent='@media (orientation:landscape) and (min-width:900px) and (max-height:800px){body>#youtubePersistentPlayer.youtube-on-live-tab #youtubePersistentFrameSlot,main>#youtubePersistentPlayer.youtube-on-live-tab #youtubePersistentFrameSlot{height:46vh!important;max-height:420px!important;aspect-ratio:auto!important}body>#youtubePersistentPlayer.youtube-on-live-tab #youtubePersistentFrameSlot iframe,main>#youtubePersistentPlayer.youtube-on-live-tab #youtubePersistentFrameSlot iframe{height:100%!important;max-height:100%!important;aspect-ratio:auto!important}}';document.head.appendChild(st)}
function ensurePublicMediaStyles(){if(document.getElementById('publicMediaStyles'))return;const st=document.createElement('style');st.id='publicMediaStyles';st.textContent='.media-public-submit{background:#f6faf8;border:1px solid #dce9e2;padding:14px;margin:12px 0}.media-public-submit label{display:block;font-weight:600;margin:8px 0;color:#294b3e}.media-public-submit input,.media-public-submit select{display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:10px;border:1px solid #cbdad2;border-radius:8px;background:#fff}.media-approval-row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #e1ebe5}.media-approval-actions{display:flex;gap:6px;flex-wrap:wrap}@media(max-width:650px){.media-approval-row{align-items:flex-start;flex-direction:column}}';document.head.appendChild(st)}
function ensureLiveStandingsStyles(){if(document.getElementById('live-standings-styles'))return;const st=document.createElement('style');st.id='live-standings-styles';st.textContent='.live-standings-score{display:inline-block;margin-left:7px;padding:2px 6px;border-radius:6px;background:#fff0f0;color:#b91c1c;font-size:.86em;white-space:nowrap}.provisional-points{display:block;color:#b45309;font-size:10px;line-height:1.2}';document.head.appendChild(st)}

function ensureReportsPortraitScrollV50(){
  if(document.getElementById('ouroReportsPortraitScrollV50'))return;
  const st=document.createElement('style');
  st.id='ouroReportsPortraitScrollV50';
  st.textContent=`
    /* V50 - Tablet em posição vertical: a área principal é o único scroll vertical */
    @media (min-width:500px) and (max-width:1100px) and (orientation:portrait){
      html:has(.layout.reports-layout),
      body:has(.layout.reports-layout),
      #app:has(.layout.reports-layout){
        height:100%!important;
        min-height:0!important;
        overflow:hidden!important;
        overscroll-behavior:none!important;
      }
      .layout.reports-layout{
        display:block!important;
        position:relative!important;
        width:100%!important;
        height:100dvh!important;
        min-height:0!important;
        max-height:100dvh!important;
        overflow:hidden!important;
      }
      .layout.reports-layout>aside{
        position:fixed!important;
        left:0!important;
        top:0!important;
        bottom:0!important;
        height:100dvh!important;
        max-height:100dvh!important;
        overflow-y:auto!important;
        overscroll-behavior:contain!important;
      }
      .layout.reports-layout>main.reports-mode{
        display:block!important;
        position:fixed!important;
        left:180px!important;
        top:0!important;
        right:0!important;
        bottom:0!important;
        width:auto!important;
        height:100dvh!important;
        min-height:0!important;
        max-height:100dvh!important;
        margin:0!important;
        padding:14px 14px calc(28px + env(safe-area-inset-bottom, 0px))!important;
        box-sizing:border-box!important;
        overflow-x:auto!important;
        overflow-y:scroll!important;
        -webkit-overflow-scrolling:touch!important;
        overscroll-behavior-y:contain!important;
        touch-action:pan-y pan-x!important;
        scrollbar-gutter:stable!important;
      }
      .layout.reports-layout>main.reports-mode>.reports-page{
        display:block!important;
        position:relative!important;
        height:auto!important;
        min-height:0!important;
        max-height:none!important;
        overflow:visible!important;
        padding:0 0 36px!important;
        touch-action:pan-y!important;
      }
      .layout.reports-layout .report-preview{
        height:auto!important;
        max-height:none!important;
        overflow:visible!important;
      }
      .layout.reports-layout .report-preview .tablewrap{
        max-height:none!important;
        overflow-x:auto!important;
        overflow-y:visible!important;
        -webkit-overflow-scrolling:touch!important;
      }
    }
  `;
  document.head.appendChild(st);
}


function ensureReportsAllRowsScrollV51(){
  if(document.getElementById('ouroReportsAllRowsScrollV51'))return;
  const st=document.createElement('style');
  st.id='ouroReportsAllRowsScrollV51';
  st.textContent=`
    /* V51 - Todos os relatórios: permitir que a lista/tabela cresça até o último registro */
    .layout.reports-layout>main.reports-mode{
      min-height:0!important;
      max-height:none!important;
      overscroll-behavior-y:contain!important;
      -webkit-overflow-scrolling:touch!important;
      scrollbar-width:auto!important;
      touch-action:pan-y pan-x!important;
      padding-bottom:calc(110px + env(safe-area-inset-bottom, 0px))!important;
    }
    .layout.reports-layout>main.reports-mode>.reports-page,
    .layout.reports-layout .report-preview,
    .layout.reports-layout .report-preview>.panel,
    .layout.reports-layout .report-preview>.card,
    .layout.reports-layout .report-preview>.report-table-block{
      height:auto!important;
      min-height:0!important;
      max-height:none!important;
      overflow:visible!important;
      contain:none!important;
    }
    .layout.reports-layout .report-preview .tablewrap,
    .layout.reports-layout .report-preview .table-wrap{
      height:auto!important;
      min-height:0!important;
      max-height:none!important;
      overflow-x:auto!important;
      overflow-y:visible!important;
      -webkit-overflow-scrolling:touch!important;
      touch-action:pan-x pan-y!important;
    }
    .layout.reports-layout .report-athlete-table,
    .layout.reports-layout .report-compact-table,
    .layout.reports-layout .report-voting-table{
      height:auto!important;
      max-height:none!important;
      overflow:visible!important;
    }
    @media (min-width:500px) and (max-width:1800px) and (pointer:coarse){
      html:has(.layout.reports-layout),
      body:has(.layout.reports-layout),
      #app:has(.layout.reports-layout){
        min-height:0!important;
        height:100%!important;
        overflow:hidden!important;
      }
      .layout.reports-layout{
        min-height:0!important;
        height:100dvh!important;
        max-height:100dvh!important;
        overflow:hidden!important;
      }
      .layout.reports-layout>main.reports-mode{
        position:fixed!important;
        top:0!important;
        bottom:0!important;
        height:auto!important;
        max-height:none!important;
        overflow-x:auto!important;
        overflow-y:auto!important;
        padding-bottom:calc(120px + env(safe-area-inset-bottom, 0px))!important;
        box-sizing:border-box!important;
      }
      .layout.reports-layout>main.reports-mode>.reports-page{
        display:block!important;
        position:relative!important;
        height:auto!important;
        max-height:none!important;
        overflow:visible!important;
        padding-bottom:36px!important;
      }
    }
  `;
  document.head.appendChild(st);
}


function ensureReportsPrintWidthV52(){
  if(document.getElementById('ouroReportsPrintWidthV52'))return;
  const st=document.createElement('style');
  st.id='ouroReportsPrintWidthV52';
  st.textContent=`
    @media print{
      @page{size:A4 portrait!important;margin:6mm!important}
      html,body,#app,.layout,.layout.reports-layout,
      .layout.reports-layout>main.reports-mode,
      .layout.reports-layout>main.reports-mode>.reports-page,
      .reports-page,.report-preview{
        width:100%!important;
        min-width:0!important;
        max-width:none!important;
        margin-left:0!important;
        margin-right:0!important;
        padding-left:0!important;
        padding-right:0!important;
        box-sizing:border-box!important;
      }
      html,body,#app,.layout,.layout.reports-layout{
        overflow:visible!important;
      }
      .layout.reports-layout{display:block!important}
      .layout.reports-layout>main.reports-mode{
        display:block!important;
        position:static!important;
        height:auto!important;
        max-height:none!important;
        overflow:visible!important;
      }
      .reports-page,.report-preview,.report-preview .tablewrap{
        overflow:visible!important;
        break-inside:auto!important;
      }
      .report-preview table,
      .report-athlete-table,.report-compact-table,.report-voting-table,
      .cartoes-report-table{
        width:100%!important;
        min-width:0!important;
        max-width:none!important;
        table-layout:auto!important;
        border-collapse:collapse!important;
      }
      .report-athlete-table th,.report-athlete-table td,
      .report-compact-table th,.report-compact-table td,
      .report-voting-table th,.report-voting-table td,
      .cartoes-report-table th,.cartoes-report-table td{
        font-size:9px!important;
        padding:3px 5px!important;
        line-height:1.15!important;
        overflow-wrap:anywhere!important;
      }
      .report-brand,.report-title-row{width:100%!important}
    }
  `;
  document.head.appendChild(st);
}




function printCopaCollectionV230(){
  const host=document.querySelector('#collectionPrintHost');
  if(!host)return toast('A coletânea ainda não foi preparada.','error');
  const content=host.querySelector('#copaCollectionDocument')||host;
  const w=window.open('','_blank');
  if(!w)return toast('Permita a abertura da janela de impressão para gerar o PDF.','error');
  const styles=[...document.querySelectorAll('style,link[rel="stylesheet"]')].map(x=>x.outerHTML).join('');
  const html=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Coletânea — 2ª Copa das Nações 2026</title>${styles}<style>
    @page{size:A4 portrait;margin:10mm 10mm 18mm}
    html,body{margin:0!important;padding:0!important;width:100%!important;height:auto!important;min-height:0!important;background:#fff!important;overflow:visible!important}
    body{font-family:Arial,Helvetica,sans-serif!important;color:#172b24!important}
    .copa-collection{display:block!important;width:100%!important;max-width:none!important;margin:0!important;padding:0!important;overflow:visible!important}
    .collection-cover{position:relative!important;height:auto!important;min-height:0!important;max-height:none!important;margin:0 0 12mm!important;padding:18mm 10mm 28mm!important;break-after:page;page-break-after:always;box-sizing:border-box!important}
    .collection-cover-footer{position:absolute!important;left:10mm!important;right:10mm!important;bottom:9mm!important;text-align:center!important;font:700 9pt Arial,Helvetica,sans-serif!important;color:#075b3e!important;letter-spacing:.35px!important}
    .collection-section{display:block!important;height:auto!important;min-height:0!important;max-height:none!important;margin:0 0 8mm!important;padding:0!important;overflow:visible!important;break-before:auto!important;page-break-before:auto!important;break-inside:auto!important;page-break-inside:auto!important}
    .collection-section h2{break-after:avoid-page;page-break-after:avoid;font-size:20px}
    .collection-match-sheet{break-before:auto!important;page-break-before:auto!important}
    table{width:100%!important;max-width:100%!important;border-collapse:collapse!important}
    thead{display:table-header-group} tfoot{display:table-footer-group}
    tr{break-inside:avoid!important;page-break-inside:avoid!important}
    img{max-width:100%!important}
    .collection-sponsors{grid-template-columns:repeat(3,minmax(0,1fr))!important}
    @media screen{body{padding:12mm!important}.collection-cover{min-height:240mm!important}}
  </style></head><body>${content.outerHTML}<script>
    window.addEventListener('load',()=>{const imgs=[...document.images];Promise.all(imgs.map(img=>img.complete?Promise.resolve():new Promise(resolve=>{img.onload=img.onerror=resolve}))).then(()=>setTimeout(()=>window.print(),350));});
  <\/script></body></html>`;
  w.document.open();w.document.write(html);w.document.close();
}
function printCurrentReportV65(){
  const source=document.querySelector('.layout.reports-layout .report-preview');
  if(!source){window.print();return;}

  // Abre uma prévia independente. O comando de impressão fica em um botão
  // dentro dessa página para que o toque do usuário acione o diálogo nativo
  // do Android/Chrome (sem depender de uma chamada assíncrona bloqueada).
  const printWindow=window.open('','_blank');
  if(!printWindow){
    toast('O navegador bloqueou a página de impressão. Permita pop-ups para este site e tente novamente.','error');
    return;
  }

  const clone=source.cloneNode(true);
  clone.querySelectorAll('.no-print,[data-report-print],.report-tabs').forEach(el=>el.remove());
  const styles=[...document.querySelectorAll('link[rel="stylesheet"],style')].map(el=>{
    if(el.tagName==='LINK')return `<link rel="stylesheet" href="${String(el.href).replace(/&/g,'&amp;').replace(/"/g,'&quot;')}">`;
    return `<style>${el.textContent.replace(/<\/style/gi,'<\\/style')}</style>`;
  }).join('\n');

  const printCss=`
    @page{size:A4 portrait;margin:8mm}
    html,body{display:block!important;width:auto!important;min-width:0!important;max-width:none!important;height:auto!important;min-height:0!important;max-height:none!important;margin:0!important;padding:0!important;overflow:visible!important;background:#fff!important}
    *,*::before,*::after{box-sizing:border-box!important;transform:none!important;zoom:1!important;max-height:none!important}
    body{font-family:Arial,Helvetica,sans-serif!important;color:#111!important;font-size:9pt!important}
    #ouro-print-toolbar{display:flex;position:sticky;top:0;z-index:99999;gap:12px;align-items:center;padding:12px 14px;margin:0 0 12px;background:#075b3e;color:#fff;font:600 15px Arial,sans-serif;box-shadow:0 2px 8px #0003}
    #ouro-print-toolbar button{appearance:none;border:0;border-radius:8px;background:#fff;color:#075b3e;font-weight:700;font-size:15px;padding:12px 18px;min-height:44px;cursor:pointer}
    #ouro-print-toolbar span{font-size:12px;font-weight:400}
    #ouro-print-document{display:block!important;position:static!important;float:none!important;width:100%!important;min-width:0!important;max-width:none!important;height:auto!important;min-height:0!important;max-height:none!important;margin:0!important;padding:0!important;overflow:visible!important}
    #ouro-print-document .report-preview{display:block!important;position:static!important;float:none!important;clear:both!important;width:100%!important;min-width:0!important;max-width:none!important;height:auto!important;min-height:0!important;max-height:none!important;margin:0!important;padding:0!important;overflow:visible!important;border:0!important;box-shadow:none!important}
    #ouro-print-document .report-title-row{display:flex!important;width:100%!important;max-width:none!important;justify-content:flex-start!important;align-items:center!important}
    #ouro-print-document .report-title-row button,#ouro-print-document .no-print,#ouro-print-document [data-report-print],#ouro-print-document .report-tabs,#ouro-print-document .athlete-report-tools,#ouro-print-document .athlete-report-filters,#ouro-print-document .athlete-report-sort{display:none!important}
    #ouro-print-document .tablewrap,#ouro-print-document .table-wrap,#ouro-print-document .report-games-wrap{display:block!important;position:static!important;width:100%!important;min-width:0!important;max-width:none!important;height:auto!important;max-height:none!important;margin:0!important;padding:0!important;overflow:visible!important}
    #ouro-print-document .report-table-block,#ouro-print-document .report-content,#ouro-print-document .report-section,#ouro-print-document .report-team-section,#ouro-print-document .panel,#ouro-print-document .card,#ouro-print-document .report-athletes-by-team-continuous{display:block!important;position:static!important;float:none!important;clear:both!important;width:100%!important;min-width:0!important;max-width:none!important;height:auto!important;min-height:0!important;max-height:none!important;margin-left:0!important;margin-right:0!important;overflow:visible!important;break-inside:auto!important;page-break-inside:auto!important}
    /* Fluxo vertical: a tabela e o corpo podem continuar na mesma folha; somente cada linha é mantida inteira. Isso evita que uma última linha seja empurrada para outra página deixando grande área vazia. */
    #ouro-print-document table{display:table!important;width:100%!important;min-width:0!important;max-width:none!important;height:auto!important;max-height:none!important;margin:0 0 2mm!important;table-layout:auto!important;border-collapse:collapse!important;break-inside:auto!important;page-break-inside:auto!important;}
    #ouro-print-document thead{display:table-header-group!important;break-inside:avoid!important;page-break-inside:avoid!important}
    #ouro-print-document tbody{display:table-row-group!important;break-inside:auto!important;page-break-inside:auto!important}
    #ouro-print-document tr{display:table-row!important;break-inside:auto!important;page-break-inside:auto!important;min-height:0!important;height:auto!important;orphans:1!important;widows:1!important}
    #ouro-print-document th,#ouro-print-document td{font-size:8pt!important;line-height:1.12!important;padding:2px 4px!important;white-space:normal!important;overflow-wrap:anywhere!important;word-break:normal!important;vertical-align:middle!important}
    #ouro-print-document h2{font-size:16pt!important;margin:0 0 4mm!important}
    #ouro-print-document h3{font-size:12pt!important;margin:4mm 0 2mm!important}
    #ouro-print-document .sumula-match{padding:3mm!important;margin-bottom:2mm!important}
    #ouro-print-document .sumula-officials{padding:2mm!important;margin:2mm 0!important;font-size:7.5pt!important}
    /* Súmula: as duas equipes ficam lado a lado, em vez de gerar uma folha para cada equipe. */
    #ouro-print-document .sumula-grid,
    #ouro-print-document .sumula-grid-stacked{
      display:grid!important;
      grid-template-columns:repeat(2,minmax(0,1fr))!important;
      align-items:start!important;
      gap:5mm!important;
      width:100%!important;
      min-width:0!important;
      max-width:none!important;
      margin:0 0 2mm!important;
    }
    #ouro-print-document .sumula-grid>div,
    #ouro-print-document .sumula-grid-stacked>div{
      display:block!important;
      width:100%!important;
      min-width:0!important;
      max-width:none!important;
      margin:0!important;
      break-inside:avoid!important;
      page-break-inside:avoid!important;
    }
    #ouro-print-document .sumula-grid table,
    #ouro-print-document .sumula-grid-stacked table{
      width:100%!important;
      table-layout:fixed!important;
      margin:0!important;
    }
    #ouro-print-document .sumula-roster-table{
      width:100%!important;
      table-layout:fixed!important;
    }
    #ouro-print-document .sumula-roster-table th:nth-child(1),
    #ouro-print-document .sumula-roster-table td:nth-child(1){width:5%!important}
    #ouro-print-document .sumula-roster-table th:nth-child(2),
    #ouro-print-document .sumula-roster-table td:nth-child(2){width:40%!important}
    #ouro-print-document .sumula-roster-table th:nth-child(3),
    #ouro-print-document .sumula-roster-table td:nth-child(3){width:20%!important}
    #ouro-print-document .sumula-roster-table th:nth-child(4),
    #ouro-print-document .sumula-roster-table td:nth-child(4){width:23%!important}
    #ouro-print-document .sumula-roster-table th:nth-child(5),
    #ouro-print-document .sumula-roster-table td:nth-child(5){width:12%!important}
    #ouro-print-document .sumula-grid th,
    #ouro-print-document .sumula-grid td,
    #ouro-print-document .sumula-grid-stacked th,
    #ouro-print-document .sumula-grid-stacked td{
      font-size:7pt!important;
      line-height:1.05!important;
      padding:1.5px 3px!important;
      white-space:normal!important;
      overflow-wrap:anywhere!important;
    }
    #ouro-print-document .sumula-grid h3,
    #ouro-print-document .sumula-grid-stacked h3{
      font-size:9pt!important;
      margin:1mm 0!important;
    }
    #ouro-print-document .sumula-print>h3{font-size:9pt!important;margin:2mm 0 1mm!important}
    #ouro-print-document h1,#ouro-print-document h2,#ouro-print-document h3{break-after:avoid!important;page-break-after:avoid!important}
    #ouro-print-document .report-brand{display:flex!important;width:100%!important;max-width:none!important}
    #ouro-print-document .report-athlete-table,#ouro-print-document .report-compact-table,#ouro-print-document .report-voting-table{width:100%!important;min-width:0!important;max-width:none!important;table-layout:auto!important}
    #ouro-print-document img{max-width:100%!important;height:auto!important}
    *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}
    @media print{#ouro-print-toolbar{display:none!important}html,body{margin:0!important;padding:0!important}#ouro-print-document{width:100%!important}}
  `;

  printWindow.document.open();
  printWindow.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base href="${location.href}"><title>Relatório - Ouro e Prata V70</title>${styles}<style id="ouro-print-v68">${printCss}</style></head><body><div id="ouro-print-toolbar"><button type="button" id="ouro-print-action">🖨️ Imprimir / Salvar em PDF</button><span>Toque no botão e escolha “Salvar como PDF” nas opções de impressão.</span></div><main id="ouro-print-document">${clone.outerHTML}</main><script>document.getElementById('ouro-print-action').addEventListener('click',function(){try{window.focus();window.print();}catch(e){alert('Não foi possível abrir a impressão. Use o menu do navegador e escolha Imprimir.');}});<\/script></body></html>`);
  printWindow.document.close();
}

function render(){
  // V264: botão Transferir Atletas exibido somente a operadores autorizados.
  // V263: QR Code do Site e Inscrições de Jogos também ficam ocultos e restritos ao público.
  // V261: áreas de votação da Seleção, QR de votação, financeiro e relatórios sensíveis ocultos/restritos ao público.
  // V260: Controle e Sorteio não aparece nem pode ser aberto pelo público.
  if(!canOperate() && ['controle_atletas','qrcode','inscricoes_jogos'].includes(state.tab)) state.tab='dashboard';
  ensureCopaStyles();
  ensureFinanceCompactRowsV145();
  ensureFinanceActionsVisibleV155();
  // Persistência feita em toda renderização, cobrindo navegação por menu, botões e relatórios.
  try{
    localStorage.setItem('ouro_prata_active_tab_v53',state.tab||'dashboard');
    if(state.tab==='relatorios' && state.reportType) localStorage.setItem('ouro_prata_report_type_v53',state.reportType);
    if(state.selectedMatch?.id) localStorage.setItem('ouro_prata_selected_match_v53',String(state.selectedMatch.id));
    else if(state.tab!=='ao_vivo') localStorage.removeItem('ouro_prata_selected_match_v53');
  }catch(e){console.warn('Não foi possível salvar a aba atual.',e)}
  ensureLiveStandingsStyles();ensurePublicMediaStyles();ensureYoutubeCentralFlowStyles();ensureYoutubeTabletLandscapeHeightV17();ensureCustomStyles();
ensureEventHalfStyles();ensureSumulaStyles();ensureMediaCompactV17();ensureMobileFixV15();ensureMobileFixV16();ensureTabletPortraitV19();ensureTabletPortraitV20();ensureTabletPortraitV22();ensureAthleteToolbarStyles();ensureDatabaseStyles();ensureTabletLandscapePanelStyles();ensureMediaTabletLandscapeStyles();ensureMediaTabletLandscapeV23();ensureReportsFlowScrollFix();ensureReportsCleanStyles();ensureReportsPortraitScrollV50();ensureReportsAllRowsScrollV51();ensureReportsPrintWidthV52();ensureYoutubeStyles();ensureYoutubeTopAreaFix();ensureYoutubePlayerFixV5();const isReports=state.tab==='relatorios';app.innerHTML=`<div class="layout ${isReports?'reports-layout':''}">${nav()}<main class="${isReports?'reports-mode':''}">${isReports?'':header()}${state.loading?'<section class="panel"><div class="empty">Carregando dados...</div></section>':content()}</main></div>`;if(state.tab==='ao_vivo'&&state.selectedMatch)armLiveBackGuard();syncYoutubePersistentPlayer();ensureDigitalWallClockStyles();bind();if(document.getElementById('digitalWallClock'))startDigitalWallClock();else stopDigitalWallClock();if(state.timerStartedAt)startTicker();if(state.eventTimerStartedAt)startEventTicker()}

async function openMatchFromButton(id){state.liveFunction='jogo';
  try{
    if(!id){
      toast('ID da partida não encontrado.','error');
      return;
    }

    if(state.selectedMatch && String(state.selectedMatch.id)!==String(id) && !(await confirmLeaveLineup())) return;
    if(!state.selectedMatch || String(state.selectedMatch.id)!==String(id)){
      state.matchStartLineupMatchId=null;
      state.matchStartLineup={};
    }
    state.lineupDirty=false;
    state.tab='ao_vivo';
    armLiveBackGuard();

    const cached=state.matches.find(m=>String(m.id)===String(id));

    const mr=cached
      ? {data:cached,error:null}
      : await supabase
          .from('matches')
          .select('*')
          .eq('id',id)
          .maybeSingle();

    if(mr.error) throw mr.error;

    if(!mr.data){
      toast('Partida não encontrada.','error');
      return;
    }
    if(!mr.data.home_team_id||!mr.data.away_team_id){
      toast('Esta partida ainda aguarda a definição dos vencedores da fase anterior.','error');
      return;
    }

    state.selectedMatch=mr.data;

    const [ev,lu,v]=await Promise.all([
      supabase
        .from('match_events')
        .select('*')
        .eq('match_id',id)
        .order('created_at',{ascending:true}),

      supabase
        .from('match_lineups')
        .select('*')
        .eq('match_id',id),

      supabase
        .from('match_votes')
        .select('*')
        .eq('match_id',id)
    ]);

    state.events=ev.data||[];
    state.lineups=lu.data||[];
    state.votes=v.data||[];

    if(ev.error){
      console.warn(
        'Não foi possível carregar eventos da partida:',
        ev.error.message
      );
    }

    if(lu.error){
      console.warn(
        'Não foi possível carregar a escalação da partida:',
        lu.error.message
      );
    }

    if(v.error){
      console.warn(
        'Não foi possível carregar os votos da partida:',
        v.error.message
      );
    }

    const i=state.matches.findIndex(
      m=>String(m.id)===String(id)
    );

    if(i>=0){
      state.matches[i]=mr.data;
    }else{
      state.matches.push(mr.data);
    }

    render();

    window.scrollTo({
      top:0,
      behavior:'smooth'
    });

  }catch(err){

    console.error(
      'Erro ao abrir partida:',
      err
    );

    toast(
      'Não foi possível abrir a partida: '+
      (err?.message||'erro desconhecido'),
      'error'
    );
  }
}








function bindCartoesReportFilters(){if(!document.querySelector('#cartoesReportRowColors')){const st=document.createElement('style');st.id='cartoesReportRowColors';st.textContent='.cartoes-report-table tbody tr.cartao-row-amarelo > td{background:#fff2a8!important;color:#4a3b00}.cartoes-report-table tbody tr.cartao-row-vermelho > td{background:#f4b0b0!important;color:#650000}.cartoes-report-table tbody tr.cartao-row-amarelo:hover > td{background:#ffe77a!important}.cartoes-report-table tbody tr.cartao-row-vermelho:hover > td{background:#ef8f8f!important}.report-voting-summary{display:flex;gap:18px;flex-wrap:wrap;margin:0 0 10px;padding:9px 11px;border:1px solid #dfe9e4;border-radius:9px;background:#f7faf8;color:#48675c;font-size:12px}.report-voting-table th:nth-child(1),.report-voting-table td:nth-child(1){width:5%;text-align:center}.report-voting-table th:nth-child(5),.report-voting-table td:nth-child(5),.report-voting-table th:nth-child(6),.report-voting-table td:nth-child(6){text-align:center;white-space:nowrap}.report-voting-table th,.report-voting-table td{padding:6px 8px}@media print{.cartoes-report-table tbody tr.cartao-row-amarelo > td{background:#fff2a8!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}.cartoes-report-table tbody tr.cartao-row-vermelho > td{background:#f4b0b0!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}}';document.head.appendChild(st)}const table=document.querySelector('.cartoes-report-table');if(!table)return;const norm=v=>String(v||'').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'');const inputs=[...table.querySelectorAll('.cartoes-col-filter')];const rows=[...table.querySelectorAll('tbody tr[data-cartao-row]')];const apply=()=>{const filters=inputs.map(i=>norm(i.value.trim()));rows.forEach(r=>{const cells=[...r.children];const ok=filters.every((f,i)=>!f||norm(cells[i]?.textContent||'').includes(f));r.style.display=ok?'':'none'});const empty=table.querySelector('.cartoes-filter-empty');if(empty)empty.remove();if(rows.length&&!rows.some(r=>r.style.display!== 'none'))table.querySelector('tbody').insertAdjacentHTML('beforeend','<tr class="cartoes-filter-empty"><td colspan="4" class="muted">Nenhum cartão corresponde aos filtros.</td></tr>')};inputs.forEach(i=>i.addEventListener('input',apply));table.querySelectorAll('.cartoes-sortable').forEach(th=>th.addEventListener('click',()=>{const idx=Number(th.dataset.cartoesSort);const dir=th.dataset.dir==='asc'?'desc':'asc';table.querySelectorAll('.cartoes-sortable').forEach(x=>{x.dataset.dir='';x.querySelector('.cartoes-sort-indicator').textContent=''});th.dataset.dir=dir;th.querySelector('.cartoes-sort-indicator').textContent=dir==='asc'?' ↑':' ↓';rows.sort((a,b)=>{const av=a.children[idx]?.dataset.sort||a.children[idx]?.textContent||'';const bv=b.children[idx]?.dataset.sort||b.children[idx]?.textContent||'';if(idx===3)return (Number(av)-Number(bv))*(dir==='asc'?1:-1);return String(av).localeCompare(String(bv),'pt-BR',{numeric:true,sensitivity:'base'})*(dir==='asc'?1:-1)});const tbody=table.querySelector('tbody');rows.forEach(r=>tbody.appendChild(r));apply()}));apply()}

function bindAthleteReportFilters(){const blocks=[...document.querySelectorAll('[data-athlete-report-block]')];const norm=v=>String(v||'').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'');const applyBlock=block=>{const inputs=[...block.querySelectorAll('.report-col-filter')];const tbody=block.querySelector('tbody');if(!tbody)return;const rows=[...tbody.querySelectorAll('tr[data-athlete-report-row]')];const filters=inputs.map(i=>norm(i.value.trim()));rows.forEach(r=>{const cells=[...r.children];const ok=filters.every((f,i)=>!f||norm(cells[i]?.textContent||'').includes(f));r.style.display=ok?'':'none'});const activeRows=rows.slice().sort((a,b)=>{const av=a.children[Number(block.dataset.sortCol||0)]?.dataset.sort||a.children[Number(block.dataset.sortCol||0)]?.textContent||'';const bv=b.children[Number(block.dataset.sortCol||0)]?.dataset.sort||b.children[Number(block.dataset.sortCol||0)]?.textContent||'';const ai=Number(av),bi=Number(bv);if(av!==''&&bv!==''&&Number.isFinite(ai)&&Number.isFinite(bi))return (ai-bi)*(block.dataset.sortDir==='desc'?-1:1);return String(av).localeCompare(String(bv),'pt-BR',{numeric:true,sensitivity:'base'})*(block.dataset.sortDir==='desc'?-1:1)});activeRows.forEach(r=>tbody.appendChild(r));const empty=block.querySelector('.report-filter-empty');if(empty)empty.remove();if(rows.length&&!rows.some(r=>r.style.display!=='none')){tbody.insertAdjacentHTML('beforeend','<tr class="report-filter-empty"><td colspan="8" class="muted">Nenhuma linha corresponde aos filtros.</td></tr>')}};blocks.forEach(block=>{block.dataset.sortCol='0';block.dataset.sortDir='asc';block.querySelectorAll('.report-col-filter').forEach(i=>i.addEventListener('input',()=>applyBlock(block)));block.querySelectorAll('.report-sortable').forEach(th=>th.addEventListener('click',()=>{const idx=Number(th.dataset.sortCol);if(Number(block.dataset.sortCol)===idx)block.dataset.sortDir=block.dataset.sortDir==='asc'?'desc':'asc';else{block.dataset.sortCol=String(idx);block.dataset.sortDir='asc'}block.querySelectorAll('.report-sort-indicator').forEach(x=>x.textContent='');th.querySelector('.report-sort-indicator').textContent=block.dataset.sortDir==='asc'?' ↑':' ↓';applyBlock(block)}));applyBlock(block)})}
function bind(){document.querySelector('[data-game-reg-retry]')?.addEventListener('click',async()=>{gameRegistrationLoaded=false;gameRegistrationAttempted=false;gameRegistrationLoadError='';await refreshGameRegistrationView(true)});if(document.querySelector('[data-registration-countdown]'))startGameRegistrationTicker();document.querySelector('#gameRegistrationCreate')?.addEventListener('submit',async e=>{e.preventDefault();await submitGameRegistrationCreate(e.currentTarget)});document.querySelectorAll('#gameRegFilterEvent,#gameRegFilterFrom,#gameRegFilterTo,#gameRegFilterCategory').forEach(el=>el.addEventListener('change',applyGameRegistrationReportFilters));document.querySelector('[data-game-reg-filter-clear]')?.addEventListener('click',()=>{['gameRegFilterEvent','gameRegFilterFrom','gameRegFilterTo','gameRegFilterCategory'].forEach(id=>{const el=document.getElementById(id);if(el)el.value=''});applyGameRegistrationReportFilters()});document.querySelector('[data-game-reg-print]')?.addEventListener('click',printGameRegistrationReport);document.querySelectorAll('.gameRegistrationJoin').forEach(f=>f.addEventListener('submit',async e=>{e.preventDefault();await submitGameRegistrationJoin(e.currentTarget)}));document.querySelectorAll('[data-game-event-edit]').forEach(b=>b.addEventListener('click',()=>editGameRegistrationEvent(b.dataset.gameEventEdit)));document.querySelectorAll('[data-game-event-delete]').forEach(b=>b.addEventListener('click',()=>deleteGameRegistrationEvent(b.dataset.gameEventDelete)));document.querySelectorAll('[data-game-reg-edit]').forEach(b=>b.addEventListener('click',()=>editGameRegistration(b.dataset.gameRegEdit)));document.querySelectorAll('[data-game-reg-delete]').forEach(b=>b.addEventListener('click',()=>deleteGameRegistration(b.dataset.gameRegDelete)));document.querySelectorAll('[data-referee-sort]').forEach(th=>th.addEventListener('click',()=>{const key=th.dataset.refereeSort;const prev=window.__ouroRefereeSort||{key:'name',dir:1};window.__ouroRefereeSort={key,dir:prev.key===key?-prev.dir:1};render();}));document.querySelectorAll('[data-athlete-list-sort]').forEach(th=>th.addEventListener('click',()=>{const key=th.dataset.athleteListSort;const prev=window.__ouroAthleteListSort||{key:'registration_number',dir:1};window.__ouroAthleteListSort={key,dir:prev.key===key?-prev.dir:1};render();}));document.querySelector('[data-save-category-ranges]')?.addEventListener('click',saveAthleteCategoryRanges);document.querySelector('#athleteControlReferenceDate')?.addEventListener('change',e=>{state.athleteControlReferenceDate=e.target.value||'';render()});document.querySelectorAll('[data-athlete-control-save]').forEach(b=>b.addEventListener('click',()=>saveAthleteControlRow(b.dataset.athleteControlSave)));document.querySelectorAll('[data-athlete-participation]').forEach(b=>b.addEventListener('click',()=>toggleAthleteParticipation(b.dataset.athleteParticipation)));document.querySelectorAll('[data-ac-skill]').forEach(b=>b.addEventListener('click',async()=>{const row=b.closest('[data-athlete-control-row]');if(!row)return;const id=row.dataset.athleteControlRow,level=String(b.dataset.acSkill||'').toUpperCase();if(!canOperate())return toast('Faça login com permissão para alterar habilidades.','error');if(!guardClosedCompetition('a alteração da habilidade dos atletas'))return;row.dataset.skillSelected=level;row.querySelectorAll('[data-ac-skill]').forEach(x=>{const selected=x===b;x.classList.toggle('selected',selected);x.setAttribute('aria-pressed',selected?'true':'false')});b.disabled=true;const {error}=await supabase.from('players').update({skill_level:level}).eq('id',id);b.disabled=false;if(error){toast('Não foi possível salvar a habilidade: '+error.message,'error');return}const player=state.players.find(x=>String(x.id)===String(id));if(player)player.skill_level=level;toast('Habilidade '+level+' salva.','ok')}));document.querySelector('[data-athlete-draw]')?.addEventListener('click',drawAthletesToTeams);document.querySelector('#youtubeSubmitForm')?.addEventListener('submit',submitYoutubeLink);document.querySelectorAll('[data-youtube-approve]').forEach(b=>b.onclick=()=>moderateYoutube(b.dataset.youtubeApprove,'approved'));document.querySelectorAll('[data-youtube-reject]').forEach(b=>b.onclick=()=>moderateYoutube(b.dataset.youtubeReject,'rejected'));document.querySelectorAll('[data-youtube-delete]').forEach(b=>b.onclick=()=>deleteYoutubeStream(b.dataset.youtubeDelete));document.querySelectorAll('[data-youtube-expand]').forEach(b=>b.addEventListener('click',async()=>{const host=document.getElementById('youtubePersistentPlayer');if(!host)return;try{if(document.fullscreenElement)await document.exitFullscreen();else if(host.requestFullscreen)await host.requestFullscreen();else toast('Tela cheia não é suportada neste navegador.','error')}catch(e){toast('Não foi possível ampliar o vídeo.','error')}}));document.querySelectorAll('[data-youtube-return]').forEach(b=>b.addEventListener('click',e=>{e.preventDefault();state.tab='ao_vivo';state.selectedMatch=null;render();requestAnimationFrame(()=>document.querySelector('.youtube-live-panel')?.scrollIntoView({behavior:'auto',block:'start'}));}));document.querySelectorAll('[data-open-match]').forEach(b=>{b.type='button';b.onclick=async e=>{e.preventDefault();e.stopImmediatePropagation();await openMatchFromButton(b.dataset.openMatch)}});document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=async()=>{const tab=b.dataset.tab;await navigateFromLive(tab,null);if(tab==='inscricoes_jogos'){gameRegistrationLoaded=false;gameRegistrationAttempted=false;await refreshGameRegistrationView(true)}});document.querySelectorAll('[data-live-function]').forEach(b=>b.onclick=()=>changeLiveFunction(b.dataset.liveFunction));document.querySelectorAll('[data-live-match-voting]').forEach(b=>b.onclick=async()=>{const matchId=b.dataset.liveMatchVoting;await navigateFromLive('votacao',null);document.getElementById(`match-voting-${matchId}`)?.scrollIntoView({behavior:'smooth',block:'start'})});document.querySelectorAll('[data-tab-direct]').forEach(b=>b.onclick=async()=>{await navigateFromLive(b.dataset.tabDirect,null)});document.querySelector('#competitionSelector')?.addEventListener('change',e=>switchCompetition(e.target.value));document.querySelector('[data-new-competition]')?.addEventListener('click',()=>openCompetitionModal());document.querySelectorAll('[data-edit-competition]').forEach(b=>b.onclick=()=>openCompetitionModal(b.dataset.editCompetition));document.querySelectorAll('[data-reopen-competition-config]').forEach(b=>b.onclick=()=>reopenCompetitionConfig(b.dataset.reopenCompetitionConfig));document.querySelectorAll('[data-select-competition]').forEach(b=>b.onclick=()=>switchCompetition(b.dataset.selectCompetition));document.querySelectorAll('[data-crud]').forEach(b=>b.onclick=()=>crudModal(b.dataset.crud));document.querySelectorAll('[data-edit-crud]').forEach(b=>b.onclick=()=>crudModal(b.dataset.editCrud,b.dataset.id));document.querySelectorAll('[data-delete-crud]').forEach(b=>b.onclick=()=>deleteCrud(b.dataset.deleteCrud,b.dataset.id));document.querySelectorAll('[data-delete-match]').forEach(b=>b.onclick=()=>deleteMatch(b.dataset.deleteMatch));document.querySelectorAll('[data-save-crud]').forEach(b=>b.onclick=()=>saveCrud(b.dataset.saveCrud,b.dataset.id));document.querySelector('#authBtn')?.addEventListener('click',()=>state.session?openUserMenu():openAuth());document.querySelectorAll('[data-event-clock-adjust]').forEach(b=>b.onclick=()=>{adjustEventClock(Number(b.dataset.eventClockAdjust));render()});document.querySelectorAll('[data-event-timer]').forEach(b=>b.onclick=()=>{b.dataset.eventTimer==='reset'?resetEventTimer():toggleEventTimer()});document.querySelectorAll('[data-event-half]').forEach(b=>b.onclick=()=>{if(b.disabled)return;const nextHalf=b.dataset.eventHalf;if(state.eventHalf===nextHalf)return;if(!window.confirm(`Confirma a troca para o ${nextHalf==='1T'?'1º':'2º'} tempo da ocorrência?`))return;const wasRunning=!!state.eventTimerStartedAt;state.eventHalf=nextHalf;state.eventClockSeconds=0;stopEventTicker();state.eventTimerStartedAt=wasRunning?new Date().toISOString():null;saveLiveRuntimeState();render()});
  const fillEventPlayers=()=>{
    const team=document.querySelector('#eventTeam')?.value||'';
    const matchId=state.selectedMatch?.id;
    const lineupStatus=new Map(Object.entries(getCurrentSubstitutionStatusMap(matchId)));
    const ps=state.players.filter(p=>{
      if(String(p.team_id)!==String(team))return false;
      const status=lineupStatus.get(String(p.id));
      return status==='titular'||status==='reserva';
    }).sort((a,b)=>(Number(a.shirt_number)||999)-(Number(b.shirt_number)||999));
    const option=(p)=>{const n=matchShirtNumber(p.id,matchId);return `<option value="${p.id}">${n!==null&&n!==''?`Nº ${String(n).padStart(2,'0')} - `:''}${esc(p.full_name||p.name)} - ${esc(teamName(p.team_id))}</option>`};
    const titulares=ps.filter(p=>lineupStatus.get(String(p.id))==='titular');
    const reservas=ps.filter(p=>lineupStatus.get(String(p.id))==='reserva');
    const outEl=document.querySelector('#eventSubOut');
    const inEl=document.querySelector('#eventSubIn');
    if(outEl)outEl.innerHTML='<option value="">Selecione o atleta titular</option>'+titulares.map(option).join('');
    if(inEl)inEl.innerHTML='<option value="">Selecione o atleta reserva</option>'+reservas.map(option).join('');
    const normalEl=document.querySelector('#eventPlayer');
    if(normalEl)normalEl.innerHTML='<option value="">Selecione o atleta</option>'+ps.map(option).join('');
  };
  document.querySelector('#eventTeam')?.addEventListener('change',fillEventPlayers);fillEventPlayers();
  document.querySelectorAll('[data-event-type]').forEach(btn=>btn.onclick=()=>{if(btn.disabled)return;const type=btn.dataset.eventType;state.eventType=type;const sel=document.querySelector('#eventType');if(sel)sel.value=type;document.querySelectorAll('[data-event-type]').forEach(x=>x.classList.toggle('selected',x.dataset.eventType===type));const sub=document.querySelector('#substitutionPlayers'),normal=document.querySelector('#normalEventPlayer');const isSub=type==='substituicao';if(sub)sub.style.display=isSub?'grid':'none';if(normal)normal.style.display=isSub?'none':'block';fillEventPlayers()});
const eventButtons=[...document.querySelectorAll('[data-action="event"]')];eventButtons.slice(1).forEach(b=>b.remove());
  document.querySelectorAll('[data-action]').forEach(b=>b.onclick=async()=>{const a=b.dataset.action;if(a==='start1')await startHalf('1T');if(a==='start2')await startHalf('2T');if(a==='pause')await pause();if(a==='resetMatchClock')await resetMatchClock();if(a==='finish')await finishMatch();if(a==='event')await addEvent();if(a==='sub')await addSub();if(a==='saveLineup')await saveLineup();if(a==='saveScoreCorrection')await saveScoreCorrection()});document.querySelectorAll('[data-vote]').forEach(b=>b.onclick=()=>vote(b.dataset.vote));
  document.querySelectorAll('[data-copa-config]').forEach(b=>b.onclick=()=>openCopaConfig(b.dataset.copaConfig));document.querySelectorAll('[data-copa-eligibility-save]').forEach(b=>b.onclick=()=>saveCopaEligibility(b.dataset.copaEligibilitySave));
  document.querySelectorAll('[data-copa-submit]').forEach(b=>b.onclick=()=>submitCopaSelection(b.dataset.copaSubmit));
  document.querySelectorAll('input[name^="copa-"]').forEach(i=>i.onchange=()=>{const t=i.name.slice(5),checked=[...document.querySelectorAll(`input[name="copa-${t}"]:checked`)],n=checked.length,g=checked.filter(x=>x.dataset.copaGoalkeeper==='1').length,l=document.querySelector(`[data-copa-count="${t}"]`);if(i.checked&&i.dataset.copaGoalkeeper==='1'&&g>1){i.checked=false;toast('É permitido selecionar somente 1 goleiro por seleção.','error');return;}if(l)l.textContent=`${n} de 11 selecionados · ${g}/1 goleiro`;document.querySelector(`[data-copa-submit="${t}"]`)?.toggleAttribute('disabled',n!==11||g!==1)});document.querySelectorAll('[data-reopen-match]').forEach(b=>b.onclick=()=>reopenMatch(b.dataset.reopenMatch));document.querySelectorAll('[data-not-started]').forEach(b=>b.onclick=()=>markNotStarted(b.dataset.notStarted));document.querySelectorAll('[data-sponsor-new]').forEach(b=>b.onclick=()=>sponsorModal());document.querySelectorAll('[data-sponsor-edit]').forEach(b=>b.onclick=()=>sponsorModal(b.dataset.sponsorEdit));document.querySelectorAll('[data-sponsor-delete]').forEach(b=>b.onclick=()=>deleteSponsor(b.dataset.sponsorDelete));document.querySelectorAll('[data-media-new]').forEach(b=>b.onclick=()=>mediaModal());document.querySelectorAll('[data-media-delete]').forEach(b=>b.onclick=()=>deleteMedia(b.dataset.mediaDelete));document.querySelector('[data-public-media-submit]')?.addEventListener('click',submitPublicMedia);document.querySelectorAll('[data-media-approve]').forEach(b=>b.onclick=()=>moderateMedia(b.dataset.mediaApprove,true));document.querySelectorAll('[data-media-reject]').forEach(b=>b.onclick=()=>moderateMedia(b.dataset.mediaReject,false));document.querySelectorAll('[data-event-edit]').forEach(b=>b.onclick=()=>{state.editingEventId=b.dataset.eventEdit;render()});document.querySelectorAll('[data-event-delete]').forEach(b=>b.onclick=()=>deleteEvent(b.dataset.eventDelete));document.querySelectorAll('[data-event-save]').forEach(b=>b.onclick=()=>saveEventInline(b.dataset.eventSave));document.querySelectorAll('[data-event-update]').forEach(b=>b.onclick=()=>updateEvent(b.dataset.eventUpdate));document.querySelectorAll('[data-event-edit-cancel]').forEach(b=>b.onclick=()=>{state.editingEventId=null;render()});document.querySelectorAll('[data-public-vote]').forEach(b=>b.onclick=()=>submitPublicVote(b.dataset.publicVoteType,b.dataset.publicVote,b));document.querySelectorAll('[data-vote-search]').forEach(input=>{input.oninput=()=>{const type=input.dataset.voteSearch||'',q=String(input.value||'').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim(),list=document.querySelector(`[data-vote-list=\"${type}\"]`),empty=document.querySelector(`[data-vote-search-empty=\"${type}\"]`),rows=list?[...list.querySelectorAll('[data-public-vote]')]:[];let visible=0;rows.forEach(row=>{const hay=String(row.dataset.voteSearchText||'');const match=!q||hay.includes(q);row.dataset.searchHidden=match?'0':'1';if(match)visible++});if(empty)empty.hidden=visible>0||!q;};});document.querySelectorAll('[data-vote-search-clear]').forEach(btn=>btn.onclick=()=>{const input=document.querySelector(`[data-vote-search=\"${btn.dataset.voteSearchClear}\"]`);if(input){input.value='';input.dispatchEvent(new Event('input'));input.focus();}});document.querySelectorAll('[data-report]').forEach(b=>b.onclick=async()=>{state.reportType=b.dataset.report;state.reportMatchId=null;render();if(b.dataset.report==='sumula'&&state.matches.length){await loadReportMatch(state.matches[0].id)}});document.querySelector('#reportMatchSelect')?.addEventListener('change',e=>loadReportMatch(e.target.value));bindAthleteReportFilters();bindCartoesReportFilters();bindVoteBankColumnSorting();document.querySelector('[data-sponsor-save]')?.addEventListener('click',e=>saveSponsor(e.target.dataset.sponsorSave||''));document.querySelector('[data-media-save]')?.addEventListener('click',saveMedia);document.querySelector('[data-configure-competition]')?.addEventListener('click',openCompetitionConfig);document.querySelector('[data-report-print]')?.addEventListener('click',printCurrentReportV65);document.querySelector('[data-collection-print]')?.addEventListener('click',()=>printCopaCollectionV230());document.querySelector('[data-build-collection]')?.addEventListener('click',async e=>{const btn=e.currentTarget;btn.disabled=true;btn.textContent='Preparando coletânea...';const target=document.querySelector('#collectionBuildResult');try{const html=await buildCopaCollectionReport();if(target)target.innerHTML=html;btn.remove();document.querySelector('[data-collection-print]')?.addEventListener('click',printCopaCollectionV230);}catch(err){console.error('Falha ao montar coletânea:',err);btn.disabled=false;btn.textContent='Tentar novamente';if(target)target.innerHTML='<p class="error">Não foi possível montar a coletânea. Verifique os dados e tente novamente.</p>';toast('Falha ao montar coletânea: '+(err?.message||err),'error');}});document.querySelectorAll('[data-player-data]').forEach(b=>b.onclick=async()=>{const matchId=b.dataset.playerMatch;if(matchId&&String(state.selectedMatch?.id)!==String(matchId))await loadMatchDetails(matchId,false);playerDataModal(b.dataset.playerData)});document.querySelectorAll('[data-save-match-shirt]').forEach(b=>b.onclick=()=>saveMatchShirtNumber(b.dataset.saveMatchShirt));document.querySelectorAll('[data-lineup-present]').forEach(cb=>cb.onchange=()=>{const row=cb.closest('[data-player-row]');const btn=row?.querySelector('[data-lineup-status]');if(btn&&!cb.checked){btn.dataset.status='nao_compareceu';btn.textContent='Ausente';btn.className='statusbtn status-nao_compareceu';}else if(btn&&cb.checked&&btn.dataset.status==='nao_compareceu'){btn.dataset.status='reserva';btn.textContent='Reserva';btn.className='statusbtn status-reserva';}row?.classList.toggle('is-present',cb.checked);row?.classList.toggle('is-absent',!cb.checked);updateLineupCounts(row?.closest('.lineupteam'));state.lineupDirty=true});}

function moderatorEmail(username){return `${String(username||'').trim().toLowerCase().replace(/[^a-z0-9._-]/g,'')}@moderadores.ouroprata.local`}
async function moderatorSignup(){
  const username=document.querySelector('#moderatorUsername')?.value.trim()
  const password=document.querySelector('#moderatorPassword')?.value||''
  const confirm=document.querySelector('#moderatorPasswordConfirm')?.value||''
  if(!username||username.length<3)return toast('Informe um usuário com pelo menos 3 caracteres.','error')
  if(!/^[a-zA-Z0-9._-]+$/.test(username))return toast('O usuário deve conter apenas letras, números, ponto, hífen ou sublinhado.','error')
  if(password.length<6)return toast('A senha deve ter pelo menos 6 caracteres.','error')
  if(password!==confirm)return toast('As senhas não conferem.','error')
  const email=moderatorEmail(username)
  const auth=await supabase.auth.signUp({email,password})
  if(auth.error)return toast(auth.error.message,'error')
  const uid=auth.data.user?.id
  if(!uid)return toast('O cadastro foi iniciado, mas o usuário não foi retornado pelo Supabase.','error')
  const ins=await supabase.from('moderators').insert({user_id:uid,username,approved:false})
  if(ins.error)return toast(`Usuário criado, mas não foi possível registrar a solicitação: ${ins.error.message}`,'error')
  toast('Cadastro enviado. Aguarde a aprovação do administrador.','ok')
  if(auth.data.session)await load()
  render()
}
async function moderatorLogin(){
  const username=document.querySelector('#moderatorLoginUsername')?.value.trim()
  const password=document.querySelector('#moderatorLoginPassword')?.value||''
  if(!username||!password)return toast('Informe usuário e senha.','error')
  const res=await supabase.auth.signInWithPassword({email:moderatorEmail(username),password})
  if(res.error)return toast(res.error.message,'error')
  await load()
  if(!state.moderator)return toast('Usuário de moderador não encontrado.','error')
  if(!state.moderator.approved)return toast('Cadastro ainda não aprovado pelo administrador.','error')
  toast('Login de moderador realizado.','ok')
}
async function approveModerator(id){
  if(!isAdmin())return toast('Somente o administrador pode aprovar moderadores.','error')
  const res=await supabase.from('moderators').update({approved:true,approved_at:new Date().toISOString(),approved_by:state.session.user.id}).eq('id',id)
  if(res.error)return toast(res.error.message,'error')
  await loadModeratorData();render();toast('Moderador aprovado.','ok')
}
async function changeModeratorPassword(){
  if(!isModerator())return toast('Entre como moderador para alterar a senha.','error')
  const p=document.querySelector('#moderatorNewPassword')?.value||''
  const c=document.querySelector('#moderatorNewPasswordConfirm')?.value||''
  if(p.length<6)return toast('A nova senha deve ter pelo menos 6 caracteres.','error')
  if(p!==c)return toast('As senhas não conferem.','error')
  const res=await supabase.auth.updateUser({password:p})
  if(res.error)return toast(res.error.message,'error')
  document.querySelector('#moderatorPasswordModal')?.remove()
  toast('Senha alterada com sucesso.','ok')
}
function openModeratorPasswordModal(){
  if(!isModerator())return
  document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="moderatorPasswordModal"><div class="modalbox"><button class="close" data-close>×</button><div class="eyebrow">SEGURANÇA</div><h2>Alterar senha</h2><input id="moderatorNewPassword" type="password" placeholder="Nova senha"><input id="moderatorNewPasswordConfirm" type="password" placeholder="Confirmar nova senha"><button class="primary wide" data-moderator-save-password>💾 Alterar / Salvar senha</button></div></div>`)
}
function moderatorsView(){
  const logged=!!state.session
  const own=state.moderator
  const admin=isAdmin()
  const status=own?(own.approved?'APROVADO':'AGUARDANDO APROVAÇÃO'):''
  const pending=state.moderatorRequests.filter(x=>!x.approved)
  return `<section class="panel moderator-panel">
    <div class="panelhead"><div><h2>🛡️ Moderadores</h2><p class="muted">Cadastro e controle de acesso dos moderadores da Central ao vivo.</p></div></div>
    ${own?`<div class="moderator-status ${own.approved?'approved':'pending'}"><b>${esc(own.username)}</b><span>${status}</span>${own.approved?`<button class="secondary" data-moderator-password>🔑 Alterar / Salvar senha</button>`:''}</div>`:''}
    ${!own&&!admin?`<div class="moderator-grid">
      <div class="moderator-card"><h3>Cadastro de moderador</h3><p class="muted">Informe somente usuário e senha. O acesso dependerá da aprovação do administrador.</p><input id="moderatorUsername" placeholder="Usuário"><input id="moderatorPassword" type="password" placeholder="Senha"><input id="moderatorPasswordConfirm" type="password" placeholder="Confirmar senha"><button class="primary wide" data-moderator-signup>Solicitar cadastro</button></div>
      <div class="moderator-card"><h3>Entrar como moderador</h3><p class="muted">Use o usuário e a senha já aprovados.</p><input id="moderatorLoginUsername" placeholder="Usuário"><input id="moderatorLoginPassword" type="password" placeholder="Senha"><button class="secondary wide" data-moderator-login>Entrar</button></div>
    </div>`:''}
    ${admin?`<div class="panel"><div class="panelhead"><div><h3>Aprovação de moderadores</h3><span class="muted">${pending.length} pendente(s)</span></div></div>
      ${state.moderatorRequests.length?`<div class="tablewrap"><table><tr><th>Usuário</th><th>Cadastro</th><th>Status</th><th>Ação</th></tr>${state.moderatorRequests.map(x=>`<tr><td><b>${esc(x.username)}</b></td><td>${fmtDate(x.criado_em)}</td><td>${x.approved?'APROVADO':'PENDENTE'}</td><td>${x.approved?'—':`<button class="smallbtn primary" data-moderator-approve="${x.id}">✅ Aprovar</button>`}</td></tr>`).join('')}</table></div>`:'<div class="empty">Nenhum cadastro de moderador.</div>'}
    </div>`:''}
    ${logged&&own?.approved?`<div class="notice">🔒 <b>Permissão do moderador:</b> pode alterar somente os dados da aba <b>Ao vivo</b>. As demais abas permanecem somente para consulta. Após o encerramento da partida, as alterações ficam bloqueadas.</div>`:''}
    ${!logged?'<div class="notice">Faça o cadastro ou entre como moderador nesta tela.</div>':''}
  </section>`
}

function openUserMenu(){document.body.insertAdjacentHTML('beforeend',`<div class="modal" id="userModal"><div class="modalbox"><button class="close" data-close>×</button><div class="eyebrow">USUÁRIO</div><h2>${esc(state.profile?.full_name||state.session.user.email)}</h2><p>Perfil: <b>${roleLabel(state.profile?.role)}</b></p><button class="danger wide" id="logoutBtn">Sair</button></div></div>`);document.querySelector('#logoutBtn').onclick=logout}
document.addEventListener('click',async e=>{
  const t=e.target.closest('button,a');
  if(!t)return;
  if(t.matches('[data-athlete-consult]')){athleteConsultModal();return}
  if(t.matches('[data-athlete-inscritos]')){athleteInscritosModal();return}
  if(t.matches('[data-player-export]')){await openPlayerExportModal();return}
  if(t.matches('[data-export-check-all]')){document.querySelectorAll('[data-export-player]').forEach(x=>x.checked=true);return}
  if(t.matches('[data-export-uncheck-all]')){document.querySelectorAll('[data-export-player]').forEach(x=>x.checked=false);return}
  if(t.matches('[data-export-players]')){await exportSelectedPlayers();return}
  if(t.matches('[data-close]')){if(t.closest('#playerExportModal')?.querySelector('[data-export-players]')?.disabled)return;t.closest('.modal')?.remove();return}
  if(t.matches('[data-auth-submit]')){await authSubmit();return}
  if(t.matches('[data-moderator-signup]')){await moderatorSignup();return}
  if(t.matches('[data-moderator-login]')){await moderatorLogin();return}
  if(t.matches('[data-moderator-approve]')){await approveModerator(t.dataset.moderatorApprove);return}
  if(t.matches('[data-moderator-password]')){openModeratorPasswordModal();return}
  if(t.matches('[data-moderator-save-password]')){await changeModeratorPassword();return}
  if(t.matches('[data-save-competition]')){await saveCompetition(t.dataset.saveCompetition||'');return}
  if(t.matches('[data-copa-save]')){e.preventDefault();await saveCopaConfig(t.dataset.copaSave);return}
  if(t.matches('[data-copa-reset]')){e.preventDefault();await resetCopaSelectionVotes();return}
  if(t.matches('[data-match-voting-config]')){openMatchVotingConfig(t.dataset.matchVotingConfig);return}
  if(t.matches('[data-match-voting-save]')){await saveMatchVotingConfig(t.dataset.matchVotingSave);return}
  if(t.matches('[data-match-voting-reset]')){await resetMatchVotes(t.dataset.matchVotingReset);return}
  if(t.matches('[data-match-vote]')){await submitMatchPublicVote(t.dataset.matchVote,t.dataset.matchVoteTeam);return}
  if(t.matches('[data-match-admin-vote]')){await submitMatchAdminVote(t.dataset.matchAdminVote,t.dataset.matchAdminVoteTeam);return}
  if(t.matches('[data-voting-config]')){openVotingConfig();return}
  if(t.matches('[data-voting-config-save]')){await saveVotingConfig();return}
  if(t.matches('[data-voting-reset]')){await resetPublicVoting();return}
  if(t.matches('[data-db-refresh]')){await loadCompetitionData();render();toast('Banco de dados atualizado.','ok');return}
  if(t.matches('[data-db-export]')){await exportDatabaseSnapshot();return}
  if(t.matches('[data-db-tab]')){const tab=t.dataset.dbTab;let target=''+tab,rt=null;if(tab==='votacao_final'||tab==='votos_partidas'||tab==='votos_atletas'){target='relatorios';rt=tab}else if(tab==='sumula'){target='relatorios';rt='sumula'}else if(tab==='cartoes'){target='relatorios';rt='cartoes'}if(!(await navigateFromLive(target,rt)))return;return}
  if(t.matches('[data-finance-print]')){e.preventDefault();printFinanceReports();return}
  if(t.matches('[data-finance-categories]')){financeCategoriesModal();return}
  if(t.matches('[data-fin-cat-add]')){await saveFinanceCategory();return}
  if(t.matches('[data-fin-cat-edit]')){await editFinanceCategory(t.dataset.finCatEdit);return}
  if(t.matches('[data-fin-cat-delete]')){await deleteFinanceCategory(t.dataset.finCatDelete);return}
  if(t.matches('[data-finance-new]')){financeModal();return}
  if(t.matches('[data-finance-edit]')){financeModal(t.dataset.financeEdit);return}
  if(t.matches('[data-finance-save]')){await saveFinanceEntry(t.dataset.financeSave||'');return}
  if(t.matches('[data-finance-delete]')){await deleteFinanceEntry(t.dataset.financeDelete);return}
  if(t.matches('[data-sponsor-save]')){await saveSponsor(t.dataset.sponsorSave||'');return}
  if(t.matches('[data-media-save]')){await saveMedia();return}if(t.matches('[data-public-media-submit]')){await submitPublicMedia();return}
  if(t.matches('[data-save-match-shirt]')){e.preventDefault();await saveMatchShirtNumber(t.dataset.saveMatchShirt);return}
  if(t.matches('[data-open-match]')){e.preventDefault();e.stopPropagation();await openMatchFromButton(t.dataset.openMatch);return}
  if(t.matches('[data-clock-adjust]')){await adjustClock(Number(t.dataset.clockAdjust)||0);return}
  if(t.matches('[data-phase-add]')){const list=document.querySelector('#phaseList');if(list)list.insertAdjacentHTML('beforeend',phaseRow({name:'',type:'classificatoria'},document.querySelectorAll('[data-phase-row]').length));return}
  if(t.matches('[data-phase-remove]')){t.closest('[data-phase-row]')?.remove();return}
  if(t.matches('[data-phase-save]')){await saveCompetitionConfig();return}
  if(t.matches('[data-generate-groups]')){openGroupGamesModal();return}
  if(t.matches('[data-open-match-agenda]')){openMatchAgenda();return}
  if(t.matches('[data-agenda-save]')){await saveAgendaDate(t.dataset.agendaSave);return}
  if(t.matches('[data-generate-groups-confirm]')){await generateGroupGames();return}
  if(t.matches('[data-new-phase]')){openPhaseModal();return}
  if(t.matches('[data-phase-create]')){await createPhaseGames();return}
  if(t.matches('[data-lineup-status]')){lineupStatusModal(t.dataset.lineupStatus);return}
  if(t.matches('[data-lineup-choice]')){
    const id=t.dataset.lineupChoice;
    const st=t.dataset.status;
    const btn=document.querySelector(`[data-lineup-status="${id}"]`);
    if(btn){
      btn.dataset.status=st;
      btn.textContent=lineupStatusLabel(st);
      btn.className=`statusbtn ${st==='suspenso'?'status-suspenso':st==='titular'?'status-titular':st==='nao_compareceu'?'status-nao_compareceu':'status-reserva'}`;
      const row=btn.closest('[data-player-row]');
      row?.classList.toggle('is-suspended',st==='suspenso');
      row?.classList.toggle('is-absent',st==='nao_compareceu'||st==='suspenso');
      row?.classList.toggle('is-present',st==='titular'||st==='reserva');
      const cb=row?.querySelector('[data-lineup-present]');
      if(cb){
        cb.checked=st==='titular'||st==='reserva';
        cb.disabled=st==='suspenso'||!canLiveOperate()||state.selectedMatch?.status==='encerrado';
      }
      updateLineupCounts(btn.closest('.lineupteam'));
      state.lineupDirty=true;
    }
    document.querySelector('#lineupStatusModal')?.remove();
    return;
  }
  if(t.matches('[data-score-inc]')){await adjustScore(t.dataset.scoreInc,1);return}
  if(t.matches('[data-score-dec]')){await adjustScore(t.dataset.scoreDec,-1);return}
  if(t.matches('[data-minute-adjust]')){await adjustMinute(Number(t.dataset.minuteAdjust));return}
  if(t.matches('[data-classification]')){const target=t.dataset.classification==='grupo'?'grupos':'classificacao';if(!(await navigateFromLive(target,null)))return;return}
  if(t.matches('[data-toggle-auth]')){state.authMode=state.authMode==='login'?'signup':'login';document.querySelector('#authModal')?.remove();openAuth();return}
});

document.addEventListener('change',async e=>{
  if(e.target?.matches('#phaseType')){
    const format=document.querySelector('#phaseFormat');
    const type=e.target.value;
    const wanted={quartas:'general_1_8',semifinal:'winners_qf_13_24',final:'winner_semi'}[type];
    if(format&&wanted)format.value=wanted;
  }
  const t=e.target;
  if(t.matches('[data-player-export-source]') || t.matches('[data-player-export-competition]')) await loadPlayerExportTeams();
});

supabase.auth.onAuthStateChange(async()=>{setTimeout(load,0)})
subscribe()
load()


/* OURO E PRATA V44 — estilos da votação por partida */
function ensureMatchVotingStylesV43(){
 if(document.getElementById('matchVotingStylesV46'))return;
 const st=document.createElement('style');st.id='matchVotingStylesV46';st.textContent=`
 .match-voting-list{display:grid;gap:16px}.match-voting-card{border:1px solid var(--line,#dce7e1);border-radius:12px;padding:16px;background:#fff}
 .match-voting-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}.match-voting-head h3{margin:0 0 5px}
 .match-voting-teams{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:12px}
 .match-vote-team{border:1px solid #e0e8e3;border-radius:10px;padding:12px;background:#f8fbf9;min-width:0}
 .match-vote-team h4{margin:0 0 10px}.match-vote-player{display:flex;align-items:center;gap:8px;padding:7px 4px;border-bottom:1px solid #e7eee9;font-size:14px}
 .match-vote-player input{width:auto;flex-shrink:0}.match-vote-player>span{flex:1}.match-vote-team button{margin-top:10px;width:100%}
 .match-vote-count{font-size:12px;white-space:nowrap;color:var(--muted,#64748b)}.match-vote-total{font-size:12px;font-weight:500;margin-left:6px;color:var(--muted,#64748b)}
 @media(max-width:700px){.match-voting-teams{grid-template-columns:1fr}.match-voting-card{padding:11px}}
 `;document.head.appendChild(st);
}
ensureMatchVotingStylesV43();
