import { DeviceDns } from "@deltatv/ui/EmergencyDns";
import { useDeviceBulkActions } from "../shared/useDeviceBulkActions.jsx";
import Modal from "@deltatv/ui/Dialog";
import { useBulkRemoval } from "../shared/useBulkRemoval.jsx";
import ConnectionAudit from "./ConnectionAudit.jsx";
import TvListsModal from "./TvListsModal.jsx";
import React,{useCallback,useEffect,useState} from "react";
import {api} from "./api.js";
const BASE="/content-partner";
const MODES={legacy:"Contrato anterior (sem consumo)",credits:"Créditos por ativação",fixed_unlimited:"Mensalidade fixa · ilimitadas",fixed_limited:"Mensalidade fixa · limite contratado"};
export const fmt=(n)=>new Intl.NumberFormat("pt-BR").format(Number(n)||0);
const money=(c)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format((Number(c)||0)/100);
export function CommercialOverview(){
 const [data,setData]=useState(null),[plan,setPlan]=useState(null),[error,setError]=useState("");
 const load=useCallback(()=>Promise.all([api(BASE+"/commercial"),api(BASE+"/service-plan")]).then(([d,p])=>{setData(d);setPlan(p);setError("")}).catch(e=>setError(e.message)),[]);
 useEffect(()=>{void load()},[load]);
 return <div className="panel commerce"><div className="panelhead"><div><h2>Contrato e licenças</h2><p>Condições definidas pela administração da Delta TV</p></div><button className="outline" onClick={load}>Atualizar</button></div>
  {error&&<div className="alert">{error}</div>}
  {!data?<div className="empty">Carregando condições comerciais…</div>:<>
   <div className="commercial-stats">
    {[ ["Ativações em uso",fmt(data.activeDevices)], ["Créditos na carteira",fmt(data.creditBalance)], ["Alocados nos códigos",fmt(data.availableCodeCredits)], ["Créditos consumidos",fmt(data.spentCredits)] ].map(([l,n])=><div className="commercial-stat" key={l}><small>{l}</small><b>{n}</b></div>)}
   </div><div className="commercial-info"><b>Plano de recursos:</b> {plan?.features?.label||"—"} · {plan?.features?.maxServers == null ? "URLs ilimitadas" : `${plan.features.maxServers} URL(s)`} por código · Failover {plan?.features?.autoFailover?"incluído":"não incluído"}</div>
   <div className="commercial-info"><b>Modalidade comercial:</b> {MODES[data.terms.mode]||data.terms.mode}</div>
   {(data.terms.mode==="credits"||data.terms.mode==="fixed_limited")&&<div className="commercial-info"><b>Licenças/ativações restantes:</b> {fmt(data.remainingActivations)}</div>}
   {data.terms.mode==="fixed_limited"&&<div className="commercial-info"><b>Limite de ativações:</b> {fmt(data.terms.activationLimit)} · Restantes: {fmt(data.remainingActivations)}</div>}
   {data.terms.mode.startsWith("fixed_")&&<div className="commercial-info"><b>Mensalidade negociada:</b> {money(data.terms.fixedFeeCents)}</div>}
   {data.terms.mode==="credits"&&<div className="commercial-info"><b>Créditos por nova ativação:</b> {data.terms.creditsPerActivation}. Faça a reserva no código antes de ativar clientes.</div>}
   <div className="commercial-info"><b>Licença:</b> {data.terms.licensePolicy==="partner_only"?"Vinculada à parceria — perder o vínculo remove o acesso desta ativação":"Política padrão"}</div>
   <p className="hint">Licenças e ativações de outras parcerias ou licenças independentes não são afetadas por este contrato.</p>
  </>}</div>
}
export function PartnerDevices(){
 const [auditId,setAuditId]=useState(null);
 const [dnsMac,setDnsMac]=useState(null);
 const [listsFor,setListsFor]=useState(null);
 const [loading,setLoading]=useState(true);
 const [showRemoved,setShowRemoved]=useState(false),[hiddenIds,setHiddenIds]=useState([]);
 const [q,setQ]=useState(""),[page,setPage]=useState(1),[data,setData]=useState({data:[],meta:{total:0,totalPages:1}}),[error,setError]=useState(""),[busy,setBusy]=useState(null),[tick,setTick]=useState(0);
 useEffect(()=>{let cancelled=false;const timer=setTimeout(()=>{setLoading(true);api(BASE+"/devices",{query:{q,page,pageSize:20,showRemoved:String(showRemoved)}}).then(r=>{if(!cancelled){setData(r);setError("")}}).catch(e=>{if(!cancelled)setError(e.message)}).finally(()=>{if(!cancelled)setLoading(false)})},250);return()=>{cancelled=true;clearTimeout(timer)}},[q,page,tick,showRemoved]);
 // Atualiza apenas a lista aberta; não cria uma consulta por TV.
 useEffect(()=>{if(auditId)return;const timer=setInterval(()=>{if(!document.hidden)setTick(x=>x+1)},20000);return()=>clearInterval(timer)},[auditId]);
 const bulk = useDeviceBulkActions({
   Modal, rows: data.data, scope: JSON.stringify([q,page,showRemoved]), loading,
   request: (action,body) => api(`${BASE}/devices/bulk-${action}`,{method:"POST",body}),
   onOptimistic: ids => setHiddenIds(old => [...old,...ids]),
   refresh: () => setTick(n => n+1),
 });
 const exclude=async d=>{
   const confirmMac=window.prompt(`Para excluir o vínculo de ${d.mac}, digite exatamente o MAC:`);
   if(confirmMac !== d.mac)return;
   const reason=window.prompt("Motivo obrigatório (mínimo 3 caracteres):");
   if(!reason||reason.trim().length<3)return;
   setBusy(d.id);try{await api(`${BASE}/devices/${d.id}`,{method:"DELETE",body:{confirmMac,reason}});setHiddenIds(old=>[...old,d.id]);setTick(n=>n+1)}catch(e){setError(e.message)}finally{setBusy(null)};
 };
 const unlink=async d=>{
  if(!window.confirm(`Desvincular ${d.mac} da sua parceria? O acesso desta lista será encerrado e as credenciais apagadas. Não há reembolso automático de créditos.`))return;
  const reason=window.prompt("Motivo do desvínculo (obrigatório):", "Cliente saiu da parceria");if(!reason||reason.trim().length<3)return;
  setBusy(d.id);try{await api(`${BASE}/devices/${d.id}/revoke`,{method:"POST",body:{reason}});setHiddenIds(old=>[...old,d.id]);setTick(n=>n+1)}catch(e){setError(e.message)}finally{setBusy(null)};
 };
 return <section className="delta-tv-list">{dnsMac&&<Modal title={`DNS da TV ${dnsMac}`} onClose={()=>setDnsMac(null)} wide><DeviceDns api={api} base={`${BASE}/emergency-dns`} initialMac={dnsMac} onBack={()=>setDnsMac(null)}/></Modal>}{listsFor&&<TvListsModal device={listsFor.device} focus={listsFor.focus} onClose={()=>setListsFor(null)} onChanged={()=>setTick(n=>n+1)}/>}{auditId&&<ConnectionAudit path={`${BASE}/devices/${auditId}/connection-audit`} onClose={()=>setAuditId(null)}/>}<div className="heading"><p>Consulte as ativações da sua parceria. Use a pesquisa para localizar um dispositivo pelo MAC.</p><input className="search" placeholder="Buscar MAC" value={q} onChange={e=>{setQ(e.target.value);setPage(1)}}/></div>
  <label><input type="checkbox" checked={showRemoved} onChange={e=>{setHiddenIds([]);setShowRemoved(e.target.checked);setPage(1)}}/> Mostrar removidos</label>
  <p>Desvincular mantém a TV cadastrada; excluir remove definitivamente somente o vínculo da sua parceria.</p>
  {bulk.toolbar}
  {error&&<div className="alert">{error}</div>}
  {loading&&<p role="status">Carregando…</p>}<div className="device-list">{data.data.filter(d=>!hiddenIds.includes(d.id)).map(d=><article className="device-row" key={d.id}>
   <div className="device-top"><b className="mono break">{bulk.pick(d)}{d.mac}</b><span className={`pill ${d.status==="active"?"healthy":d.status==="blocked"?"suspect":"down"}`}>{{active:"Ativo",blocked:"Bloqueado",revoked:"Removido"}[d.status]||"Indisponível"}</span></div>
   {d.live?.online && <div className="device-meta"><div><small>IP observado</small><strong>{d.live.ip || 'Indisponível'}</strong></div><div><small>Assistindo agora</small><strong>{d.live.playback?.title || 'Sem reprodução ativa'}</strong></div></div>}
   <div className="device-meta"><div><small>Código</small><strong>{d.code||"Não informado"}</strong></div><div><small>Ativado em</small><strong>{new Date(d.activatedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</strong></div><div><small>Origem da licença</small><strong>{d.licenseSource==="reseller_stock"?"Estoque de revenda":"Parceria"}</strong></div></div>
   {d.status==="active"&&<button className="outline device-action" onClick={()=>setDnsMac(d.mac)}>Trocar DNS desta TV</button>}
   {d.status!=="revoked"&&<button className="primary device-action" onClick={()=>setListsFor({device:d,focus:"add"})}>Adicionar lista</button>}
   {d.status!=="revoked"&&<button className="outline device-action" onClick={()=>setListsFor({device:d,focus:"remove"})}>Excluir lista</button>}
   <button className="outline device-action" onClick={()=>setAuditId(d.id)}>Conexão / URL</button>
   {d.status!=="revoked"&&<button className="outline device-action" disabled={busy===d.id} onClick={()=>unlink(d)}>{busy===d.id?"Processando…":"Desvincular desta parceria"}</button>}
   <button className="outline device-action" disabled={busy===d.id} onClick={()=>exclude(d)}>Excluir vínculo</button>
  </article>)}{!loading&&!data.data.length&&<div className="empty">Nenhum dispositivo encontrado.</div>}</div>
  <div className="pagination"><span>{fmt(data.meta.total)} registro(s) · Página {page}/{data.meta.totalPages}</span><div><button className="outline" disabled={page<=1} onClick={()=>setPage(x=>x-1)}>Anterior</button><button className="outline" disabled={page>=data.meta.totalPages} onClick={()=>setPage(x=>x+1)}>Próxima</button></div></div>
 </section>;
}
export function CreditAllocationModal({code,onClose,onSaved}){
 const [quantity,setQuantity]=useState(1),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function save(e){e.preventDefault();setBusy(true);setError("");try{await api(`${BASE}/codes/${code.id}/credits`,{method:"POST",body:{quantity:Number(quantity)}});onSaved();}catch(e){setError(e.message)}finally{setBusy(false)}}
 return <div className="overlay" onClick={onClose}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={save}>
 <div className="between"><h2>Créditos · {code.code}</h2><button type="button" className="close" onClick={onClose}>×</button></div>
 <p className="modalhelp">Aloque créditos da carteira a este código. Digite um valor negativo para devolver somente créditos não utilizados à carteira.</p>
 <div className="commercial-info">Disponíveis neste código: <b>{code.credits?.available||0}</b> · Consumidos: {code.credits?.spent||0}</div>
 <label className="label">Quantidade (+ alocar / − devolver)</label><input required type="number" min="-100000" max="100000" step="1" value={quantity} onChange={e=>setQuantity(e.target.value)}/>
 {error&&<div className="alert">{error}</div>}
 <div className="modalfoot"><button type="button" className="outline" onClick={onClose}>Cancelar</button><button className="primary" disabled={busy||!Number(quantity)}>{busy?"Salvando…":"Confirmar"}</button></div>
 </form></div>;
}
