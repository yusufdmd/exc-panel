// =====================================================================
// EXC PANELİ — events.js
// =====================================================================
// Dört etkinlik türü (gvg/svs/ss/other) için ORTAK olan hafta ve toplu
// kayıt girişi mantığı burada. Hangi türün hangi state deposuna
// karşılık geldiği `storeFor(type)` ile çözülür; tür-özel görünüm
// farkları (SVS/Diğer durum seçici, GVG sade puan, SS grup+katıldı)
// sadece `renderEntryRows`/`saveEntry` içindeki dallanmalarda kalır —
// haftayı eklemek/silmek ve modalı açıp kapatmak tüm türler için
// tamamen aynıdır.
//
// `mapWeek`/`mapEntry`, app.js'in ilk yüklemede (loadAll) kullandığı
// satır -> uygulama şekli dönüştürücüleridir; en doğal yeri burasıdır
// çünkü bu dosyadaki CRUD fonksiyonları da aynı dönüşümü kullanır.
// =====================================================================

import { createWeek as dbCreateWeek, updateWeek as dbUpdateWeek, deleteWeek as dbDeleteWeek, upsertRecordsBulk, logActivity } from "./database.js";
import { supabase } from "./supabase.js";
import {
  state, t, showToast, escapeHtml, rankClass, statusOf, gvgColorClass, formatPower, formatRatio, renderAll,
  cellInfoHtml, svsOtherCellInfo, ssCellInfo, gvgCellInfo, stellarCellInfo, leagueCellInfo, leagueStageLabel, isExempt, isDigitsOnly,
  ratioStatus, ratioSs, sumGvgPoints, RANK_ORDER, todayStr
} from "./ui.js";
import { filteredSortedMembers } from "./members.js";
import { openExportModal } from "./exportCsv.js";
import { LEAGUE_MIN_POINTS, LEAGUE_SCHEDULE } from "./config.js";

/** Supabase hafta satırını uygulama şekline çevirir. */
export function mapWeek(row) {
  const week = { id: row.id, label: row.label, date: row.week_date || "" };
  // Rift Battlefield League oturumları (bkz. sql/add_rift_league.sql) sezon/aşama/durum bilgisi de taşır.
  if (row.stage !== undefined) {
    week.season = row.season || "";
    week.stage = row.stage;
    week.round = Number(row.round) || 1;
    week.status = row.status || "planned";
  }
  return week;
}

/** mapWeek'in tersi — bir haftayı/oturumu (geri yükleme için) veritabanı şekline çevirir. */
export function weekToDbPayload(type, week) {
  const payload = { label: week.label, week_date: week.date || null };
  if (type === "league") {
    payload.season = week.season || null;
    payload.stage = week.stage || "pre";
    payload.round = Number(week.round) || 1;
    payload.status = week.status || "planned";
  }
  return payload;
}

/** Supabase kayıt satırını, türüne göre uygulama şekline çevirir. */
export function mapEntry(type, row) {
  if (type === "gvg" || type === "kodgvg") return { id: row.id, memberId: row.member_id, weekId: row.week_id, points: row.points };
  if (type === "stellar") return { id: row.id, memberId: row.member_id, weekId: row.week_id, points1: row.points_1, points2: row.points_2 };
  if (type === "league") return { id: row.id, memberId: row.member_id, weekId: row.week_id, inRoster: !!row.in_roster, points: row.points };
  if (type === "ss") return { id: row.id, memberId: row.member_id, weekId: row.week_id, group: row.group_name, attended: row.attended, excused: row.excused, appliedSlot1: !!row.applied_slot_1, appliedSlot2: !!row.applied_slot_2, appliedSlot3: !!row.applied_slot_3 };
  if (type === "kod") return { id: row.id, memberId: row.member_id, weekId: row.week_id, status: row.status, points: row.points, excused: row.excused };
  return { id: row.id, memberId: row.member_id, weekId: row.week_id, status: row.status, points: row.points, excused: row.excused };
}

/** Etkinlik türüne (gvg/svs/ss/kod/other) karşılık gelen state deposunu döndürür. */
export function storeFor(type) {
  if (type === "svs") return state.svs;
  if (type === "gvg") return state.gvg;
  if (type === "ss") return state.ss;
  if (type === "kod") return state.kod;
  if (type === "kodgvg") return state.kodgvg;
  if (type === "stellar") return state.stellar;
  if (type === "league") return state.league;
  return state.other;
}

/** Aktivite logunda/rapor isimlerinde etkinlik türü için kısa, tanınabilir bir etiket — kasıtlı olarak dile göre çevrilmez (GVG/SVS/SS/King of Desert/KOD - GVG zaten her dilde aynı kısaltmalarla kullanılıyor). */
export function eventTypeLabel(type) {
  if (type === "gvg") return "GVG";
  if (type === "svs") return "SVS";
  if (type === "ss") return "SS";
  if (type === "kod") return "King of Desert - SVS (KOD - SVS)";
  if (type === "kodgvg") return "KOD - GVG";
  if (type === "stellar") return "Stellar Pursuit";
  if (type === "league") return "Rift Battlefield League";
  return t("subOther");
}

/** Uygulama şeklindeki bir kaydı (mapEntry'nin tersi), belirli bir üye id'sine bağlı olarak veritabanı şekline çevirir — aktivite logundan geri yükleme (restore) için. */
export function entryToDbPayload(type, entry, memberId) {
  if (type === "gvg" || type === "kodgvg") return { week_id: entry.weekId, member_id: memberId, points: entry.points };
  if (type === "stellar") return { week_id: entry.weekId, member_id: memberId, points_1: Number(entry.points1) || 0, points_2: Number(entry.points2) || 0 };
  if (type === "league") return { week_id: entry.weekId, member_id: memberId, in_roster: !!entry.inRoster, points: Number(entry.points) || 0 };
  if (type === "ss") return { week_id: entry.weekId, member_id: memberId, group_name: entry.group || null, attended: !!entry.attended, excused: !!entry.excused, applied_slot_1: !!entry.appliedSlot1, applied_slot_2: !!entry.appliedSlot2, applied_slot_3: !!entry.appliedSlot3 };
  if (type === "kod") return { week_id: entry.weekId, member_id: memberId, status: entry.status, points: entry.points, excused: !!entry.excused };
  return { week_id: entry.weekId, member_id: memberId, status: entry.status, points: entry.points, excused: !!entry.excused };
}

/** Etkinlik türüne karşılık gelen hücre-bilgisi fonksiyonunu döndürür (tablolardakiyle BİREBİR aynı metin — bkz. gvg.js/svs.js/ss.js/kod.js render fonksiyonları). */
function cellInfoFor(type) {
  if (type === "svs" || type === "other") return svsOtherCellInfo;
  if (type === "gvg" || type === "kodgvg") return (store, member, week) => gvgCellInfo(store, member, week, type);
  if (type === "ss") return ssCellInfo;
  if (type === "stellar") return stellarCellInfo;
  if (type === "league") return leagueCellInfo;
  return svsOtherCellInfo; // kod
}

/**
 * "Dışa Aktar" — admin, hangi haftaların/etkinliklerin dahil olacağını seçer; her
 * seçili hafta kendi sütunu olarak, ekrandaki tabloyla birebir aynı hücre metinleriyle
 * tek bir CSV'de birleşir. GVG/SVS/SS/KoD/Diğer'in hepsi için ortak (bkz. storeFor/cellInfoFor).
 */
export function exportEventTable(type) {
  const store = storeFor(type);
  const cellInfoFn = cellInfoFor(type);
  const items = store.weeks.map((week) => ({ id: week.id, label: week.label }));
  openExportModal(t("exportBtn"), items, (selectedIds) => {
    const weeks = store.weeks.filter((week) => selectedIds.includes(week.id));
    const members = filteredSortedMembers();
    const rows = [[t("thRank"), t("thUsername"), ...weeks.map((week) => week.label)]];
    members.forEach((member) => {
      rows.push([member.rank, member.name || "", ...weeks.map((week) => cellInfoFn(store, member, week).text)]);
    });
    return { filename: "exc-paneli-" + type + "-" + todayStr() + ".csv", rows };
  });
}

// =====================================================================
// HAFTA MODALI (EKLE/DÜZENLE)
// =====================================================================
/** weekId verilirse mevcut haftayı düzenleme modunda açar; verilmezse yeni hafta ekler. */
export function openWeekModal(type, weekId) {
  document.getElementById("weekType").value = type;
  document.getElementById("weekEditId").value = weekId || "";
  const isOther = type === "other";
  document.getElementById("t_lblWeekLabel").textContent = isOther ? t("lblEventLabel") : t("lblWeekLabel");
  document.getElementById("t_lblWeekDate").textContent = t("lblWeekDate");
  document.getElementById("wkLeagueStatusRow").style.display = "none";
  document.getElementById("wkLeagueHint").style.display = "none";
  const store = storeFor(type);
  if (type === "league") {
    openLeagueWeekModal(store, weekId);
    return;
  }
  if (weekId) {
    const week = store.weeks.find((w) => w.id === weekId);
    document.getElementById("weekModalTitle").textContent = isOther ? t("eventEditTitle") : t("weekEditTitle");
    document.getElementById("wkLabel").value = week ? week.label : "";
    document.getElementById("wkDate").value = week ? week.date : "";
  } else {
    document.getElementById("weekModalTitle").textContent = isOther ? t("eventAddTitle") : t("weekAddTitle");
    document.getElementById("wkLabel").value = t(isOther ? "eventNamePrefix" : "weekNamePrefix") + " " + (store.weeks.length + 1);
    document.getElementById("wkDate").value = "";
  }
  document.getElementById("weekOverlay").classList.add("active");
}

