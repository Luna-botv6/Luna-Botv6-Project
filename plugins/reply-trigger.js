import { getConfig, setConfig } from '../lib/funcConfig.js';
import { isDynamicMessage } from '../lib/funcion/dynamicMessageTracker.js';
import { checkUserPermissions } from '../lib/funcion/userPermissions.js';
import { getGroupDataForPlugin } from '../lib/funcion/pluginHelper.js';
import { dispatchToPlugins } from './pluginDispatch.js';
import { resolveJidToPhone } from '../lib/funcion/lid-resolver.js';
import { modoOwnerActivo, puedeUsarBot } from '../lib/funcion/modo-owner.js';

const _cooldown = new Map();
const COOLDOWN_MS = 1500;

export const pendingSessions = new Map();

const handler = {};

const AUDIO_DISABLE_PHRASE = /\b(no\s+(mandes|envies|env[ií]es|manden)\s+(mas\s+)?audios?|para(r)?\s+(con\s+)?(los\s+)?audios?|desactiva(r)?\s+(los\s+)?audios?|sin\s+audios?|deja(r)?\s+de\s+mandar\s+audios?|no\s+quiero\s+(mas\s+)?audios?)\b/i;
const AUDIO_ENABLE_PHRASE  = /\b(activa(r)?\s+(los\s+)?audios?|volve(r)?\s+(a\s+)?(mandar|enviar)\s+audios?|quiero\s+(los\s+)?audios?\s+de\s+nuevo|prende(r)?\s+(los\s+)?audios?)\b/i;

function digitosJid(j) {
  return String(j || '').split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
}

function esCandidatoSinDominio(j) {
  return typeof j === 'string' && j.indexOf('@') < 0 && j.replace(/[^0-9]/g, '').length >= 5;
}

function isBotLid(participant, botNum, participants, conn) {
  if (!participant || !botNum) return false;
  const partNum = String(participant).split('@')[0].split(':')[0];
  if (partNum === botNum) return true;
  const botJid = botNum + '@s.whatsapp.net';
  try {
    if (conn && conn.decodeJid) {
      const a = conn.decodeJid(participant);
      const b = conn.decodeJid(botJid);
      if (a && b && a === b) return true;
    }
  } catch {}
  try {
    const lidPropio = (conn && conn.user && (conn.user.lid || conn.user.id)) || null;
    if (lidPropio && participant) {
      try {
        if (conn && conn.decodeJid && conn.decodeJid(lidPropio) === conn.decodeJid(participant)) return true;
      } catch {}
      if (String(lidPropio) === String(participant)) return true;
    }
  } catch {}
  const candidatos = [participant];
  if (esCandidatoSinDominio(participant)) {
    candidatos.push(participant + '@lid');
    candidatos.push(participant + '@s.whatsapp.net');
  }
  try {
    for (const c of candidatos) {
      try {
        const tel = resolveJidToPhone(c, conn);
        if (tel && tel.replace(/[^0-9]/g, '') === String(botNum).replace(/[^0-9]/g, '')) return true;
      } catch {}
    }
  } catch {}
  const dig = digitosJid(participant);
  const lista = participants || [];
  const esLid = String(participant).includes('@lid') || esCandidatoSinDominio(participant);
  if (esLid) {
    for (const p of lista) {
      const rawLid = p.lid || (String(p.id || '').includes('@lid') ? p.id : '');
      const lidDig = digitosJid(rawLid);
      if (lidDig && lidDig === dig) {
        const telId = digitosJid(p.id || '');
        if (telId === String(botNum).replace(/[^0-9]/g, '')) return true;
        try {
          const t2 = resolveJidToPhone(p.id || p.lid, conn);
          if (t2 && t2.replace(/[^0-9]/g, '') === String(botNum).replace(/[^0-9]/g, '')) return true;
        } catch {}
      }
    }
  }
  if (lista.length) {
    for (const p of lista) {
      const idDig = digitosJid(p.id || '');
      if (idDig && idDig === dig && idDig === String(botNum).replace(/[^0-9]/g, '')) return true;
    }
  }
  return false;
}

