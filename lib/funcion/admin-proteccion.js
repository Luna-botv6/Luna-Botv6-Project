import { buscarParticipante, soloDigitos } from './participantes.js';
import { mismosDigitos } from './leave-reason.js';

export function esJidDelBot(jid, botJids = []) {
  if (!jid) return false;
  const digitos = soloDigitos(String(jid).split(':')[0]);
  if (digitos.length < 8) return false;
  return botJids.filter(Boolean).some((bot) => soloDigitos(String(bot).split(':')[0]) === digitos);
}

export function resolverActorDemote(participants, author, authorPn, conn) {
  if (!Array.isArray(participants) || !participants.length) return null;
  return buscarParticipante(participants, author, conn) || buscarParticipante(participants, authorPn, conn);
}

export function victimasDelEvento(participantsList, botJids = []) {
  const lista = Array.isArray(participantsList) ? participantsList : [];
  return lista
    .filter((p) => p && (p.id || p.phoneNumber))
    .filter((p) => !esJidDelBot(p.id, botJids) && !esJidDelBot(p.phoneNumber, botJids));
}

export function actorQueSePuedeCastigar({ participants, metadata, author, authorPn, botJids = [], esProtegido, conn }) {
  if (esJidDelBot(author, botJids) || esJidDelBot(authorPn, botJids)) return null;
  const actor = resolverActorDemote(participants, author, authorPn, conn);
  if (!actor || actor.admin !== 'admin') return null;
  const jids = [author, authorPn, actor.id, actor.phoneNumber, actor.lid].filter(Boolean);
  if (typeof esProtegido === 'function' && jids.some((jid) => esProtegido(jid))) return null;
  const duenio = metadata?.owner;
  if (duenio && jids.some((jid) => mismosDigitos(jid, duenio))) return null;
  return actor;
}