/**
 * Rift Battlefield League: "+ Sezon Ekle" — sezon adı + ligin açıldığı (kayıt başlangıç) gün
 * seçilir, kaydedince o sezonun 8 oturumu (bkz. config.js -> LEAGUE_SCHEDULE)
 * tarihleriyle birlikte tek seferde oluşur. Düzenleme modunda tek bir OTURUM
 * düzenlenir: etiket, tarih ve durum (planlandı / oynandı / oynanmadı).
 */
function openLeagueWeekModal(store, weekId) {
  const statusRow = document.getElementById("wkLeagueStatusRow");
  const hint = document.getElementById("wkLeagueHint");
  if (weekId) {
    const week = store.weeks.find((w) => w.id === weekId);
    document.getElementById("weekModalTitle").textContent = t("leagueSessionEditTitle");
    document.getElementById("t_lblWeekLabel").textContent = t("leagueSessionLabel");
    document.getElementById("wkLabel").value = week ? week.label : "";
    document.getElementById("wkDate").value = week ? week.date : "";
    document.getElementById("wkLeagueStatus").value = week ? week.status : "planned";
    statusRow.style.display = "";
  } else {
    const seasons = new Set(store.weeks.map((w) => w.season).filter(Boolean));
    document.getElementById("weekModalTitle").textContent = t("leagueSeasonAddTitle");
    document.getElementById("t_lblWeekLabel").textContent = t("leagueSeasonLabel");
    document.getElementById("t_lblWeekDate").textContent = t("leagueSeasonDateLabel");
    document.getElementById("wkLabel").value = t("leagueSeasonPrefix").replace("{n}", String(seasons.size + 1));
    document.getElementById("wkDate").value = todayStr();
    hint.textContent = t("leagueSeasonHint");
    hint.style.display = "";
  }
  document.getElementById("weekOverlay").classList.add("active");
}

function addDaysIso(iso, delta) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** Yeni bir lig sezonunun tüm oturumlarını (en fazla 8) oluşturur. */
async function createLeagueSeason(season, openDate) {
  const store = state.league;
  let firstId = null;
  for (const slot of LEAGUE_SCHEDULE) {
    const row = await dbCreateWeek("league", {
      label: `${season} · ${leagueStageLabel(slot.stage, slot.round)}`,
      week_date: addDaysIso(openDate, slot.offset),
      season, stage: slot.stage, round: slot.round, status: "planned"
    });
    store.weeks.push(mapWeek(row));
    if (!firstId) firstId = row.id;
  }
  store.weeks.sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
  await logActivity("created", "league_week", firstId, { name: `Rift Battlefield League: ${season} (${LEAGUE_SCHEDULE.length})` }, state.currentAdminUsername);
}

export function closeWeekModal() {
  document.getElementById("weekOverlay").classList.remove("active");
}

export async function saveWeek() {
  const type = document.getElementById("weekType").value;
  const editId = document.getElementById("weekEditId").value;
  const label = document.getElementById("wkLabel").value.trim();
  if (!label) {
    showToast(type === "other" ? t("eventNameRequired") : t("weekNameRequired"));
    return;
  }
  const weekDate = document.getElementById("wkDate").value || null;
  if (type === "league" && !editId) {
    if (!weekDate) {
      showToast(t("leagueSeasonDateRequired"));
      return;
    }
    if (state.league.weeks.some((w) => w.season === label)) {
      showToast(t("leagueSeasonExists"));
      return;
    }
    try {
      await createLeagueSeason(label, weekDate);
      closeWeekModal();
      renderAll();
      showToast(t("toastWeekSaved"));
    } catch (error) {
      console.error(error);
      showToast("Error");
    }
    return;
  }
  try {
    const store = storeFor(type);
    let savedRow;
    if (editId) {
      const patch = { label, week_date: weekDate };
      if (type === "league") patch.status = document.getElementById("wkLeagueStatus").value;
      savedRow = await dbUpdateWeek(type, editId, patch);
      const index = store.weeks.findIndex((w) => w.id === editId);
      if (index >= 0) store.weeks[index] = mapWeek(savedRow);
    } else {
      savedRow = await dbCreateWeek(type, { label, week_date: weekDate });
      store.weeks.push(mapWeek(savedRow));
    }
    await logActivity(editId ? "updated" : "created", `${type}_week`, savedRow.id, { name: `${eventTypeLabel(type)}: ${label}` }, state.currentAdminUsername);
    closeWeekModal();
    renderAll();
    showToast(type === "other" ? t("toastEventSaved") : t("toastWeekSaved"));
  } catch (error) {
    console.error(error);
    showToast("Error");
  }
}

export async function deleteWeek(type, weekId) {
  if (!confirm(type === "other" ? t("confirmDeleteEvent") : t("confirmDeleteWeek"))) return;
  const store = storeFor(type);
  const week = store.weeks.find((w) => w.id === weekId);
  // Geri yükleme (bkz. activity.js -> restoreDeletedWeek) için, silinmeden önce
  // haftanın ve o haftaya ait TÜM üyelerin kayıtlarının bir anlık görüntüsü alınır.
  const entriesSnapshot = store.entries.filter((e) => e.weekId === weekId);
  try {
    await dbDeleteWeek(type, weekId);
    store.weeks = store.weeks.filter((w) => w.id !== weekId);
    store.entries = store.entries.filter((e) => e.weekId !== weekId);
    await logActivity("deleted", `${type}_week`, weekId, {
      name: `${eventTypeLabel(type)}: ${week ? week.label : ""}`,
      snapshot: { week, entries: entriesSnapshot }
    }, state.currentAdminUsername);
    renderAll();
    showToast(type === "other" ? t("toastEventDeleted") : t("toastWeekDeleted"));
  } catch (error) {
    console.error(error);
    showToast("Error");
  }
}

// =====================================================================
// TOPLU GİRİŞ MODALI (bir haftanın tüm üyeleri, tek seferde)
// =====================================================================
export function openEntryModal(type, weekId) {
  state.entryContext = { type, weekId, aiDraft: null, ssAppliedDraft: null, localEdits: {} };
  renderUnmatchedBox(null);
  const store = storeFor(type);
  const week = store.weeks.find((w) => w.id === weekId);
  const titleKey = type === "svs" ? "entryTitleSVS" : type === "gvg" ? "entryTitleGVG" : type === "ss" ? "entryTitleSS" : type === "kod" ? "entryTitleKoD" : type === "kodgvg" ? "entryTitleKodGvg" : type === "stellar" ? "entryTitleStellar" : type === "league" ? "entryTitleLeague" : "entryTitleOther";
  document.getElementById("entryTitle").textContent = (week ? week.label + " — " : "") + t(titleKey);
  document.getElementById("entrySearch").value = "";
  // "Başvuru Ekran Görüntüsü Yükle" — sadece SS türünde, "başvuru" ile
  // "katılım" verisinin AYRI ekran görüntülerinden gelmesi gerektiği için.
  document.getElementById("ssAppliedUploadRow").style.display = type === "ss" ? "flex" : "none";
  // Stellar Pursuit: ekran görüntüsünde oturum yazmadığı için AI'nin okuduğu puanların
  // hangi oturuma yazılacağını admin seçer (her açılışta 1. oturumdan başlar).
  document.getElementById("stellarAiSessionRow").style.display = type === "stellar" ? "flex" : "none";
  document.getElementById("stellarAiSession").value = "1";
  const thead = document.getElementById("entryThead");
  if (type === "svs" || type === "other") {
    thead.innerHTML = `<tr><th>${t("thStatus")}</th><th>${t("thUsername")}</th><th>${t("thRank")}</th><th>${t("thPointsCol")}</th><th>${t("thExcused")}</th></tr>`;
  } else if (type === "gvg" || type === "kodgvg") {
    thead.innerHTML = `<tr><th>${t("thUsername")}</th><th>${t("thRank")}</th><th>${t("thPointsCol")}</th></tr>`;
  } else if (type === "stellar") {
    thead.innerHTML = `<tr><th>${t("thUsername")}</th><th>${t("thRank")}</th><th>${t("stellarSession1")}</th><th>${t("stellarSession2")}</th></tr>`;
  } else if (type === "league") {
    thead.innerHTML = `<tr><th>${t("thUsername")}</th><th>${t("thRank")}</th><th>${t("leagueInRoster")}</th><th>${t("thPointsCol")}</th></tr>`;
  } else if (type === "kod") {
    thead.innerHTML = `<tr><th>${t("thStatus")}</th><th>${t("thUsername")}</th><th>${t("thRank")}</th><th>${t("thPointsCol")}</th><th>${t("thExcused")}</th></tr>`;
  } else {
    thead.innerHTML = `<tr><th>${t("thUsername")}</th><th>${t("thRank")}</th><th>${t("thAppliedSlots")}</th><th>${t("groupA")}</th><th>${t("groupB")}</th></tr>`;
  }
  document.getElementById("entryOverlay").classList.add("active");
  renderEntryRows();
}

export function closeEntryModal() {
  document.getElementById("entryOverlay").classList.remove("active");
  state.entryContext = null;
}

/**
 * Toplu giriş modalında görünecek üye listesi. `query` verilmezse (AI'a
 * gönderilecek roster için) arama kutusu dikkate alınmaz, sadece muafiyet
 * kuralı uygulanır — ekran görüntüsündeki bir üye arama kutusundan
 * bağımsız olarak eşleşebilmeli.
 */
