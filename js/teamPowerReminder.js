// =====================================================================
// EXC PANELİ — teamPowerReminder.js
// =====================================================================
// Üyeler sayfasındaki "💪 Güç Hatırlatması" (admin-only): tüm aktif
// oyuncuları listeler, admin kime gönderileceğini seçer ve seçilenlere bot
// üzerinden "1. takım (S1) gücünü güncelle" DM'i gider (bkz.
// api/send-self-report-reminder.js -> kind: "teamPower"). Otomatik DEĞİL,
// sadece admin elle başlatır (kullanıcı kararı).
//
// Varsayılan seçim: son RECENT_DAYS gün içinde takım gücü güncellenmiş
// (geçmişte yeni bir değer var ya da onay bekleyen bir önerisi var) oyuncular
// seçili GELMEZ, adlarının yanında uyarı yazar — admin yine de isterse
// işaretleyebilir. Discord ID'si olmayanlara DM atılamadığı için onlar
// seçilemez. Discord ID'ler tarayıcıdan sunucuya GÖNDERİLMEZ; sadece üye
// id'leri gider, sunucu ID'leri kendisi okur.
// =====================================================================

import { state, t, escapeHtml, rankClass, showToast, todayStr } from "./ui.js";
import { activeMembers } from "./members.js";
import { logActivity } from "./database.js";
import { supabase } from "./supabase.js";

const RECENT_DAYS = 7;
const reminderState = { selected: new Set(), sending: false };

function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(toIso + "T00:00:00Z") - Date.parse(fromIso.slice(0, 10) + "T00:00:00Z")) / 86400000);
}

/** Bir oyuncunun takım gücü durumu: son geçmiş kaydı, onay bekleyen önerisi ve "yakın zamanda güncelledi mi". */
function memberTeamPowerStatus(member) {
  const history = Array.isArray(member.teamPowerHistory) ? member.teamPowerHistory : [];
  const lastDate = history.length ? history[history.length - 1].date : null;
  const pending = state.teamPowerSuggestions
    .filter((s) => s.memberId === member.id && s.createdAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] || null;
  const today = todayStr();
  const lastDays = lastDate ? daysBetween(lastDate, today) : null;
  const pendingDays = pending ? daysBetween(pending.createdAt, today) : null;
  const recent = (lastDays != null && lastDays <= RECENT_DAYS) || (pendingDays != null && pendingDays <= RECENT_DAYS);
  return { lastDate, lastDays, pendingDays, recent, hasDiscord: !!member.discordId };
}

function reminderMembers() {
  return [...activeMembers()].sort((a, b) => (a.name || "").localeCompare(b.name || ""));
}

export function openTeamPowerReminderModal() {
  reminderState.selected = new Set(
    reminderMembers().filter((m) => { const s = memberTeamPowerStatus(m); return s.hasDiscord && !s.recent; }).map((m) => m.id)
  );
  reminderState.sending = false;
  document.getElementById("teamPowerReminderOverlay").classList.add("active");
  renderTeamPowerReminderModal();
}

export function closeTeamPowerReminderModal() {
  if (reminderState.sending) return; // gönderim sürerken sonuç kaybolmasın
  document.getElementById("teamPowerReminderOverlay").classList.remove("active");
}

export function toggleTeamPowerReminderMember(memberId, checked) {
  if (checked) reminderState.selected.add(memberId);
  else reminderState.selected.delete(memberId);
  renderTeamPowerReminderModal();
}

/** "Tümünü seç" (Discord'u olan herkes) / "Hiçbirini seçme". */
export function setAllTeamPowerReminder(selectAll) {
  reminderState.selected = new Set(selectAll ? reminderMembers().filter((m) => m.discordId).map((m) => m.id) : []);
  renderTeamPowerReminderModal();
}