async function toggleAudiosDirect(conn, jid, m, enable) {
  try {
    const current = getConfig(jid) || {};
    setConfig(jid, { ...current, audios: enable });
    pendingSessions.delete(jid);
    const msg = enable
      ? '✅ Listo, volví a activar los audios random en este grupo 🎧🔊'
      : '✅ Listo, desactivé los audios random en este grupo 🎧🔇';
    await conn.sendMessage(jid, { text: msg }, { quoted: m });
  } catch {
    await conn.sendMessage(jid, { text: '😅 Hubo un problema cambiando la config de audios, probá de nuevo más tarde.' }, { quoted: m });
  }
}

handler.before = async function (m, { conn }) {
  try {
    if (!m?.text || m.fromMe) return;

    const participant = m.message?.extendedTextMessage?.contextInfo?.participant;
    if (!participant) return;

    

    const botJid = conn.user?.jid;
    const botNum = botJid?.split('@')[0]?.split(':')[0];
    const jid = m.key.remoteJid;
    if (!jid.endsWith('@g.us')) return;

    const { isROwner, isOwner, isSubOwner } = checkUserPermissions(m, conn);
    if (!puedeUsarBot(modoOwnerActivo(conn), { isOwner, isROwner, isSubOwner })) return;
    const chat = getConfig(jid);
    if (m.isGroup && chat?.modoadmin && !isOwner && !isROwner) return;

    const cached = global.groupCache?.get(jid);
    const participants = cached?.data?.participants || [];

    if (!isBotLid(participant, botNum, participants, conn)) return;

    const stanzaId = m.message?.extendedTextMessage?.contextInfo?.stanzaId;
    if (isDynamicMessage(stanzaId)) return;

    const settings = global.db?.data?.settings?.[conn.user?.jid];
    if (settings?.iaLunaActive === false) return;
    try { if (getConfig(jid)?.ia === false) return; } catch {}

    const sender = m.key.participant || m.key.remoteJid;

    const _muteDB = global.db?.data?.mutes || {};
    const senderNum = sender.replace(/[^0-9]/g, '');
    const isMuted = Object.entries(_muteDB).some(([k, v]) => {
      if (!k.startsWith(jid + '_')) return false;
      if (!k.replace(/[^0-9]/g, '').includes(senderNum)) return false;
      if (v?.until && Date.now() > v.until) return false;
      return true;
    });
    if (isMuted) return;

    const userDB = global.db?.data?.users?.[sender];
    if (userDB?.banned) return;

    if (pendingSessions.has(jid)) return;

    const cooldownKey = jid + '_' + sender;
    const now = Date.now();
    if (_cooldown.has(cooldownKey) && now - _cooldown.get(cooldownKey) < COOLDOWN_MS) return;
    _cooldown.set(cooldownKey, now);

    if (_cooldown.size > 500) {
      for (const [k, v] of _cooldown.entries()) {
        if (now - v > COOLDOWN_MS * 10) _cooldown.delete(k);
      }
    }

    const text = typeof m.text === 'string' ? m.text.trim() : '';
    if (!text) return;

    if (AUDIO_DISABLE_PHRASE.test(text)) {
      await toggleAudiosDirect(conn, jid, m, false);
      return;
    }
    if (AUDIO_ENABLE_PHRASE.test(text)) {
      await toggleAudiosDirect(conn, jid, m, true);
      return;
    }

    const groupData = await getGroupDataForPlugin(conn, jid, sender);

    const extra = {
      conn,
      msg: m,
      jid,
      isGroup: true,
      isPrivate: false,
      groupData,
      mentionedJids: m.message?.extendedTextMessage?.contextInfo?.mentionedJid || [],
      mentionedNames: {},
      botNumber: botNum || null
    };

    try {
      await dispatchToPlugins(text, extra);
    } catch {}

  } catch {}
};

export default handler;