function entryVisibleMembers(query) {
  const { type, weekId } = state.entryContext;
  const store = storeFor(type);
  const week = store.weeks.find((w) => w.id === weekId);
  let list = filteredSortedMembers();
  if (query) list = list.filter((m) => m.name.toLowerCase().includes(query) || String(m.gameId).toLowerCase().includes(query));
  // Henüz kaydı olmayan muaf üyeler (yeni katılan/kullanıcısı değişen) toplu giriş
  // listesinde HİÇ gösterilmez — aksi halde "Kaydet" ile hepsine varsayılan
  // (unknown/0) gerçek bir kayıt yazılır ve muafiyet bir daha geri gelmez.
  return list.filter((member) => !isExempt(member, week) || store.entries.some((e) => e.memberId === member.id && e.weekId === weekId));
}

/**
 * Arama kutusuna her harf yazıldığında renderEntryRows() tüm satırları
 * SIFIRDAN kurar (bkz. panel/index.html -> entrySearch) — admin'in o ana
 * kadar formda elle yaptığı ama henüz "Kaydet"e basmadığı seçimler (SS'de
 * grup/katıldı, GVG'de puan vb.) DOM'da duruyordu, yeniden kurulan HTML
 * bunları hiç bilmiyordu ve kayboluyordu. Canlı bir kullanıcı şikayetiyle
 * bulundu: "arama yaparsam önceki seçimlerim gidiyor, listede kaydırarak
 * bulursam kalıyor" — tam da bu yüzden. Çözüm: her yeniden kurmadan ÖNCE
 * formda o an görünen (henüz kaydedilmemiş) değerleri burada bir anlık
 * görüntüye (entryContext.localEdits) yazıyoruz; renderEntryRows bu anlık
 * görüntüyü (varsa) entry/aiDraft'tan daha öncelikli okuyor.
 */
function captureEntryRowsLocalEdits() {
  if (!state.entryContext) return;
  const { type } = state.entryContext;
  const localEdits = state.entryContext.localEdits || (state.entryContext.localEdits = {});
  document.querySelectorAll("#entryRows tr").forEach((tr) => {
    if (type === "svs" || type === "other" || type === "kod") {
      const ptsInput = tr.querySelector(".pts-input");
      const statusSelect = tr.querySelector(".status-select");
      if (!ptsInput || !statusSelect) return;
      localEdits[ptsInput.dataset.mid] = {
        status: statusSelect.value,
        points: ptsInput.value,
        excused: tr.querySelector(".excused-check").checked
      };
    } else if (type === "gvg" || type === "kodgvg") {
      const ptsInput = tr.querySelector(".pts-input");
      if (!ptsInput) return;
      localEdits[ptsInput.dataset.mid] = { points: ptsInput.value, touched: ptsInput.dataset.touched === "1" };
    } else if (type === "league") {
      const ptsInput = tr.querySelector(".pts-input");
      if (!ptsInput) return;
      localEdits[ptsInput.dataset.mid] = {
        points: ptsInput.value,
        inRoster: tr.querySelector(".roster-check").checked,
        touched: ptsInput.dataset.touched === "1"
      };
    } else if (type === "stellar") {
      const pts1Input = tr.querySelector(".pts1-input");
      const pts2Input = tr.querySelector(".pts2-input");
      if (!pts1Input || !pts2Input) return;
      localEdits[pts1Input.dataset.mid] = {
        points1: pts1Input.value,
        points2: pts2Input.value,
        touched: pts1Input.dataset.touched === "1" || pts2Input.dataset.touched === "1"
      };
    } else {
      // ss — A/B sütunlarındaki seçimden (en fazla biri dolu) grup + durum türetilir.
      const aSelect = tr.querySelector('.ss-grp-status[data-grp="A"]');
      const bSelect = tr.querySelector('.ss-grp-status[data-grp="B"]');
      if (!aSelect || !bSelect) return;
      const picked = aSelect.value ? "A" : bSelect.value ? "B" : "";
      localEdits[aSelect.dataset.mid] = {
        group: picked || (aSelect.dataset.legacyGroup || ""),
        attendStatus: picked ? (picked === "A" ? aSelect.value : bSelect.value) : (aSelect.dataset.legacyStatus || "absent"),
        appliedSlot1: tr.querySelector('.applied-slot-check[data-slot="1"]').checked,
        appliedSlot2: tr.querySelector('.applied-slot-check[data-slot="2"]').checked,
        appliedSlot3: tr.querySelector('.applied-slot-check[data-slot="3"]').checked
      };
    }
  });
}

/** SS toplu girişinde A ya da B sütununda bir durum seçilince, aynı satırdaki diğer grubu "—" yapar — üye tek bir grupta olabilir. */
export function onSsGroupStatusChange(select) {
  if (!select.value) return;
  const other = select.dataset.grp === "A" ? "B" : "A";
  const otherSelect = select.closest("tr").querySelector(`.ss-grp-status[data-grp="${other}"]`);
  if (otherSelect) otherSelect.value = "";
  // Eski (saat dilimli) bir kayıt A ya da B'ye taşındıysa artık eski değer korunmamalı.
  const aSelect = select.closest("tr").querySelector('.ss-grp-status[data-grp="A"]');
  if (aSelect) { delete aSelect.dataset.legacyGroup; delete aSelect.dataset.legacyStatus; }
}

/** Arama kutusunun oninput'u — yeniden kurmadan önce o anki (kaydedilmemiş) seçimleri saklar (bkz. captureEntryRowsLocalEdits). */
export function onEntrySearchInput() {
  captureEntryRowsLocalEdits();
  renderEntryRows();
}

