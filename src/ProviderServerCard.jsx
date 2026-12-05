import React, { useEffect, useRef, useState } from "react";
import "./provider-server-card.css";

const decimal = new Intl.NumberFormat("pt-BR", {maximumFractionDigits: 2});
const percent = new Intl.NumberFormat("pt-BR", {minimumFractionDigits: 2, maximumFractionDigits: 2});
const clock = new Intl.DateTimeFormat("pt-BR", {timeStyle: "medium"});
const date = new Intl.DateTimeFormat("pt-BR", {dateStyle: "short", timeStyle: "medium"});
const periods = [["24h","24 h"], ["7d","7 d"], ["30d","30 d"]];
const tones = {healthy:"Saudável", degraded:"Degradado", down:"Fora do ar", unknown:"Sem dados", paused:"Pausado", loading:"Carregando"};
const paths = {
  server:"M5 3h14v7H5z M5 14h14v7H5z M8 6.5h1 M8 17.5h1 M12 6.5h4 M12 17.5h4",
  healthy:"m5 12 4 4L19 6", degraded:"M12 4 2 20h20z M12 9v4 M12 16v1",
  down:"m6 6 12 12 M18 6 6 18", paused:"M8 5v14 M16 5v14", unknown:"M5 12h14",
  loading:"M12 4v8l5 2", more:"M12 5h.01 M12 12h.01 M12 19h.01",
  external:"M13 4h7v7 M20 4 10 14 M10 5H5v14h14v-5",
  trash:"M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7",
  history:"M3 5v5h5 M4 9a8 8 0 1 1 0 7 M12 7v5l3 2",
};
function Glyph({name,size=16}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{name==="more"?[5,12,19].map(y=><circle key={y} cx="12" cy={y} r="1.5" fill="currentColor" stroke="none"/>):<path d={paths[name]}/>}</svg>;
}
function elapsed(stamp) {
  const minutes = Math.max(0, Math.floor((Date.now()-new Date(stamp).getTime())/60000));
  if (minutes < 1) return "há instantes";
  if (minutes < 60) return "há "+minutes+" min";
  if (minutes < 1440) return "há "+Math.floor(minutes/60)+" h";
  return "há "+Math.floor(minutes/1440)+" d";
}
function Metric({label,ms,at,hint,chip,tone,loading}) {
  return <div className="psc-metric">
    <div className="psc-mhead"><span>{label}</span>{chip && <small className={'psc-code '+tone} title={chip}>{chip}</small>}</div>
    <strong className={loading?"psc-skeleton":""}>{loading?"　":ms==null?"—":<>{decimal.format(ms)} <em>ms</em></>}</strong>
    <small title={hint}>{at?"às "+clock.format(new Date(at)):"Sem medição"}{hint && <span> · {hint}</span>}</small>
  </div>;
}
export default function ProviderServerCard({server={},sample,autoPriority,monitorEnabled=true,loading=false,onHistory,onEdit,onDelete}) {
  const h=server.health || {};
  const waiting=loading || h.state==="checking";
  const partial=periods.some(([key])=>server.availability?.[key]?.percent!=null && Number(server.availability[key].percent)<99.9);
  let state="unknown";
  if (waiting) state="loading";
  else if (!monitorEnabled || (server.status && server.status!=="active")) state="paused";
  else if (h.state==="down") state="down";
  else if (["slow","suspect"].includes(h.state) || (h.state==="healthy" && partial)) state="degraded";
  else if (h.state==="healthy") state="healthy";
  const previous=useRef(state);
  const [observed,setObserved]=useState(null);
  useEffect(()=>{
    if (state==="down" && ["healthy","degraded"].includes(previous.current)) setObserved(Date.now());
    else if (state!=="down") setObserved(null);
    previous.current=state;
  },[state]);
  const [open,setOpen]=useState(false);
  const menu=useRef(null), trigger=useRef(null), action=useRef(null);
  useEffect(()=>{
    if (!open) return;
    action.current?.focus();
    const outside=e=>{if (!menu.current?.contains(e.target)) setOpen(false);};
    document.addEventListener("pointerdown",outside);
    return ()=>document.removeEventListener("pointerdown",outside);
  },[open]);
  const code=sample?.httpStatus;
  const error=sample?.httpError || h.lastError;
  const chip=code?"HTTP "+code:sample?.httpError?(/time.?out|tempo/i.test(sample.httpError)?"Timeout":"Erro HTTP"):null;
  const detail=state==="down" ? [observed?"Fora do ar "+elapsed(observed):"Fora do ar", !observed && h.lastGoodAt?"último OK "+elapsed(h.lastGoodAt):null,error||chip].filter(Boolean).join(" · ") : null;
  const href=/^https?:\/\//i.test(server.baseUrl||"")?server.baseUrl:null;
  const avg=sample?.httpMs==null && h.latencyMs!=null;
  return <div className="psc-host"><article className="psc" data-state={state} aria-busy={waiting}>
    <header className="psc-top">
      <div className="psc-server-icon"><Glyph name="server" size={20}/></div>
      <div className="psc-identity"><h3 title={server.name}>{server.name||"Servidor"}</h3>
        {href?<a href={href} target="_blank" rel="noopener noreferrer" title={href} aria-label={"Abrir "+href}><span>{href}</span><Glyph name="external" size={13}/></a>:<small>{server.baseUrl||"—"}</small>}</div>
      <span className="psc-status" aria-label={"Status: "+tones[state].toLocaleLowerCase("pt-BR")}><Glyph name={state} size={13}/>{tones[state]}</span>
      <div className="psc-menu" ref={menu} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false);}} onKeyDown={e=>{
        if (e.key==="Escape") {e.preventDefault();setOpen(false);trigger.current.focus();}
        if (["ArrowDown","ArrowUp","End","Home"].includes(e.key)) {e.preventDefault();setOpen(true);action.current?.focus();}
      }}>
        <button type="button" className="psc-trigger" aria-haspopup="menu" aria-expanded={open} aria-label={"Ações de "+(server.name||"servidor")} disabled={loading} ref={trigger} onClick={()=>setOpen(!open)}><Glyph name="more" size={20}/></button>
        {open && <div role="menu" aria-label="Ações do servidor" className="psc-pop"><button type="button" role="menuitem" ref={action} onClick={()=>{setOpen(false);trigger.current.focus();onDelete();}}><Glyph name="trash"/>Excluir servidor</button></div>}
      </div>
    </header>
    <div className="psc-metrics">
      <Metric label="Ping ICMP" ms={sample?.pingMs} at={sample?.pingAt} hint={sample?.pingAt && sample?.pingMs==null?"sem resposta":null} loading={waiting}/>
      <Metric label="Resposta HTTP" ms={sample?.httpMs??h.latencyMs} at={sample?.httpAt||h.lastCheckedAt} chip={chip} tone={code>=200&&code<300?"good":code>=300&&code<500?"warn":"bad"} hint={[avg?"média":null,sample?.queueMs>=250?"fila "+decimal.format(sample.queueMs)+" ms":null].filter(Boolean).join(" · ")} loading={waiting}/>
    </div>
    <section className="psc-uptime" aria-label="Disponibilidade HTTP"><h4>Disponibilidade HTTP</h4><div>{periods.map(([key,label])=>{
      const a=server.availability?.[key], p=a?.percent;
      return <div key={key}><span>{label}</span><b className={waiting?"psc-skeleton":p==null?"":p>=99.9?"good":p>=99?"warn":"bad"}>{waiting?"　":p==null?"—":percent.format(p)+"%"}</b><small>{a?.samples==null?"Sem amostras":decimal.format(a.samples)+(Number(a.samples)===1?" teste":" testes")}</small></div>;
    })}</div></section>
    <div className="psc-priorities"><span title="Ordem definida no cadastro. Menor número tem preferência.">Configurada: <b>{server.priority??"—"}</b></span><span title="Posição efetiva entre os servidores, considerando o modo de prioridade.">Tempo real: <b>{server.effectivePriority?"#"+server.effectivePriority:"—"}</b> · {autoPriority?"automática":"manual"}</span></div>
    <footer><div className="psc-note" title={detail||error||undefined}>{detail||error||""}</div>
      <small className="psc-check" title={h.lastCheckedAt?date.format(new Date(h.lastCheckedAt)).replace(",",""):"Sem registro"}>Última verificação: {h.lastCheckedAt?elapsed(h.lastCheckedAt):"—"}</small>
      <div className="psc-actions">{onHistory&&<button type="button" className="psc-primary" onClick={onHistory} disabled={loading}><Glyph name="history"/>Histórico de quedas</button>}<button type="button" onClick={onEdit} disabled={loading}>Editar</button></div>
    </footer>
  </article></div>;
}