function renderTeamPowerReminderModal() {
  const overlay = document.getElementById("teamPowerReminderOverlay");
  if (!overlay || !overlay.classList.contains("active")) return;
  const members = reminderMembers();
  document.getElementById("teamPowerReminderRows").innerHTML = members.map((member) => {
    const s = memberTeamPowerStatus(member);
    const checked = s.hasDiscord && reminderState.selected.has(member.id);
    const lastText = s.lastDate ? `${s.lastDate} (${t("tpReminderDaysAgo").replace("{n}", String(s.lastDays))})` : t("tpReminderNever");
    let note = "";
    if (!s.hasDiscord) note = `<span style="color:var(--text-dim);">${t("tpReminderNoDiscord")}</span>`;
    else if (s.pendingDays != null && s.pendingDays <= RECENT_DAYS) note = `<span style="color:var(--warn-ink);">⚠️ ${t("tpReminderPending").replace("{n}", String(s.pendingDays))}</span>`;
    else if (s.recent) note = `<span style="color:var(--warn-ink);">⚠️ ${s.lastDays === 0 ? t("tpReminderRecentToday") : t("tpReminderRecent").replace("{n}", String(s.lastDays))}</span>`;
    return `<tr style="${s.hasDiscord ? "" : "opacity:.55;"}">
      <td><input type="checkbox" ${checked ? "checked" : ""} ${s.hasDiscord ? "" : "disabled"} onchange="toggleTeamPowerReminderMember('${member.id}', this.checked)"></td>
      <td><span class="member-name">${escapeHtml(member.name || "—")}</span></td>
      <td><span class="rank-badge ${rankClass(member.rank)}" style="font-size:11px;padding:2px 8px;">${member.rank}</span></td>
      <td style="white-space:nowrap; font-size:12px;">${escapeHtml(lastText)}</td>
      <td style="font-size:12px;">${note}</td>
    </tr>`;
  }).join("");
  const count = members.filter((m) => m.discordId && reminderState.selected.has(m.id)).length;
  document.getElementById("teamPowerReminderCount").textContent = t("tpReminderSelectedCount").replace("{n}", String(count));
  const sendBtn = document.getElementById("teamPowerReminderSendBtn");
  sendBtn.disabled = !count || reminderState.sending;
  sendBtn.textContent = reminderState.sending ? t("ebSending") : t("tpReminderSendBtn").replace("{n}", String(count));
}

export async function sendTeamPowerReminder() {
  if (reminderState.sending) return;
  const memberIds = reminderMembers().filter((m) => m.discordId && reminderState.selected.has(m.id)).map((m) => m.id);
  if (!memberIds.length) return;
  if (!confirm(t("tpReminderConfirm").replace("{n}", String(memberIds.length)))) return;

  reminderState.sending = true;
  renderTeamPowerReminderModal();
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData && sessionData.session ? sessionData.session.access_token : "";
    const res = await fetch("/api/send-self-report-reminder", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ kind: "teamPower", memberIds })
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.ok) {
      console.error("[teamPowerReminder] Gönderilemedi:", body);
      alert((body && body.error) || "Error");
      return;
    }
    const sent = body.attempted - body.failed;
    // DM'ler gitti — kayıt düşmezse "hata" gösterilmez (yoksa admin tekrar basıp herkese ikinci DM atabilir).
    try {
      await logActivity("sent", "team_power_reminder", crypto.randomUUID(), { name: `${sent}/${body.attempted}` }, state.currentAdminUsername);
    } catch (logError) {
      console.error(logError);
    }
    reminderState.sending = false;
    closeTeamPowerReminderModal();
    showToast(t("tpReminderSentToast").replace("{n}", String(sent)));
    const problems = [
      ...(body.failures || []).map((f) => `${f.name}: ${f.error}`),
      ...(body.skipped || []).map((name) => `${name}: ${t("tpReminderNoDiscord")}`)
    ];
    if (problems.length) alert(t("tpReminderFailedTitle") + "\n\n" + problems.join("\n"));
  } catch (error) {
    console.error(error);
    showToast("Error");
  } finally {
    reminderState.sending = false;
    renderTeamPowerReminderModal();
  }
}