export function renderEntryRows() {
  if (!state.entryContext) return;
  const { type, weekId, aiDraft, ssAppliedDraft, localEdits } = state.entryContext;
  const store = storeFor(type);
  const query = (document.getElementById("entrySearch").value || "").toLowerCase().trim();
  const list = entryVisibleMembers(query);
  const rowsEl = document.getElementById("entryRows");

  if (type === "svs" || type === "other") {
    rowsEl.innerHTML = list.map((member) => {
      const entry = store.entries.find((e) => e.memberId === member.id && e.weekId === weekId);
      const draft = aiDraft && aiDraft[member.id];
      const local = localEdits && localEdits[member.id];
      const status = local ? local.status : draft ? (draft.status || "unknown") : statusOf(entry);
      const points = local ? local.points : (draft && draft.points != null ? draft.points : (entry ? entry.points : 0));
      const excused = local ? !!local.excused : (draft && draft.excused != null ? !!draft.excused : (entry ? !!entry.excused : false));
      return `<tr>
        <td><select class="status-select" data-mid="${member.id}">
          <option value="joined" ${status === "joined" ? "selected" : ""}>${t("statusYes")}</option>
          <option value="absent" ${status === "absent" ? "selected" : ""}>${t("statusNo")}</option>
          <option value="unknown" ${status === "unknown" ? "selected" : ""}>${t("statusUnknown")}</option>
        </select></td>
        <td>${escapeHtml(member.name)}</td>
        <td><span class="rank-badge ${rankClass(member.rank)}" style="font-size:11px;padding:2px 8px;">${member.rank}</span></td>
        <td><input type="number" class="pts-input" data-mid="${member.id}" value="${points}"></td>
        <td><input type="checkbox" class="excused-check" data-mid="${member.id}" ${excused ? "checked" : ""}></td>
      </tr>`;
    }).join("");
  } else if (type === "gvg" || type === "kodgvg") {
    rowsEl.innerHTML = list.map((member) => {
      const entry = store.entries.find((e) => e.memberId === member.id && e.weekId === weekId);
      const draft = aiDraft && aiDraft[member.id];
      const local = localEdits && localEdits[member.id];
      const points = local ? local.points : (draft && draft.points != null ? draft.points : (entry ? entry.points : 0));
      // AI'nin okuyup doldurduğu bir değer VEYA admin'in arama öncesi elle
      // girdiği bir değer varsa "touched" işaretlenir (bkz. saveEntry).
      const isTouched = (local && local.touched) || (draft && draft.points != null);
      const touched = isTouched ? ' data-touched="1"' : "";
      return `<tr>
        <td>${escapeHtml(member.name)}</td>
        <td><span class="rank-badge ${rankClass(member.rank)}" style="font-size:11px;padding:2px 8px;">${member.rank}</span></td>
        <td><input type="number" class="pts-input" data-mid="${member.id}" value="${points}"${touched} oninput="this.dataset.touched='1'"></td>
      </tr>`;
    }).join("");
  } else if (type === "stellar") {
    // GVG ile aynı "touched" kuralı (bkz. saveEntry): AI'nin doldurduğu ya da admin'in
    // değiştirdiği bir oturum puanı varsa satır işaretlenir, dokunulmamış satırlar yazılmaz.
    rowsEl.innerHTML = list.map((member) => {
      const entry = store.entries.find((e) => e.memberId === member.id && e.weekId === weekId);
      const draft = aiDraft && aiDraft[member.id];
      const local = localEdits && localEdits[member.id];
      const points1 = local ? local.points1 : (draft && draft.points1 != null ? draft.points1 : (entry ? (Number(entry.points1) || 0) : 0));
      const points2 = local ? local.points2 : (draft && draft.points2 != null ? draft.points2 : (entry ? (Number(entry.points2) || 0) : 0));
      const isTouched = (local && local.touched) || (draft && (draft.points1 != null || draft.points2 != null));
      const touched = isTouched ? ' data-touched="1"' : "";
      return `<tr>
        <td>${escapeHtml(member.name)}</td>
        <td><span class="rank-badge ${rankClass(member.rank)}" style="font-size:11px;padding:2px 8px;">${member.rank}</span></td>
        <td><input type="number" class="pts1-input" data-mid="${member.id}" value="${points1}"${touched} oninput="this.dataset.touched='1'"></td>
        <td><input type="number" class="pts2-input" data-mid="${member.id}" value="${points2}"${touched} oninput="this.dataset.touched='1'"></td>
      </tr>`;
    }).join("");
  } else if (type === "league") {
    // Katılımcı listesi (10-60 kişi) sezon boyunca kilitli: "Listede" kutusu kaydedilince
    // aynı sezonun TÜM oturumlarına uygulanır (bkz. saveEntry). AI bir puan okuduysa üye
    // savaş alanına girmiş demektir, o yüzden listede işaretlenir.
    rowsEl.innerHTML = list.map((member) => {
      const entry = store.entries.find((e) => e.memberId === member.id && e.weekId === weekId);
      const draft = aiDraft && aiDraft[member.id];
      const local = localEdits && localEdits[member.id];
      const points = local ? local.points : (draft && draft.points != null ? draft.points : (entry ? (Number(entry.points) || 0) : 0));
      const inRoster = local ? !!local.inRoster : (draft && draft.points != null ? true : (entry ? !!entry.inRoster : false));
      const isTouched = (local && local.touched) || (draft && draft.points != null);
      const touched = isTouched ? ' data-touched="1"' : "";
      return `<tr>
        <td>${escapeHtml(member.name)}</td>
        <td><span class="rank-badge ${rankClass(member.rank)}" style="font-size:11px;padding:2px 8px;">${member.rank}</span></td>
        <td><input type="checkbox" class="roster-check" data-mid="${member.id}" ${inRoster ? "checked" : ""}></td>
        <td><input type="number" class="pts-input" data-mid="${member.id}" value="${points}"${touched} oninput="this.dataset.touched='1'; const c=this.closest('tr').querySelector('.roster-check'); if (Number(this.value) > 0) c.checked = true;"></td>
      </tr>`;
    }).join("");
  } else if (type === "kod") {
    rowsEl.innerHTML = list.map((member) => {
      const entry = store.entries.find((e) => e.memberId === member.id && e.weekId === weekId);
      const draft = aiDraft && aiDraft[member.id];
      const local = localEdits && localEdits[member.id];
      const status = local ? local.status : draft ? (draft.status || "unknown") : statusOf(entry);
      const points = local ? local.points : (draft && draft.points != null ? draft.points : (entry ? entry.points : 0));
      const excused = local ? !!local.excused : (draft && draft.excused != null ? !!draft.excused : (entry ? !!entry.excused : false));
      return `<tr>
        <td><select class="status-select" data-mid="${member.id}">
          <option value="joined" ${status === "joined" ? "selected" : ""}>${t("statusYes")}</option>
          <option value="absent" ${status === "absent" ? "selected" : ""}>${t("statusNo")}</option>
          <option value="unknown" ${status === "unknown" ? "selected" : ""}>${t("statusUnknown")}</option>
        </select></td>
        <td>${escapeHtml(member.name)}</td>
        <td><span class="rank-badge ${rankClass(member.rank)}" style="font-size:11px;padding:2px 8px;">${member.rank}</span></td>
        <td><input type="number" class="pts-input" data-mid="${member.id}" value="${points}"></td>
        <td><input type="checkbox" class="excused-check" data-mid="${member.id}" ${excused ? "checked" : ""}></td>
      </tr>`;
    }).join("");
  } else {
    rowsEl.innerHTML = list.map((member) => {
      const entry = store.entries.find((e) => e.memberId === member.id && e.weekId === weekId);
      const draft = aiDraft && aiDraft[member.id];
      const local = localEdits && localEdits[member.id];
      const group = local ? local.group : (draft && draft.group != null ? draft.group : (entry ? (entry.group || "") : ""));
      const attended = draft && draft.attended != null ? !!draft.attended : (entry ? !!entry.attended : false);
      const excused = draft && draft.excused != null ? !!draft.excused : (entry ? !!entry.excused : false);
      const attendStatus = local ? local.attendStatus : (attended ? "joined" : excused ? "excused" : "absent");
      const appliedDraft = ssAppliedDraft && ssAppliedDraft[member.id];
      const appliedSlot1 = local ? !!local.appliedSlot1 : (appliedDraft && appliedDraft.slot1 != null ? !!appliedDraft.slot1 : (entry ? !!entry.appliedSlot1 : false));
      const appliedSlot2 = local ? !!local.appliedSlot2 : (appliedDraft && appliedDraft.slot2 != null ? !!appliedDraft.slot2 : (entry ? !!entry.appliedSlot2 : false));
      const appliedSlot3 = local ? !!local.appliedSlot3 : (appliedDraft && appliedDraft.slot3 != null ? !!appliedDraft.slot3 : (entry ? !!entry.appliedSlot3 : false));
      // A/B sütunları: üyenin grubundaki sütunda durumu, diğerinde "—". Eski (saat dilimi
      // "1"/"2"/"3" kaydedilmiş) haftalarda ikisi de "—" görünür, eski değer bir notla
      // gösterilir ve admin A ya da B seçmedikçe kayıt olduğu gibi korunur (bkz. saveEntry).
      const isLegacyGroup = group && group !== "A" && group !== "B";
      const legacyAttrs = isLegacyGroup ? ` data-legacy-group="${escapeHtml(group)}" data-legacy-status="${attendStatus}"` : "";
      const groupStatusSelect = (grp, extraAttrs) => {
        const value = group === grp ? attendStatus : "";
        return `<select class="ss-grp-status" data-mid="${member.id}" data-grp="${grp}"${extraAttrs} onchange="onSsGroupStatusChange(this)">
          <option value="" ${value === "" ? "selected" : ""}>${t("groupNone")}</option>
          <option value="joined" ${value === "joined" ? "selected" : ""}>${t("statusYes")}</option>
          <option value="absent" ${value === "absent" ? "selected" : ""}>${t("statusNo")}</option>
          <option value="excused" ${value === "excused" ? "selected" : ""}>${t("ssExcusedStatus")}</option>
        </select>`;
      };
      const legacyNote = isLegacyGroup ? `<div style="font-size:11px; color:var(--text-dim); margin-top:2px;">${escapeHtml(ssGroupLabel(group))}</div>` : "";
      return `<tr>
        <td>${escapeHtml(member.name)}</td>
        <td><span class="rank-badge ${rankClass(member.rank)}" style="font-size:11px;padding:2px 8px;">${member.rank}</span></td>
        <td style="white-space:nowrap;">
          <label style="margin-right:8px;"><input type="checkbox" class="applied-slot-check" data-mid="${member.id}" data-slot="1" ${appliedSlot1 ? "checked" : ""}> ${t("ssSlot1")}</label>
          <label style="margin-right:8px;"><input type="checkbox" class="applied-slot-check" data-mid="${member.id}" data-slot="2" ${appliedSlot2 ? "checked" : ""}> ${t("ssSlot2")}</label>
          <label><input type="checkbox" class="applied-slot-check" data-mid="${member.id}" data-slot="3" ${appliedSlot3 ? "checked" : ""}> ${t("ssSlot3")}</label>
        </td>
        <td>${groupStatusSelect("A", legacyAttrs)}${legacyNote}</td>
        <td>${groupStatusSelect("B", "")}</td>
      </tr>`;
    }).join("");
  }
}

// =====================================================================
// EKRAN GÖRÜNTÜSÜNDEN AI İLE DOLDURMA
// =====================================================================
// Görsel hiçbir yerde saklanmaz — sadece bu istek için sunucudaki
// api/read-screenshot.js fonksiyonuna, oradan da görüntü okuyabilen
// yapay zeka modeline gönderilir. Dönen sonuçlar, kaydedilmeden önce
// admin gözden geçirsin diye doğrudan tabloya değil `aiDraft`'a yazılır
// (bkz. renderEntryRows) — "Kaydet"e basılana kadar hiçbir şey Supabase'e
// yazılmaz.

/**
 * Seçilen görseli, API'ye göndermeden önce makul bir boyuta küçültüp JPEG
 * data URL'ine çevirir — selfReportUpload.js/teamPowerUpload.js'teki site
 * yükleme akışlarında da KULLANILIR (bkz. export), sadece bu dosyadaki
 * admin toplu girişle sınırlı değil. Vercel serverless fonksiyonlarının
 * istek gövdesi ~4.5MB ile sınırlı - telefon ekran görüntüleri (özellikle
 * yüksek çözünürlüklü PNG'ler) base64'e çevrildiğinde bu sınırı kolayca
 * aşabilir ve istemci tarafında "Error" gibi belirsiz bir hataya yol açar;
 * bu küçültme adımı olmadan ham FileReader çıktısı gönderilirse bu risk
 * canlıya çıkar (bkz. kullanıcı geri bildirimi: site üzerinden takım gücü
 * ekran görüntüsü yükleyen oyuncular hata alıyordu).
 */
