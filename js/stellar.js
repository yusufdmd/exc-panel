// =====================================================================
// EXC PANELİ — stellar.js
// =====================================================================
// "Stellar Pursuit" sekmesinin tablo render'ı — puana dayalı, kayıt/başvuru
// olmayan, haftada iki oturumlu bir etkinlik (bkz. sql/add_stellar_pursuit.sql).
// Her hücre iki oturumun puanını ayrı ayrı gösterir (bkz. ui.js ->
// stellarCellInfo). Hafta/kayıt ekleme-silme mantığı tüm etkinlik türleri
// için ortak olan events.js'de bulunur. Bu dosya sadece `state.stellar`'ı
// okuyup tabloyu çizer (bkz. kodgvg.js'teki aynı desen).
// =====================================================================

import { state, t, escapeHtml, rankClass, rowNumHtml, cellInfoHtml, stellarCellInfo, registerRenderer, sortMembersForWeek, weekSortIcon } from "./ui.js";
import { filteredSortedMembers } from "./members.js";

export function renderStellar() {
  const table = document.getElementById("tbl-stellar");
  document.getElementById("empty-stellar").style.display = state.stellar.weeks.length ? "none" : "block";
  const list = sortMembersForWeek("stellar", state.stellar, filteredSortedMembers());
  const thead = table.querySelector("thead");
  const tbody = table.querySelector("tbody");

  thead.innerHTML = `<tr>
      <th class="sticky-col">${t("thRank")}</th>
      <th class="sticky-col" style="left:105px;">${t("thUsername")}</th>
      ${state.stellar.weeks.map((week) => `<th class="week-col"><div class="week-head"><span class="wname">${escapeHtml(week.label)}</span>
        <span class="week-actions">
          <button class="icon-btn" style="width:20px;height:20px;" onclick="setEventWeekSort('stellar','${week.id}')" title="${t("sortByWeekTitle")}">${weekSortIcon("stellar", week.id)}</button>
          <button class="icon-btn" style="width:20px;height:20px;" onclick="openWeekReportModal('stellar','${week.id}')" title="${t("weekReport")}">📋</button>
          <button class="icon-btn admin-only" style="width:20px;height:20px;" onclick="openWeekModal('stellar','${week.id}')" title="${t("weekEditTitle")}">🏷</button>
          <button class="icon-btn admin-only" style="width:20px;height:20px;" onclick="openEntryModal('stellar','${week.id}')">✎</button>
          <button class="icon-btn danger admin-only" style="width:20px;height:20px;" onclick="deleteWeek('stellar','${week.id}')">✕</button>
        </span></div></th>`).join("")}
    </tr>`;

  tbody.innerHTML = list.map((member, index) => `
    <tr>
      <td class="sticky-col">${rowNumHtml(index)}<span class="rank-badge ${rankClass(member.rank)}" style="font-size:11px;padding:2px 8px;">${member.rank}</span></td>
      <td class="sticky-col" style="left:105px;">${escapeHtml(member.name)}</td>
      ${state.stellar.weeks.map((week) => cellInfoHtml(stellarCellInfo(state.stellar, member, week))).join("")}
    </tr>
  `).join("");
}
registerRenderer(renderStellar);
