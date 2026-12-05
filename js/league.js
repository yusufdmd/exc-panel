// =====================================================================
// EXC PANELİ — league.js
// =====================================================================
// "Rift League" (Yarık Savaş Alanı Ligi) sekmesinin tablo render'ı. Her
// sütun bir OTURUMDUR (bkz. sql/add_rift_league.sql): bir sezon en fazla
// 8 oturum (5 ön eleme + Eleme 1-2. tur + Zirve Çarpışması). Sütun
// başlığında oturumun tarihi ve durumu (planlandı/oynandı/oynanmadı)
// görünür. Sezon/oturum ekleme-silme ve toplu giriş mantığı tüm türler
// için ortak olan events.js'dedir; bu dosya sadece `state.league`'i
// okuyup tabloyu çizer (bkz. stellar.js'teki aynı desen).
// =====================================================================

import { state, t, escapeHtml, rankClass, rowNumHtml, cellInfoHtml, leagueCellInfo, registerRenderer, sortMembersForWeek, weekSortIcon } from "./ui.js";
import { filteredSortedMembers } from "./members.js";

function statusBadge(week) {
  if (week.status === "played") return "";
  const icon = week.status === "skipped" ? "⛔" : "⏳";
  return ` <span title="${escapeHtml(t("leagueStatus_" + week.status))}" style="font-size:11px;">${icon}</span>`;
}

export function renderLeague() {
  const table = document.getElementById("tbl-league");
  document.getElementById("empty-league").style.display = state.league.weeks.length ? "none" : "block";
  const list = sortMembersForWeek("league", state.league, filteredSortedMembers());
  const thead = table.querySelector("thead");
  const tbody = table.querySelector("tbody");

  thead.innerHTML = `<tr>
      <th class="sticky-col">${t("thRank")}</th>
      <th class="sticky-col" style="left:105px;">${t("thUsername")}</th>
      ${state.league.weeks.map((week) => `<th class="week-col"${week.status === "skipped" ? ' style="opacity:.55;"' : ""}><div class="week-head"><span class="wname">${escapeHtml(week.label)}${statusBadge(week)}${week.date ? `<br><span style="font-size:10px; color:var(--text-dim); font-weight:400;">${escapeHtml(week.date)}</span>` : ""}</span>
        <span class="week-actions">
          <button class="icon-btn" style="width:20px;height:20px;" onclick="setEventWeekSort('league','${week.id}')" title="${t("sortByWeekTitle")}">${weekSortIcon("league", week.id)}</button>
          <button class="icon-btn" style="width:20px;height:20px;" onclick="openWeekReportModal('league','${week.id}')" title="${t("weekReport")}">📋</button>
          <button class="icon-btn admin-only" style="width:20px;height:20px;" onclick="openWeekModal('league','${week.id}')" title="${t("leagueSessionEditTitle")}">🏷</button>
          <button class="icon-btn admin-only" style="width:20px;height:20px;" onclick="openEntryModal('league','${week.id}')">✎</button>
          <button class="icon-btn danger admin-only" style="width:20px;height:20px;" onclick="deleteWeek('league','${week.id}')">✕</button>
        </span></div></th>`).join("")}
    </tr>`;

  tbody.innerHTML = list.map((member, index) => `
    <tr>
      <td class="sticky-col">${rowNumHtml(index)}<span class="rank-badge ${rankClass(member.rank)}" style="font-size:11px;padding:2px 8px;">${member.rank}</span></td>
      <td class="sticky-col" style="left:105px;">${escapeHtml(member.name)}</td>
      ${state.league.weeks.map((week) => cellInfoHtml(leagueCellInfo(state.league, member, week))).join("")}
    </tr>
  `).join("");
}
registerRenderer(renderLeague);