export function resizeImageToDataUrl(file, maxDim = 1568, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * AI'dan dönen sonuçları entryContext.aiDraft'a EKLER (üzerine yazmaz) —
 * birden fazla grup (batch) hâlinde gönderilen ekran görüntülerinin
 * sonuçları böylece birikir. Toplam (o ana kadar dolan) üye sayısını döndürür.
 */
function applyAiDraft(results) {
  if (!state.entryContext.aiDraft) state.entryContext.aiDraft = {};
  const draft = state.entryContext.aiDraft;
  const localEdits = state.entryContext.localEdits;
  const stellarSession = state.entryContext.type === "stellar" ? state.entryContext.stellarSession : null;
  (results || []).forEach((r) => {
    if (!r || !r.memberId) return;
    // Stellar Pursuit: okunan puan seçili oturumun alanına yazılır, diğer oturumun
    // (önceki bir yüklemeden gelen) taslağı korunur — iki oturum ayrı ayrı yüklenebilsin.
    if (stellarSession) draft[r.memberId] = { ...(draft[r.memberId] || {}), ["points" + stellarSession]: Number(r.points) || 0 };
    else draft[r.memberId] = r;
    // Bu üye için daha önce kaydedilmiş bir "yerel düzenleme" anlık görüntüsü
    // varsa (bkz. captureEntryRowsLocalEdits), yeni AI sonucunu maskelemesin diye silinir.
    if (localEdits) delete localEdits[r.memberId];
  });
  return Object.keys(draft).length;
}

/**
 * Ekran görüntüsünde görülen ama roster'daki hiçbir üyeyle eşleştirilemeyen
 * satırları (ör. isim değiştirmiş bir oyuncu) modalda görünür, kaydırma
 * sırasında sabit kalan bir uyarı kutusunda yan yana etiketler (chip) hâlinde
 * listeler. Admin, tablodan doğru üyeyi bulup elle işledikçe her etiketin
 * yanındaki ✕ ile o etiketi listeden kaldırabilir (sadece görünümden —
 * ekran görüntüsünü tekrar okutmaz).
 */
function renderUnmatchedBox(unmatched) {
  if (state.entryContext) state.entryContext.aiUnmatched = unmatched && unmatched.length ? unmatched : null;
  const box = document.getElementById("entryUnmatchedBox");
  const list = state.entryContext && state.entryContext.aiUnmatched;
  if (!list || !list.length) {
    box.style.display = "none";
    return;
  }
  document.getElementById("entryUnmatchedTitle").textContent = t("aiUnmatchedTitle").replace("{n}", String(list.length));
  document.getElementById("entryUnmatchedList").innerHTML = list
    .map((u, i) => `<span style="display:inline-flex; align-items:center; gap:6px; background:rgba(0,0,0,0.06); border:1px solid rgba(232,195,74,0.5); border-radius:999px; padding:4px 4px 4px 10px; font-size:12px; color:var(--text-primary);">
      <span><strong>${escapeHtml(u.rawName)}</strong> — ${escapeHtml(u.details)}</span>
      <button onclick="removeUnmatchedItem(${i})" title="${t("aiUnmatchedRemove")}" style="border:none; background:transparent; cursor:pointer; font-weight:700; color:var(--warn-ink); line-height:1; padding:3px 5px; border-radius:50%;">✕</button>
    </span>`)
    .join("");
  box.style.display = "";
}

/** Bir "eşleşmeyen" etiketinin ✕'ine basılınca sadece o etiketi görünümden kaldırır. */
export function removeUnmatchedItem(index) {
  if (!state.entryContext || !state.entryContext.aiUnmatched) return;
  state.entryContext.aiUnmatched.splice(index, 1);
  renderUnmatchedBox(state.entryContext.aiUnmatched);
}

// Tek İSTEKTE gönderilebilecek en fazla ekran görüntüsü sayısı — Vercel'in
// istek gövdesi boyutu sınırının (4.5MB) içinde kalmak için (api/read-screenshot.js
// içindeki MAX_IMAGES ile aynı değer). Bundan fazlası varsa aşağıda otomatik
// gruplara bölünüp arka arkaya gönderilir — kullanıcı için tek bir işlem gibi görünür.
const BATCH_SIZE = 6;
// Toplam seçim için makul bir üst sınır — teknik bir zorunluluk değil, kazara
// yüzlerce dosya seçilip onlarca AI isteği atılmasına karşı bir güvenlik supabı.
const MAX_SCREENSHOTS = 30;

/**
 * /api/read-screenshot'a istek atar; Gemini'nin ücretsiz kotası anlık
 * doluysa (HTTP 429) hemen pes etmek yerine, hata mesajındaki "retry in Ns"
 * ipucunu (yoksa varsayılan 15sn) bekleyip en fazla 2 kez daha dener —
 * onProgress ile bekleme durumunu buton metnine yansıtabilmek için verilir.
 */
export async function postReadScreenshot(body, token, onProgress) {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const res = await fetch("/api/read-screenshot", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify(body)
    });
    const payload = await res.json().catch(() => ({}));
    if (res.ok) return payload;
    if (res.status === 429 && attempt < maxAttempts) {
      const match = /retry in ([\d.]+)s/i.exec(payload.error || "");
      const waitMs = Math.min(match ? Math.ceil(parseFloat(match[1]) * 1000) + 1000 : 15000, 30000);
      if (onProgress) onProgress(waitMs, attempt);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      continue;
    }
    throw new Error(payload.error || `HTTP ${res.status}`);
  }
}

/** "🤖 AI ile Doldur" — seçilen ekran görüntülerini (gerekirse gruplar hâlinde, arka arkaya) sunucuya gönderir, dönen sonuçları taslak olarak tabloya işler. */
export async function handleEntryScreenshot(event) {
  const files = Array.from(event.target.files || []);
  event.target.value = "";
  if (!files.length || !state.entryContext) return;
  if (files.length > MAX_SCREENSHOTS) {
    showToast(t("aiFillTooMany").replace("{n}", String(MAX_SCREENSHOTS)));
    return;
  }
  const { type } = state.entryContext;
  const roster = entryVisibleMembers("").map((m) => ({ id: m.id, name: m.name || "", gameId: m.gameId || "" }));
  if (!roster.length) {
    showToast(t("aiFillNoMembers"));
    return;
  }

  const batches = [];
  for (let i = 0; i < files.length; i += BATCH_SIZE) batches.push(files.slice(i, i + BATCH_SIZE));

  const btn = document.getElementById("t_aiFillBtn");
  const originalLabel = btn ? btn.textContent : "";
  if (btn) btn.disabled = true;

  // Yeni bir okuma turu — önceki taslak/eşleşmeyenler listesinin üstüne değil, sıfırdan birikir.
  // Stellar Pursuit'te taslak SIFIRLANMAZ: admin önce 1. oturumun, sonra 2. oturumun
  // ekran görüntülerini ayrı ayrı yükler; ikinci yükleme birincinin taslağını silmemeli.
  if (type === "stellar") {
    state.entryContext.stellarSession = document.getElementById("stellarAiSession").value === "2" ? "2" : "1";
  } else {
    state.entryContext.aiDraft = null;
  }
  renderUnmatchedBox(null);

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData && sessionData.session ? sessionData.session.access_token : "";

  let matchedCount = 0;
  let failedBatches = 0;
  let firstError = "";
  try {
    for (let i = 0; i < batches.length; i++) {
      if (btn) {
        btn.textContent = batches.length > 1
          ? t("aiFillWorkingBatch").replace("{i}", String(i + 1)).replace("{n}", String(batches.length))
          : t("aiFillWorking");
      }
      try {
        const images = await Promise.all(batches[i].map((file) => resizeImageToDataUrl(file)));
        const payload = await postReadScreenshot({ type, roster, images }, token, (waitMs) => {
          if (btn) btn.textContent = t("aiFillRateLimited").replace("{s}", String(Math.ceil(waitMs / 1000)));
        });
        matchedCount = applyAiDraft(payload.results);
        renderUnmatchedBox((state.entryContext.aiUnmatched || []).concat(payload.unmatched || []));
        renderEntryRows();
      } catch (batchError) {
        console.error(batchError);
        if (!firstError) firstError = batchError && batchError.message ? batchError.message : String(batchError);
        failedBatches++;
      }
    }
    const unmatchedCount = (state.entryContext.aiUnmatched || []).length;
    let message = t("aiFillDone").replace("{n}", String(matchedCount));
    if (unmatchedCount) message += " " + t("aiFillUnmatchedToast").replace("{n}", String(unmatchedCount));
    if (failedBatches) message += " " + t("aiFillBatchFailed").replace("{n}", String(failedBatches)) + (firstError ? ` – ${firstError}` : "");
    showToast(message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = originalLabel; }
  }
}

/**
 * AI'dan dönen (SS) "kim hangi saat dilimine başvurmuş" sonuçlarını
 * entryContext.ssAppliedDraft'a EKLER — `applyAiDraft`'ın tersine, bu draft
 * "AI ile Doldur" (katılım/grup) tarafından SIFIRLANMAZ ve kendisi de o
 * taslağı SIFIRLAMAZ; ikisi tamamen bağımsız taslaklardır. Saat dilimi
 * artık istemciden değil, AI'ın her sonuç için ayrı ayrı bildirdiği
 * `slot` alanından gelir — tek yüklemede karışık saatli birden fazla
 * ekran görüntüsü gönderilebilir, her biri kendi slot alanına yazılır.
 */
function applySsAppliedDraft(results) {
  if (!state.entryContext.ssAppliedDraft) state.entryContext.ssAppliedDraft = {};
  const draft = state.entryContext.ssAppliedDraft;
  const localEdits = state.entryContext.localEdits;
  (results || []).forEach((r) => {
    if (!r || !r.memberId || !r.slot) return;
    if (!draft[r.memberId]) draft[r.memberId] = {};
    draft[r.memberId]["slot" + r.slot] = true;
    if (localEdits) delete localEdits[r.memberId];
  });
  return Object.keys(draft).length;
}

