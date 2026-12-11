import React, { useCallback, useEffect, useRef, useState } from "react";
import Modal from "@deltatv/ui/Dialog";
import { api } from "./api.js";

const BASE = "/content-partner";
const STATE = {
  configured_partner: "Parceria configurada", configured_playlist: "Lista própria configurada",
  awaiting_configuration: "Aguardando configuração", session_required: "Ativado (aguardando a TV reconectar)",
  deactivated: "Desativado (sem lista)", disabled: "Bloqueado", expired: "Expirado", error: "Serviço do provedor indisponível",
};
const tone = (l) => (l.configured && l.allowed ? "healthy" : l.status === "expired" || l.status === "disabled" || l.status === "error" ? "down" : "suspect");

/**
 * Listas de uma TV a partir de um item de "Minhas TVs": ver, EXCLUIR e ADICIONAR listas da própria parceria.
 * O servidor só devolve/altera as listas deste parceiro (partnerId vem do token) e só aceita código dele.
 */
export default function TvListsModal({ device, onClose, onChanged, focus = "add" }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ code: "", username: "", password: "" });
  const path = `${BASE}/devices/${device.id}`;
  const addRef = useRef(null);

  const load = useCallback(async () => {
    try { setState(await api(`${path}/lists`)); setError(""); } catch (e) { setError(e.message); }
  }, [path]);
  useEffect(() => { void load(); }, [load]);
  // "Adicionar lista" abre já no formulário (rola até ele e foca o primeiro campo).
  useEffect(() => {
    if (state && focus === "add" && addRef.current) {
      addRef.current.scrollIntoView({ block: "start" });
      addRef.current.querySelector("input")?.focus();
    }
  }, [state, focus]);

  const remove = async (list) => {
    if (!window.confirm(`Excluir a lista “${list.listName || "sem nome"}” da TV ${state.mac}? As listas de outros parceiros continuam. A lista também deixa de aparecer no aplicativo da TV.`)) return;
    const reason = window.prompt("Motivo da exclusão (mínimo 3 caracteres):", "Lista removida pelo parceiro");
    if (!reason || reason.trim().length < 3) return;
    setBusy(true); setNotice("");
    try {
      const r = await api(`${path}/remove-list`, { method: "POST", body: { reason: reason.trim(), activationId: list.activationId } });
      if (r?.removed === false) setError(r.message || "Nada a excluir."); else { setError(""); setNotice("Lista excluída."); }
      await load(); onChanged?.();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const add = async (e) => {
    e.preventDefault();
    if (!window.confirm(`Adicionar esta lista à TV ${state.mac}? Se o código já estiver nesta TV, o acesso dele é atualizado. A alteração fica registrada em seu nome.`)) return;
    setBusy(true); setNotice("");
    try {
      await api(`${path}/add-list`, { method: "POST", body: { configuration: { mode: "partner", confirm: true, code: f.code.trim(), username: f.username.trim(), password: f.password } } });
      setF({ code: "", username: "", password: "" }); setError(""); setNotice("Lista adicionada.");
      await load(); onChanged?.();
    } catch (err) { setError(err.message); setF((x) => ({ ...x, password: "" })); } finally { setBusy(false); }
  };

  return (
    <Modal title={`Listas da TV ${state?.mac || device.mac || ""}`} onClose={onClose} wide>
      <p className="hint">Aqui aparecem só as listas da sua parceria neste aparelho. Excluir também remove a lista do aplicativo da TV.</p>
      {error && <div className="alert" role="alert">{error}</div>}
      {notice && <p role="status">{notice}</p>}
      {!state ? <p role="status">Carregando…</p> : (
        <>
          {!state.activations.length && <div className="empty">Nenhuma lista da sua parceria nesta TV.</div>}
          {state.activations.map((l) => (
            <article className="device-row" key={l.activationId}>
              <div className="device-top"><b className="break">{l.listName || "Lista"}</b><span className={`pill ${tone(l)}`}>{STATE[l.status] || l.status}</span></div>
              {l.expiresAt && <div className="device-meta"><div><small>Expira em</small><strong>{new Date(l.expiresAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</strong></div></div>}
              {!l.allowed && l.message && <p className="hint">{l.message}</p>}
              <button className="outline device-action" disabled={busy} onClick={() => remove(l)}>Excluir lista</button>
            </article>
          ))}
          <form onSubmit={add} ref={addRef}>
            <h4 style={{ marginTop: 18 }}>Adicionar nova lista nesta TV</h4>
            <p className="hint">Use o código da sua parceria e o usuário/senha do cliente no provedor.</p>
            <label className="label">Código</label>
            <input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} required minLength={4} maxLength={12} autoComplete="off" />
            <label className="label">Usuário do provedor</label>
            <input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} required autoComplete="off" />
            <label className="label">Senha do provedor</label>
            <input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required autoComplete="new-password" />
            <div className="modalfoot"><button className="primary" disabled={busy}>{busy ? "Processando…" : "Adicionar lista"}</button></div>
          </form>
        </>
      )}
    </Modal>
  );
}