/** "📋 Başvuru Ekran Görüntüsü Yükle" (sadece SS) — birden fazla, karışık saatli ekran görüntüsü birden yüklenebilir; her ekran görüntüsündeki saat etiketini AI kendisi okur. Katılım/grup taslağına (aiDraft) hiç dokunmaz. */
export async function handleSsAppliedScreenshot(event) {
  const files = Array.from(event.target.files || []);
  event.target.value = "";
  if (!files.length || !state.entryContext) return;
  if (files.length > MAX_SCREENSHOTS) {
    showToast(t("aiFillTooMany").replace("{n}", String(MAX_SCREENSHOTS)));
    return;
  }
  const roster = entryVisibleMembers("").map((m) => ({ id: m.id, name: m.name || "", gameId: m.gameId || "" }));
  if (!roster.length) {
    showToast(t("aiFillNoMembers"));
    return;
  }

  // NOT: burada BATCH_SIZE ile gruplamıyoruz — her ekran görüntüsü FARKLI bir
  // saat dilimine ait olabileceğinden, birden fazla farklı-saat ekran
  // görüntüsü aynı isteğe karışırsa model aynı oyuncuyu (yanlışlıkla) tek
  // saate indirgeyip diğerini atlayabiliyor. Bu riski tamamen ortadan
  // kaldırmak için her görsel kendi (tek görselli) isteğinde gönderilir.
  const batches = files.map((file) => [file]);

  const btn = document.getElementById("t_ssAppliedFillBtn");
  const originalLabel = btn ? btn.textContent : "";
  if (btn) btn.disabled = true;

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData && sessionData.session ? sessionData.session.access_token : "";

  let matchedCount = 0;
  let failedBatches = 0;
  let firstError = "";
  try {
    for (let i = 0; i < batches.length; i++) {
      if (btn) {
        btn.textContent = batches.length > 1
          ? t("aiFillWorkingBatch").replace("{i}", String(i + 1)).replace("{n}", String(batches.length))
          : t("aiFillWorking");
      }
      try {
        const images = await Promise.all(batches[i].map((file) => resizeImageToDataUrl(file)));
        const payload = await postReadScreenshot({ type: "ss_applied", roster, images }, token, (waitMs) => {
          if (btn) btn.textContent = t("aiFillRateLimited").replace("{s}", String(Math.ceil(waitMs / 1000)));
        });
        matchedCount = applySsAppliedDraft(payload.results);
        renderUnmatchedBox((state.entryContext.aiUnmatched || []).concat(payload.unmatched || []));
        renderEntryRows();
      } catch (batchError) {
        console.error(batchError);
        if (!firstError) firstError = batchError && batchError.message ? batchError.message : String(batchError);
        failedBatches++;
      }
    }
    let message = t("aiFillDone").replace("{n}", String(matchedCount));
    if (failedBatches) message += " " + t("aiFillBatchFailed").replace("{n}", String(failedBatches)) + (firstError ? ` – ${firstError}` : "");
    showToast(message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = originalLabel; }
  }
}

export async function saveEntry() {
  if (!state.entryContext) return;
  const { type, weekId } = state.entryContext;
  const store = storeFor(type);
  const payloads = [];

  if (type === "svs" || type === "other") {
    document.querySelectorAll("#entryRows tr").forEach((tr) => {
      const memberId = tr.querySelector(".pts-input").dataset.mid;
      const status = tr.querySelector(".status-select").value;
      const points = Number(tr.querySelector(".pts-input").value) || 0;
      const excused = tr.querySelector(".excused-check").checked;
      payloads.push({ week_id: weekId, member_id: memberId, status, points, excused });
    });
  } else if (type === "gvg" || type === "kodgvg") {
    // Tüm satırlar geçerli olmadan hiçbiri kaydedilmez (kısmi/tutarsız bir kayıt kalmasın diye).
    const invalidRow = [...document.querySelectorAll("#entryRows tr")].some((tr) => {
      const raw = tr.querySelector(".pts-input").value.trim();
      return raw && !isDigitsOnly(raw);
    });
    if (invalidRow) {
      showToast(t("invalidNumberField"));
      return;
    }
    // SVS/KoD'un aksine GVG/KoD-GVG'de "henüz girilmedi" (unknown) diye bir
    // durum YOK — puan kutusu her zaman bir sayı gösterir, varsayılanı 0'dır.
    // Admin hiç dokunmadığı (ve zaten var olan bir kaydı da olmayan) satırları
    // da kaydedersek, o üyeler "0 puan aldı" ile "hiç veri girilmedi" arasında
    // AYIRT EDİLEMEZ hale gelir - bu da selfReports.js'teki "eksik üye" ve
    // hatırlatma listesini yanlışlıkla "herkes raporlamış" göstermesine yol
    // açar (canlı bir kullanıcı şikayetiyle doğrulandı). Bu yüzden sadece
    // admin'in GERÇEKTEN değiştirdiği (veya zaten bir kaydı olan, yani bu bir
    // güncelleme olan) satırlar kaydedilir - dokunulmamış satırlar hiç
    // yazılmaz, o üye "eksik" olarak kalmaya devam eder.
    document.querySelectorAll("#entryRows tr").forEach((tr) => {
      const input = tr.querySelector(".pts-input");
      const memberId = input.dataset.mid;
      const hasExistingEntry = store.entries.some((e) => e.memberId === memberId && e.weekId === weekId);
      if (!hasExistingEntry && input.dataset.touched !== "1") return;
      const points = Number(input.value) || 0;
      payloads.push({ week_id: weekId, member_id: memberId, points });
    });
  } else if (type === "stellar") {
    // GVG ile aynı kurallar: tüm satırlar geçerli değilse hiçbiri kaydedilmez, ve admin'in
    // HİÇ dokunmadığı (kaydı da olmayan) satırlar yazılmaz — "veri girilmedi" ile "0 puan"
    // ayırt edilebilsin diye (bkz. yukarıdaki GVG notu).
    const invalidRow = [...document.querySelectorAll("#entryRows tr")].some((tr) =>
      [".pts1-input", ".pts2-input"].some((cls) => {
        const raw = tr.querySelector(cls).value.trim();
        return raw && !isDigitsOnly(raw);
      })
    );
    if (invalidRow) {
      showToast(t("invalidNumberField"));
      return;
    }
    document.querySelectorAll("#entryRows tr").forEach((tr) => {
      const input1 = tr.querySelector(".pts1-input");
      const input2 = tr.querySelector(".pts2-input");
      const memberId = input1.dataset.mid;
      const hasExistingEntry = store.entries.some((e) => e.memberId === memberId && e.weekId === weekId);
      if (!hasExistingEntry && input1.dataset.touched !== "1" && input2.dataset.touched !== "1") return;
      payloads.push({ week_id: weekId, member_id: memberId, points_1: Number(input1.value) || 0, points_2: Number(input2.value) || 0 });
    });
  } else if (type === "league") {
    const invalidRow = [...document.querySelectorAll("#entryRows tr")].some((tr) => {
      const raw = tr.querySelector(".pts-input").value.trim();
      return raw && !isDigitsOnly(raw);
    });
    if (invalidRow) {
      showToast(t("invalidNumberField"));
      return;
    }
    await saveLeagueEntry(store, weekId);
    return;
  } else if (type === "kod") {
    document.querySelectorAll("#entryRows tr").forEach((tr) => {
      const memberId = tr.querySelector(".status-select").dataset.mid;
      const status = tr.querySelector(".status-select").value;
      const points = Number(tr.querySelector(".pts-input").value) || 0;
      const excused = tr.querySelector(".excused-check").checked;
      payloads.push({ week_id: weekId, member_id: memberId, status, points, excused });
    });
  } else {
    document.querySelectorAll("#entryRows tr").forEach((tr) => {
      const aSelect = tr.querySelector('.ss-grp-status[data-grp="A"]');
      const bSelect = tr.querySelector('.ss-grp-status[data-grp="B"]');
      const memberId = aSelect.dataset.mid;
      // Üye en fazla bir grupta (bkz. onSsGroupStatusChange). İkisi de "—" ise ve satır eski
      // (saat dilimli) bir kayıtsa o eski grup/durum aynen korunur; değilse "seçilmedi".
      const picked = aSelect.value ? "A" : bSelect.value ? "B" : "";
      const group = picked || aSelect.dataset.legacyGroup || "";
      const attendStatus = picked ? (picked === "A" ? aSelect.value : bSelect.value) : (aSelect.dataset.legacyStatus || "absent");
      const attended = attendStatus === "joined";
      const excused = attendStatus === "excused";
      const appliedSlot1 = tr.querySelector('.applied-slot-check[data-slot="1"]').checked;
      const appliedSlot2 = tr.querySelector('.applied-slot-check[data-slot="2"]').checked;
      const appliedSlot3 = tr.querySelector('.applied-slot-check[data-slot="3"]').checked;
      payloads.push({
        week_id: weekId, member_id: memberId, group_name: group || null, attended, excused,
        applied_slot_1: appliedSlot1, applied_slot_2: appliedSlot2, applied_slot_3: appliedSlot3
      });
    });
  }

  try {
    const rows = await upsertRecordsBulk(type, payloads);
    rows.forEach((row) => {
      const mapped = mapEntry(type, row);
      const index = store.entries.findIndex((e) => e.memberId === mapped.memberId && e.weekId === mapped.weekId);
      if (index >= 0) store.entries[index] = mapped;
      else store.entries.push(mapped);
    });
    const week = store.weeks.find((w) => w.id === weekId);
    await logActivity("updated", `${type}_entries`, weekId, { name: `${eventTypeLabel(type)}: ${week ? week.label : ""} (${payloads.length} kayıt)` }, state.currentAdminUsername);
    closeEntryModal();
    renderAll();
    showToast(t("toastEntrySaved"));
  } catch (error) {
    console.error(error);
    showToast("Error");
  }
}

/**
 * Rift Battlefield League oturumunu kaydeder:
 *  1. Bu oturumun satırları — listede olan ya da zaten kaydı olan üyeler yazılır.
 *  2. Listeye alınma/çıkarılma, aynı sezonun DİĞER oturumlarına da uygulanır
 *     (oyunda katılımcı listesi sezon boyunca kilitli); o oturumlardaki puanlar korunur.
 *  3. Oturum hâlâ "planlandı" durumundaysa ve en az bir listedeki üyenin puanı
 *     varsa, oturum "oynandı" olarak işaretlenir — Katılım Yarışması sadece oynanmış
 *     oturumları sayar (bkz. engagement.js -> leagueCountedWeeks).
 */
async function saveLeagueEntry(store, weekId) {
  const week = store.weeks.find((w) => w.id === weekId);
  const seasonWeeks = week && week.season ? store.weeks.filter((w) => w.season === week.season && w.id !== weekId) : [];
  const payloads = [];
  const rosterChanges = [];
  document.querySelectorAll("#entryRows tr").forEach((tr) => {
    const input = tr.querySelector(".pts-input");
    const memberId = input.dataset.mid;
    const inRoster = tr.querySelector(".roster-check").checked;
    const points = Number(input.value) || 0;
    const existing = store.entries.find((e) => e.memberId === memberId && e.weekId === weekId);
    if (!existing && !inRoster && points === 0) return;
    payloads.push({ week_id: weekId, member_id: memberId, in_roster: inRoster, points });
    if (!existing || !!existing.inRoster !== inRoster) rosterChanges.push({ memberId, inRoster });
  });
  seasonWeeks.forEach((other) => {
    rosterChanges.forEach(({ memberId, inRoster }) => {
      const existing = store.entries.find((e) => e.memberId === memberId && e.weekId === other.id);
      if (!existing && !inRoster) return;
      if (existing && !!existing.inRoster === inRoster) return;
      payloads.push({ week_id: other.id, member_id: memberId, in_roster: inRoster, points: existing ? (Number(existing.points) || 0) : 0 });
    });
  });

  try {
    const rows = await upsertRecordsBulk("league", payloads);
    rows.forEach((row) => {
      const mapped = mapEntry("league", row);
      const index = store.entries.findIndex((e) => e.memberId === mapped.memberId && e.weekId === mapped.weekId);
      if (index >= 0) store.entries[index] = mapped;
      else store.entries.push(mapped);
    });
    const anyScore = store.entries.some((e) => e.weekId === weekId && e.inRoster && (Number(e.points) || 0) > 0);
    if (week && week.status === "planned" && anyScore) {
      const savedWeek = await dbUpdateWeek("league", weekId, { status: "played" });
      Object.assign(week, mapWeek(savedWeek));
    }
    await logActivity("updated", "league_entries", weekId, { name: `Rift Battlefield League: ${week ? week.label : ""} (${payloads.length} kayıt)` }, state.currentAdminUsername);
    closeEntryModal();
    renderAll();
    showToast(t("toastEntrySaved"));
  } catch (error) {
    console.error(error);
    showToast("Error");
  }
}

// =====================================================================
// HAFTA RAPORU (salt okunur — herkes görebilir, admin girişi gerekmez)
// =====================================================================
function memberEntryFor(store, memberId, weekId) {
  return store.entries.find((e) => e.memberId === memberId && e.weekId === weekId);
}

/** Bir isim listesini renkli başlıklı bir bölüm olarak biçimlendirir. */
function reportSection(title, color, names) {
  return `<div style="margin-bottom:16px;">
    <div style="font-size:12px; font-weight:700; color:${color}; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:6px;">${escapeHtml(title)} (${names.length})</div>
    <div style="font-size:13px; color:var(--text-primary); line-height:1.7;">${names.length ? names.map(escapeHtml).join(", ") : "—"}</div>
  </div>`;
}

/** SVS/KoD/Diğer türü haftalık rapor: katıldı/katılmadı listeleri. SVS/Diğer'de katılanlar puana göre (en yüksek önce) sıralanır — KoD'da puan kavramı olmadığından (bkz. mapEntry) rütbe/isim sırasında bırakılır. */
function buildStatusReportHtml(type, store, week, members) {
  const joined = [];
  const absent = [];
  members.forEach((member) => {
    const entry = memberEntryFor(store, member.id, week.id);
    const status = statusOf(entry);
    if (status === "joined") joined.push({ name: member.name, points: entry ? (Number(entry.points) || 0) : 0 });
    else if (status === "absent") absent.push(entry.excused ? member.name + " (M)" : member.name);
  });
  const joinedNames = type === "kod" ? joined.map((j) => j.name) : joined.sort((a, b) => b.points - a.points).map((j) => j.name);
  return reportSection(t("legendJoined"), "var(--success-ink)", joinedNames)
    + reportSection(t("legendNotJoined"), "var(--danger-ink)", absent);
}

/** Bir SS "grup" (artık seçilen saat dilimi) değerini okunur bir etikete çevirir — eski A/B haftaları da destekler. */
function ssGroupLabel(group) {
  if (group === "1") return t("ssSlot1");
  if (group === "2") return t("ssSlot2");
  if (group === "3") return t("ssSlot3");
  if (group === "A") return t("groupA");
  if (group === "B") return t("groupB");
  return group;
}

/** SS türü haftalık rapor: önce hangi saat dilimine kimlerin başvurduğu, sonra seçilen dilime göre ayrı ayrı katıldı/katılmadı listeleri. */
function buildSsReportHtml(store, week, members) {
  const applied = { "1": [], "2": [], "3": [] };
  members.forEach((member) => {
    const entry = memberEntryFor(store, member.id, week.id);
    if (!entry) return;
    if (entry.appliedSlot1) applied["1"].push(member.name);
    if (entry.appliedSlot2) applied["2"].push(member.name);
    if (entry.appliedSlot3) applied["3"].push(member.name);
  });
  const appliedHtml = (applied["1"].length || applied["2"].length || applied["3"].length)
    ? `<div style="margin-bottom:16px; padding-bottom:16px; border-bottom:1px solid var(--line);">
        <div style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-muted); margin-bottom:8px;">${t("ssAppliedSectionTitle")}</div>
        ${reportSection(t("ssSlot1"), "var(--cyan-ink)", applied["1"])}
        ${reportSection(t("ssSlot2"), "var(--cyan-ink)", applied["2"])}
        ${reportSection(t("ssSlot3"), "var(--cyan-ink)", applied["3"])}
      </div>`
    : "";

  const groups = {};
  members.forEach((member) => {
    const entry = memberEntryFor(store, member.id, week.id);
    if (!entry || !entry.group) return;
    if (!groups[entry.group]) groups[entry.group] = { joined: [], absent: [] };
    const bucket = groups[entry.group];
    if (entry.attended) bucket.joined.push(member.name);
    else bucket.absent.push(entry.excused ? member.name + " (M)" : member.name);
  });
  const groupSection = (label, bucket) => `<div style="margin-bottom:8px;">
      <div style="font-size:13px; font-weight:700; margin-bottom:8px;">${escapeHtml(label)}</div>
      ${reportSection(t("legendJoined"), "var(--success-ink)", bucket.joined)}
      ${reportSection(t("legendNotJoined"), "var(--danger-ink)", bucket.absent)}
    </div>`;
  const groupsHtml = Object.keys(groups).sort().map((key) => groupSection(ssGroupLabel(key), groups[key])).join("");

  return appliedHtml + groupsHtml;
}

/** GVG/KOD-GVG türü haftalık rapor: puana göre (bölge içinde en yüksek önce) yeşil/sarı/kırmızı bölge listeleri. */
function buildGvgReportHtml(store, week, members, type) {
  const zones = { "pill-green": [], "pill-yellow": [], "pill-red": [] };
  members.forEach((member) => {
    const entry = memberEntryFor(store, member.id, week.id);
    const points = entry ? (Number(entry.points) || 0) : 0;
    zones[gvgColorClass(points, type)].push({ name: member.name, points });
  });
  const toLabels = (list) => list.sort((a, b) => b.points - a.points).map((m) => m.name + " (" + formatPower(m.points) + ")");
  return reportSection(t("zoneGreen"), "var(--success-ink)", toLabels(zones["pill-green"]))
    + reportSection(t("zoneYellow"), "var(--warn-ink)", toLabels(zones["pill-yellow"]))
    + reportSection(t("zoneRed"), "var(--danger-ink)", toLabels(zones["pill-red"]));
}

/** Stellar Pursuit haftalık raporu: katılanlar (iki oturumun toplamına göre, en yüksek önce, oturum puanlarıyla) ve hiçbir oturumda puanı olmayanlar. */
function buildStellarReportHtml(store, week, members) {
  const joined = [];
  const absent = [];
  members.forEach((member) => {
    const entry = memberEntryFor(store, member.id, week.id);
    if (!entry && isExempt(member, week)) return;
    const points1 = entry ? (Number(entry.points1) || 0) : 0;
    const points2 = entry ? (Number(entry.points2) || 0) : 0;
    if (points1 > 0 || points2 > 0) joined.push({ name: member.name, points1, points2 });
    else absent.push(member.name);
  });
  const joinedLabels = joined
    .sort((a, b) => (b.points1 + b.points2) - (a.points1 + a.points2))
    .map((m) => `${m.name} (1: ${formatPower(m.points1)} · 2: ${formatPower(m.points2)})`);
  return reportSection(t("legendJoined"), "var(--success-ink)", joinedLabels)
    + reportSection(t("legendNotJoined"), "var(--danger-ink)", absent);
}

/** Rift Battlefield League oturum raporu: listedeki üyeler, eşiği (200.000) geçenler ve geçemeyenler, puana göre. Listede olmayanlar hiç gösterilmez. */
function buildLeagueReportHtml(store, week, members) {
  const joined = [];
  const absent = [];
  members.forEach((member) => {
    const entry = memberEntryFor(store, member.id, week.id);
    if (!entry || !entry.inRoster) return;
    const points = Number(entry.points) || 0;
    (points >= LEAGUE_MIN_POINTS ? joined : absent).push({ name: member.name, points });
  });
  const fmt = (list) => list.sort((a, b) => b.points - a.points).map((m) => `${m.name} (${formatPower(m.points)})`);
  const statusNote = week.status === "played" ? "" : `<p class="footnote-note">${escapeHtml(t("leagueStatus_" + week.status))} — ${escapeHtml(t("leagueNotCountedNote"))}</p>`;
  return statusNote
    + reportSection(t("legendJoined"), "var(--success-ink)", fmt(joined))
    + reportSection(t("leagueBelowMin"), "var(--danger-ink)", fmt(absent));
}

/** Herkesin görebildiği, salt okunur haftalık katılım/puan raporunu açar. */
export function openWeekReportModal(type, weekId) {
  const store = storeFor(type);
  const week = store.weeks.find((w) => w.id === weekId);
  if (!week) return;
  document.getElementById("weekReportTitle").textContent = week.label;
  const members = filteredSortedMembers();
  const bodyHtml = type === "ss" ? buildSsReportHtml(store, week, members)
    : type === "stellar" ? buildStellarReportHtml(store, week, members)
    : type === "league" ? buildLeagueReportHtml(store, week, members)
    : (type === "gvg" || type === "kodgvg") ? buildGvgReportHtml(store, week, members, type)
    : buildStatusReportHtml(type, store, week, members);
  document.getElementById("weekReportBody").innerHTML = bodyHtml;
  document.getElementById("weekReportOverlay").classList.add("active");
}

export function closeWeekReportModal() {
  document.getElementById("weekReportOverlay").classList.remove("active");
}

// =====================================================================
// GENEL RAPOR (salt okunur — herkes görebilir, admin girişi gerekmez)
// =====================================================================
// Haftalık raporun (yukarıda) aksine tek bir haftaya değil, o etkinlik
// türünün TÜM haftalarına birden bakar: her üye için tek bir özet satırı
// (GVG dışında katılım oranı, GVG'de toplam puan) + hafta hafta renkli
// küçük işaretler gösterir. Sıralama, dashboard.js'deki lider tablosuyla
// aynı desende (state.overallReportSortKey/Dir, tıklanan sütun başlığı).

/** Bir hafta + hücre bilgisini rapor tablosundaki küçük renkli bir işarete (chip) çevirir. */
function overallReportChip(week, info) {
  return `<span class="cell-pill ${info.cls}" style="margin:2px; display:inline-block;" title="${escapeHtml(week.label)}">${escapeHtml(week.label)}: ${info.text}</span>`;
}

/** GVG dışındaki türler (svs/ss/kod/other) için üye başına özet satırı üretir. */
function buildOverallReportRow(type, store, member) {
  const ratio = type === "ss" ? ratioSs(store, member) : ratioStatus(store, member);
  const chips = store.weeks.map((week) => {
    const info = type === "ss" ? ssCellInfo(store, member, week)
      : svsOtherCellInfo(store, member, week);
    return overallReportChip(week, info);
  }).join("");
  const sortValue = ratio.den ? ratio.num / ratio.den : -1;
  return { member, sortValue, summaryHtml: formatRatio(ratio.num, ratio.den), chips };
}

/** Stellar Pursuit için üye başına özet satırı: katıldığı (bir oturumda puanı olan) hafta / muaf olmadığı hafta oranı. */
function buildOverallReportRowStellar(store, member) {
  let num = 0;
  let den = 0;
  store.weeks.forEach((week) => {
    const entry = memberEntryFor(store, member.id, week.id);
    if (!entry && isExempt(member, week)) return;
    den++;
    if (entry && ((Number(entry.points1) || 0) > 0 || (Number(entry.points2) || 0) > 0)) num++;
  });
  const chips = store.weeks.map((week) => overallReportChip(week, stellarCellInfo(store, member, week))).join("");
  return { member, sortValue: den ? num / den : -1, summaryHtml: formatRatio(num, den), chips };
}

/** Rift Battlefield League için üye başına özet satırı: eşiği geçtiği oturum / listede olduğu OYNANMIŞ oturum oranı (Katılım Yarışması ile aynı kural). */
function buildOverallReportRowLeague(store, member) {
  let num = 0;
  let den = 0;
  store.weeks.forEach((week) => {
    if (week.status !== "played") return;
    const entry = memberEntryFor(store, member.id, week.id);
    if (!entry || !entry.inRoster) return;
    den++;
    if ((Number(entry.points) || 0) >= LEAGUE_MIN_POINTS) num++;
  });
  const chips = store.weeks.map((week) => overallReportChip(week, leagueCellInfo(store, member, week))).join("");
  return { member, sortValue: den ? num / den : -1, summaryHtml: formatRatio(num, den), chips };
}

/** GVG için üye başına özet satırı üretir: katılım oranı yerine toplam puan anlamlıdır. */
function buildOverallReportRowGvg(store, member, type) {
  const total = sumGvgPoints(store, member.id);
  const chips = store.weeks.map((week) => overallReportChip(week, gvgCellInfo(store, member, week, type))).join("");
  return { member, sortValue: total, summaryHtml: `<span style="color:var(--cyan-ink); font-weight:700;">${formatPower(total)}</span>`, chips };
}

/** Genel rapor satırlarını, tıklanan sütuna göre (lider tablosuyla aynı desende) sıralar. */
function sortOverallReportRows(rows) {
  const key = state.overallReportSortKey;
  const dir = state.overallReportSortDir;
  rows.sort((a, b) => {
    let valueA;
    let valueB;
    if (key === "name") {
      valueA = a.member.name.toLowerCase();
      valueB = b.member.name.toLowerCase();
    } else if (key === "value") {
      valueA = a.sortValue;
      valueB = b.sortValue;
    } else {
      valueA = RANK_ORDER[a.member.rank];
      valueB = RANK_ORDER[b.member.rank];
    }
    if (valueA < valueB) return -1 * dir;
    if (valueA > valueB) return 1 * dir;
    return 0;
  });
  return rows;
}

/** Genel rapor modalının içeriğini, mevcut açık tür ve sıralamaya göre yeniden çizer. */
function renderOverallReport() {
  const type = state.overallReportType;
  if (!type) return;
  const store = storeFor(type);
  const body = document.getElementById("overallReportBody");
  if (!store.weeks.length) {
    body.innerHTML = `<div class="empty-state"><h3>${t("emptyWeeksTitle")}</h3><p>${t("emptyWeeksDesc")}</p></div>`;
    return;
  }

  const members = filteredSortedMembers();
  const rows = sortOverallReportRows(
    members.map((member) => (type === "gvg" || type === "kodgvg") ? buildOverallReportRowGvg(store, member, type)
      : type === "stellar" ? buildOverallReportRowStellar(store, member)
      : type === "league" ? buildOverallReportRowLeague(store, member)
      : buildOverallReportRow(type, store, member))
  );
  const valueHeaderKey = type === "gvg" ? "lbGvgTotal" : type === "kodgvg" ? "lbKodGvgTotal" : type === "stellar" ? "lbStellarRatio" : type === "league" ? "lbLeagueRatio" : type === "ss" ? "lbSsRatio" : type === "kod" ? "lbKodRatio" : type === "svs" ? "lbSvsRatio" : "lbOtherRatio";

  body.innerHTML = `
    <table>
      <thead>
        <tr>
          <th onclick="setOverallReportSort('rank')">${t("thRank")}</th>
          <th onclick="setOverallReportSort('name')">${t("lbMember")}</th>
          <th onclick="setOverallReportSort('value')">${t(valueHeaderKey)}</th>
          <th>${t("thWeeks")}</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map((row) => `
          <tr>
            <td><span class="rank-badge ${rankClass(row.member.rank)}" style="font-size:11px;padding:2px 8px;">${row.member.rank}</span></td>
            <td class="member-name">${escapeHtml(row.member.name)}</td>
            <td class="num-cell">${row.summaryHtml}</td>
            <td>${row.chips}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

/** Sıralama sütununa tıklanınca (lider tablosuyla aynı desende) sıralamayı değiştirir ve yeniden çizer. */
export function setOverallReportSort(key) {
  if (state.overallReportSortKey === key) {
    state.overallReportSortDir *= -1;
  } else {
    state.overallReportSortKey = key;
    state.overallReportSortDir = key === "rank" ? -1 : 1;
  }
  renderOverallReport();
}

/** Herkesin görebildiği, salt okunur — bir etkinlik türünün TÜM haftalarını kapsayan genel raporunu açar. */
export function openOverallReportModal(type) {
  state.overallReportType = type;
  state.overallReportSortKey = "rank";
  state.overallReportSortDir = -1;
  document.getElementById("overallReportOverlay").classList.add("active");
  renderOverallReport();
}

export function closeOverallReportModal() {
  document.getElementById("overallReportOverlay").classList.remove("active");
  state.overallReportType = null;
}
