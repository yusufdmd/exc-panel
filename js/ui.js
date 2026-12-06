// =====================================================================
// EXC PANELİ — ui.js
// =====================================================================
// Bu dosya, uygulamanın tüm modüllerinin ortak temelidir:
//   - Paylaşılan uygulama durumu (state)
//   - Çok dilli metin sözlüğü (i18n) ve çeviri fonksiyonu
//   - Genel biçimlendirme / DOM yardımcıları (toast, rütbe rengi, sayı
//     biçimlendirme, muafiyet hesaplama, hücre boyama kuralları)
//
// Bu dosya BAŞKA HİÇBİR uygulama modülüne (members.js, gvg.js, auth.js,
// app.js, vb.) bağımlı değildir — bağımlılık zinciri tek yönlüdür:
//   config.js/supabase.js -> database.js -> ui.js -> diğer tüm modüller -> app.js
// Bu sayede döngüsel import oluşmaz ve her modül tek bir ortak temelden
// (state + çeviri + biçimlendirme) beslenir.
// =====================================================================

import {
  RANK_ORDER,
  GVG_THRESHOLDS,
  CAMP_LEVELS,
  campLevelSortValue,
  LANGUAGES,
  DEFAULT_LANGUAGE,
  MIGRATION_COLORS,
  MIGRATION_COLOR_ORDER,
  ELEMENTS,
  LEAGUE_MIN_POINTS
} from "./config.js";

// ---------------------------------------------------------------------
// Sabitler
// ---------------------------------------------------------------------
const LANGUAGE_STORAGE_KEY = "exc-lang";
const THEME_STORAGE_KEY = "exc-theme"; // panel/index.html'deki FOUC-önleyici satır-içi script ile AYNI anahtar
const TOAST_DISPLAY_DURATION_MS = 2200;
const LANG_FLAG_LABELS = { tr: "TR", en: "EN", de: "DE", es: "ES", fr: "FR", vi: "VI" };

// ---------------------------------------------------------------------
// Paylaşılan uygulama durumu.
// Tüm modüller bu NESNEYİ import eder ve alanlarını değiştirir; nesnenin
// kendisi asla yeniden atanmaz (böylece her modülde aynı referans geçerli
// kalır). Örnek: `state.members = yeniListe;` doğru, ama
// `import { state } ...; state = { ... };` YANLIŞ ve zaten JS bunu
// import edilen `const` bağlamalar için engeller.
// ---------------------------------------------------------------------
export const state = {
  members: [],
  svs: { weeks: [], entries: [] },
  gvg: { weeks: [], entries: [] },
  ss: { weeks: [], entries: [] },
  kod: { weeks: [], entries: [] },
  kodgvg: { weeks: [], entries: [] },
  stellar: { weeks: [], entries: [] },
  league: { weeks: [], entries: [] },
  other: { weeks: [], entries: [] },
  migration: [],
  migrationPeriods: [],
  migrationActivePeriodId: null,
  pendingProspectApprovalId: null, // "Onayla" ile üye ekleme ekranına gidilirken hangi göç adayının dönüştürüldüğünü hatırlar (bkz. members.js -> saveMember)
  migrationLeads: [], // genel tanıtım sitesindeki formdan gelen, henüz işlenmemiş ham başvurular
  accountVault: [], // "Hesap Kasası" — sadece admin; viewer oturumunda hiç çekilmez (bkz. app.js -> loadAll)
  canAccessVault: false, // admin olmaktan AYRI bir izin — varsayılan kapalı (bkz. auth.js -> applySession)
  nameSuggestions: [], // üyelerden gelen, henüz onaylanmamış isim değişikliği önerileri (bkz. members.js -> renderNameSuggestions)
  selfReportSubmissions: [], // Discord /report-participation ile gelen, henüz onaylanmamış katılım bildirimleri (bkz. selfReports.js)
  teamPowerSuggestions: [], // Discord /suggest-team-power ile gelen, henüz onaylanmamış takım gücü+element önerileri (bkz. teamPowerSuggestions.js)
  pendingLeadProcessingId: null, // "İşle" ile aday ekleme formuna gidilirken hangi başvurunun dönüştürüldüğünü hatırlar (bkz. migration.js -> saveProspect)
  siteLinks: { discordUrl: "", youtubeUrl: "", instagramUrl: "" }, // genel tanıtım sitesindeki Discord/YouTube/Instagram linkleri (bkz. siteLinks.js)
  news: [], // ana sayfadaki "Haberler" bölümünün içeriği (bkz. news.js)
  featuredVideos: [], // ana sayfadaki "YouTube Kanalımız" bölümünde dönen video vitrini (bkz. videos.js)
  activityLog: [], // "Aktivite" sekmesindeki admin aktivite kaydı (bkz. activity.js)
  panelMode: null, // null: seçim ekranı, "data": veri paneli, "site": site editörü — her yeni girişte null'a döner (bkz. auth.js)
  migrationView: "active", // "active" | "failed" — seçili göç döneminde hangi alt liste gösteriliyor (bkz. migration.js -> setMigrationView)
  migrationSortKey: "color",
  migrationSortDir: -1, // -1: varsayılan görünümde Altın üstte, Griye doğru azalan sıra
  migrationColorFilter: "ALL", // "ALL" | MIGRATION_COLORS içinden biri (bkz. migration.js -> setMigrationColorFilter)
  migrationLeadView: "pending", // "pending" | "rejected" (bkz. migration.js -> setMigrationLeadView)
  migrationStatusFilter: "ALL", // "ALL" | "certain" | "waitlist" | "uncertain" (bkz. migration.js -> setMigrationStatusFilter)
  currentTab: "members",
  currentSub: "svs",
  currentLang: DEFAULT_LANGUAGE,
  memberView: "active",
  rankFilter: "ALL",
  elementFilter: "ALL", // "ALL" | "water" | "fire" | "earth" | "electric" (bkz. members.js -> setElementFilter)
  sortKey: "rank",
  sortDir: -1, // -1: varsayılan görünümde R5 üstte, R1'e doğru azalan sıra
  oldFlag: false,
  migratedFlag: false,
  entryContext: null, // { type: 'svs'|'gvg'|'ss'|'other', weekId }
  eventWeekSort: null, // { type, weekId, dir } — puanlı etkinlik tablolarında (gvg/kodgvg/svs/other) bir hafta sütununun başlığındaki sıralama butonuna tıklanınca kurulur; dir 1: en yüksekten en düşüğe, -1: tersi (bkz. setEventWeekSort/sortMembersForWeek)
  powerAiDraft: null, // { memberId: yeni güç } — "AI ile Güç Güncelle" sonucu (artışlar), "Uygula"ya basılana kadar hiçbir şey kaydedilmez (bkz. members.js)
  powerAiSuspicious: null, // { memberId: yeni güç } — düşüş veya aşırı sıçrama, tek tek ✓/✕ onay bekler (bkz. members.js -> isSuspiciousPowerReading)
  powerAiUnmatched: null, // [{ rawName, details }] — ekran görüntüsünde görülen ama roster'da eşleşmeyen satırlar
  boardSortKey: "gvgPts",
  boardSortDir: -1,
  boardSearch: "",
  engagementPeriods: [], // "Katılım Yarışması" dönem geçmişi, en yeni önce — en fazla birinin endDate'i boştur (aktif dönem) (bkz. engagement.js)
  engagementSelectedPeriodId: null, // hangi dönem görüntüleniyor — null ise aktif döneme düşer
  engagementSortKey: "total",
  engagementSortDir: -1,
  engagementBoardTiers: [70, 50, 30], // "Katılım Panosu"nun orta 3 dilim sınırı (100 ve 0 sabit) — kalıcı, Supabase "settings" tablosunda tutulur (bkz. engagement.js -> openEngagementBoardModal/saveEngagementBoardTiers)
  overallReportType: null,
  overallReportSortKey: "rank",
  overallReportSortDir: -1,
  historyMemberId: null,
  isAdmin: false,
  isMember: false, // true: salt okunur "üye" rolü (bkz. sql/add_member_role.sql) — Üyeler/Etkinlikler/Puan Sıralaması görür, düzenleyemez, Göç/Aktivite/Site Editörü'nü hiç görmez
  currentAdminUsername: "", // auth.js buraya Supabase oturumundaki sahte email'i (bkz. ADMIN_LOGIN_DOMAIN) DEĞİL, kullanıcıya gösterilecek çıplak kullanıcı adını yazar
  currentTheme: "light" // "light" | "dark" — varsayılan açık; koyu mod tercihe bağlı (bkz. initThemeFromStorage/setTheme). panel/index.html'deki satır-içi script, JS modülleri yüklenmeden ÖNCE body sınıfını aynı localStorage anahtarına göre uygulayıp yanıp-sönmeyi (FOUC) önler.
};

export { RANK_ORDER, MIGRATION_COLORS, MIGRATION_COLOR_ORDER };

// =====================================================================
// RENDER KAYIT MEKANİZMASI
// =====================================================================
// Bir üye silindiğinde/eklendiğinde sadece üye tablosu değil, etkinlik
// tabloları ve puan sıralaması da güncellenmelidir. Ama members.js,
// gvg.js gibi dosyaların render fonksiyonlarını DOĞRUDAN import etmesi
// (ya da tam tersi) döngüsel bağımlılık yaratır. Çözüm: her domain
// modülü kendi render fonksiyonunu buraya KAYDEDER (module yüklenirken,
// bir kere); `renderAll()` çağrıldığında kayıtlı tüm fonksiyonlar sırayla
// çalışır. Böylece hiçbir domain dosyası bir diğerinin render
// fonksiyonunu bilmek zorunda kalmaz.
const registeredRenderers = [];

/** Bir domain modülünün render fonksiyonunu `renderAll()` kapsamına ekler. */
export function registerRenderer(renderFn) {
  registeredRenderers.push(renderFn);
}

/** Kayıtlı tüm render fonksiyonlarını (üyeler, etkinlik tabloları, puan sıralaması, vb.) sırayla çalıştırır. */
export function renderAll() {
  registeredRenderers.forEach((renderFn) => renderFn());
}

// ---------------------------------------------------------------------
// Aynı sebeple: yedek içe aktarma (backup.js), tüm veriyi Supabase'de
// yeniden oluşturduktan sonra state'i taze ID'lerle senkronize etmek için
// tam bir veritabanı yeniden yüklemesi (app.js'teki loadAll) yapmalıdır.
// loadAll, members.js'deki mapMember'a ve events.js'deki mapWeek/mapEntry'e
// bağımlı olduğu için ui.js'te DEĞİL, app.js'te tanımlanır — o yüzden
// backup.js'in çağırabilmesi için aynı kayıt deseni kullanılır.
// ---------------------------------------------------------------------
let registeredDataLoader = null;

/** app.js kendi `loadAll` fonksiyonunu burada kaydeder (bootstrap sırasında, bir kere). */
export function registerDataLoader(loaderFn) {
  registeredDataLoader = loaderFn;
}

/** Kayıtlı veri yükleyiciyi (app.js'teki loadAll) çalıştırır. */
export async function reloadAllData(silent) {
  if (registeredDataLoader) await registeredDataLoader(silent);
}

// =====================================================================
// I18N — Çok dilli metin sözlüğü
// =====================================================================
export const LANGS = LANGUAGES;
export const LANG_FLAG = LANG_FLAG_LABELS;

const DICT = {
  tr: { appName:'EXC Paneli', tagline:'Üye · Rütbe · Güç & Kamp Seviyesi · Etkinlik Takibi', refresh:'Yenile', backToSite:'← Ana Siteye Dön',
    syncConnecting:'Bağlanıyor…', syncLive:'Canlı — herkes görüyor', syncError:'Bağlantı hatası',
    tabMembers:'Üyeler', tabEvents:'Etkinlikler', tabBoard:'Puan Sıralaması', tabMigration:'Göç',
    addProspect:'+ Aday Ekle', prospectAddTitle:'Aday Ekle', prospectEditTitle:'Adayı Düzenle',
    lblColor:'Unvan', thColor:'Unvan', thServer:'Sunucu', lblServer:'Mevcut Sunucu', lblProspectNote:'Tahmini Gidecek Lonca/Not', lblInvitedBy:'Davet Eden', lblProspectScore:'Göç Puanı',
    colorGold:'İmparatorluk Rakibi', colorPurple:'Hudut Kaptanı', colorBlue:'Keşif Peşinde', colorGray:'Gezgin', colorUnknown:'Bilinmiyor',
    emptyMigrationTitle:'Henüz aday yok', emptyMigrationDesc:'"+ Aday Ekle" ile ilk göç adayını ekle.',
    toastProspectSaved:'Aday kaydedildi.', toastProspectDeleted:'Aday silindi.', confirmDeleteProspect:'Bu adayı silmek istediğinize emin misiniz?',
    approveProspectTitle:'Üye Olarak Onayla', confirmApproveProspect:'Bu adayı üye olarak onaylamak istediğinize emin misiniz? Eksik bilgileri dolduracağınız üye ekleme ekranına yönlendirileceksiniz.',
    leadsHeading:'📥 Göç Başvuruları', thLeadContact:'İletişim', thLeadMessage:'Mesaj', thLeadDate:'Tarih',
    emptyLeadsDesc:'Genel siteden gelen yeni başvurular burada görünecek.',
    siteLinksDesc:'Bu linkler genel tanıtım sitesinde (ana sayfa) kullanılır.',
    chooserTitle:'Ne yapmak istersiniz?', chooserDataTitle:'Veri Paneli', chooserDataDesc:'Üyeler, etkinlikler, göç ve puan sıralaması.',
    chooserSiteTitle:'Site Editörü', chooserSiteDesc:'Ana sayfa linkleri ve haberler.', backToChooser:'← Panel Seçimi', tabSiteLinks:'Site Linkleri',
    lblDiscordUrl:'Discord Davet Linki', lblYoutubeUrl:'YouTube Kanal Linki', lblInstagramUrl:'Instagram Linki',
    toastSiteLinksSaved:'Site linkleri kaydedildi.',
    tabNews:'Haberler', addNews:'+ Haber Ekle', newsAddTitle:'Haber Ekle', newsEditTitle:'Haberi Düzenle',
    lblNewsTitle:'Başlık', lblNewsBody:'İçerik', lblNewsDate:'Tarih', lblNewsImage:'Resim',
    newsTitleRequired:'Haber başlığı gerekli.', toastNewsSaved:'Haber kaydedildi.', toastNewsDeleted:'Haber silindi.',
    confirmDeleteNews:'Bu haberi silmek istediğinize emin misiniz?',
    emptyNewsTitle:'Henüz haber yok', emptyNewsDesc:'"+ Haber Ekle" ile ilk haberi ekle.',
    thNewsImage:'Resim', thNewsTitle:'Başlık', thNewsDate:'Tarih',
    tabVideos:'Videolar', addVideo:'+ Video Ekle', videoAddTitle:'Video Ekle', videoEditTitle:'Videoyu Düzenle',
    lblVideoUrl:'YouTube Video Linki', lblVideoTitle:'Başlık (opsiyonel)',
    invalidVideoUrl:'Geçerli bir YouTube video linki girin.', toastVideoSaved:'Video kaydedildi.', toastVideoDeleted:'Video silindi.',
    confirmDeleteVideo:'Bu videoyu silmek istediğinize emin misiniz?',
    emptyVideosTitle:'Henüz video yok', emptyVideosDesc:'"+ Video Ekle" ile ilk videoyu ekle.',
    thVideoThumb:'Görsel', thVideoTitle:'Başlık', moveUp:'Yukarı Taşı', moveDown:'Aşağı Taşı',
    processLeadTitle:'Aday Olarak İşle', confirmDismissLead:'Bu başvuruyu reddetmek/silmek istediğinize emin misiniz?', migrationLeadLabel:'Göç Başvurusu',
    toastLeadDismissed:'Başvuru silindi.', leadViewPending:'Bekleyen', leadViewRejected:'Elenenler', rejectLeadTitle:'Elenenlere taşı', restoreLeadTitle:'Bekleyenlere geri al', confirmRejectLead:'Bu başvuru elenenlere taşınsın mı?', confirmDeleteLeadPermanently:'Bu başvuru kalıcı olarak silinsin mi? (Aktivite kaydından geri yüklenebilir)', toastLeadRejected:'Başvuru elenenlere taşındı.', toastLeadRestored:'Başvuru bekleyenlere geri alındı.', engagementWinnersTitle:'Kazananlar', engagementWinnersFirst:'1. Kazanan', engagementWinnersSecond:'2. Kazanan', engagementWinnersPick:'— Seçin —', engagementWinnersSame:'1. ve 2. farklı oyuncular olmalı.', engagementWinnersMissing:'Lütfen iki kazananı da seçin.', engagementWinnersConfirm:'Dönemi Kapat',
    tabAccountVault:'🔐 Hesap Kasası', avDesc:'Oyun hesabı devir/sahiplik süreci için tutulan bilgiler. Sadece adminler görebilir.', avAddBtn:'+ Hesap Ekle',
    thAvGameEmail:'Oyun E-postası', thAvGamePassword:'Oyun Şifresi', thAvEmailAccess:'E-posta Erişimi', thAvRecoveryEmail:'Kurtarma E-postası', thAvRecoveryPassword:'Kurtarma Şifresi', thAvNote:'Not',
    emptyAvTitle:'Henüz kayıt yok', emptyAvDesc:'"+ Hesap Ekle" ile ilk kaydı oluştur.',
    lblAvMember:'Bağlı Üye (opsiyonel)', lblAvName:'İsim', lblAvGameEmail:'Oyun Hesabı E-postası', lblAvGamePassword:'Oyun Hesabı Şifresi', lblAvHasEmailAccess:'Kurtarma e-postasına erişim var', lblAvRecoveryEmail:'Kurtarma E-postası', lblAvRecoveryPassword:'Kurtarma E-postası Şifresi', lblAvNote:'Not',
    avNoMemberOption:'— Bağımsız —', avEditTitle:'Hesabı Düzenle', avAddTitle:'Hesap Ekle', avPasswordKeepHint:'Değiştirmek için yazın (boş bırak → aynı kalsın)', avPasswordPlaceholder:'Şifre', avNameRequired:'Lütfen bir isim girin.',
    toastAccountVaultSaved:'Hesap kaydı kaydedildi.', toastAccountVaultDeleted:'Hesap kaydı silindi.', confirmDeleteAccountVault:'Bu hesap kaydını silmek istediğinize emin misiniz?', avDecryptError:'Şifre çözülemedi.', avShow:'Göster', avHide:'Gizle', avStandaloneTag:'Bağımsız',
    lblProspectDate:'Başvuru/Ekleme Tarihi', prospectAddedByLabel:'Ekleyen', prospectUpdatedByLabel:'Son düzenleyen',
    statMigrationTotal:'Toplam Aday', migrationStatusCertain:'Kesin', migrationStatusWaitlist:'Yedek', migrationStatusUncertain:'Belirsiz',
    subMigrationActive:'Adaylar', subMigrationFailed:'Başarısız', statMigrationFailedTotal:'Toplam Başarısız',
    markFailedTitle:'Başarısız İşaretle (Kontenjan Yok)', confirmMarkFailed:'Bu adayı, yeterli kontenjan olmadığı için göç edemedi diye işaretlemek istiyor musunuz? Aday "Başarısız" sekmesine taşınacak.',
    toastProspectFailed:'Aday başarısız olarak işaretlendi.', restoreProspectTitle:'Aday Listesine Geri Al',
    copyToNextPeriodTitle:'Sonraki Döneme Kopyala', confirmCopyProspectToNext:'Bu adayı, yeniden değerlendirilmek üzere en yeni göç dönemine kopyalamak istiyor musunuz? "Belirsiz" durumuyla eklenecek — bu dönemdeki "Başarısız" kaydı silinmeyecek.',
    needNewerPeriodForCopy:'Kopyalamak için önce daha yeni bir göç dönemi oluşturun.', toastProspectCopiedToNext:'Aday yeni döneme kopyalandı.',
    emptyMigrationFailedTitle:'Henüz başarısız aday yok', emptyMigrationFailedDesc:'Kontenjan yetersizliği vb. nedenlerle göç edemeyen adaylar burada listelenir.',
    subMigrationConfirmed:'Onayda', statMigrationConfirmedTotal:'Toplam Onayda',
    markConfirmedTitle:'Onayda Olarak İşaretle', confirmMarkConfirmed:'Bu adayı doğrulandı ve göç edeceği kesinleşti olarak işaretlemek istediğinize emin misiniz? "Onayda" sekmesine taşınacak.',
    toastProspectConfirmed:'Aday onayda olarak işaretlendi.', unconfirmTitle:'Adaylar Listesine Geri Al',
    emptyMigrationConfirmedTitle:'Henüz onaylı aday yok', emptyMigrationConfirmedDesc:'Adaylar sekmesinden ➡️ ile bir adayı buraya taşıyabilirsiniz.',
    subMigrationFinalized:'Tamamlandı', statMigrationFinalizedTotal:'Toplam Tamamlandı',
    markFinalizedTitle:'Tamamlandı Olarak İşaretle', confirmMarkFinalized:'Bu adayın EXC\'ye katılacağı kesinleşti mi? "Tamamlandı" sekmesine taşınacak, oradan üye olarak eklenebilir.',
    toastProspectFinalized:'Aday tamamlandı olarak işaretlendi.', unfinalizeTitle:'Onayda Listesine Geri Al',
    emptyMigrationFinalizedTitle:'Henüz tamamlanan aday yok', emptyMigrationFinalizedDesc:'Onayda sekmesinden ➡️ ile bir adayı buraya taşıyabilirsiniz.',
    addPeriod:'+ Dönem Ekle', periodAddTitle:'Dönem Ekle', periodEditTitle:'Dönemi Düzenle', lblPeriodLabel:'Dönem Etiketi',
    lblPeriodStartDate:'Başlangıç Tarihi', lblPeriodEndDate:'Bitiş Tarihi', periodWord:'Dönem',
    periodNameRequired:'Dönem etiketi gerekli.', confirmDeletePeriod:'Bu dönemi silmek istediğinize emin misiniz? İçindeki tüm adaylar da silinecek.',
    toastPeriodSaved:'Dönem kaydedildi.', toastPeriodDeleted:'Dönem silindi.',
    emptyPeriodsTitle:'Henüz dönem yok', emptyPeriodsDesc:'"+ Dönem Ekle" ile ilk göç dönemini oluştur.',
    needPeriodFirst:'Önce bir göç dönemi oluşturun.',
    statTotal:'Toplam Üye', filterAll:'Tümü', addMember:'+ Üye Ekle', searchPh:'İsim veya ID ile ara…',
    thRank:'Rütbe', thUsername:'Kullanıcı Adı', thId:'ID', thPower:'Güç Seviyesi', powerTotalLabel:'Toplam Güç Seviyesi', thCamp:'Kamp Seviyesi', thTotalPoints:'Toplam Puan',
    emptyMembersTitle:'Henüz üye yok', emptyMembersDesc:'"+ Üye Ekle" ile ilk üyeyi kaydet.',
    memberAddTitle:'Üye Ekle', memberEditTitle:'Üyeyi Düzenle',
    lblUsername:'Kullanıcı Adı', lblGameId:'ID Numarası', thDiscordId:"Discord ID", lblDiscordId:"Discord ID (opsiyonel)", invalidDiscordId:"Discord ID 17-20 basamaklı bir sayı olmalıdır (Discord'da: Kullanıcıya sağ tık > Kullanıcı ID'sini Kopyala).", copyDiscordIdTitle:"Kopyalamak için tıkla", toastDiscordIdCopied:"Discord ID kopyalandı", lblRank:'Rütbe', lblPower:'Güç Seviyesi', lblCamp:'Kamp Seviyesi', lblJoinedAt:'Katılma Tarihi', lblOld:'Eski üye (OLD)',
    powerShorthandHint:'Kısayol: sadece milyon kısmını yaz, gerisini biz tamamlarız (ör. 564 → 564.000.000).',
    cancel:'Vazgeç', save:'Kaydet', close:'Kapat',
    toastMemberSaved:'Üye kaydedildi.', toastMemberDeleted:'Üye silindi.', confirmDeleteMember:'Bu üyeyi silmek istediğinize emin misiniz?',
    nameIdRequired:'Kullanıcı adı ve ID zorunludur.',
    invalidGameId:'ID Numarası sadece rakamlardan oluşmalı ve tam olarak 15 basamak olmalıdır.',
    invalidNumberField:'Bu alan sadece rakamlardan oluşmalıdır.',
    addWeek:'+ Hafta Ekle', weekAddTitle:'Hafta Ekle', lblWeekLabel:'Hafta Etiketi', lblWeekDate:'Tarih', weekNameRequired:'Hafta etiketi gerekli.', weekNamePrefix:'Hafta',
    toastWeekSaved:'Hafta eklendi.', toastWeekDeleted:'Hafta silindi.', confirmDeleteWeek:'Bu haftayı ve tüm verilerini silmek istiyor musunuz?',
    emptyWeeksTitle:'Henüz hafta yok', emptyWeeksDesc:'"+ Hafta Ekle" ile ilk haftayı oluştur.',
    legendJoined:'Katıldı', legendNotJoined:'Katılmadı', legendAttended:'Kayıtlı ve Katıldı', legendRegNotAttend:'Kayıtlı, Katılmadı', legendNoReg:'Kayıt Yok',
    dataVisibilityNote:'Not: İlk 200\'ün dışındaki oyuncular oyun içinde görünmez, bu yüzden buradaki "Katılmadı"/"Bilgi Yok" işareti yanlış olabilir — yanlış görünüyorsa bir yöneticiye bildirin.',
    thJoined:'Katıldı', thPointsCol:'Puan', thGroup:'Grup', thAttended:'Katıldı mı', groupNone:'—', groupA:'A Grubu', groupB:'B Grubu',
    thAppliedSlots:'Başvurduğu Saatler', thAttendStatus:'Katılım Durumu', ssSlot1:'1 (09:00)', ssSlot2:'2 (18:00)', ssSlot3:'3 (23:00)', ssExcusedStatus:'Mazeretli', ssAppliedNotSelected:'Başvurdu', ssAppliedSectionTitle:'Başvurular (Saat Dilimine Göre)', ssAppliedFillBtn:'📋 Başvuru Ekran Görüntüsü Yükle',
    entryTitleSVS:'SVS Girişi', entryTitleGVG:'GVG Girişi', entryTitleSS:'SS Girişi', entryTitleKoD:'King of Desert - SVS (KOD - SVS) Girişi', entryTitleKodGvg:'KOD - GVG Girişi', tpReminderBtn:"💪 Güç Hatırlatması", tpReminderTitle:"💪 Takım Gücü Hatırlatması", tpReminderDesc:"Seçili oyunculara Discord'dan özel mesajla 1. takım (S1) güçlerini güncellemeleri hatırlatılır. Son 7 günde güncelleyenler seçili gelmez; Discord ID'si olmayanlara mesaj gönderilemez.", tpReminderSelectAll:"Tümünü Seç", tpReminderSelectNone:"Hiçbirini Seçme", tpReminderThLast:"Son Güç Güncellemesi", tpReminderThNote:"Not", tpReminderDaysAgo:"{n} gün önce", tpReminderNever:"Hiç güncellenmemiş", tpReminderNoDiscord:"Discord ID yok", tpReminderRecent:"{n} gün önce güncelledi", tpReminderRecentToday:"Bugün güncelledi", tpReminderPending:"{n} gün önce gönderdiği öneri onay bekliyor", tpReminderSelectedCount:"{n} oyuncu seçili", tpReminderSendBtn:"Gönder ({n})", tpReminderConfirm:"{n} oyuncuya Discord'dan takım gücü hatırlatması gönderilsin mi?", tpReminderSentToast:"Hatırlatma {n} oyuncuya gönderildi.", tpReminderFailedTitle:"Bu oyunculara gönderilemedi:", teamPowerReminderEntityLabel:"Takım Gücü Hatırlatması", entryTitleLeague:"Rift Battlefield League Girişi", lbLeagueRatio:"Rift Battlefield League Katılım", leagueAddSeason:"+ Sezon Ekle", leagueSeasonAddTitle:"Lig Sezonu Ekle", leagueSeasonLabel:"Sezon Adı", leagueSeasonPrefix:"{n}. Sezon", leagueSeasonDateLabel:"Ligin açıldığı gün (kayıt başlangıcı)", leagueSeasonHint:"Kaydedince sezonun 8 oturumu tarihleriyle oluşur: 5 ön eleme (açılıştan 10, 13, 17, 20, 24 gün sonra), Eleme 1. Tur (+29), Eleme 2. Tur (+31) ve Zirve Çarpışması (+34). Oyun tarihi kaydırırsa oturum tarihlerini tek tek düzenleyebilirsin. Elendiğimiz aşamadan sonraki oturumları 'Oynanmadı' yap.", leagueSeasonDateRequired:"Ligin açıldığı günü seç.", leagueSeasonExists:"Bu isimde bir sezon zaten var.", leagueSessionEditTitle:"Oturumu Düzenle", leagueSessionLabel:"Oturum Etiketi", lblLeagueStatus:"Durum", leagueStatus_planned:"Planlandı", leagueStatus_played:"Oynandı", leagueStatus_skipped:"Oynanmadı (elendik)", leagueStagePre:"Ön Eleme {n}", leagueStageElim:"Eleme {n}. Tur", leagueStageFinal:"Zirve Çarpışması", leagueInRoster:"Listede", leagueNotInRoster:"—", leagueBelowMin:"200.000 altı (katılmadı)", leagueNotCountedNote:"Katılım Yarışması'nda sayılmıyor.", leagueLegendJoined:"200.000 ve üzeri (katıldı)", leagueLegendNotJoined:"200.000 altı / girmedi (katılmadı)", leagueLegendNeutral:"Listede değil / henüz oynanmadı / elendik", leagueNoteText:"Sadece ligin katılımcı listesindeki üyeler sayılır. Oynanan her oturum Katılım Yarışması'nda 1 puandır; bir sezonda en fazla 8 oturum olabilir (5 ön eleme + 3 eleme). Listede olup sırası gelmediği için oynayamayan da katılmadı sayılır.", leagueEmptyTitle:"Henüz sezon yok", leagueEmptyDesc:"\"+ Sezon Ekle\" ile ligin ilk sezonunu oluştur.", entryTitleStellar:"Stellar Pursuit Girişi", lbStellarRatio:"Stellar Pursuit Katılım", stellarSession1:"1. Oturum", stellarSession2:"2. Oturum", stellarAiSessionLabel:"Yüklenecek ekran görüntüleri hangi oturuma ait?", stellarLegendJoined:"En az bir oturumda puanı var (katıldı)", stellarLegendNotJoined:"İki oturumda da puan yok", selfReportSessionLabel:"Oturum", stellarNoteText:"İki oturumdan birine katılmak yeterli; ikisine de katılan da Katılım Yarışması'nda haftada 1 puan alır.",
    toastEntrySaved:'Kayıt tamamlandı.', notRegistered:'—',
    aiFillBtn:'🤖 AI ile Doldur', aiFillWorking:'AI okuyor…', aiFillWorkingBatch:'AI okuyor ({i}/{n})…', aiFillRateLimited:'Kota doldu, {s}sn sonra tekrar denenecek…', aiFillBatchFailed:'({n} grup okunamadı)', aiFillDone:'{n} üye için dolduruldu, kontrol edip kaydedin.', aiFillError:'AI okuma başarısız oldu.', aiFillNoMembers:'Listede üye yok.', aiFillTooMany:'En fazla {n} fotoğraf birden seçebilirsin.', aiUnmatchedTitle:'⚠️ {n} eşleşmeyen kayıt — elle kontrol et:', aiFillUnmatchedToast:'({n} eşleşmeyen kayıt var, aşağıda listelendi)', aiUnmatchedRemove:'Listeden kaldır', powerAiFillBtn:'🤖 AI ile Güç Güncelle', powerDraftLabel:'{n} üye için yeni güç değeri önerildi — kontrol edip uygula.', applyPowerDraftBtn:'✅ Değişiklikleri Uygula', confirmApplyPowerDraft:'{n} üyenin güç değeri güncellensin mi?', toastPowerDraftApplied:'{n} üyenin gücü güncellendi.', powerSuspiciousLabel:'{n} tanesi düşüş/aşırı sıçrama içerdiği için tablodaki ⚠️ işaretinden tek tek onaylanmayı bekliyor.', powerSuspiciousToast:'({n} tanesi düşüş/sıçrama nedeniyle onay bekliyor)', powerSuspiciousTitle:'Bu değer düşüş veya aşırı sıçrama içeriyor, elle onaylaman gerekiyor.', powerSuspiciousAccept:'Bu değeri onayla', powerSuspiciousReject:'Bu değeri reddet', powerOnlySuspiciousLeft:'Sadece onay bekleyen şüpheli değerler kaldı — önce tablodaki ⚠️ satırlarını tek tek onayla/reddet.',
    boardEmptyTitle:'Henüz veri yok', boardEmptyDesc:'Üye ve etkinlik ekledikçe sıralama burada oluşur.',
    searchMember:'Üye ara…',
    statusYes:'Katıldı', statusNo:'Katılmadı', statusUnknown:'Bilgi Yok', legendUnknown:'Bilgi Yok',
    subOther:'Diğer', addEvent:'+ Etkinlik Ekle', eventAddTitle:'Etkinlik Ekle', lblEventLabel:'Etkinlik Adı', eventNameRequired:'Etkinlik adı gerekli.', eventNamePrefix:'Etkinlik',
    subEngagement:'🏆 Katılım Yarışması', startEngagementPeriod:'🔄 Yeni Dönem Başlat', endEngagementPeriod:'🏁 Dönemi Bitir', confirmEndEngagementPeriod:'Dönemi {date} tarihiyle bitirmek istediğine emin misin? Sıralama kalıcı olarak dondurulur — yeni dönemi istediğin zaman ayrıca başlatabilirsin.', toastEngagementPeriodEnded:'Dönem bitirildi, sıralama donduruldu.', engagementNoActivePeriod:'Şu an aktif bir dönem yok.', deleteEngagementPeriodTitle:'Bu dönemi sil', confirmDeleteEngagementPeriod:'"{date}" dönemini kalıcı olarak silmek istediğine emin misin? Bu dönemin sıralaması/kazananı bir daha geri getirilemez.', toastEngagementPeriodDeleted:'Dönem silindi.', engagementOngoing:'devam ediyor', engagementNewPeriodMustBeAfterStart:'Yeni dönem, mevcut dönemin başlangıcından sonraki bir tarihte başlamalı.', thEngagementTotal:'Toplam', emptyEngagementTitle:'Bu dönemde henüz veri yok', emptyEngagementDesc:'Dönem başladıktan sonra ilk hafta eklendiğinde burada görünecek.', confirmStartNewEngagementPeriod:'Yeni bir dönem başlatmak istediğine emin misin? Sıralama {date} tarihinden itibaren sıfırdan sayılmaya başlar (geçmiş veri silinmez).', toastEngagementPeriodStarted:'Yeni dönem başlatıldı.',
    engagementBoardBtn:'🏆 Katılım Panosu', downloadEngagementBoard:'📥 Görsel Olarak İndir', engagementBoardFileName:'katilim-panosu', ebSendBtn:"📣 Discord'a Gönder", ebSendTitle:"📣 Panoyu Discord'a Gönder", ebSendDesc:"{period} görseli, yazdığın mesajla birlikte Discord'a gönderilecek.", ebSendMessageLabel:"Mesaj", ebSendMentionNote:"@everyone / @here yazarsan herkese bildirim gider.", ebSendSubmit:"Gönder", ebSending:"Gönderiliyor…", ebSendConfirm:"Pano Discord'a gönderilsin mi? Bu işlem geri alınamaz.", toastEbSent:"Pano Discord'a gönderildi.", actionSent:"Gönderildi",
ebParticipationWord:'Katılım', ebFootnote:'%50\'nin altındaysan daha çok etkinliğe katılmayı düşün!', ebInvalidTiers:'Dilim sınırları 1-99 arasında ve azalan sırada (ör. 70, 50, 30) olmalı.', ebTiersSaved:'Katılım panosu dilimleri kaydedildi.',
    ebSettingsBtnTitle:'Dilim sınırlarını ayarla', ebSettingsTitle:'Katılım Panosu Dilimleri', ebSettingsSubtitle:'En üst (%100) ve en alt dilim sabittir, aradaki 3 sınırı sen belirlersin.', ebSetting2Label:'2. Dilim Sınırı (%)', ebSetting3Label:'3. Dilim Sınırı (%)', ebSetting4Label:'4. Dilim Sınırı (%)',
    toastEventSaved:'Etkinlik eklendi.', toastEventDeleted:'Etkinlik silindi.', confirmDeleteEvent:'Bu etkinliği ve tüm verilerini silmek istiyor musunuz?',
    emptyEventsTitle:'Henüz etkinlik yok', emptyEventsDesc:'"+ Etkinlik Ekle" ile ilk etkinliği oluştur.',
    entryTitleOther:'Diğer Etkinlik Girişi', thStatus:'Durum',
    lbRankCol:'Sıra', lbMember:'Üye', lbGvgTotal:'GVG Toplam', lbKodGvgTotal:'KOD - GVG Toplam', lbSvsTotal:'SVS Toplam', lbSvsRatio:'SVS Katılım', lbSsRatio:'SS Katılım', lbKodRatio:'KOD - SVS Katılım', lbOtherTotal:'Diğer Toplam', lbOtherRatio:'Diğer Katılım',
    lbParticipation:'Genel Katılım (Son 4 Hafta)', belowThresholdTitle:'Katılım %50\'nin altında',
    participationReportBtn:'📊 Katılım Raporu', participationReportTitle:'Katılım Raporu',
    groupAboveThreshold:'🟢 Eşik Üstü (≥ %50)', groupBelowThreshold:'🔴 Eşik Altı (< %50)', groupNoData:'⚪ Henüz Veri Yok',
    exemptLabel:'Muaf', powerHistory:'Güç Geçmişi', teamPowerHistoryTitle:'1. Takım Gücü Geçmişi', restoreMember:'Aktif Üyeye Al',
    exportBackupLabel:'Yedekle', importBackupLabel:'İçe Aktar', backupSuccess:'Yedek indirildi.',
    importConfirm:'Bu dosyadaki veriler herkesin gördüğü ortak veriyle değiştirilecek. Devam edilsin mi?',
    importSuccess:'Veriler içe aktarıldı.', importFail:'Dosya okunamadı veya bozuk.',
    subActiveMembers:'Aktif Üyeler', subOldMembers:'Eski Üyeler (OLD)',
    thDate:'Tarih', thPowerVal:'Güç', thDelta:'Fark', thExcused:'Mazeretli',
    loginTitle:'Yönetici Girişi', lblEmail:'E-posta', lblPassword:'Şifre', loginBtn:'Giriş Yap', logoutBtn:'Çıkış Yap',
    gateDesc:'Bu panele giriş yapmak için hesabınızla oturum açın.',
    loginFailed:'Giriş başarısız.', loginSuccess:'Giriş yapıldı.', logoutSuccess:'Çıkış yapıldı.',
    emailPasswordRequired:'Kullanıcı adı ve şifre gerekli.', viewOnlyLabel:'Salt okunur',
    changePasswordMenuLabel:'Şifre Değiştir', changePasswordTitle:'Şifremi Değiştir',
    lblCurrentPassword:'Mevcut Şifre', lblNewPassword:'Yeni Şifre', lblConfirmNewPassword:'Yeni Şifre (Tekrar)', changePasswordBtn:'Değiştir',
    msgPasswordsDontMatch:'Yeni şifreler eşleşmiyor.', msgPasswordTooShort:'Şifre en az 8 karakter olmalı.',
    msgCurrentPasswordWrong:'Mevcut şifre yanlış.', toastPasswordChanged:'Şifreniz değiştirildi.', clickToExpand:'Tamamını görmek için tıklayın',
    previousNames:'Önceki Kullanıcı Adları',
    userChangedHistoryLabel:'🔄 Kullanıcı Değişti — Önceki Kullanıcı',
    lblUserChanged:'Kullanıcı Değişikliği', userChangedBtn:'🔄 Kullanıcı Değişti',
    confirmUserChanged:'Bu hesabı bugün itibariyle yeni bir kullanıcının devraldığını işaretlemek istiyor musunuz? Bu tarihten önceki etkinlik haftaları bu üye için otomatik olarak muaf sayılacak. Devam ederseniz kullanıcı adı alanı temizlenecek — yeni kullanıcının adını girip Kaydet\'e basmayı unutmayın (güç seviyesi değiştiyse onu da güncelleyebilirsiniz).',
    userChangedStagedLabel:'Kullanıcı değişikliği',
    subMigratedMembers:'Göç Edenler', lblMigratedTo:'Göç Ettiği Sunucu',
    lblMigrated:'Başka sunucuya göç etti', migratedTag:'Göç Etti', convertedTag:'✓ Üye Oldu',
    suggestNameChangeTitle:'İsim Değişikliği Öner', lblSuggestedName:'Yeni Kullanıcı Adı Önerisi',
    nameSuggestionRequired:'Lütfen yeni bir kullanıcı adı önerisi yazın.', nameSuggestionSameAsCurrent:'Önerilen ad, mevcut adla aynı.',
    submitSuggestionBtn:'Gönder', toastNameSuggestionSent:'İsim değişikliği öneriniz gönderildi, yöneticiler inceleyecek.',
    nameSuggestionsHeading:'📝 İsim Önerileri', emptyNameSuggestionsDesc:'Üyelerden gelen isim değişikliği önerileri burada görünecek.',
    thSuggestedName:'Önerilen Ad', approveNameSuggestionTitle:'Öneriyi Onayla',
    confirmApproveNameSuggestion:'Bu ismi onaylayıp üyenin kayıtlı adını değiştirmek istiyor musunuz?', confirmDismissNameSuggestion:'Bu öneriyi reddetmek istediğinize emin misiniz?',
    toastNameSuggestionApproved:'İsim değişikliği onaylandı.', toastNameSuggestionDismissed:'Öneri reddedildi.',
    nameSuggestionMemberGone:'Bu öneriyi yapan üye artık listede yok.',
    selfReportsHeading:'🖼️ Discord\'dan Kendi Bildirdiği Katılımlar', emptySelfReportsDesc:'Oyuncuların /report-participation komutuyla Discord\'dan kendi gönderdiği katılım kayıtları burada görünecek.',
    thSelfReportMember:'Üye', thSelfReportEvent:'Etkinlik', thSelfReportSummary:'AI Okuması', thSelfReportDate:'Tarih',
    selfReportUnmatched:'AI görselde bu üyeyi bulamadı', selfReportViewImage:'Ekran görüntüsünü gör', selfReportNoWeek:'hafta bulunamadı',
    approveSelfReportTitle:'Onayla ve kaydet', rejectSelfReportTitle:'Reddet',
    confirmApproveSelfReport:'Bu kaydı onaylayıp ilgili etkinlik tablosuna işlemek istiyor musunuz?', confirmRejectSelfReport:'Bu bildirimi reddetmek istediğinize emin misiniz?',
    toastSelfReportApproved:'Bildirim onaylandı ve kaydedildi.', toastSelfReportRejected:'Bildirim reddedildi.',
    actionApproved:'Onaylandı', actionRejected:'Reddedildi', selfReportEntityLabel:'Kendi Bildirimi',
    nameSuggestionEntityLabel:'İsim Önerisi', teamPowerSuggestionEntityLabel:'Takım Gücü Önerisi',
    confirmRestoreSelfReport:'Bu onayı geri almak istiyor musunuz? Etkinlik tablosundaki ilgili kayıt, onaydan önceki haline döndürülecek (ya da hiç yoksa silinecek) ve bildirim tekrar bekleyen kuyruğa düşecek.',
    toastSelfReportRestored:'Onay geri alındı.', selfReportPreviousValue:'Onaydan önceki değer', selfReportNoPreviousValue:'Yoktu (yeni kayıt oluşturulmuştu)',
    selfReportGapsHeading:'📋 Bu Hafta Eksik Olanlar', selfReportGapsDesc:'Aktif olup bu haftanın verisini (elle ya da Discord\'dan) hiç göndermemiş üyeler. 🔗 işareti, o üyenin Discord ID\'sinin henüz bağlı olmadığını gösterir (Discord\'dan kendi bildiremez).', selfReportGapsNone:'Eksik yok 🎉', selfReportGapNoDiscord:'Discord ID\'si bağlı değil', selfReportGapCount:'eksik üye',
    sendReminderBtn:'Hatırlat', sendReminderTitle:'Discord\'u bağlı eksik üyelere hatırlatma DM\'i gönder',
    confirmSendReminder:'Discord\'u bağlı, bu hafta eksik olan herkese şimdi bir hatırlatma DM\'i gönderilsin mi?',
    toastReminderSent:'Hatırlatma gönderildi',
    thSelfReportGapEvent:'Etkinlik', thSelfReportGapWeek:'Hafta', thSelfReportGapMembers:'Eksik Üyeler',
    selfReportUploadBtn:'📸 Katılımını Bildir', selfReportUploadTitle:'📸 Katılımını Bildir', selfReportUploadDesc:'Etkinliği ve kendi adını seç, ekran görüntünü yükle — AI puanını okuyacak, bir yönetici onayladıktan sonra işlenecek.',
    lblSelfReportEvent:'Etkinlik', lblSelfReportMember:'Senin adın', lblSelfReportImage:'Ekran Görüntüsü', selfReportUploadSubmitBtn:'Gönder',
    toastSelfReportUploadSent:'Gönderildi — bir yöneticinin onayını bekliyor.',
    selfReportReviewTitle:'Katılımı Onayla / Düzelt', lblSelfReportWeek:'Hafta', selfReportReviewApproveBtn:'✅ Onayla',
    teamPowerUploadBtn:'📸 Takım Gücü Ekle', teamPowerUploadTitle:'📸 Takım Gücü Ekle', teamPowerUploadDesc:'Üyeyi seç, "1. Ekip" ekran görüntüsünü yükle — AI takım gücü/elementini okuyacak, Takım Gücü Önerileri kuyruğuna düşecek.',
    lblClaimedElement:'Element (biliyorsan, opsiyonel)', teamPowerReviewTitle:'Takım Gücünü Onayla / Düzelt',
    teamPowerMismatchShort:'Element uyuşmazlığı ⚠️', teamPowerMismatchWarning:'⚠️ Beyan edilen element {claimed}, ama AI ekran görüntüsünde {ai} görüyor — hangisinin doğru olduğunu kontrol et.',
    lblHawkBoss:"Şahin Boss'u (Sky-Held Hawk)", lblSnakeBoss:"Yılan Boss'u (Ophidillain)", lblBossUnlocks:"Araştırma Boss'ları (opsiyonel)",
    bossShortHawk:'Şahin', bossShortSnake:'Yılan',
    teamPowerSuggestionsHeading:'💪 Discord\'dan Takım Gücü Önerileri', emptyTeamPowerSuggestionsDesc:'Oyuncuların /suggest-team-power komutuyla Discord\'dan kendi gönderdiği 1. Takım gücü/element önerileri burada görünecek.',
    thTeamPowerMember:'Üye', thTeamPowerElement:'Element', thTeamPowerValue:'Takım Gücü', thTeamPowerDate:'Tarih',
    weekReport:'Hafta Raporu', sortByWeekTitle:'Bu haftaya göre sırala', zoneGreen:'Yeşil Bölge', zoneYellow:'Sarı Bölge', zoneRed:'Kırmızı Bölge',
    weekEditTitle:'Haftayı Düzenle', eventEditTitle:'Etkinliği Düzenle',
    overallReportBtn:'📊 Genel Rapor', overallReport:'Genel Rapor', thWeeks:'Haftalar',
    thTeam:'1. Takım', lblTeamPower:'1. Takım Gücü', lblTeamElement:'1. Takım Elementi',
    exportBtn:'⬇️ Dışa Aktar', exportSelectAll:'Tümünü Seç', exportSelectNone:'Tümünü Kaldır', exportNoSelection:'Lütfen en az bir seçenek işaretleyin.', thListView:'Liste',
    elementWater:'Su', elementFire:'Ateş', elementEarth:'Toprak', elementElectric:'Elektrik', elementNone:'Element Yok',
    tabActivity:'Aktivite', thWhen:'Tarih', thAdmin:'Admin', thAction:'İşlem', thType:'Tür', thEntity:'Üye', entryKindLabel:'Girişi', restoreActionTitle:'Geri Yükle', confirmRestoreMember:'Bu üyeyi (ve varsa etkinlik kayıtlarını) geri yüklemek istediğine emin misin?', confirmRestoreWeek:'Bu haftayı (ve tüm üyelerin o haftaya ait kayıtlarını) geri yüklemek istediğine emin misin?', toastMemberRestored:'Üye geri yüklendi.', toastWeekRestored:'Hafta geri yüklendi.', confirmRestoreGeneric:'Bu kaydı geri yüklemek istediğine emin misin?', toastGenericRestored:'Kayıt geri yüklendi.', activityDetailsTitle:'Detayları gör', snapshotNoData:'Bu kayıt için ayrıntı bulunamadı.', snapshotPowerHistory:'Güç Geçmişi', snapshotTeamPowerHistory:'1. Takım Gücü Geçmişi', snapshotEntryCounts:'Etkinlik Kayıtları',
    actionCreated:'Eklendi', actionUpdated:'Güncellendi', actionDeleted:'Silindi', actionRestored:'Geri Alındı',
    emptyActivityTitle:'Henüz aktivite yok', emptyActivityDesc:'Üye ekleme/düzenleme/silme işlemleri burada listelenecek.',
    switchToDark:'Koyu temaya geç', switchToLight:'Açık temaya geç' },
  en: { appName:'EXC Panel', tagline:'Members · Rank · Power & Camp Level · Event Tracking', refresh:'Refresh', backToSite:'← Back to Site',
    syncConnecting:'Connecting…', syncLive:'Live — everyone sees this', syncError:'Connection error',
    tabMembers:'Members', tabEvents:'Events', tabBoard:'Leaderboard', tabMigration:'Migration',
    addProspect:'+ Add Candidate', prospectAddTitle:'Add Candidate', prospectEditTitle:'Edit Candidate',
    lblColor:'Title', thColor:'Title', thServer:'Server', lblServer:'Current Server', lblProspectNote:'Predicted Destination Guild/Note', lblInvitedBy:'Invited By', lblProspectScore:'Migration Score',
    colorGold:'Empire Challenger', colorPurple:'Frontier Captain', colorBlue:'Discovery Seeker', colorGray:'Voyager', colorUnknown:'Unknown',
    emptyMigrationTitle:'No candidates yet', emptyMigrationDesc:'Use "+ Add Candidate" to add the first migration candidate.',
    toastProspectSaved:'Candidate saved.', toastProspectDeleted:'Candidate deleted.', confirmDeleteProspect:'Are you sure you want to delete this candidate?',
    approveProspectTitle:'Approve as Member', confirmApproveProspect:'Are you sure you want to approve this candidate as a member? You will be taken to the add-member screen to fill in the missing details.',
    leadsHeading:'📥 Migration Applications', thLeadContact:'Contact', thLeadMessage:'Message', thLeadDate:'Date',
    emptyLeadsDesc:'New applications from the main site will appear here.',
    siteLinksDesc:'These links are used on the public landing page (home page).',
    chooserTitle:'What would you like to do?', chooserDataTitle:'Data Panel', chooserDataDesc:'Members, events, migration, and leaderboard.',
    chooserSiteTitle:'Site Editor', chooserSiteDesc:'Home page links and news.', backToChooser:'← Panel Selection', tabSiteLinks:'Site Links',
    lblDiscordUrl:'Discord Invite Link', lblYoutubeUrl:'YouTube Channel Link', lblInstagramUrl:'Instagram Link',
    toastSiteLinksSaved:'Site links saved.',
    tabNews:'News', addNews:'+ Add News', newsAddTitle:'Add News', newsEditTitle:'Edit News',
    lblNewsTitle:'Title', lblNewsBody:'Body', lblNewsDate:'Date', lblNewsImage:'Image',
    newsTitleRequired:'News title is required.', toastNewsSaved:'News saved.', toastNewsDeleted:'News deleted.',
    confirmDeleteNews:'Are you sure you want to delete this news item?',
    emptyNewsTitle:'No news yet', emptyNewsDesc:'Use "+ Add News" to add the first news item.',
    thNewsImage:'Image', thNewsTitle:'Title', thNewsDate:'Date',
    tabVideos:'Videos', addVideo:'+ Add Video', videoAddTitle:'Add Video', videoEditTitle:'Edit Video',
    lblVideoUrl:'YouTube Video Link', lblVideoTitle:'Title (optional)',
    invalidVideoUrl:'Enter a valid YouTube video link.', toastVideoSaved:'Video saved.', toastVideoDeleted:'Video deleted.',
    confirmDeleteVideo:'Are you sure you want to delete this video?',
    emptyVideosTitle:'No videos yet', emptyVideosDesc:'Use "+ Add Video" to add the first video.',
    thVideoThumb:'Image', thVideoTitle:'Title', moveUp:'Move Up', moveDown:'Move Down',
    processLeadTitle:'Process as Candidate', confirmDismissLead:'Are you sure you want to dismiss/delete this request?', migrationLeadLabel:'Migration Application',
    toastLeadDismissed:'Request deleted.', leadViewPending:'Pending', leadViewRejected:'Rejected', rejectLeadTitle:'Move to rejected', restoreLeadTitle:'Restore to pending', confirmRejectLead:'Move this application to rejected?', confirmDeleteLeadPermanently:'Permanently delete this application? (It can be restored from the Activity log)', toastLeadRejected:'Application moved to rejected.', toastLeadRestored:'Application restored to pending.', engagementWinnersTitle:'Winners', engagementWinnersFirst:'1st Place', engagementWinnersSecond:'2nd Place', engagementWinnersPick:'— Select —', engagementWinnersSame:'1st and 2nd must be different players.', engagementWinnersMissing:'Please select both winners.', engagementWinnersConfirm:'Close Period',
    tabAccountVault:'🔐 Account Vault', avDesc:'Information kept for the game account handover/ownership process. Only admins can see this.', avAddBtn:'+ Add Account',
    thAvGameEmail:'Game Email', thAvGamePassword:'Game Password', thAvEmailAccess:'Email Access', thAvRecoveryEmail:'Recovery Email', thAvRecoveryPassword:'Recovery Password', thAvNote:'Note',
    emptyAvTitle:'No entries yet', emptyAvDesc:'Use "+ Add Account" to create the first one.',
    lblAvMember:'Linked Member (optional)', lblAvName:'Name', lblAvGameEmail:'Game Account Email', lblAvGamePassword:'Game Account Password', lblAvHasEmailAccess:'Has access to the recovery email', lblAvRecoveryEmail:'Recovery Email', lblAvRecoveryPassword:'Recovery Email Password', lblAvNote:'Note',
    avNoMemberOption:'— Standalone —', avEditTitle:'Edit Account', avAddTitle:'Add Account', avPasswordKeepHint:'Type to change (leave blank to keep)', avPasswordPlaceholder:'Password', avNameRequired:'Please enter a name.',
    toastAccountVaultSaved:'Account entry saved.', toastAccountVaultDeleted:'Account entry deleted.', confirmDeleteAccountVault:'Are you sure you want to delete this account entry?', avDecryptError:'Could not decrypt.', avShow:'Show', avHide:'Hide', avStandaloneTag:'Standalone',
    lblProspectDate:'Application/Added Date', prospectAddedByLabel:'Added by', prospectUpdatedByLabel:'Last edited by',
    statMigrationTotal:'Total Candidates', migrationStatusCertain:'Certain', migrationStatusWaitlist:'Waitlisted', migrationStatusUncertain:'Uncertain',
    subMigrationActive:'Candidates', subMigrationFailed:'Failed', statMigrationFailedTotal:'Total Failed',
    markFailedTitle:'Mark as Failed (No Slot Available)', confirmMarkFailed:'Mark this candidate as unable to migrate due to insufficient slots? They will move to the "Failed" tab.',
    toastProspectFailed:'Candidate marked as failed.', restoreProspectTitle:'Restore to Candidate List',
    copyToNextPeriodTitle:'Copy to Next Period', confirmCopyProspectToNext:'Copy this candidate to the newest migration period for re-evaluation? They will be added with "Uncertain" status — the "Failed" record in this period will not be deleted.',
    needNewerPeriodForCopy:'Create a newer migration period first before copying.', toastProspectCopiedToNext:'Candidate copied to the new period.',
    emptyMigrationFailedTitle:'No failed candidates yet', emptyMigrationFailedDesc:'Candidates who couldn\'t migrate (e.g. no available slot) are listed here.',
    subMigrationConfirmed:'Confirmed', statMigrationConfirmedTotal:'Total Confirmed',
    markConfirmedTitle:'Mark as Confirmed', confirmMarkConfirmed:'Are you sure you want to mark this candidate as verified and certain to migrate? They will move to the "Confirmed" tab.',
    toastProspectConfirmed:'Candidate marked as confirmed.', unconfirmTitle:'Send Back to Candidate List',
    emptyMigrationConfirmedTitle:'No confirmed candidates yet', emptyMigrationConfirmedDesc:'Use ➡️ on a candidate in the Candidates tab to move them here.',
    subMigrationFinalized:'Completed', statMigrationFinalizedTotal:'Total Completed',
    markFinalizedTitle:'Mark as Completed', confirmMarkFinalized:'Is it certain this candidate is joining EXC specifically? They will move to the "Completed" tab, from which they can be added as a member.',
    toastProspectFinalized:'Candidate marked as completed.', unfinalizeTitle:'Send Back to Confirmed List',
    emptyMigrationFinalizedTitle:'No completed candidates yet', emptyMigrationFinalizedDesc:'Use ➡️ on a candidate in the Confirmed tab to move them here.',
    addPeriod:'+ Add Period', periodAddTitle:'Add Period', periodEditTitle:'Edit Period', lblPeriodLabel:'Period Label',
    lblPeriodStartDate:'Start Date', lblPeriodEndDate:'End Date', periodWord:'Period',
    periodNameRequired:'Period label is required.', confirmDeletePeriod:'Are you sure you want to delete this period? All candidates in it will also be deleted.',
    toastPeriodSaved:'Period saved.', toastPeriodDeleted:'Period deleted.',
    emptyPeriodsTitle:'No periods yet', emptyPeriodsDesc:'Use "+ Add Period" to create the first migration period.',
    needPeriodFirst:'Create a migration period first.',
    statTotal:'Total Members', filterAll:'All', addMember:'+ Add Member', searchPh:'Search by name or ID…',
    thRank:'Rank', thUsername:'Username', thId:'ID', thPower:'Power Level', powerTotalLabel:'Total Power Level', thCamp:'Camp Level', thTotalPoints:'Total Points',
    emptyMembersTitle:'No members yet', emptyMembersDesc:'Use "+ Add Member" to add the first one.',
    memberAddTitle:'Add Member', memberEditTitle:'Edit Member',
    lblUsername:'Username', lblGameId:'ID Number', thDiscordId:"Discord ID", lblDiscordId:"Discord ID (optional)", invalidDiscordId:"Discord ID must be a 17-20 digit number (in Discord: right-click the user > Copy User ID).", copyDiscordIdTitle:"Click to copy", toastDiscordIdCopied:"Discord ID copied", lblRank:'Rank', lblPower:'Power Level', lblCamp:'Camp Level', lblJoinedAt:'Join Date', lblOld:'Old member (OLD)',
    powerShorthandHint:"Shortcut: just type the millions part, we'll fill in the rest (e.g. 564 → 564,000,000).",
    cancel:'Cancel', save:'Save', close:'Close',
    toastMemberSaved:'Member saved.', toastMemberDeleted:'Member deleted.', confirmDeleteMember:'Are you sure you want to delete this member?',
    nameIdRequired:'Username and ID are required.',
    invalidGameId:'ID Number must contain only digits and be exactly 15 digits long.',
    invalidNumberField:'This field must contain only digits.',
    addWeek:'+ Add Week', weekAddTitle:'Add Week', lblWeekLabel:'Week Label', lblWeekDate:'Date', weekNameRequired:'Week label is required.', weekNamePrefix:'Week',
    toastWeekSaved:'Week added.', toastWeekDeleted:'Week deleted.', confirmDeleteWeek:'Delete this week and all its data?',
    emptyWeeksTitle:'No weeks yet', emptyWeeksDesc:'Use "+ Add Week" to create the first one.',
    legendJoined:'Joined', legendNotJoined:'Not joined', legendAttended:'Registered & Attended', legendRegNotAttend:'Registered, Absent', legendNoReg:'Not Registered',
    dataVisibilityNote:'Note: Players outside the top 200 aren\'t visible in-game, so a "Not Joined"/"No Data" mark here may be inaccurate — flag it to an admin if it looks wrong.',
    thJoined:'Joined', thPointsCol:'Points', thGroup:'Group', thAttended:'Attended', groupNone:'—', groupA:'Group A', groupB:'Group B',
    thAppliedSlots:'Applied Slots', thAttendStatus:'Attendance', ssSlot1:'1 (09:00)', ssSlot2:'2 (18:00)', ssSlot3:'3 (23:00)', ssExcusedStatus:'Excused', ssAppliedNotSelected:'Applied', ssAppliedSectionTitle:'Applications (by Time Slot)', ssAppliedFillBtn:'📋 Upload Applications Screenshot',
    entryTitleSVS:'SVS Entry', entryTitleGVG:'GVG Entry', entryTitleSS:'SS Entry', entryTitleKoD:'King of Desert - SVS (KOD - SVS) Entry', entryTitleKodGvg:'KOD - GVG Entry', tpReminderBtn:"💪 Power Reminder", tpReminderTitle:"💪 Team Power Reminder", tpReminderDesc:"Selected players get a Discord DM reminding them to update their Team 1 (S1) power. Players who updated in the last 7 days aren't selected by default; players without a Discord ID can't be messaged.", tpReminderSelectAll:"Select All", tpReminderSelectNone:"Select None", tpReminderThLast:"Last Power Update", tpReminderThNote:"Note", tpReminderDaysAgo:"{n} day(s) ago", tpReminderNever:"Never updated", tpReminderNoDiscord:"No Discord ID", tpReminderRecent:"Updated {n} day(s) ago", tpReminderRecentToday:"Updated today", tpReminderPending:"Suggestion sent {n} day(s) ago is awaiting approval", tpReminderSelectedCount:"{n} players selected", tpReminderSendBtn:"Send ({n})", tpReminderConfirm:"Send a team power reminder on Discord to {n} players?", tpReminderSentToast:"Reminder sent to {n} players.", tpReminderFailedTitle:"Couldn't send to these players:", teamPowerReminderEntityLabel:"Team Power Reminder", entryTitleLeague:"Rift Battlefield League Entry", lbLeagueRatio:"Rift Battlefield League Attendance", leagueAddSeason:"+ Add Season", leagueSeasonAddTitle:"Add League Season", leagueSeasonLabel:"Season Name", leagueSeasonPrefix:"Season {n}", leagueSeasonDateLabel:"League opening day (registration start)", leagueSeasonHint:"Saving creates the season's 8 sessions with dates: 5 preliminary rounds (10, 13, 17, 20, 24 days after opening), Elimination Round 1 (+29), Round 2 (+31) and the Summit Clash (+34). If the game shifts a date, edit that session. Mark the sessions after we are knocked out as 'Not played'.", leagueSeasonDateRequired:"Pick the league opening day.", leagueSeasonExists:"A season with this name already exists.", leagueSessionEditTitle:"Edit Session", leagueSessionLabel:"Session Label", lblLeagueStatus:"Status", leagueStatus_planned:"Planned", leagueStatus_played:"Played", leagueStatus_skipped:"Not played (eliminated)", leagueStagePre:"Preliminary {n}", leagueStageElim:"Elimination Round {n}", leagueStageFinal:"Summit Clash", leagueInRoster:"On roster", leagueNotInRoster:"—", leagueBelowMin:"Below 200,000 (not joined)", leagueNotCountedNote:"Not counted in the Engagement Challenge.", leagueLegendJoined:"200,000 or more (joined)", leagueLegendNotJoined:"Below 200,000 / didn't enter (not joined)", leagueLegendNeutral:"Not on roster / not played yet / eliminated", leagueNoteText:"Only members on the league roster count. Each played session is 1 point in the Engagement Challenge; a season has at most 8 sessions (5 preliminary + 3 elimination). A roster member who didn't get a slot also counts as not joined.", leagueEmptyTitle:"No seasons yet", leagueEmptyDesc:"Create the league's first season with \"+ Add Season\".", entryTitleStellar:"Stellar Pursuit Entry", lbStellarRatio:"Stellar Pursuit Attendance", stellarSession1:"Session 1", stellarSession2:"Session 2", stellarAiSessionLabel:"Which session are these screenshots from?", stellarLegendJoined:"Scored in at least one session (joined)", stellarLegendNotJoined:"No score in either session", selfReportSessionLabel:"Session", stellarNoteText:"Joining either session is enough; joining both still counts as 1 point per week in the Engagement Challenge.",
    toastEntrySaved:'Saved.', notRegistered:'—',
    aiFillBtn:'🤖 Fill with AI', aiFillWorking:'Reading…', aiFillWorkingBatch:'Reading ({i}/{n})…', aiFillRateLimited:'Quota hit, retrying in {s}s…', aiFillBatchFailed:'({n} batches failed)', aiFillDone:'Filled {n} members — review and save.', aiFillError:'AI reading failed.', aiFillNoMembers:'No members in the list.', aiFillTooMany:'You can select at most {n} photos at once.', aiUnmatchedTitle:'⚠️ {n} unmatched entries — check manually:', aiFillUnmatchedToast:'({n} unmatched entries, listed below)', aiUnmatchedRemove:'Remove from list', powerAiFillBtn:'🤖 Update Power with AI', powerDraftLabel:'Proposed new power for {n} members — review and apply.', applyPowerDraftBtn:'✅ Apply Changes', confirmApplyPowerDraft:'Update power for {n} members?', toastPowerDraftApplied:'Updated power for {n} members.', powerSuspiciousLabel:'{n} need individual approval (drop/oversized jump) — see the ⚠️ marks in the table.', powerSuspiciousToast:'({n} awaiting approval due to a drop/jump)', powerSuspiciousTitle:'This value is a drop or an unusually large jump — needs manual approval.', powerSuspiciousAccept:'Approve this value', powerSuspiciousReject:'Reject this value', powerOnlySuspiciousLeft:'Only entries awaiting approval remain — approve/reject the ⚠️ rows in the table first.',
    boardEmptyTitle:'No data yet', boardEmptyDesc:'The leaderboard fills in as you add members and events.',
    searchMember:'Search member…',
    statusYes:'Joined', statusNo:'Not joined', statusUnknown:'No info', legendUnknown:'No info',
    subOther:'Other', addEvent:'+ Add Event', eventAddTitle:'Add Event', lblEventLabel:'Event Name', eventNameRequired:'Event name is required.', eventNamePrefix:'Event',
    subEngagement:'🏆 Engagement Challenge', startEngagementPeriod:'🔄 Start New Period', endEngagementPeriod:'🏁 End Period', confirmEndEngagementPeriod:'End the period as of {date}? Ranking will be permanently frozen — you can start a new period separately whenever you\'re ready.', toastEngagementPeriodEnded:'Period ended, ranking frozen.', engagementNoActivePeriod:'There is no active period right now.', deleteEngagementPeriodTitle:'Delete this period', confirmDeleteEngagementPeriod:'Permanently delete the period "{date}"? Its ranking/winner cannot be recovered.', toastEngagementPeriodDeleted:'Period deleted.', engagementOngoing:'ongoing', engagementNewPeriodMustBeAfterStart:"The new period must start after the current period's start date.", thEngagementTotal:'Total', emptyEngagementTitle:'No data yet for this period', emptyEngagementDesc:'This will show up once the first week is added after the period starts.', confirmStartNewEngagementPeriod:'Start a new period? Ranking will count from {date} onward (past data is not deleted).', toastEngagementPeriodStarted:'New period started.',
    engagementBoardBtn:'🏆 Participation Board', downloadEngagementBoard:'📥 Download as Image', engagementBoardFileName:'participation-board', ebSendBtn:"📣 Send to Discord", ebSendTitle:"📣 Send Board to Discord", ebSendDesc:"The {period} image will be sent to Discord together with your message.", ebSendMessageLabel:"Message", ebSendMentionNote:"Writing @everyone / @here notifies everyone.", ebSendSubmit:"Send", ebSending:"Sending…", ebSendConfirm:"Send the board to Discord? This cannot be undone.", toastEbSent:"Board sent to Discord.", actionSent:"Sent",
ebParticipationWord:'Participation', ebFootnote:'If you\'re under 50%, consider joining more events!', ebInvalidTiers:'Tier boundaries must be between 1-99 and descending (e.g. 70, 50, 30).', ebTiersSaved:'Participation board tiers saved.',
    ebSettingsBtnTitle:'Adjust tier boundaries', ebSettingsTitle:'Participation Board Tiers', ebSettingsSubtitle:'The top (100%) and bottom tiers are fixed — you set the 3 boundaries in between.', ebSetting2Label:'Tier 2 Boundary (%)', ebSetting3Label:'Tier 3 Boundary (%)', ebSetting4Label:'Tier 4 Boundary (%)',
    toastEventSaved:'Event added.', toastEventDeleted:'Event deleted.', confirmDeleteEvent:'Delete this event and all its data?',
    emptyEventsTitle:'No events yet', emptyEventsDesc:'Use "+ Add Event" to create the first one.',
    entryTitleOther:'Other Event Entry', thStatus:'Status',
    lbRankCol:'Rank', lbMember:'Member', lbGvgTotal:'GVG Total', lbKodGvgTotal:'KOD - GVG Total', lbSvsTotal:'SVS Total', lbSvsRatio:'SVS Attendance', lbSsRatio:'SS Attendance', lbKodRatio:'KOD - SVS Attendance', lbOtherTotal:'Other Total', lbOtherRatio:'Other Attendance',
    lbParticipation:'Overall Participation (Last 4 Weeks)', belowThresholdTitle:'Participation below 50%',
    participationReportBtn:'📊 Participation Report', participationReportTitle:'Participation Report',
    groupAboveThreshold:'🟢 Above Threshold (≥ 50%)', groupBelowThreshold:'🔴 Below Threshold (< 50%)', groupNoData:'⚪ No Data Yet',
    exemptLabel:'Exempt', powerHistory:'Power History', teamPowerHistoryTitle:'1st Team Power History', restoreMember:'Restore to Active',
    exportBackupLabel:'Backup', importBackupLabel:'Import', backupSuccess:'Backup downloaded.',
    importConfirm:'This file will replace the shared data everyone sees. Continue?',
    importSuccess:'Data imported.', importFail:'Could not read the file, it may be corrupted.',
    subActiveMembers:'Active Members', subOldMembers:'Old Members (OLD)',
    thDate:'Date', thPowerVal:'Power', thDelta:'Change', thExcused:'Excused',
    loginTitle:'Admin Login', lblEmail:'Email', lblPassword:'Password', loginBtn:'Sign In', logoutBtn:'Sign Out',
    gateDesc:'Sign in with your account to access this panel.',
    loginFailed:'Sign-in failed.', loginSuccess:'Signed in.', logoutSuccess:'Signed out.',
    emailPasswordRequired:'Username and password are required.', viewOnlyLabel:'View only',
    changePasswordMenuLabel:'Change Password', changePasswordTitle:'Change My Password',
    lblCurrentPassword:'Current Password', lblNewPassword:'New Password', lblConfirmNewPassword:'Confirm New Password', changePasswordBtn:'Change',
    msgPasswordsDontMatch:'The new passwords do not match.', msgPasswordTooShort:'Password must be at least 8 characters.',
    msgCurrentPasswordWrong:'Current password is incorrect.', toastPasswordChanged:'Your password has been changed.', clickToExpand:'Click to see the full text',
    previousNames:'Previous Usernames',
    userChangedHistoryLabel:'🔄 User Changed — Previous User',
    lblUserChanged:'User Change', userChangedBtn:'🔄 User Changed',
    confirmUserChanged:'Mark this account as taken over by a new user as of today? Event weeks before this date will automatically be treated as exempt for this member. If you continue, the username field will be cleared — don\'t forget to enter the new user\'s name before saving (update power level too if it changed).',
    userChangedStagedLabel:'User changed',
    subMigratedMembers:'Migrated Members', lblMigratedTo:'Migrated To Server',
    lblMigrated:'Migrated to another server', migratedTag:'Migrated', convertedTag:'✓ Became a Member',
    suggestNameChangeTitle:'Suggest Name Change', lblSuggestedName:'New Username Suggestion',
    nameSuggestionRequired:'Please enter a new username suggestion.', nameSuggestionSameAsCurrent:'The suggested name is the same as the current one.',
    submitSuggestionBtn:'Submit', toastNameSuggestionSent:'Your name change suggestion was sent, admins will review it.',
    nameSuggestionsHeading:'📝 Name Suggestions', emptyNameSuggestionsDesc:'Name change suggestions from members will appear here.',
    thSuggestedName:'Suggested Name', approveNameSuggestionTitle:'Approve Suggestion',
    confirmApproveNameSuggestion:"Approve this name and change the member's recorded name?", confirmDismissNameSuggestion:'Are you sure you want to reject this suggestion?',
    toastNameSuggestionApproved:'Name change approved.', toastNameSuggestionDismissed:'Suggestion rejected.',
    nameSuggestionMemberGone:'The member who made this suggestion is no longer in the list.',
    selfReportsHeading:'🖼️ Self-Reported Participation from Discord', emptySelfReportsDesc:'Participation records players send themselves from Discord via /report-participation will appear here.',
    thSelfReportMember:'Member', thSelfReportEvent:'Event', thSelfReportSummary:'AI Reading', thSelfReportDate:'Date',
    selfReportUnmatched:'AI could not find this member in the image', selfReportViewImage:'View screenshot', selfReportNoWeek:'week not found',
    approveSelfReportTitle:'Approve and save', rejectSelfReportTitle:'Reject',
    confirmApproveSelfReport:'Approve this record and write it to the relevant event table?', confirmRejectSelfReport:'Are you sure you want to reject this submission?',
    toastSelfReportApproved:'Submission approved and saved.', toastSelfReportRejected:'Submission rejected.',
    actionApproved:'Approved', actionRejected:'Rejected', selfReportEntityLabel:'Self Report',
    nameSuggestionEntityLabel:'Name Suggestion', teamPowerSuggestionEntityLabel:'Team Power Suggestion',
    confirmRestoreSelfReport:"Undo this approval? The matching record in the event table will be reverted to its state before approval (or deleted if it didn't exist), and the submission goes back to the pending queue.",
    toastSelfReportRestored:'Approval undone.', selfReportPreviousValue:'Value before approval', selfReportNoPreviousValue:"Didn't exist (a new record was created)",
    selfReportGapsHeading:'📋 Missing This Week', selfReportGapsDesc:"Active members who have not sent this week's data at all (manually or via Discord). The 🔗 mark means that member's Discord ID isn't linked yet (they can't self-report via Discord).", selfReportGapsNone:'Nothing missing 🎉', selfReportGapNoDiscord:'Discord ID not linked', selfReportGapCount:'missing members',
    sendReminderBtn:'Remind', sendReminderTitle:'Send a reminder DM to missing members with a linked Discord',
    confirmSendReminder:'Send a reminder DM right now to everyone with a linked Discord who is missing this week?',
    toastReminderSent:'Reminder sent',
    thSelfReportGapEvent:'Event', thSelfReportGapWeek:'Week', thSelfReportGapMembers:'Missing Members',
    selfReportUploadBtn:'📸 Report Your Participation', selfReportUploadTitle:'📸 Report Your Participation', selfReportUploadDesc:"Pick the event and your own name, then upload your screenshot — the AI will read your score, and an admin will approve it.",
    lblSelfReportEvent:'Event', lblSelfReportMember:'Your Name', lblSelfReportImage:'Screenshot', selfReportUploadSubmitBtn:'Send',
    toastSelfReportUploadSent:'Sent — waiting for an admin to approve it.',
    selfReportReviewTitle:'Review / Correct Participation', lblSelfReportWeek:'Week', selfReportReviewApproveBtn:'✅ Approve',
    teamPowerUploadBtn:'📸 Add Team Power', teamPowerUploadTitle:'📸 Add Team Power', teamPowerUploadDesc:'Pick the member, upload their "Team 1" screenshot — the AI will read the team power/element and it will land in the Team Power Suggestions queue.',
    lblClaimedElement:'Element (if you know it, optional)', teamPowerReviewTitle:'Review / Correct Team Power',
    teamPowerMismatchShort:'Element mismatch ⚠️', teamPowerMismatchWarning:'⚠️ The claimed element is {claimed}, but the AI sees {ai} in the screenshot — check which one is right.',
    lblHawkBoss:'Hawk Boss (Sky-Held Hawk)', lblSnakeBoss:'Snake Boss (Ophidillain)', lblBossUnlocks:'Research Bosses (optional)',
    bossShortHawk:'Hawk', bossShortSnake:'Snake',
    teamPowerSuggestionsHeading:'💪 Team Power Suggestions from Discord', emptyTeamPowerSuggestionsDesc:'Team 1 power/element suggestions players send themselves from Discord via /suggest-team-power will appear here.',
    thTeamPowerMember:'Member', thTeamPowerElement:'Element', thTeamPowerValue:'Team Power', thTeamPowerDate:'Date',
    weekReport:'Week Report', sortByWeekTitle:'Sort by this week', zoneGreen:'Green Zone', zoneYellow:'Yellow Zone', zoneRed:'Red Zone',
    weekEditTitle:'Edit Week', eventEditTitle:'Edit Event',
    overallReportBtn:'📊 Overall Report', overallReport:'Overall Report', thWeeks:'Weeks',
    thTeam:'1st Team', lblTeamPower:'1st Team Power', lblTeamElement:'1st Team Element',
    exportBtn:'⬇️ Export', exportSelectAll:'Select All', exportSelectNone:'Deselect All', exportNoSelection:'Please check at least one option.', thListView:'List',
    elementWater:'Water', elementFire:'Fire', elementEarth:'Earth', elementElectric:'Electric', elementNone:'No Element',
    tabActivity:'Activity', thWhen:'Date', thAdmin:'Admin', thAction:'Action', thType:'Type', thEntity:'Member', entryKindLabel:'Entries', restoreActionTitle:'Restore', confirmRestoreMember:'Restore this member (and their event records, if any)?', confirmRestoreWeek:'Restore this week (and every member\'s records for it)?', toastMemberRestored:'Member restored.', toastWeekRestored:'Week restored.', confirmRestoreGeneric:'Restore this record?', toastGenericRestored:'Record restored.', activityDetailsTitle:'View details', snapshotNoData:'No details found for this record.', snapshotPowerHistory:'Power History', snapshotTeamPowerHistory:'1st Team Power History', snapshotEntryCounts:'Event Records',
    actionCreated:'Created', actionUpdated:'Updated', actionDeleted:'Deleted', actionRestored:'Restored',
    emptyActivityTitle:'No activity yet', emptyActivityDesc:'Member add/edit/delete actions will be listed here.',
    switchToDark:'Switch to dark theme', switchToLight:'Switch to light theme' },
  de: { appName:'EXC Panel', tagline:'Mitglieder · Rang · Machtstufe & Basisstufe · Event-Tracking', refresh:'Aktualisieren', backToSite:'← Zur Website',
    syncConnecting:'Verbinde…', syncLive:'Live — alle sehen dies', syncError:'Verbindungsfehler',
    tabMembers:'Mitglieder', tabEvents:'Events', tabBoard:'Bestenliste', tabMigration:'Migration',
    addProspect:'+ Kandidat hinzufügen', prospectAddTitle:'Kandidat hinzufügen', prospectEditTitle:'Kandidat bearbeiten',
    lblColor:'Titel', thColor:'Titel', thServer:'Server', lblServer:'Aktueller Server', lblProspectNote:'Voraussichtliche Zielgilde/Notiz', lblInvitedBy:'Eingeladen von', lblProspectScore:'Migrationspunkte',
    colorGold:'Reichsherausforderer', colorPurple:'Grenzkapitän', colorBlue:'Entdeckungssuchender', colorGray:'Reisender', colorUnknown:'Unbekannt',
    emptyMigrationTitle:'Noch keine Kandidaten', emptyMigrationDesc:'Mit "+ Kandidat hinzufügen" den ersten Migrationskandidaten hinzufügen.',
    toastProspectSaved:'Kandidat gespeichert.', toastProspectDeleted:'Kandidat gelöscht.', confirmDeleteProspect:'Diesen Kandidaten wirklich löschen?',
    approveProspectTitle:'Als Mitglied bestätigen', confirmApproveProspect:'Diesen Kandidaten wirklich als Mitglied bestätigen? Sie werden zum Formular für neue Mitglieder weitergeleitet, um die fehlenden Angaben zu ergänzen.',
    leadsHeading:'📥 Migrationsbewerbungen', thLeadContact:'Kontakt', thLeadMessage:'Nachricht', thLeadDate:'Datum',
    emptyLeadsDesc:'Neue Bewerbungen von der Hauptseite erscheinen hier.',
    siteLinksDesc:'Diese Links werden auf der öffentlichen Startseite verwendet.',
    chooserTitle:'Was möchten Sie tun?', chooserDataTitle:'Datenpanel', chooserDataDesc:'Mitglieder, Events, Migration und Bestenliste.',
    chooserSiteTitle:'Website-Editor', chooserSiteDesc:'Startseiten-Links und Neuigkeiten.', backToChooser:'← Panelauswahl', tabSiteLinks:'Website-Links',
    lblDiscordUrl:'Discord-Einladungslink', lblYoutubeUrl:'YouTube-Kanal-Link', lblInstagramUrl:'Instagram-Link',
    toastSiteLinksSaved:'Website-Links gespeichert.',
    tabNews:'Neuigkeiten', addNews:'+ Neuigkeit hinzufügen', newsAddTitle:'Neuigkeit hinzufügen', newsEditTitle:'Neuigkeit bearbeiten',
    lblNewsTitle:'Titel', lblNewsBody:'Inhalt', lblNewsDate:'Datum', lblNewsImage:'Bild',
    newsTitleRequired:'Ein Titel ist erforderlich.', toastNewsSaved:'Neuigkeit gespeichert.', toastNewsDeleted:'Neuigkeit gelöscht.',
    confirmDeleteNews:'Diese Neuigkeit wirklich löschen?',
    emptyNewsTitle:'Noch keine Neuigkeiten', emptyNewsDesc:'Mit "+ Neuigkeit hinzufügen" die erste anlegen.',
    thNewsImage:'Bild', thNewsTitle:'Titel', thNewsDate:'Datum',
    tabVideos:'Videos', addVideo:'+ Video hinzufügen', videoAddTitle:'Video hinzufügen', videoEditTitle:'Video bearbeiten',
    lblVideoUrl:'YouTube-Videolink', lblVideoTitle:'Titel (optional)',
    invalidVideoUrl:'Geben Sie einen gültigen YouTube-Videolink ein.', toastVideoSaved:'Video gespeichert.', toastVideoDeleted:'Video gelöscht.',
    confirmDeleteVideo:'Dieses Video wirklich löschen?',
    emptyVideosTitle:'Noch keine Videos', emptyVideosDesc:'Mit "+ Video hinzufügen" das erste hinzufügen.',
    thVideoThumb:'Bild', thVideoTitle:'Titel', moveUp:'Nach oben', moveDown:'Nach unten',
    processLeadTitle:'Als Kandidat bearbeiten', confirmDismissLead:'Diese Anfrage wirklich ablehnen/löschen?', migrationLeadLabel:'Migrationsantrag',
    toastLeadDismissed:'Anfrage gelöscht.', leadViewPending:'Ausstehend', leadViewRejected:'Abgelehnt', rejectLeadTitle:'In Abgelehnt verschieben', restoreLeadTitle:'Zu Ausstehend zurücksetzen', confirmRejectLead:'Diesen Antrag in Abgelehnt verschieben?', confirmDeleteLeadPermanently:'Diesen Antrag endgültig löschen? (Wiederherstellung über das Aktivitätsprotokoll möglich)', toastLeadRejected:'Antrag in Abgelehnt verschoben.', toastLeadRestored:'Antrag zu Ausstehend zurückgesetzt.', engagementWinnersTitle:'Gewinner', engagementWinnersFirst:'1. Platz', engagementWinnersSecond:'2. Platz', engagementWinnersPick:'— Auswählen —', engagementWinnersSame:'1. und 2. müssen verschiedene Spieler sein.', engagementWinnersMissing:'Bitte beide Gewinner auswählen.', engagementWinnersConfirm:'Periode schließen',
    tabAccountVault:'🔐 Konten-Tresor', avDesc:'Informationen für den Prozess der Kontoübergabe/-besitz. Nur Admins können dies sehen.', avAddBtn:'+ Konto hinzufügen',
    thAvGameEmail:'Spiel-E-Mail', thAvGamePassword:'Spiel-Passwort', thAvEmailAccess:'E-Mail-Zugriff', thAvRecoveryEmail:'Wiederherstellungs-E-Mail', thAvRecoveryPassword:'Wiederherstellungs-Passwort', thAvNote:'Notiz',
    emptyAvTitle:'Noch keine Einträge', emptyAvDesc:'Mit "+ Konto hinzufügen" den ersten Eintrag erstellen.',
    lblAvMember:'Verknüpftes Mitglied (optional)', lblAvName:'Name', lblAvGameEmail:'E-Mail des Spielkontos', lblAvGamePassword:'Passwort des Spielkontos', lblAvHasEmailAccess:'Hat Zugriff auf die Wiederherstellungs-E-Mail', lblAvRecoveryEmail:'Wiederherstellungs-E-Mail', lblAvRecoveryPassword:'Passwort der Wiederherstellungs-E-Mail', lblAvNote:'Notiz',
    avNoMemberOption:'— Eigenständig —', avEditTitle:'Konto bearbeiten', avAddTitle:'Konto hinzufügen', avPasswordKeepHint:'Zum Ändern eingeben (leer lassen = unverändert)', avPasswordPlaceholder:'Passwort', avNameRequired:'Bitte einen Namen eingeben.',
    toastAccountVaultSaved:'Kontoeintrag gespeichert.', toastAccountVaultDeleted:'Kontoeintrag gelöscht.', confirmDeleteAccountVault:'Diesen Kontoeintrag wirklich löschen?', avDecryptError:'Entschlüsselung fehlgeschlagen.', avShow:'Anzeigen', avHide:'Verbergen', avStandaloneTag:'Eigenständig',
    lblProspectDate:'Bewerbungs-/Hinzufügedatum', prospectAddedByLabel:'Hinzugefügt von', prospectUpdatedByLabel:'Zuletzt bearbeitet von',
    statMigrationTotal:'Kandidaten gesamt', migrationStatusCertain:'Sicher', migrationStatusWaitlist:'Warteliste', migrationStatusUncertain:'Unsicher',
    subMigrationActive:'Kandidaten', subMigrationFailed:'Gescheitert', statMigrationFailedTotal:'Gescheitert gesamt',
    markFailedTitle:'Als gescheitert markieren (kein Platz frei)', confirmMarkFailed:'Diesen Kandidaten als "konnte wegen Platzmangel nicht migrieren" markieren? Er wird in den Tab "Gescheitert" verschoben.',
    toastProspectFailed:'Kandidat als gescheitert markiert.', restoreProspectTitle:'Zurück zur Kandidatenliste',
    copyToNextPeriodTitle:'In nächsten Zeitraum kopieren', confirmCopyProspectToNext:'Diesen Kandidaten zur erneuten Bewertung in den neuesten Migrationszeitraum kopieren? Er wird mit Status "Unsicher" hinzugefügt — der "Gescheitert"-Eintrag in diesem Zeitraum wird nicht gelöscht.',
    needNewerPeriodForCopy:'Erstellen Sie zuerst einen neueren Migrationszeitraum, um zu kopieren.', toastProspectCopiedToNext:'Kandidat in den neuen Zeitraum kopiert.',
    emptyMigrationFailedTitle:'Noch keine gescheiterten Kandidaten', emptyMigrationFailedDesc:'Kandidaten, die nicht migrieren konnten (z. B. kein freier Platz), werden hier aufgelistet.',
    subMigrationConfirmed:'Bestätigt', statMigrationConfirmedTotal:'Bestätigt gesamt',
    markConfirmedTitle:'Als Bestätigt Markieren', confirmMarkConfirmed:'Diesen Kandidaten wirklich als bestätigt und sicher migrierend markieren? Er wird in den Tab "Bestätigt" verschoben.',
    toastProspectConfirmed:'Kandidat als bestätigt markiert.', unconfirmTitle:'Zurück zur Kandidatenliste (Bestätigung aufheben)',
    emptyMigrationConfirmedTitle:'Noch keine bestätigten Kandidaten', emptyMigrationConfirmedDesc:'Verwende ➡️ bei einem Kandidaten im Tab "Kandidaten", um ihn hierher zu verschieben.',
    subMigrationFinalized:'Abgeschlossen', statMigrationFinalizedTotal:'Abgeschlossen gesamt',
    markFinalizedTitle:'Als Abgeschlossen Markieren', confirmMarkFinalized:'Steht sicher fest, dass dieser Kandidat speziell EXC beitritt? Er wird in den Tab "Abgeschlossen" verschoben, von wo aus er als Mitglied hinzugefügt werden kann.',
    toastProspectFinalized:'Kandidat als abgeschlossen markiert.', unfinalizeTitle:'Zurück zur Bestätigt-Liste',
    emptyMigrationFinalizedTitle:'Noch keine abgeschlossenen Kandidaten', emptyMigrationFinalizedDesc:'Verwende ➡️ bei einem Kandidaten im Tab "Bestätigt", um ihn hierher zu verschieben.',
    addPeriod:'+ Zeitraum hinzufügen', periodAddTitle:'Zeitraum hinzufügen', periodEditTitle:'Zeitraum bearbeiten', lblPeriodLabel:'Zeitraumbezeichnung',
    lblPeriodStartDate:'Startdatum', lblPeriodEndDate:'Enddatum', periodWord:'Zeitraum',
    periodNameRequired:'Zeitraumbezeichnung erforderlich.', confirmDeletePeriod:'Diesen Zeitraum wirklich löschen? Alle Kandidaten darin werden ebenfalls gelöscht.',
    toastPeriodSaved:'Zeitraum gespeichert.', toastPeriodDeleted:'Zeitraum gelöscht.',
    emptyPeriodsTitle:'Noch kein Zeitraum', emptyPeriodsDesc:'Mit "+ Zeitraum hinzufügen" den ersten Migrationszeitraum anlegen.',
    needPeriodFirst:'Zuerst einen Migrationszeitraum anlegen.',
    statTotal:'Mitglieder gesamt', filterAll:'Alle', addMember:'+ Mitglied hinzufügen', searchPh:'Nach Name oder ID suchen…',
    thRank:'Rang', thUsername:'Benutzername', thId:'ID', thPower:'Machtstufe', powerTotalLabel:'Gesamte Machtstufe', thCamp:'Basisstufe', thTotalPoints:'Gesamtpunkte',
    emptyMembersTitle:'Noch keine Mitglieder', emptyMembersDesc:'Mit "+ Mitglied hinzufügen" das erste anlegen.',
    memberAddTitle:'Mitglied hinzufügen', memberEditTitle:'Mitglied bearbeiten',
    lblUsername:'Benutzername', lblGameId:'ID-Nummer', thDiscordId:"Discord-ID", lblDiscordId:"Discord-ID (optional)", invalidDiscordId:"Die Discord-ID muss eine 17-20-stellige Zahl sein (in Discord: Rechtsklick auf den Benutzer > Benutzer-ID kopieren).", copyDiscordIdTitle:"Zum Kopieren klicken", toastDiscordIdCopied:"Discord-ID kopiert", lblRank:'Rang', lblPower:'Machtstufe', lblCamp:'Basisstufe', lblJoinedAt:'Beitrittsdatum', lblOld:'Altes Mitglied (OLD)',
    powerShorthandHint:'Abkürzung: gib nur die Millionenzahl ein, den Rest ergänzen wir (z. B. 564 → 564.000.000).',
    cancel:'Abbrechen', save:'Speichern', close:'Schließen',
    toastMemberSaved:'Mitglied gespeichert.', toastMemberDeleted:'Mitglied gelöscht.', confirmDeleteMember:'Dieses Mitglied wirklich löschen?',
    nameIdRequired:'Benutzername und ID sind erforderlich.',
    invalidGameId:'Die ID-Nummer darf nur aus Ziffern bestehen und muss genau 15 Ziffern lang sein.',
    invalidNumberField:'Dieses Feld darf nur Ziffern enthalten.',
    addWeek:'+ Woche hinzufügen', weekAddTitle:'Woche hinzufügen', lblWeekLabel:'Wochenbezeichnung', lblWeekDate:'Datum', weekNameRequired:'Wochenbezeichnung erforderlich.', weekNamePrefix:'Woche',
    toastWeekSaved:'Woche hinzugefügt.', toastWeekDeleted:'Woche gelöscht.', confirmDeleteWeek:'Diese Woche und alle Daten löschen?',
    emptyWeeksTitle:'Noch keine Woche', emptyWeeksDesc:'Mit "+ Woche hinzufügen" die erste anlegen.',
    legendJoined:'Teilgenommen', legendNotJoined:'Nicht teilgenommen', legendAttended:'Angemeldet & teilgenommen', legendRegNotAttend:'Angemeldet, gefehlt', legendNoReg:'Nicht angemeldet',
    dataVisibilityNote:'Hinweis: Spieler außerhalb der Top 200 sind im Spiel nicht sichtbar, daher kann eine Markierung als "Nicht teilgenommen"/"Keine Daten" hier ungenau sein — melde es einem Admin, falls es falsch aussieht.',
    thJoined:'Teilgenommen', thPointsCol:'Punkte', thGroup:'Gruppe', thAttended:'Teilgenommen', groupNone:'—', groupA:'Gruppe A', groupB:'Gruppe B',
    thAppliedSlots:'Beworbene Zeiten', thAttendStatus:'Teilnahmestatus', ssSlot1:'1 (09:00)', ssSlot2:'2 (18:00)', ssSlot3:'3 (23:00)', ssExcusedStatus:'Entschuldigt', ssAppliedNotSelected:'Beworben', ssAppliedSectionTitle:'Bewerbungen (nach Zeitfenster)', ssAppliedFillBtn:'📋 Bewerbungs-Screenshot hochladen',
    entryTitleSVS:'SVS-Eintrag', entryTitleGVG:'GVG-Eintrag', entryTitleSS:'SS-Eintrag', entryTitleKoD:'King of Desert - SVS (KOD - SVS) – Eintrag', entryTitleKodGvg:'KOD - GVG-Eintrag',
    toastEntrySaved:'Gespeichert.', notRegistered:'—',
    aiFillBtn:'🤖 Mit KI ausfüllen', aiFillWorking:'Wird gelesen…', aiFillWorkingBatch:'Wird gelesen ({i}/{n})…', aiFillRateLimited:'Kontingent erreicht, erneuter Versuch in {s}s…', aiFillBatchFailed:'({n} Gruppen fehlgeschlagen)', aiFillDone:'{n} Mitglieder ausgefüllt — bitte prüfen und speichern.', aiFillError:'KI-Auslesen fehlgeschlagen.', aiFillNoMembers:'Keine Mitglieder in der Liste.', aiFillTooMany:'Du kannst höchstens {n} Fotos gleichzeitig auswählen.', aiUnmatchedTitle:'⚠️ {n} nicht zugeordnete Einträge — bitte manuell prüfen:', aiFillUnmatchedToast:'({n} nicht zugeordnete Einträge, unten aufgelistet)', aiUnmatchedRemove:'Aus der Liste entfernen', powerAiFillBtn:'🤖 Stärke per KI aktualisieren', powerDraftLabel:'Neue Stärke für {n} Mitglieder vorgeschlagen — prüfen und übernehmen.', applyPowerDraftBtn:'✅ Änderungen übernehmen', confirmApplyPowerDraft:'Stärke für {n} Mitglieder aktualisieren?', toastPowerDraftApplied:'Stärke für {n} Mitglieder aktualisiert.', powerSuspiciousLabel:'{n} benötigen eine einzelne Bestätigung (Rückgang/übergroßer Sprung) — siehe ⚠️ in der Tabelle.', powerSuspiciousToast:'({n} warten wegen Rückgang/Sprung auf Bestätigung)', powerSuspiciousTitle:'Dieser Wert ist ein Rückgang oder ein ungewöhnlich großer Sprung — benötigt manuelle Bestätigung.', powerSuspiciousAccept:'Diesen Wert bestätigen', powerSuspiciousReject:'Diesen Wert ablehnen', powerOnlySuspiciousLeft:'Es sind nur noch Werte übrig, die auf Bestätigung warten — bestätige/lehne zuerst die ⚠️-Zeilen in der Tabelle ab.',
    boardEmptyTitle:'Noch keine Daten', boardEmptyDesc:'Die Bestenliste füllt sich mit Mitgliedern und Events.',
    searchMember:'Mitglied suchen…',
    statusYes:'Teilgenommen', statusNo:'Nicht teilgenommen', statusUnknown:'Keine Info', legendUnknown:'Keine Info',
    subOther:'Sonstige', addEvent:'+ Event hinzufügen', eventAddTitle:'Event hinzufügen', lblEventLabel:'Eventname', eventNameRequired:'Eventname erforderlich.', eventNamePrefix:'Event',
    subEngagement:'🏆 Engagement-Challenge', startEngagementPeriod:'🔄 Neue Periode starten', endEngagementPeriod:'🏁 Periode beenden', confirmEndEngagementPeriod:'Periode zum {date} beenden? Die Wertung wird dauerhaft eingefroren — eine neue Periode kannst du jederzeit separat starten.', toastEngagementPeriodEnded:'Periode beendet, Wertung eingefroren.', engagementNoActivePeriod:'Gerade läuft keine aktive Periode.', deleteEngagementPeriodTitle:'Diese Periode löschen', confirmDeleteEngagementPeriod:'Periode "{date}" dauerhaft löschen? Die Wertung/der Gewinner können nicht wiederhergestellt werden.', toastEngagementPeriodDeleted:'Periode gelöscht.', engagementOngoing:'laufend', engagementNewPeriodMustBeAfterStart:'Die neue Periode muss nach dem Startdatum der aktuellen Periode beginnen.', thEngagementTotal:'Gesamt', emptyEngagementTitle:'Noch keine Daten für diesen Zeitraum', emptyEngagementDesc:'Erscheint, sobald nach Beginn des Zeitraums die erste Woche hinzugefügt wird.', confirmStartNewEngagementPeriod:'Neue Periode starten? Die Wertung zählt ab {date} neu (bisherige Daten werden nicht gelöscht).', toastEngagementPeriodStarted:'Neue Periode gestartet.',
    engagementBoardBtn:'🏆 Teilnahme-Tafel', downloadEngagementBoard:'📥 Als Bild herunterladen', engagementBoardFileName:'teilnahme-tafel', ebSendBtn:"📣 An Discord senden", ebSendTitle:"📣 Tafel an Discord senden", ebSendDesc:"Das {period}-Bild wird zusammen mit deiner Nachricht an Discord gesendet.", ebSendMessageLabel:"Nachricht", ebSendMentionNote:"Wenn du @everyone / @here schreibst, erhalten alle eine Benachrichtigung.", ebSendSubmit:"Senden", ebSending:"Wird gesendet…", ebSendConfirm:"Tafel an Discord senden? Dies kann nicht rückgängig gemacht werden.", toastEbSent:"Tafel an Discord gesendet.", actionSent:"Gesendet",
ebParticipationWord:'Teilnahme', ebFootnote:'Bist du unter 50%, nimm an mehr Events teil!', ebInvalidTiers:'Die Grenzen müssen zwischen 1-99 liegen und absteigend sein (z. B. 70, 50, 30).', ebTiersSaved:'Teilnahme-Tafel-Grenzen gespeichert.',
    ebSettingsBtnTitle:'Grenzen anpassen', ebSettingsTitle:'Teilnahme-Tafel-Grenzen', ebSettingsSubtitle:'Die oberste (100%) und unterste Stufe sind fest — die 3 Grenzen dazwischen legst du fest.', ebSetting2Label:'Grenze Stufe 2 (%)', ebSetting3Label:'Grenze Stufe 3 (%)', ebSetting4Label:'Grenze Stufe 4 (%)',
    toastEventSaved:'Event hinzugefügt.', toastEventDeleted:'Event gelöscht.', confirmDeleteEvent:'Dieses Event und alle Daten löschen?',
    emptyEventsTitle:'Noch keine Events', emptyEventsDesc:'Mit "+ Event hinzufügen" das erste anlegen.',
    entryTitleOther:'Sonstiger Event-Eintrag', thStatus:'Status',
    lbRankCol:'Platz', lbMember:'Mitglied', lbGvgTotal:'GVG Gesamt', lbKodGvgTotal:'KOD - GVG Gesamt', lbSvsTotal:'SVS Gesamt', lbSvsRatio:'SVS Teilnahme', lbSsRatio:'SS Teilnahme', lbKodRatio:'KOD - SVS Teilnahme', lbOtherTotal:'Sonstige Gesamt', lbOtherRatio:'Sonstige Teilnahme',
    lbParticipation:'Gesamtteilnahme (Letzte 4 Wochen)', belowThresholdTitle:'Teilnahme unter 50%',
    participationReportBtn:'📊 Teilnahmebericht', participationReportTitle:'Teilnahmebericht',
    groupAboveThreshold:'🟢 Über dem Schwellenwert (≥ 50%)', groupBelowThreshold:'🔴 Unter dem Schwellenwert (< 50%)', groupNoData:'⚪ Noch keine Daten',
    exemptLabel:'Befreit', powerHistory:'Machtverlauf', teamPowerHistoryTitle:'1. Team-Stärke-Verlauf', restoreMember:'Wieder aktivieren',
    exportBackupLabel:'Sichern', importBackupLabel:'Importieren', backupSuccess:'Backup heruntergeladen.',
    importConfirm:'Diese Datei ersetzt die von allen gesehenen gemeinsamen Daten. Fortfahren?',
    importSuccess:'Daten importiert.', importFail:'Datei konnte nicht gelesen werden oder ist beschädigt.',
    subActiveMembers:'Aktive Mitglieder', subOldMembers:'Alte Mitglieder (OLD)',
    thDate:'Datum', thPowerVal:'Macht', thDelta:'Änderung', thExcused:'Entschuldigt',
    loginTitle:'Admin-Anmeldung', lblEmail:'E-Mail', lblPassword:'Passwort', loginBtn:'Anmelden', logoutBtn:'Abmelden',
    gateDesc:'Melden Sie sich mit Ihrem Konto an, um auf dieses Panel zuzugreifen.',
    loginFailed:'Anmeldung fehlgeschlagen.', loginSuccess:'Angemeldet.', logoutSuccess:'Abgemeldet.',
    emailPasswordRequired:'Benutzername und Passwort sind erforderlich.', viewOnlyLabel:'Nur Ansicht',
    changePasswordMenuLabel:'Passwort ändern', changePasswordTitle:'Passwort ändern',
    lblCurrentPassword:'Aktuelles Passwort', lblNewPassword:'Neues Passwort', lblConfirmNewPassword:'Neues Passwort (Wiederholen)', changePasswordBtn:'Ändern',
    msgPasswordsDontMatch:'Die neuen Passwörter stimmen nicht überein.', msgPasswordTooShort:'Das Passwort muss mindestens 8 Zeichen lang sein.',
    msgCurrentPasswordWrong:'Das aktuelle Passwort ist falsch.', toastPasswordChanged:'Ihr Passwort wurde geändert.', clickToExpand:'Klicken, um den vollständigen Text zu sehen',
    previousNames:'Frühere Benutzernamen',
    userChangedHistoryLabel:'🔄 Nutzer gewechselt — Vorheriger Nutzer',
    lblUserChanged:'Nutzerwechsel', userChangedBtn:'🔄 Nutzer gewechselt',
    confirmUserChanged:'Soll dieses Konto ab heute als von einem neuen Nutzer übernommen markiert werden? Event-Wochen vor diesem Datum gelten für dieses Mitglied automatisch als befreit. Wenn Sie fortfahren, wird das Benutzername-Feld geleert — vergessen Sie nicht, den Namen des neuen Nutzers einzugeben, bevor Sie speichern (aktualisieren Sie bei Bedarf auch die Machtstufe).',
    userChangedStagedLabel:'Nutzerwechsel',
    subMigratedMembers:'Abgewanderte Mitglieder', lblMigratedTo:'Migriert zu Server',
    lblMigrated:'Zu einem anderen Server abgewandert', migratedTag:'Abgewandert', convertedTag:'✓ Mitglied geworden',
    suggestNameChangeTitle:'Namensänderung Vorschlagen', lblSuggestedName:'Neuer Benutzername-Vorschlag',
    nameSuggestionRequired:'Bitte einen neuen Benutzernamen-Vorschlag eingeben.', nameSuggestionSameAsCurrent:'Der vorgeschlagene Name ist identisch mit dem aktuellen.',
    submitSuggestionBtn:'Absenden', toastNameSuggestionSent:'Ihr Namensänderungsvorschlag wurde gesendet, Admins werden ihn prüfen.',
    nameSuggestionsHeading:'📝 Namensvorschläge', emptyNameSuggestionsDesc:'Namensänderungsvorschläge von Mitgliedern erscheinen hier.',
    thSuggestedName:'Vorgeschlagener Name', approveNameSuggestionTitle:'Vorschlag Genehmigen',
    confirmApproveNameSuggestion:'Diesen Namen genehmigen und den gespeicherten Namen des Mitglieds ändern?', confirmDismissNameSuggestion:'Diesen Vorschlag wirklich ablehnen?',
    toastNameSuggestionApproved:'Namensänderung genehmigt.', toastNameSuggestionDismissed:'Vorschlag abgelehnt.',
    nameSuggestionMemberGone:'Das Mitglied, das diesen Vorschlag gemacht hat, ist nicht mehr in der Liste.',
    selfReportsHeading:'🖼️ Selbst gemeldete Teilnahme von Discord', emptySelfReportsDesc:'Teilnahme-Einträge, die Spieler selbst über /report-participation von Discord senden, erscheinen hier.',
    thSelfReportMember:'Mitglied', thSelfReportEvent:'Event', thSelfReportSummary:'KI-Auslesung', thSelfReportDate:'Datum',
    selfReportUnmatched:'KI konnte dieses Mitglied auf dem Bild nicht finden', selfReportViewImage:'Screenshot ansehen', selfReportNoWeek:'Woche nicht gefunden',
    approveSelfReportTitle:'Genehmigen und speichern', rejectSelfReportTitle:'Ablehnen',
    confirmApproveSelfReport:'Diesen Eintrag genehmigen und in die entsprechende Event-Tabelle übernehmen?', confirmRejectSelfReport:'Diese Meldung wirklich ablehnen?',
    toastSelfReportApproved:'Meldung genehmigt und gespeichert.', toastSelfReportRejected:'Meldung abgelehnt.',
    actionApproved:'Genehmigt', actionRejected:'Abgelehnt', selfReportEntityLabel:'Eigenmeldung',
    nameSuggestionEntityLabel:'Namensvorschlag', teamPowerSuggestionEntityLabel:'Teamstärke-Vorschlag',
    confirmRestoreSelfReport:'Diese Genehmigung rückgängig machen? Der zugehörige Eintrag in der Event-Tabelle wird auf den Stand vor der Genehmigung zurückgesetzt (oder gelöscht, falls er vorher nicht existierte), und die Meldung kommt zurück in die Warteliste.',
    toastSelfReportRestored:'Genehmigung rückgängig gemacht.', selfReportPreviousValue:'Wert vor der Genehmigung', selfReportNoPreviousValue:'Gab es nicht (ein neuer Eintrag wurde erstellt)',
    selfReportGapsHeading:'📋 Diese Woche fehlend', selfReportGapsDesc:'Aktive Mitglieder, die die Daten dieser Woche gar nicht gesendet haben (weder manuell noch über Discord). Das 🔗-Zeichen bedeutet, dass die Discord-ID dieses Mitglieds noch nicht verknüpft ist (kann nicht selbst über Discord melden).', selfReportGapsNone:'Nichts fehlt 🎉', selfReportGapNoDiscord:'Discord-ID nicht verknüpft', selfReportGapCount:'fehlende Mitglieder',
    sendReminderBtn:'Erinnern', sendReminderTitle:'Erinnerungs-DM an fehlende Mitglieder mit verknüpfter Discord-ID senden',
    confirmSendReminder:'Jetzt eine Erinnerungs-DM an alle mit verknüpfter Discord-ID senden, die diese Woche fehlen?',
    toastReminderSent:'Erinnerung gesendet',
    thSelfReportGapEvent:'Event', thSelfReportGapWeek:'Woche', thSelfReportGapMembers:'Fehlende Mitglieder',
    selfReportUploadBtn:'📸 Teilnahme Melden', selfReportUploadTitle:'📸 Teilnahme Melden', selfReportUploadDesc:'Wähle das Event und deinen eigenen Namen, lade dann deinen Screenshot hoch — die KI liest deinen Wert, ein Admin genehmigt ihn.',
    lblSelfReportEvent:'Event', lblSelfReportMember:'Dein Name', lblSelfReportImage:'Screenshot', selfReportUploadSubmitBtn:'Senden',
    toastSelfReportUploadSent:'Gesendet — wartet auf die Genehmigung eines Admins.',
    selfReportReviewTitle:'Teilnahme Prüfen / Korrigieren', lblSelfReportWeek:'Woche', selfReportReviewApproveBtn:'✅ Genehmigen',
    teamPowerUploadBtn:'📸 Teamstärke Hinzufügen', teamPowerUploadTitle:'📸 Teamstärke Hinzufügen', teamPowerUploadDesc:'Wähle das Mitglied, lade den "Team 1"-Screenshot hoch — die KI liest Teamstärke/Element, es landet in der Warteschlange der Teamstärke-Vorschläge.',
    lblClaimedElement:'Element (falls bekannt, optional)', teamPowerReviewTitle:'Teamstärke Prüfen / Korrigieren',
    teamPowerMismatchShort:'Element-Konflikt ⚠️', teamPowerMismatchWarning:'⚠️ Angegebenes Element ist {claimed}, aber die KI sieht {ai} im Screenshot — prüfe, welches stimmt.',
    lblHawkBoss:'Falken-Boss (Sky-Held Hawk)', lblSnakeBoss:'Schlangen-Boss (Ophidillain)', lblBossUnlocks:'Forschungs-Bosse (optional)',
    bossShortHawk:'Falke', bossShortSnake:'Schlange',
    teamPowerSuggestionsHeading:'💪 Teamstärke-Vorschläge von Discord', emptyTeamPowerSuggestionsDesc:'Vorschläge zur 1. Teamstärke/Element, die Spieler selbst über /suggest-team-power von Discord senden, erscheinen hier.',
    thTeamPowerMember:'Mitglied', thTeamPowerElement:'Element', thTeamPowerValue:'Teamstärke', thTeamPowerDate:'Datum',
    weekReport:'Wochenbericht', sortByWeekTitle:'Nach dieser Woche sortieren', zoneGreen:'Grüne Zone', zoneYellow:'Gelbe Zone', zoneRed:'Rote Zone',
    weekEditTitle:'Woche bearbeiten', eventEditTitle:'Event bearbeiten',
    overallReportBtn:'📊 Gesamtbericht', overallReport:'Gesamtbericht', thWeeks:'Wochen',
    thTeam:'1. Team', lblTeamPower:'1. Team-Stärke', lblTeamElement:'1. Team-Element',
    exportBtn:'⬇️ Exportieren', exportSelectAll:'Alle auswählen', exportSelectNone:'Alle abwählen', exportNoSelection:'Bitte mindestens eine Option auswählen.', thListView:'Liste',
    elementWater:'Wasser', elementFire:'Feuer', elementEarth:'Erde', elementElectric:'Elektro', elementNone:'Kein Element',
    tabActivity:'Aktivität', thWhen:'Datum', thAdmin:'Admin', thAction:'Aktion', thType:'Typ', thEntity:'Mitglied', entryKindLabel:'Einträge', restoreActionTitle:'Wiederherstellen', confirmRestoreMember:'Dieses Mitglied (und ggf. seine Event-Einträge) wiederherstellen?', confirmRestoreWeek:'Diese Woche (und die Einträge aller Mitglieder dafür) wiederherstellen?', toastMemberRestored:'Mitglied wiederhergestellt.', toastWeekRestored:'Woche wiederhergestellt.', confirmRestoreGeneric:'Diesen Eintrag wiederherstellen?', toastGenericRestored:'Eintrag wiederhergestellt.', activityDetailsTitle:'Details ansehen', snapshotNoData:'Für diesen Eintrag wurden keine Details gefunden.', snapshotPowerHistory:'Machtverlauf', snapshotTeamPowerHistory:'1. Team-Stärke-Verlauf', snapshotEntryCounts:'Event-Einträge',
    actionCreated:'Erstellt', actionUpdated:'Aktualisiert', actionDeleted:'Gelöscht', actionRestored:'Wiederhergestellt',
    emptyActivityTitle:'Noch keine Aktivität', emptyActivityDesc:'Mitglied hinzufügen/bearbeiten/löschen wird hier aufgelistet.',
    switchToDark:'Zum dunklen Thema wechseln', switchToLight:'Zum hellen Thema wechseln' },
  es: { appName:'Panel EXC', tagline:'Miembros · Rango · Poder y Nivel de Campamento · Seguimiento de Eventos', refresh:'Actualizar', backToSite:'← Volver al Sitio',
    syncConnecting:'Conectando…', syncLive:'En vivo — todos lo ven', syncError:'Error de conexión',
    tabMembers:'Miembros', tabEvents:'Eventos', tabBoard:'Clasificación', tabMigration:'Migración',
    addProspect:'+ Añadir candidato', prospectAddTitle:'Añadir candidato', prospectEditTitle:'Editar candidato',
    lblColor:'Título', thColor:'Título', thServer:'Servidor', lblServer:'Servidor actual', lblProspectNote:'Gremio de Destino Previsto/Nota', lblInvitedBy:'Invitado Por', lblProspectScore:'Puntuación de Migración',
    colorGold:'Retador del Imperio', colorPurple:'Capitán de Frontera', colorBlue:'Buscador de Descubrimientos', colorGray:'Viajero', colorUnknown:'Desconocido',
    emptyMigrationTitle:'Aún no hay candidatos', emptyMigrationDesc:'Usa "+ Añadir candidato" para agregar el primer candidato de migración.',
    toastProspectSaved:'Candidato guardado.', toastProspectDeleted:'Candidato eliminado.', confirmDeleteProspect:'¿Seguro que quieres eliminar a este candidato?',
    approveProspectTitle:'Aprobar como miembro', confirmApproveProspect:'¿Seguro que quieres aprobar a este candidato como miembro? Se te llevará a la pantalla de añadir miembro para completar los datos que faltan.',
    leadsHeading:'📥 Solicitudes de Migración', thLeadContact:'Contacto', thLeadMessage:'Mensaje', thLeadDate:'Fecha',
    emptyLeadsDesc:'Las nuevas solicitudes del sitio principal aparecerán aquí.',
    siteLinksDesc:'Estos enlaces se usan en la página principal pública.',
    chooserTitle:'¿Qué te gustaría hacer?', chooserDataTitle:'Panel de Datos', chooserDataDesc:'Miembros, eventos, migración y clasificación.',
    chooserSiteTitle:'Editor del Sitio', chooserSiteDesc:'Enlaces y noticias de la página principal.', backToChooser:'← Selección de Panel', tabSiteLinks:'Enlaces del Sitio',
    lblDiscordUrl:'Enlace de invitación a Discord', lblYoutubeUrl:'Enlace del canal de YouTube', lblInstagramUrl:'Enlace de Instagram',
    toastSiteLinksSaved:'Enlaces del sitio guardados.',
    tabNews:'Noticias', addNews:'+ Añadir noticia', newsAddTitle:'Añadir noticia', newsEditTitle:'Editar noticia',
    lblNewsTitle:'Título', lblNewsBody:'Contenido', lblNewsDate:'Fecha', lblNewsImage:'Imagen',
    newsTitleRequired:'El título de la noticia es obligatorio.', toastNewsSaved:'Noticia guardada.', toastNewsDeleted:'Noticia eliminada.',
    confirmDeleteNews:'¿Seguro que quieres eliminar esta noticia?',
    emptyNewsTitle:'Aún no hay noticias', emptyNewsDesc:'Usa "+ Añadir noticia" para agregar la primera.',
    thNewsImage:'Imagen', thNewsTitle:'Título', thNewsDate:'Fecha',
    tabVideos:'Videos', addVideo:'+ Añadir video', videoAddTitle:'Añadir video', videoEditTitle:'Editar video',
    lblVideoUrl:'Enlace de video de YouTube', lblVideoTitle:'Título (opcional)',
    invalidVideoUrl:'Introduce un enlace de video de YouTube válido.', toastVideoSaved:'Video guardado.', toastVideoDeleted:'Video eliminado.',
    confirmDeleteVideo:'¿Seguro que quieres eliminar este video?',
    emptyVideosTitle:'Aún no hay videos', emptyVideosDesc:'Usa "+ Añadir video" para agregar el primero.',
    thVideoThumb:'Imagen', thVideoTitle:'Título', moveUp:'Subir', moveDown:'Bajar',
    processLeadTitle:'Procesar como Candidato', confirmDismissLead:'¿Seguro que quieres rechazar/eliminar esta solicitud?', migrationLeadLabel:'Solicitud de Migración',
    toastLeadDismissed:'Solicitud eliminada.', leadViewPending:'Pendientes', leadViewRejected:'Rechazados', rejectLeadTitle:'Mover a rechazados', restoreLeadTitle:'Restaurar a pendientes', confirmRejectLead:'¿Mover esta solicitud a rechazados?', confirmDeleteLeadPermanently:'¿Eliminar esta solicitud permanentemente? (Se puede restaurar desde el registro de actividad)', toastLeadRejected:'Solicitud movida a rechazados.', toastLeadRestored:'Solicitud restaurada a pendientes.', engagementWinnersTitle:'Ganadores', engagementWinnersFirst:'1.er lugar', engagementWinnersSecond:'2.º lugar', engagementWinnersPick:'— Seleccionar —', engagementWinnersSame:'El 1.º y el 2.º deben ser jugadores distintos.', engagementWinnersMissing:'Selecciona a ambos ganadores.', engagementWinnersConfirm:'Cerrar período',
    tabAccountVault:'🔐 Bóveda de Cuentas', avDesc:'Información guardada para el proceso de traspaso/propiedad de la cuenta del juego. Solo los administradores pueden verla.', avAddBtn:'+ Añadir Cuenta',
    thAvGameEmail:'Correo del Juego', thAvGamePassword:'Contraseña del Juego', thAvEmailAccess:'Acceso al Correo', thAvRecoveryEmail:'Correo de Recuperación', thAvRecoveryPassword:'Contraseña de Recuperación', thAvNote:'Nota',
    emptyAvTitle:'Aún no hay registros', emptyAvDesc:'Usa "+ Añadir Cuenta" para crear el primero.',
    lblAvMember:'Miembro Vinculado (opcional)', lblAvName:'Nombre', lblAvGameEmail:'Correo de la Cuenta del Juego', lblAvGamePassword:'Contraseña de la Cuenta del Juego', lblAvHasEmailAccess:'Tiene acceso al correo de recuperación', lblAvRecoveryEmail:'Correo de Recuperación', lblAvRecoveryPassword:'Contraseña del Correo de Recuperación', lblAvNote:'Nota',
    avNoMemberOption:'— Independiente —', avEditTitle:'Editar Cuenta', avAddTitle:'Añadir Cuenta', avPasswordKeepHint:'Escribe para cambiar (deja en blanco para mantener)', avPasswordPlaceholder:'Contraseña', avNameRequired:'Por favor ingresa un nombre.',
    toastAccountVaultSaved:'Registro de cuenta guardado.', toastAccountVaultDeleted:'Registro de cuenta eliminado.', confirmDeleteAccountVault:'¿Seguro que quieres eliminar este registro de cuenta?', avDecryptError:'No se pudo desencriptar.', avShow:'Mostrar', avHide:'Ocultar', avStandaloneTag:'Independiente',
    lblProspectDate:'Fecha de Solicitud/Alta', prospectAddedByLabel:'Añadido por', prospectUpdatedByLabel:'Última edición por',
    statMigrationTotal:'Total de candidatos', migrationStatusCertain:'Seguro', migrationStatusWaitlist:'Lista de Espera', migrationStatusUncertain:'Incierto',
    subMigrationActive:'Candidatos', subMigrationFailed:'Fallidos', statMigrationFailedTotal:'Total Fallidos',
    markFailedTitle:'Marcar como Fallido (Sin Cupo)', confirmMarkFailed:'¿Marcar a este candidato como no pudo migrar por falta de cupo? Se moverá a la pestaña "Fallidos".',
    toastProspectFailed:'Candidato marcado como fallido.', restoreProspectTitle:'Restaurar a la Lista de Candidatos',
    copyToNextPeriodTitle:'Copiar al Siguiente Periodo', confirmCopyProspectToNext:'¿Copiar este candidato al periodo de migración más reciente para reevaluarlo? Se añadirá con estado "Incierto" — el registro "Fallido" de este periodo no se eliminará.',
    needNewerPeriodForCopy:'Crea primero un periodo de migración más reciente para poder copiar.', toastProspectCopiedToNext:'Candidato copiado al nuevo periodo.',
    emptyMigrationFailedTitle:'Aún no hay candidatos fallidos', emptyMigrationFailedDesc:'Los candidatos que no pudieron migrar (p. ej. sin cupo disponible) se listan aquí.',
    subMigrationConfirmed:'Confirmados', statMigrationConfirmedTotal:'Total Confirmados',
    markConfirmedTitle:'Marcar como Confirmado', confirmMarkConfirmed:'¿Seguro que quieres marcar este candidato como verificado y con migración segura? Se moverá a la pestaña "Confirmados".',
    toastProspectConfirmed:'Candidato marcado como confirmado.', unconfirmTitle:'Devolver a la Lista de Candidatos',
    emptyMigrationConfirmedTitle:'Aún no hay candidatos confirmados', emptyMigrationConfirmedDesc:'Usa ➡️ en un candidato de la pestaña Candidatos para moverlo aquí.',
    subMigrationFinalized:'Completados', statMigrationFinalizedTotal:'Total Completados',
    markFinalizedTitle:'Marcar como Completado', confirmMarkFinalized:'¿Es seguro que este candidato se unirá específicamente a EXC? Se moverá a la pestaña "Completados", desde donde se puede añadir como miembro.',
    toastProspectFinalized:'Candidato marcado como completado.', unfinalizeTitle:'Devolver a la Lista de Confirmados',
    emptyMigrationFinalizedTitle:'Aún no hay candidatos completados', emptyMigrationFinalizedDesc:'Usa ➡️ en un candidato de la pestaña Confirmados para moverlo aquí.',
    addPeriod:'+ Añadir periodo', periodAddTitle:'Añadir periodo', periodEditTitle:'Editar periodo', lblPeriodLabel:'Etiqueta del periodo',
    lblPeriodStartDate:'Fecha de Inicio', lblPeriodEndDate:'Fecha de Fin', periodWord:'Periodo',
    periodNameRequired:'La etiqueta del periodo es obligatoria.', confirmDeletePeriod:'¿Seguro que quieres eliminar este periodo? También se eliminarán todos los candidatos que contiene.',
    toastPeriodSaved:'Periodo guardado.', toastPeriodDeleted:'Periodo eliminado.',
    emptyPeriodsTitle:'Aún no hay periodos', emptyPeriodsDesc:'Usa "+ Añadir periodo" para crear el primer periodo de migración.',
    needPeriodFirst:'Crea primero un periodo de migración.',
    statTotal:'Miembros totales', filterAll:'Todos', addMember:'+ Añadir miembro', searchPh:'Buscar por nombre o ID…',
    thRank:'Rango', thUsername:'Nombre de usuario', thId:'ID', thPower:'Nivel de poder', powerTotalLabel:'Nivel de Poder Total', thCamp:'Nivel de campamento', thTotalPoints:'Puntos totales',
    emptyMembersTitle:'Aún no hay miembros', emptyMembersDesc:'Usa "+ Añadir miembro" para agregar el primero.',
    memberAddTitle:'Añadir miembro', memberEditTitle:'Editar miembro',
    lblUsername:'Nombre de usuario', lblGameId:'Número de ID', thDiscordId:"ID de Discord", lblDiscordId:"ID de Discord (opcional)", invalidDiscordId:"El ID de Discord debe ser un número de 17 a 20 dígitos (en Discord: clic derecho en el usuario > Copiar ID de usuario).", copyDiscordIdTitle:"Haz clic para copiar", toastDiscordIdCopied:"ID de Discord copiado", lblRank:'Rango', lblPower:'Nivel de poder', lblCamp:'Nivel de campamento', lblJoinedAt:'Fecha de ingreso', lblOld:'Miembro antiguo (OLD)',
    powerShorthandHint:'Atajo: escribe solo la parte en millones, nosotros completamos el resto (ej. 564 → 564.000.000).',
    cancel:'Cancelar', save:'Guardar', close:'Cerrar',
    toastMemberSaved:'Miembro guardado.', toastMemberDeleted:'Miembro eliminado.', confirmDeleteMember:'¿Seguro que quieres eliminar a este miembro?',
    nameIdRequired:'El nombre de usuario y el ID son obligatorios.',
    invalidGameId:'El número de ID debe contener solo dígitos y tener exactamente 15 dígitos.',
    invalidNumberField:'Este campo debe contener solo dígitos.',
    addWeek:'+ Añadir semana', weekAddTitle:'Añadir semana', lblWeekLabel:'Etiqueta de semana', lblWeekDate:'Fecha', weekNameRequired:'La etiqueta de semana es obligatoria.', weekNamePrefix:'Semana',
    toastWeekSaved:'Semana añadida.', toastWeekDeleted:'Semana eliminada.', confirmDeleteWeek:'¿Eliminar esta semana y todos sus datos?',
    emptyWeeksTitle:'Aún no hay semanas', emptyWeeksDesc:'Usa "+ Añadir semana" para crear la primera.',
    legendJoined:'Participó', legendNotJoined:'No participó', legendAttended:'Inscrito y participó', legendRegNotAttend:'Inscrito, ausente', legendNoReg:'No inscrito',
    dataVisibilityNote:'Nota: Los jugadores fuera del top 200 no son visibles en el juego, por lo que una marca de "No participó"/"Sin datos" aquí puede ser inexacta — avisa a un administrador si parece incorrecto.',
    thJoined:'Participó', thPointsCol:'Puntos', thGroup:'Grupo', thAttended:'Participó', groupNone:'—', groupA:'Grupo A', groupB:'Grupo B',
    thAppliedSlots:'Horarios Solicitados', thAttendStatus:'Estado de Asistencia', ssSlot1:'1 (09:00)', ssSlot2:'2 (18:00)', ssSlot3:'3 (23:00)', ssExcusedStatus:'Justificado', ssAppliedNotSelected:'Solicitó', ssAppliedSectionTitle:'Solicitudes (por Horario)', ssAppliedFillBtn:'📋 Subir Captura de Solicitudes',
    entryTitleSVS:'Registro SVS', entryTitleGVG:'Registro GVG', entryTitleSS:'Registro SS', entryTitleKoD:'Registro King of Desert - SVS (KOD - SVS)', entryTitleKodGvg:'Registro KOD - GVG',
    toastEntrySaved:'Guardado.', notRegistered:'—',
    aiFillBtn:'🤖 Rellenar con IA', aiFillWorking:'Leyendo…', aiFillWorkingBatch:'Leyendo ({i}/{n})…', aiFillRateLimited:'Cuota agotada, reintentando en {s}s…', aiFillBatchFailed:'({n} grupos fallaron)', aiFillDone:'Se completaron {n} miembros — revisa y guarda.', aiFillError:'Error al leer con IA.', aiFillNoMembers:'No hay miembros en la lista.', aiFillTooMany:'Puedes seleccionar como máximo {n} fotos a la vez.', aiUnmatchedTitle:'⚠️ {n} registros sin coincidencia — revisa manualmente:', aiFillUnmatchedToast:'({n} registros sin coincidencia, listados abajo)', aiUnmatchedRemove:'Quitar de la lista', powerAiFillBtn:'🤖 Actualizar Poder con IA', powerDraftLabel:'Nuevo poder propuesto para {n} miembros — revisa y aplica.', applyPowerDraftBtn:'✅ Aplicar Cambios', confirmApplyPowerDraft:'¿Actualizar el poder de {n} miembros?', toastPowerDraftApplied:'Poder actualizado para {n} miembros.', powerSuspiciousLabel:'{n} necesitan aprobación individual (caída/salto excesivo) — mira las marcas ⚠️ en la tabla.', powerSuspiciousToast:'({n} esperando aprobación por caída/salto)', powerSuspiciousTitle:'Este valor es una caída o un salto inusualmente grande — necesita aprobación manual.', powerSuspiciousAccept:'Aprobar este valor', powerSuspiciousReject:'Rechazar este valor', powerOnlySuspiciousLeft:'Solo quedan valores pendientes de aprobación — aprueba/rechaza primero las filas ⚠️ en la tabla.',
    boardEmptyTitle:'Aún no hay datos', boardEmptyDesc:'La clasificación se completa a medida que agregas miembros y eventos.',
    searchMember:'Buscar miembro…',
    statusYes:'Participó', statusNo:'No participó', statusUnknown:'Sin información', legendUnknown:'Sin información',
    subOther:'Otro', addEvent:'+ Añadir evento', eventAddTitle:'Añadir evento', lblEventLabel:'Nombre del evento', eventNameRequired:'El nombre del evento es obligatorio.', eventNamePrefix:'Evento',
    subEngagement:'🏆 Desafío de Participación', startEngagementPeriod:'🔄 Iniciar Nuevo Período', endEngagementPeriod:'🏁 Finalizar Período', confirmEndEngagementPeriod:'¿Finalizar el período con fecha {date}? La clasificación se congelará permanentemente — puedes iniciar un nuevo período por separado cuando quieras.', toastEngagementPeriodEnded:'Período finalizado, clasificación congelada.', engagementNoActivePeriod:'No hay ningún período activo en este momento.', deleteEngagementPeriodTitle:'Eliminar este período', confirmDeleteEngagementPeriod:'¿Eliminar permanentemente el período "{date}"? Su clasificación/ganador no se puede recuperar.', toastEngagementPeriodDeleted:'Período eliminado.', engagementOngoing:'en curso', engagementNewPeriodMustBeAfterStart:'El nuevo período debe comenzar después de la fecha de inicio del período actual.', thEngagementTotal:'Total', emptyEngagementTitle:'Aún no hay datos para este período', emptyEngagementDesc:'Aparecerá cuando se añada la primera semana tras iniciar el período.', confirmStartNewEngagementPeriod:'¿Iniciar un nuevo período? La clasificación contará desde {date} (los datos anteriores no se eliminan).', toastEngagementPeriodStarted:'Nuevo período iniciado.',
    engagementBoardBtn:'🏆 Tablero de Participación', downloadEngagementBoard:'📥 Descargar como Imagen', engagementBoardFileName:'tablero-participacion', ebSendBtn:"📣 Enviar a Discord", ebSendTitle:"📣 Enviar Tablero a Discord", ebSendDesc:"La imagen de {period} se enviará a Discord junto con tu mensaje.", ebSendMessageLabel:"Mensaje", ebSendMentionNote:"Si escribes @everyone / @here, se notificará a todos.", ebSendSubmit:"Enviar", ebSending:"Enviando…", ebSendConfirm:"¿Enviar el tablero a Discord? Esta acción no se puede deshacer.", toastEbSent:"Tablero enviado a Discord.", actionSent:"Enviado",
ebParticipationWord:'Participación', ebFootnote:'¡Si estás por debajo del 50%, considera participar en más eventos!', ebInvalidTiers:'Los límites deben estar entre 1-99 y en orden descendente (ej. 70, 50, 30).', ebTiersSaved:'Límites del tablero de participación guardados.',
    ebSettingsBtnTitle:'Ajustar límites de nivel', ebSettingsTitle:'Niveles del Tablero de Participación', ebSettingsSubtitle:'El nivel superior (100%) e inferior son fijos — tú defines los 3 límites intermedios.', ebSetting2Label:'Límite de Nivel 2 (%)', ebSetting3Label:'Límite de Nivel 3 (%)', ebSetting4Label:'Límite de Nivel 4 (%)',
    toastEventSaved:'Evento añadido.', toastEventDeleted:'Evento eliminado.', confirmDeleteEvent:'¿Eliminar este evento y todos sus datos?',
    emptyEventsTitle:'Aún no hay eventos', emptyEventsDesc:'Usa "+ Añadir evento" para crear el primero.',
    entryTitleOther:'Registro de otro evento', thStatus:'Estado',
    lbRankCol:'Puesto', lbMember:'Miembro', lbGvgTotal:'Total GVG', lbKodGvgTotal:'Total KOD - GVG', lbSvsTotal:'Total SVS', lbSvsRatio:'Asistencia SVS', lbSsRatio:'Asistencia SS', lbKodRatio:'Asistencia KOD - SVS', lbOtherTotal:'Total Otro', lbOtherRatio:'Asistencia Otro',
    lbParticipation:'Participación General (Últimas 4 Semanas)', belowThresholdTitle:'Participación por debajo del 50%',
    participationReportBtn:'📊 Informe de Participación', participationReportTitle:'Informe de Participación',
    groupAboveThreshold:'🟢 Por Encima del Umbral (≥ 50%)', groupBelowThreshold:'🔴 Por Debajo del Umbral (< 50%)', groupNoData:'⚪ Aún Sin Datos',
    exemptLabel:'Exento', powerHistory:'Historial de poder', teamPowerHistoryTitle:'Historial de poder del 1er equipo', restoreMember:'Reactivar miembro',
    exportBackupLabel:'Respaldar', importBackupLabel:'Importar', backupSuccess:'Copia de seguridad descargada.',
    importConfirm:'Este archivo reemplazará los datos compartidos que todos ven. ¿Continuar?',
    importSuccess:'Datos importados.', importFail:'No se pudo leer el archivo o está dañado.',
    subActiveMembers:'Miembros activos', subOldMembers:'Miembros antiguos (OLD)',
    thDate:'Fecha', thPowerVal:'Poder', thDelta:'Cambio', thExcused:'Justificado',
    loginTitle:'Inicio de sesión de administrador', lblEmail:'Correo electrónico', lblPassword:'Contraseña', loginBtn:'Iniciar sesión', logoutBtn:'Cerrar sesión',
    gateDesc:'Inicie sesión con su cuenta para acceder a este panel.',
    loginFailed:'Error al iniciar sesión.', loginSuccess:'Sesión iniciada.', logoutSuccess:'Sesión cerrada.',
    emailPasswordRequired:'Nombre de usuario y contraseña son obligatorios.', viewOnlyLabel:'Solo lectura',
    changePasswordMenuLabel:'Cambiar Contraseña', changePasswordTitle:'Cambiar Mi Contraseña',
    lblCurrentPassword:'Contraseña Actual', lblNewPassword:'Nueva Contraseña', lblConfirmNewPassword:'Confirmar Nueva Contraseña', changePasswordBtn:'Cambiar',
    msgPasswordsDontMatch:'Las nuevas contraseñas no coinciden.', msgPasswordTooShort:'La contraseña debe tener al menos 8 caracteres.',
    msgCurrentPasswordWrong:'La contraseña actual es incorrecta.', toastPasswordChanged:'Tu contraseña ha sido cambiada.', clickToExpand:'Haz clic para ver el texto completo',
    previousNames:'Nombres de usuario anteriores',
    userChangedHistoryLabel:'🔄 Usuario Cambiado — Usuario Anterior',
    lblUserChanged:'Cambio de Usuario', userChangedBtn:'🔄 Usuario Cambiado',
    confirmUserChanged:'¿Marcar esta cuenta como asumida por un nuevo usuario a partir de hoy? Las semanas de eventos anteriores a esta fecha se considerarán automáticamente exentas para este miembro. Si continúa, el campo de nombre de usuario se borrará — no olvide ingresar el nombre del nuevo usuario antes de guardar (actualice también el nivel de poder si cambió).',
    userChangedStagedLabel:'Cambio de usuario',
    subMigratedMembers:'Miembros Migrados', lblMigratedTo:'Migró al Servidor',
    lblMigrated:'Migró a otro servidor', migratedTag:'Migró', convertedTag:'✓ Se hizo Miembro',
    suggestNameChangeTitle:'Sugerir Cambio de Nombre', lblSuggestedName:'Sugerencia de Nuevo Nombre de Usuario',
    nameSuggestionRequired:'Por favor ingresa una sugerencia de nuevo nombre de usuario.', nameSuggestionSameAsCurrent:'El nombre sugerido es igual al actual.',
    submitSuggestionBtn:'Enviar', toastNameSuggestionSent:'Tu sugerencia de cambio de nombre fue enviada, los administradores la revisarán.',
    nameSuggestionsHeading:'📝 Sugerencias de Nombre', emptyNameSuggestionsDesc:'Las sugerencias de cambio de nombre de los miembros aparecerán aquí.',
    thSuggestedName:'Nombre Sugerido', approveNameSuggestionTitle:'Aprobar Sugerencia',
    confirmApproveNameSuggestion:'¿Aprobar este nombre y cambiar el nombre registrado del miembro?', confirmDismissNameSuggestion:'¿Seguro que quieres rechazar esta sugerencia?',
    toastNameSuggestionApproved:'Cambio de nombre aprobado.', toastNameSuggestionDismissed:'Sugerencia rechazada.',
    nameSuggestionMemberGone:'El miembro que hizo esta sugerencia ya no está en la lista.',
    selfReportsHeading:'🖼️ Participación Autoreportada desde Discord', emptySelfReportsDesc:'Los registros de participación que los jugadores envían ellos mismos desde Discord con /report-participation aparecerán aquí.',
    thSelfReportMember:'Miembro', thSelfReportEvent:'Evento', thSelfReportSummary:'Lectura IA', thSelfReportDate:'Fecha',
    selfReportUnmatched:'La IA no pudo encontrar a este miembro en la imagen', selfReportViewImage:'Ver captura', selfReportNoWeek:'semana no encontrada',
    approveSelfReportTitle:'Aprobar y guardar', rejectSelfReportTitle:'Rechazar',
    confirmApproveSelfReport:'¿Aprobar este registro y añadirlo a la tabla del evento correspondiente?', confirmRejectSelfReport:'¿Seguro que quieres rechazar este envío?',
    toastSelfReportApproved:'Envío aprobado y guardado.', toastSelfReportRejected:'Envío rechazado.',
    actionApproved:'Aprobado', actionRejected:'Rechazado', selfReportEntityLabel:'Autoinforme',
    nameSuggestionEntityLabel:'Sugerencia de Nombre', teamPowerSuggestionEntityLabel:'Sugerencia de Potencia de Equipo',
    confirmRestoreSelfReport:'¿Deshacer esta aprobación? El registro correspondiente en la tabla del evento volverá a su estado anterior a la aprobación (o se eliminará si no existía), y el envío regresará a la cola pendiente.',
    toastSelfReportRestored:'Aprobación deshecha.', selfReportPreviousValue:'Valor antes de la aprobación', selfReportNoPreviousValue:'No existía (se creó un registro nuevo)',
    selfReportGapsHeading:'📋 Faltantes Esta Semana', selfReportGapsDesc:'Miembros activos que no han enviado los datos de esta semana en absoluto (ni manualmente ni por Discord). La marca 🔗 indica que el ID de Discord de ese miembro aún no está vinculado (no puede autoreportar por Discord).', selfReportGapsNone:'No falta nada 🎉', selfReportGapNoDiscord:'ID de Discord no vinculado', selfReportGapCount:'miembros faltantes',
    sendReminderBtn:'Recordar', sendReminderTitle:'Enviar un DM de recordatorio a los miembros faltantes con Discord vinculado',
    confirmSendReminder:'¿Enviar ahora un DM de recordatorio a todos los que tienen Discord vinculado y faltan esta semana?',
    toastReminderSent:'Recordatorio enviado',
    thSelfReportGapEvent:'Evento', thSelfReportGapWeek:'Semana', thSelfReportGapMembers:'Miembros Faltantes',
    selfReportUploadBtn:'📸 Reportar tu Participación', selfReportUploadTitle:'📸 Reportar tu Participación', selfReportUploadDesc:'Elige el evento y tu propio nombre, luego sube tu captura — la IA leerá tu puntuación, un administrador la aprobará.',
    lblSelfReportEvent:'Evento', lblSelfReportMember:'Tu Nombre', lblSelfReportImage:'Captura de Pantalla', selfReportUploadSubmitBtn:'Enviar',
    toastSelfReportUploadSent:'Enviado — esperando la aprobación de un administrador.',
    selfReportReviewTitle:'Revisar / Corregir Participación', lblSelfReportWeek:'Semana', selfReportReviewApproveBtn:'✅ Aprobar',
    teamPowerUploadBtn:'📸 Añadir Potencia de Equipo', teamPowerUploadTitle:'📸 Añadir Potencia de Equipo', teamPowerUploadDesc:'Elige el miembro, sube la captura de su "Equipo 1" — la IA leerá la potencia/elemento del equipo y entrará en la cola de Sugerencias de Potencia de Equipo.',
    lblClaimedElement:'Elemento (si lo sabes, opcional)', teamPowerReviewTitle:'Revisar / Corregir Potencia de Equipo',
    teamPowerMismatchShort:'Discrepancia de elemento ⚠️', teamPowerMismatchWarning:'⚠️ El elemento declarado es {claimed}, pero la IA ve {ai} en la captura — comprueba cuál es correcto.',
    lblHawkBoss:'Jefe Halcón (Sky-Held Hawk)', lblSnakeBoss:'Jefe Serpiente (Ophidillain)', lblBossUnlocks:'Jefes de Investigación (opcional)',
    bossShortHawk:'Halcón', bossShortSnake:'Serpiente',
    teamPowerSuggestionsHeading:'💪 Sugerencias de Potencia de Equipo desde Discord', emptyTeamPowerSuggestionsDesc:'Las sugerencias de potencia/elemento del Equipo 1 que los jugadores envían ellos mismos desde Discord con /suggest-team-power aparecerán aquí.',
    thTeamPowerMember:'Miembro', thTeamPowerElement:'Elemento', thTeamPowerValue:'Potencia de Equipo', thTeamPowerDate:'Fecha',
    weekReport:'Informe Semanal', sortByWeekTitle:'Ordenar por esta semana', zoneGreen:'Zona Verde', zoneYellow:'Zona Amarilla', zoneRed:'Zona Roja',
    weekEditTitle:'Editar semana', eventEditTitle:'Editar evento',
    overallReportBtn:'📊 Informe General', overallReport:'Informe General', thWeeks:'Semanas',
    thTeam:'1er Equipo', lblTeamPower:'Poder del 1er Equipo', lblTeamElement:'Elemento del 1er Equipo',
    exportBtn:'⬇️ Exportar', exportSelectAll:'Seleccionar Todo', exportSelectNone:'Deseleccionar Todo', exportNoSelection:'Por favor selecciona al menos una opción.', thListView:'Lista',
    elementWater:'Agua', elementFire:'Fuego', elementEarth:'Tierra', elementElectric:'Eléctrico', elementNone:'Sin Elemento',
    tabActivity:'Actividad', thWhen:'Fecha', thAdmin:'Admin', thAction:'Acción', thType:'Tipo', thEntity:'Miembro', entryKindLabel:'Registros', restoreActionTitle:'Restaurar', confirmRestoreMember:'¿Restaurar este miembro (y sus registros de eventos, si los hay)?', confirmRestoreWeek:'¿Restaurar esta semana (y los registros de todos los miembros para ella)?', toastMemberRestored:'Miembro restaurado.', toastWeekRestored:'Semana restaurada.', confirmRestoreGeneric:'¿Restaurar este registro?', toastGenericRestored:'Registro restaurado.', activityDetailsTitle:'Ver detalles', snapshotNoData:'No se encontraron detalles para este registro.', snapshotPowerHistory:'Historial de Poder', snapshotTeamPowerHistory:'Historial de Poder del 1er Equipo', snapshotEntryCounts:'Registros de Eventos',
    actionCreated:'Creado', actionUpdated:'Actualizado', actionDeleted:'Eliminado', actionRestored:'Restaurado',
    emptyActivityTitle:'Aún no hay actividad', emptyActivityDesc:'Las acciones de agregar/editar/eliminar miembros se listarán aquí.',
    switchToDark:'Cambiar a tema oscuro', switchToLight:'Cambiar a tema claro' },
  fr: { appName:'Panneau EXC', tagline:'Membres · Rang · Puissance et Niveau de Camp · Suivi des Événements', refresh:'Actualiser', backToSite:'← Retour au Site',
    syncConnecting:'Connexion…', syncLive:'En direct — visible par tous', syncError:'Erreur de connexion',
    tabMembers:'Membres', tabEvents:'Événements', tabBoard:'Classement', tabMigration:'Migration',
    addProspect:'+ Ajouter un candidat', prospectAddTitle:'Ajouter un candidat', prospectEditTitle:'Modifier le candidat',
    lblColor:'Titre', thColor:'Titre', thServer:'Serveur', lblServer:'Serveur actuel', lblProspectNote:'Guilde de Destination Prévue/Note', lblInvitedBy:'Invité Par', lblProspectScore:'Score de Migration',
    colorGold:"Challenger de l'Empire", colorPurple:'Capitaine de Frontière', colorBlue:'Chercheur de Découvertes', colorGray:'Voyageur', colorUnknown:'Inconnu',
    emptyMigrationTitle:'Aucun candidat pour le moment', emptyMigrationDesc:'Utilisez "+ Ajouter un candidat" pour ajouter le premier candidat à la migration.',
    toastProspectSaved:'Candidat enregistré.', toastProspectDeleted:'Candidat supprimé.', confirmDeleteProspect:'Voulez-vous vraiment supprimer ce candidat ?',
    approveProspectTitle:'Approuver comme membre', confirmApproveProspect:'Voulez-vous vraiment approuver ce candidat comme membre ? Vous serez redirigé vers l\'écran d\'ajout de membre pour compléter les informations manquantes.',
    leadsHeading:'📥 Candidatures de Migration', thLeadContact:'Contact', thLeadMessage:'Message', thLeadDate:'Date',
    emptyLeadsDesc:'Les nouvelles candidatures du site principal apparaîtront ici.',
    siteLinksDesc:'Ces liens sont utilisés sur la page d\'accueil publique.',
    chooserTitle:'Que souhaitez-vous faire ?', chooserDataTitle:'Panneau de Données', chooserDataDesc:'Membres, événements, migration et classement.',
    chooserSiteTitle:'Éditeur du Site', chooserSiteDesc:"Liens et actualités de la page d'accueil.", backToChooser:'← Sélection du Panneau', tabSiteLinks:'Liens du Site',
    lblDiscordUrl:"Lien d'invitation Discord", lblYoutubeUrl:'Lien de la chaîne YouTube', lblInstagramUrl:'Lien Instagram',
    toastSiteLinksSaved:'Liens du site enregistrés.',
    tabNews:'Actualités', addNews:'+ Ajouter une actualité', newsAddTitle:'Ajouter une actualité', newsEditTitle:"Modifier l'actualité",
    lblNewsTitle:'Titre', lblNewsBody:'Contenu', lblNewsDate:'Date', lblNewsImage:'Image',
    newsTitleRequired:"Le titre de l'actualité est requis.", toastNewsSaved:'Actualité enregistrée.', toastNewsDeleted:'Actualité supprimée.',
    confirmDeleteNews:'Voulez-vous vraiment supprimer cette actualité ?',
    emptyNewsTitle:"Aucune actualité pour le moment", emptyNewsDesc:'Utilisez "+ Ajouter une actualité" pour ajouter la première.',
    thNewsImage:'Image', thNewsTitle:'Titre', thNewsDate:'Date',
    tabVideos:'Vidéos', addVideo:'+ Ajouter une vidéo', videoAddTitle:'Ajouter une vidéo', videoEditTitle:'Modifier la vidéo',
    lblVideoUrl:'Lien de la vidéo YouTube', lblVideoTitle:'Titre (facultatif)',
    invalidVideoUrl:'Entrez un lien de vidéo YouTube valide.', toastVideoSaved:'Vidéo enregistrée.', toastVideoDeleted:'Vidéo supprimée.',
    confirmDeleteVideo:'Voulez-vous vraiment supprimer cette vidéo ?',
    emptyVideosTitle:'Aucune vidéo pour le moment', emptyVideosDesc:'Utilisez "+ Ajouter une vidéo" pour ajouter la première.',
    thVideoThumb:'Image', thVideoTitle:'Titre', moveUp:'Monter', moveDown:'Descendre',
    processLeadTitle:'Traiter comme Candidat', confirmDismissLead:'Voulez-vous vraiment rejeter/supprimer cette demande ?', migrationLeadLabel:'Candidature de Migration',
    toastLeadDismissed:'Demande supprimée.', leadViewPending:'En attente', leadViewRejected:'Refusés', rejectLeadTitle:'Déplacer vers refusés', restoreLeadTitle:'Remettre en attente', confirmRejectLead:'Déplacer cette candidature vers les refusés ?', confirmDeleteLeadPermanently:'Supprimer définitivement cette candidature ? (restaurable depuis le journal d’activité)', toastLeadRejected:'Candidature déplacée vers les refusés.', toastLeadRestored:'Candidature remise en attente.', engagementWinnersTitle:'Gagnants', engagementWinnersFirst:'1re place', engagementWinnersSecond:'2e place', engagementWinnersPick:'— Choisir —', engagementWinnersSame:'La 1re et la 2e place doivent être des joueurs différents.', engagementWinnersMissing:'Veuillez sélectionner les deux gagnants.', engagementWinnersConfirm:'Clôturer la période',
    tabAccountVault:'🔐 Coffre des Comptes', avDesc:"Informations conservées pour le processus de transfert/propriété du compte de jeu. Seuls les admins peuvent le voir.", avAddBtn:'+ Ajouter un Compte',
    thAvGameEmail:'E-mail du Jeu', thAvGamePassword:'Mot de Passe du Jeu', thAvEmailAccess:"Accès à l'E-mail", thAvRecoveryEmail:'E-mail de Récupération', thAvRecoveryPassword:'Mot de Passe de Récupération', thAvNote:'Note',
    emptyAvTitle:'Aucune entrée pour le moment', emptyAvDesc:'Utilisez "+ Ajouter un Compte" pour créer la première.',
    lblAvMember:'Membre Lié (optionnel)', lblAvName:'Nom', lblAvGameEmail:'E-mail du Compte de Jeu', lblAvGamePassword:'Mot de Passe du Compte de Jeu', lblAvHasEmailAccess:"A accès à l'e-mail de récupération", lblAvRecoveryEmail:'E-mail de Récupération', lblAvRecoveryPassword:"Mot de Passe de l'E-mail de Récupération", lblAvNote:'Note',
    avNoMemberOption:'— Indépendant —', avEditTitle:'Modifier le Compte', avAddTitle:'Ajouter un Compte', avPasswordKeepHint:'Tapez pour changer (laissez vide pour conserver)', avPasswordPlaceholder:'Mot de passe', avNameRequired:'Veuillez saisir un nom.',
    toastAccountVaultSaved:'Entrée de compte enregistrée.', toastAccountVaultDeleted:'Entrée de compte supprimée.', confirmDeleteAccountVault:'Voulez-vous vraiment supprimer cette entrée de compte ?', avDecryptError:'Impossible de déchiffrer.', avShow:'Afficher', avHide:'Masquer', avStandaloneTag:'Indépendant',
    lblProspectDate:"Date de Candidature/Ajout", prospectAddedByLabel:'Ajouté par', prospectUpdatedByLabel:'Dernière modification par',
    statMigrationTotal:'Total des candidats', migrationStatusCertain:'Certain', migrationStatusWaitlist:"Liste d'Attente", migrationStatusUncertain:'Incertain',
    subMigrationActive:'Candidats', subMigrationFailed:'Échoués', statMigrationFailedTotal:'Total Échoués',
    markFailedTitle:"Marquer comme échoué (pas de place disponible)", confirmMarkFailed:"Marquer ce candidat comme n'ayant pas pu migrer faute de place ? Il sera déplacé vers l'onglet « Échoués ».",
    toastProspectFailed:'Candidat marqué comme échoué.', restoreProspectTitle:'Restaurer dans la liste des candidats',
    copyToNextPeriodTitle:'Copier vers la période suivante', confirmCopyProspectToNext:"Copier ce candidat vers la période de migration la plus récente pour réévaluation ? Il sera ajouté avec le statut « Incertain » — l'enregistrement « Échoué » de cette période ne sera pas supprimé.",
    needNewerPeriodForCopy:"Créez d'abord une période de migration plus récente pour pouvoir copier.", toastProspectCopiedToNext:'Candidat copié vers la nouvelle période.',
    emptyMigrationFailedTitle:"Aucun candidat échoué pour l'instant", emptyMigrationFailedDesc:"Les candidats n'ayant pas pu migrer (ex. pas de place disponible) sont listés ici.",
    subMigrationConfirmed:'Confirmés', statMigrationConfirmedTotal:'Total Confirmés',
    markConfirmedTitle:'Marquer comme Confirmé', confirmMarkConfirmed:"Voulez-vous vraiment marquer ce candidat comme vérifié et certain de migrer ? Il sera déplacé vers l'onglet « Confirmés ».",
    toastProspectConfirmed:'Candidat marqué comme confirmé.', unconfirmTitle:'Renvoyer à la liste des candidats',
    emptyMigrationConfirmedTitle:"Aucun candidat confirmé pour l'instant", emptyMigrationConfirmedDesc:"Utilisez ➡️ sur un candidat dans l'onglet Candidats pour le déplacer ici.",
    subMigrationFinalized:'Terminé', statMigrationFinalizedTotal:'Total Terminé',
    markFinalizedTitle:'Marquer comme Terminé', confirmMarkFinalized:"Est-il certain que ce candidat rejoint spécifiquement EXC ? Il sera déplacé vers l'onglet « Terminé », d'où il pourra être ajouté comme membre.",
    toastProspectFinalized:'Candidat marqué comme terminé.', unfinalizeTitle:'Renvoyer à la liste des confirmés',
    emptyMigrationFinalizedTitle:"Aucun candidat terminé pour l'instant", emptyMigrationFinalizedDesc:"Utilisez ➡️ sur un candidat dans l'onglet Confirmés pour le déplacer ici.",
    addPeriod:'+ Ajouter une période', periodAddTitle:'Ajouter une période', periodEditTitle:'Modifier la période', lblPeriodLabel:'Libellé de la période',
    lblPeriodStartDate:'Date de Début', lblPeriodEndDate:'Date de Fin', periodWord:'Période',
    periodNameRequired:'Le libellé de la période est requis.', confirmDeletePeriod:'Voulez-vous vraiment supprimer cette période ? Tous les candidats qu\'elle contient seront également supprimés.',
    toastPeriodSaved:'Période enregistrée.', toastPeriodDeleted:'Période supprimée.',
    emptyPeriodsTitle:'Aucune période pour le moment', emptyPeriodsDesc:'Utilisez "+ Ajouter une période" pour créer la première période de migration.',
    needPeriodFirst:'Créez d\'abord une période de migration.',
    statTotal:'Membres au total', filterAll:'Tous', addMember:'+ Ajouter un membre', searchPh:'Rechercher par nom ou ID…',
    thRank:'Rang', thUsername:"Nom d'utilisateur", thId:'ID', thPower:'Niveau de puissance', powerTotalLabel:'Niveau de Puissance Total', thCamp:'Niveau de camp', thTotalPoints:'Points totaux',
    emptyMembersTitle:'Aucun membre pour le moment', emptyMembersDesc:'Utilisez "+ Ajouter un membre" pour ajouter le premier.',
    memberAddTitle:'Ajouter un membre', memberEditTitle:'Modifier le membre',
    lblUsername:"Nom d'utilisateur", lblGameId:"Numéro d'ID", thDiscordId:"ID Discord", lblDiscordId:"ID Discord (facultatif)", invalidDiscordId:"L'ID Discord doit être un nombre de 17 à 20 chiffres (dans Discord : clic droit sur l'utilisateur > Copier l'identifiant).", copyDiscordIdTitle:"Cliquer pour copier", toastDiscordIdCopied:"ID Discord copié", lblRank:'Rang', lblPower:'Niveau de puissance', lblCamp:'Niveau de camp', lblJoinedAt:"Date d'adhésion", lblOld:'Ancien membre (OLD)',
    powerShorthandHint:'Raccourci : indiquez juste le nombre de millions, on complète le reste (ex. 564 → 564 000 000).',
    cancel:'Annuler', save:'Enregistrer', close:'Fermer',
    toastMemberSaved:'Membre enregistré.', toastMemberDeleted:'Membre supprimé.', confirmDeleteMember:'Voulez-vous vraiment supprimer ce membre ?',
    nameIdRequired:"Le nom d'utilisateur et l'ID sont obligatoires.",
    invalidGameId:"Le numéro d'ID doit contenir uniquement des chiffres et comporter exactement 15 chiffres.",
    invalidNumberField:'Ce champ ne doit contenir que des chiffres.',
    addWeek:'+ Ajouter une semaine', weekAddTitle:'Ajouter une semaine', lblWeekLabel:'Libellé de la semaine', lblWeekDate:'Date', weekNameRequired:'Le libellé de la semaine est requis.', weekNamePrefix:'Semaine',
    toastWeekSaved:'Semaine ajoutée.', toastWeekDeleted:'Semaine supprimée.', confirmDeleteWeek:'Supprimer cette semaine et toutes ses données ?',
    emptyWeeksTitle:'Aucune semaine pour le moment', emptyWeeksDesc:'Utilisez "+ Ajouter une semaine" pour créer la première.',
    legendJoined:'A participé', legendNotJoined:"N'a pas participé", legendAttended:'Inscrit et présent', legendRegNotAttend:'Inscrit, absent', legendNoReg:'Non inscrit',
    dataVisibilityNote:"Remarque : Les joueurs hors du top 200 ne sont pas visibles en jeu, donc une mention « Non participé »/« Aucune donnée » ici peut être inexacte — signalez-le à un administrateur si cela semble incorrect.",
    thJoined:'A participé', thPointsCol:'Points', thGroup:'Groupe', thAttended:'Présent', groupNone:'—', groupA:'Groupe A', groupB:'Groupe B',
    thAppliedSlots:'Créneaux Demandés', thAttendStatus:'Statut de Présence', ssSlot1:'1 (09:00)', ssSlot2:'2 (18:00)', ssSlot3:'3 (23:00)', ssExcusedStatus:'Excusé', ssAppliedNotSelected:'A postulé', ssAppliedSectionTitle:'Candidatures (par Créneau)', ssAppliedFillBtn:'📋 Importer la Capture des Candidatures',
    entryTitleSVS:'Saisie SVS', entryTitleGVG:'Saisie GVG', entryTitleSS:'Saisie SS', entryTitleKoD:'Saisie King of Desert - SVS (KOD - SVS)', entryTitleKodGvg:'Saisie KOD - GVG',
    toastEntrySaved:'Enregistré.', notRegistered:'—',
    aiFillBtn:'🤖 Remplir avec l\'IA', aiFillWorking:'Lecture en cours…', aiFillWorkingBatch:'Lecture en cours ({i}/{n})…', aiFillRateLimited:'Quota atteint, nouvel essai dans {s}s…', aiFillBatchFailed:'({n} groupes en échec)', aiFillDone:'{n} membres remplis — vérifiez et enregistrez.', aiFillError:'Échec de la lecture par l\'IA.', aiFillNoMembers:'Aucun membre dans la liste.', aiFillTooMany:'Tu peux sélectionner au maximum {n} photos à la fois.', aiUnmatchedTitle:'⚠️ {n} entrées non appariées — à vérifier manuellement :', aiFillUnmatchedToast:'({n} entrées non appariées, listées ci-dessous)', aiUnmatchedRemove:'Retirer de la liste', powerAiFillBtn:'🤖 Mettre à jour la Puissance par IA', powerDraftLabel:'Nouvelle puissance proposée pour {n} membres — vérifiez et appliquez.', applyPowerDraftBtn:'✅ Appliquer les Changements', confirmApplyPowerDraft:'Mettre à jour la puissance de {n} membres ?', toastPowerDraftApplied:'Puissance mise à jour pour {n} membres.', powerSuspiciousLabel:'{n} nécessitent une approbation individuelle (baisse/saut excessif) — voir les ⚠️ dans le tableau.', powerSuspiciousToast:'({n} en attente d\'approbation pour baisse/saut)', powerSuspiciousTitle:'Cette valeur est une baisse ou un saut anormalement important — approbation manuelle requise.', powerSuspiciousAccept:'Approuver cette valeur', powerSuspiciousReject:'Rejeter cette valeur', powerOnlySuspiciousLeft:'Il ne reste que des valeurs en attente d\'approbation — approuvez/rejetez d\'abord les lignes ⚠️ dans le tableau.',
    boardEmptyTitle:'Aucune donnée pour le moment', boardEmptyDesc:'Le classement se remplit au fur et à mesure que vous ajoutez membres et événements.',
    searchMember:'Rechercher un membre…',
    statusYes:'A participé', statusNo:"N'a pas participé", statusUnknown:'Pas d\'info', legendUnknown:'Pas d\'info',
    subOther:'Autre', addEvent:'+ Ajouter un événement', eventAddTitle:'Ajouter un événement', lblEventLabel:"Nom de l'événement", eventNameRequired:"Le nom de l'événement est requis.", eventNamePrefix:'Événement',
    subEngagement:"🏆 Défi d'Engagement", startEngagementPeriod:'🔄 Démarrer une Nouvelle Période', endEngagementPeriod:'🏁 Terminer la Période', confirmEndEngagementPeriod:"Terminer la période à la date du {date} ? Le classement sera figé de façon permanente — tu pourras démarrer une nouvelle période séparément quand tu voudras.", toastEngagementPeriodEnded:'Période terminée, classement figé.', engagementNoActivePeriod:"Il n'y a aucune période active en ce moment.", deleteEngagementPeriodTitle:'Supprimer cette période', confirmDeleteEngagementPeriod:'Supprimer définitivement la période « {date} » ? Son classement/gagnant ne pourra pas être récupéré.', toastEngagementPeriodDeleted:'Période supprimée.', engagementOngoing:'en cours', engagementNewPeriodMustBeAfterStart:"La nouvelle période doit commencer après la date de début de la période actuelle.", thEngagementTotal:'Total', emptyEngagementTitle:"Aucune donnée pour cette période pour l'instant", emptyEngagementDesc:'Apparaîtra dès que la première semaine sera ajoutée après le début de la période.', confirmStartNewEngagementPeriod:"Démarrer une nouvelle période ? Le classement comptera à partir du {date} (les données passées ne sont pas supprimées).", toastEngagementPeriodStarted:'Nouvelle période démarrée.',
    engagementBoardBtn:'🏆 Tableau de Participation', downloadEngagementBoard:'📥 Télécharger en Image', engagementBoardFileName:'tableau-participation', ebSendBtn:"📣 Envoyer sur Discord", ebSendTitle:"📣 Envoyer le Tableau sur Discord", ebSendDesc:"L'image de {period} sera envoyée sur Discord avec ton message.", ebSendMessageLabel:"Message", ebSendMentionNote:"Écrire @everyone / @here notifie tout le monde.", ebSendSubmit:"Envoyer", ebSending:"Envoi…", ebSendConfirm:"Envoyer le tableau sur Discord ? Cette action est irréversible.", toastEbSent:"Tableau envoyé sur Discord.", actionSent:"Envoyé",
ebParticipationWord:'Participation', ebFootnote:"Si tu es en dessous de 50%, pense à participer à plus d'événements !", ebInvalidTiers:"Les limites doivent être entre 1-99 et décroissantes (ex. 70, 50, 30).", ebTiersSaved:'Limites du tableau de participation enregistrées.',
    ebSettingsBtnTitle:'Ajuster les limites de niveau', ebSettingsTitle:'Niveaux du Tableau de Participation', ebSettingsSubtitle:'Le niveau supérieur (100%) et inférieur sont fixes — tu définis les 3 limites intermédiaires.', ebSetting2Label:'Limite du Niveau 2 (%)', ebSetting3Label:'Limite du Niveau 3 (%)', ebSetting4Label:'Limite du Niveau 4 (%)',
    toastEventSaved:'Événement ajouté.', toastEventDeleted:'Événement supprimé.', confirmDeleteEvent:'Supprimer cet événement et toutes ses données ?',
    emptyEventsTitle:'Aucun événement pour le moment', emptyEventsDesc:'Utilisez "+ Ajouter un événement" pour créer le premier.',
    entryTitleOther:'Saisie autre événement', thStatus:'Statut',
    lbRankCol:'Rang', lbMember:'Membre', lbGvgTotal:'Total GVG', lbKodGvgTotal:'Total KOD - GVG', lbSvsTotal:'Total SVS', lbSvsRatio:'Participation SVS', lbSsRatio:'Participation SS', lbKodRatio:'Participation KOD - SVS', lbOtherTotal:'Total Autre', lbOtherRatio:'Participation Autre',
    lbParticipation:'Participation Globale (4 Dernières Semaines)', belowThresholdTitle:'Participation inférieure à 50%',
    participationReportBtn:'📊 Rapport de Participation', participationReportTitle:'Rapport de Participation',
    groupAboveThreshold:'🟢 Au-dessus du Seuil (≥ 50%)', groupBelowThreshold:'🔴 En Dessous du Seuil (< 50%)', groupNoData:'⚪ Pas Encore de Données',
    exemptLabel:'Exempté', powerHistory:'Historique de puissance', teamPowerHistoryTitle:'Historique de puissance de la 1ère équipe', restoreMember:'Réactiver le membre',
    exportBackupLabel:'Sauvegarder', importBackupLabel:'Importer', backupSuccess:'Sauvegarde téléchargée.',
    importConfirm:'Ce fichier remplacera les données partagées visibles par tous. Continuer ?',
    importSuccess:'Données importées.', importFail:'Impossible de lire le fichier, il est peut-être corrompu.',
    subActiveMembers:'Membres actifs', subOldMembers:'Anciens membres (OLD)',
    thDate:'Date', thPowerVal:'Puissance', thDelta:'Évolution', thExcused:'Excusé',
    loginTitle:'Connexion administrateur', lblEmail:'E-mail', lblPassword:'Mot de passe', loginBtn:'Se connecter', logoutBtn:'Se déconnecter',
    gateDesc:'Connectez-vous avec votre compte pour accéder à ce panneau.',
    loginFailed:'Échec de la connexion.', loginSuccess:'Connecté.', logoutSuccess:'Déconnecté.',
    emailPasswordRequired:"Le nom d'utilisateur et le mot de passe sont requis.", viewOnlyLabel:'Lecture seule',
    changePasswordMenuLabel:'Changer le Mot de Passe', changePasswordTitle:'Changer Mon Mot de Passe',
    lblCurrentPassword:'Mot de Passe Actuel', lblNewPassword:'Nouveau Mot de Passe', lblConfirmNewPassword:'Confirmer le Nouveau Mot de Passe', changePasswordBtn:'Changer',
    msgPasswordsDontMatch:'Les nouveaux mots de passe ne correspondent pas.', msgPasswordTooShort:'Le mot de passe doit comporter au moins 8 caractères.',
    msgCurrentPasswordWrong:'Le mot de passe actuel est incorrect.', toastPasswordChanged:'Votre mot de passe a été changé.', clickToExpand:'Cliquez pour voir le texte complet',
    previousNames:"Anciens noms d'utilisateur",
    userChangedHistoryLabel:"🔄 Utilisateur Changé — Utilisateur Précédent",
    lblUserChanged:"Changement d'utilisateur", userChangedBtn:'🔄 Utilisateur Changé',
    confirmUserChanged:"Marquer ce compte comme repris par un nouvel utilisateur à partir d'aujourd'hui ? Les semaines d'événements antérieures à cette date seront automatiquement considérées comme exemptées pour ce membre. Si vous continuez, le champ du nom d'utilisateur sera vidé — n'oubliez pas de saisir le nom du nouvel utilisateur avant d'enregistrer (mettez aussi à jour le niveau de puissance si besoin).",
    userChangedStagedLabel:"Changement d'utilisateur",
    subMigratedMembers:'Membres Migrés', lblMigratedTo:'Migré vers le Serveur',
    lblMigrated:'A migré vers un autre serveur', migratedTag:'A migré', convertedTag:'✓ Devenu Membre',
    suggestNameChangeTitle:'Suggérer un Changement de Nom', lblSuggestedName:"Suggestion de Nouveau Nom d'utilisateur",
    nameSuggestionRequired:"Veuillez saisir une suggestion de nouveau nom d'utilisateur.", nameSuggestionSameAsCurrent:'Le nom suggéré est identique au nom actuel.',
    submitSuggestionBtn:'Envoyer', toastNameSuggestionSent:"Votre suggestion de changement de nom a été envoyée, les admins l'examineront.",
    nameSuggestionsHeading:'📝 Suggestions de Noms', emptyNameSuggestionsDesc:'Les suggestions de changement de nom des membres apparaîtront ici.',
    thSuggestedName:'Nom Suggéré', approveNameSuggestionTitle:'Approuver la Suggestion',
    confirmApproveNameSuggestion:"Approuver ce nom et changer le nom enregistré du membre ?", confirmDismissNameSuggestion:'Voulez-vous vraiment rejeter cette suggestion ?',
    toastNameSuggestionApproved:'Changement de nom approuvé.', toastNameSuggestionDismissed:'Suggestion rejetée.',
    nameSuggestionMemberGone:"Le membre qui a fait cette suggestion n'est plus dans la liste.",
    selfReportsHeading:'🖼️ Participation Autodéclarée depuis Discord', emptySelfReportsDesc:"Les participations que les joueurs envoient eux-mêmes depuis Discord avec /report-participation apparaîtront ici.",
    thSelfReportMember:'Membre', thSelfReportEvent:'Événement', thSelfReportSummary:'Lecture IA', thSelfReportDate:'Date',
    selfReportUnmatched:"L'IA n'a pas trouvé ce membre sur l'image", selfReportViewImage:"Voir la capture d'écran", selfReportNoWeek:'semaine introuvable',
    approveSelfReportTitle:'Approuver et enregistrer', rejectSelfReportTitle:'Refuser',
    confirmApproveSelfReport:"Approuver cet enregistrement et l'inscrire dans la table de l'événement concerné ?", confirmRejectSelfReport:'Voulez-vous vraiment refuser cette soumission ?',
    toastSelfReportApproved:'Soumission approuvée et enregistrée.', toastSelfReportRejected:'Soumission refusée.',
    actionApproved:'Approuvé', actionRejected:'Refusé', selfReportEntityLabel:'Auto-déclaration',
    nameSuggestionEntityLabel:'Suggestion de Nom', teamPowerSuggestionEntityLabel:"Suggestion de Puissance d'Équipe",
    confirmRestoreSelfReport:"Annuler cette approbation ? L'enregistrement correspondant dans la table de l'événement sera remis à son état d'avant l'approbation (ou supprimé s'il n'existait pas), et la soumission retournera dans la file d'attente.",
    toastSelfReportRestored:'Approbation annulée.', selfReportPreviousValue:"Valeur avant l'approbation", selfReportNoPreviousValue:"N'existait pas (un nouvel enregistrement a été créé)",
    selfReportGapsHeading:'📋 Manquants Cette Semaine', selfReportGapsDesc:"Membres actifs n'ayant envoyé aucune donnée cette semaine (ni manuellement ni via Discord). Le symbole 🔗 signifie que l'ID Discord de ce membre n'est pas encore lié (il ne peut pas s'autodéclarer via Discord).", selfReportGapsNone:'Rien ne manque 🎉', selfReportGapNoDiscord:'ID Discord non lié', selfReportGapCount:'membres manquants',
    sendReminderBtn:'Rappeler', sendReminderTitle:'Envoyer un DM de rappel aux membres manquants avec un Discord lié',
    confirmSendReminder:'Envoyer maintenant un DM de rappel à tous ceux qui ont un Discord lié et qui manquent cette semaine ?',
    toastReminderSent:'Rappel envoyé',
    thSelfReportGapEvent:'Événement', thSelfReportGapWeek:'Semaine', thSelfReportGapMembers:'Membres Manquants',
    selfReportUploadBtn:'📸 Signaler ta Participation', selfReportUploadTitle:'📸 Signaler ta Participation', selfReportUploadDesc:"Choisis l'événement et ton propre nom, puis envoie ta capture d'écran — l'IA lira ton score, un admin l'approuvera.",
    lblSelfReportEvent:'Événement', lblSelfReportMember:'Ton Nom', lblSelfReportImage:"Capture d'écran", selfReportUploadSubmitBtn:'Envoyer',
    toastSelfReportUploadSent:"Envoyé — en attente de l'approbation d'un admin.",
    selfReportReviewTitle:'Vérifier / Corriger la Participation', lblSelfReportWeek:'Semaine', selfReportReviewApproveBtn:'✅ Approuver',
    teamPowerUploadBtn:"📸 Ajouter la Puissance d'Équipe", teamPowerUploadTitle:"📸 Ajouter la Puissance d'Équipe", teamPowerUploadDesc:"Choisis le membre, envoie la capture de son \"Équipe 1\" — l'IA lira la puissance/élément de l'équipe, qui ira dans la file des Suggestions de Puissance d'Équipe.",
    lblClaimedElement:"Élément (si tu le sais, optionnel)", teamPowerReviewTitle:"Vérifier / Corriger la Puissance d'Équipe",
    teamPowerMismatchShort:"Élément en désaccord ⚠️", teamPowerMismatchWarning:"⚠️ L'élément déclaré est {claimed}, mais l'IA voit {ai} sur la capture — vérifie lequel est correct.",
    lblHawkBoss:"Boss Faucon (Sky-Held Hawk)", lblSnakeBoss:"Boss Serpent (Ophidillain)", lblBossUnlocks:"Boss de Recherche (optionnel)",
    bossShortHawk:"Faucon", bossShortSnake:"Serpent",
    teamPowerSuggestionsHeading:"💪 Suggestions de Puissance d'Équipe depuis Discord", emptyTeamPowerSuggestionsDesc:"Les suggestions de puissance/élément de l'Équipe 1 que les joueurs envoient eux-mêmes depuis Discord avec /suggest-team-power apparaîtront ici.",
    thTeamPowerMember:'Membre', thTeamPowerElement:'Élément', thTeamPowerValue:"Puissance d'Équipe", thTeamPowerDate:'Date',
    weekReport:'Rapport Hebdomadaire', sortByWeekTitle:'Trier par cette semaine', zoneGreen:'Zone Verte', zoneYellow:'Zone Jaune', zoneRed:'Zone Rouge',
    weekEditTitle:'Modifier la semaine', eventEditTitle:"Modifier l'événement",
    overallReportBtn:'📊 Rapport Global', overallReport:'Rapport Global', thWeeks:'Semaines',
    thTeam:'1ère Équipe', lblTeamPower:'Puissance de la 1ère Équipe', lblTeamElement:'Élément de la 1ère Équipe',
    exportBtn:'⬇️ Exporter', exportSelectAll:'Tout Sélectionner', exportSelectNone:'Tout Désélectionner', exportNoSelection:'Veuillez cocher au moins une option.', thListView:'Liste',
    elementWater:'Eau', elementFire:'Feu', elementEarth:'Terre', elementElectric:'Électrique', elementNone:'Aucun Élément',
    tabActivity:'Activité', thWhen:'Date', thAdmin:'Admin', thAction:'Action', thType:'Type', thEntity:'Membre', entryKindLabel:'Saisies', restoreActionTitle:'Restaurer', confirmRestoreMember:"Restaurer ce membre (et ses enregistrements d'événements, le cas échéant) ?", confirmRestoreWeek:"Restaurer cette semaine (et les enregistrements de tous les membres pour celle-ci) ?", toastMemberRestored:'Membre restauré.', toastWeekRestored:'Semaine restaurée.', confirmRestoreGeneric:'Restaurer cet enregistrement ?', toastGenericRestored:'Enregistrement restauré.', activityDetailsTitle:'Voir les détails', snapshotNoData:'Aucun détail trouvé pour cet enregistrement.', snapshotPowerHistory:'Historique de Puissance', snapshotTeamPowerHistory:'Historique de Puissance de la 1ère Équipe', snapshotEntryCounts:'Enregistrements d\'Événements',
    actionCreated:'Créé', actionUpdated:'Mis à jour', actionDeleted:'Supprimé', actionRestored:'Restauré',
    emptyActivityTitle:'Aucune activité pour le moment', emptyActivityDesc:'Les ajouts/modifications/suppressions de membres seront listés ici.',
    switchToDark:'Passer au thème sombre', switchToLight:'Passer au thème clair' },
  vi: { appName:'EXC Panel', tagline:'Thành viên · Cấp bậc · Sức mạnh & Cấp độ Trại · Theo dõi Sự kiện', refresh:'Làm mới', backToSite:'← Về Trang chủ',
    syncConnecting:'Đang kết nối…', syncLive:'Trực tiếp — mọi người đều thấy điều này', syncError:'Lỗi kết nối',
    tabMembers:'Thành viên', tabEvents:'Sự kiện', tabBoard:'Bảng xếp hạng', tabMigration:'Di chuyển',
    addProspect:'+ Thêm Ứng viên', prospectAddTitle:'Thêm Ứng viên', prospectEditTitle:'Sửa Ứng viên',
    lblColor:'Danh hiệu', thColor:'Danh hiệu', thServer:'Máy chủ', lblServer:'Máy chủ Hiện tại', lblProspectNote:'Bang hội Dự kiến Đến/Ghi chú', lblInvitedBy:'Được mời bởi', lblProspectScore:'Điểm Di chuyển',
    colorGold:'Người Thách thức Đế chế', colorPurple:'Đội trưởng Biên cương', colorBlue:'Người Tìm kiếm Khám phá', colorGray:'Người Lữ hành', colorUnknown:'Không rõ',
    emptyMigrationTitle:'Chưa có ứng viên nào', emptyMigrationDesc:'Dùng "+ Thêm Ứng viên" để thêm ứng viên di chuyển đầu tiên.',
    toastProspectSaved:'Đã lưu ứng viên.', toastProspectDeleted:'Đã xóa ứng viên.', confirmDeleteProspect:'Bạn có chắc muốn xóa ứng viên này không?',
    approveProspectTitle:'Duyệt thành Thành viên', confirmApproveProspect:'Bạn có chắc muốn duyệt ứng viên này thành thành viên không? Bạn sẽ được chuyển đến màn hình thêm thành viên để điền các thông tin còn thiếu.',
    leadsHeading:'📥 Đơn Đăng ký Di chuyển', thLeadContact:'Liên hệ', thLeadMessage:'Tin nhắn', thLeadDate:'Ngày',
    emptyLeadsDesc:'Các đơn đăng ký mới từ trang chủ sẽ xuất hiện ở đây.',
    siteLinksDesc:'Các liên kết này được sử dụng trên trang chủ công khai.',
    chooserTitle:'Bạn muốn làm gì?', chooserDataTitle:'Bảng Dữ liệu', chooserDataDesc:'Thành viên, sự kiện, di chuyển và bảng xếp hạng.',
    chooserSiteTitle:'Trình chỉnh sửa Trang', chooserSiteDesc:'Liên kết trang chủ và tin tức.', backToChooser:'← Chọn Bảng điều khiển', tabSiteLinks:'Liên kết Trang',
    lblDiscordUrl:'Liên kết Mời Discord', lblYoutubeUrl:'Liên kết Kênh YouTube', lblInstagramUrl:'Liên kết Instagram',
    toastSiteLinksSaved:'Đã lưu liên kết trang.',
    tabNews:'Tin tức', addNews:'+ Thêm Tin tức', newsAddTitle:'Thêm Tin tức', newsEditTitle:'Sửa Tin tức',
    lblNewsTitle:'Tiêu đề', lblNewsBody:'Nội dung', lblNewsDate:'Ngày', lblNewsImage:'Hình ảnh',
    newsTitleRequired:'Tiêu đề tin tức là bắt buộc.', toastNewsSaved:'Đã lưu tin tức.', toastNewsDeleted:'Đã xóa tin tức.',
    confirmDeleteNews:'Bạn có chắc muốn xóa tin tức này không?',
    emptyNewsTitle:'Chưa có tin tức nào', emptyNewsDesc:'Dùng "+ Thêm Tin tức" để thêm tin đầu tiên.',
    thNewsImage:'Hình ảnh', thNewsTitle:'Tiêu đề', thNewsDate:'Ngày',
    tabVideos:'Video', addVideo:'+ Thêm Video', videoAddTitle:'Thêm Video', videoEditTitle:'Sửa Video',
    lblVideoUrl:'Liên kết Video YouTube', lblVideoTitle:'Tiêu đề (tùy chọn)',
    invalidVideoUrl:'Nhập một liên kết video YouTube hợp lệ.', toastVideoSaved:'Đã lưu video.', toastVideoDeleted:'Đã xóa video.',
    confirmDeleteVideo:'Bạn có chắc muốn xóa video này không?',
    emptyVideosTitle:'Chưa có video nào', emptyVideosDesc:'Dùng "+ Thêm Video" để thêm video đầu tiên.',
    thVideoThumb:'Hình ảnh', thVideoTitle:'Tiêu đề', moveUp:'Di chuyển Lên', moveDown:'Di chuyển Xuống',
    processLeadTitle:'Xử lý thành Ứng viên', confirmDismissLead:'Bạn có chắc muốn từ chối/xóa yêu cầu này không?', migrationLeadLabel:'Đơn Di cư',
    toastLeadDismissed:'Đã xóa yêu cầu.', leadViewPending:'Đang chờ', leadViewRejected:'Đã loại', rejectLeadTitle:'Chuyển sang Đã loại', restoreLeadTitle:'Khôi phục về Đang chờ', confirmRejectLead:'Chuyển đơn này sang Đã loại?', confirmDeleteLeadPermanently:'Xóa vĩnh viễn đơn này? (có thể khôi phục từ nhật ký hoạt động)', toastLeadRejected:'Đã chuyển đơn sang Đã loại.', toastLeadRestored:'Đã khôi phục đơn về Đang chờ.', engagementWinnersTitle:'Người thắng', engagementWinnersFirst:'Hạng 1', engagementWinnersSecond:'Hạng 2', engagementWinnersPick:'— Chọn —', engagementWinnersSame:'Hạng 1 và hạng 2 phải là hai người chơi khác nhau.', engagementWinnersMissing:'Vui lòng chọn cả hai người thắng.', engagementWinnersConfirm:'Kết thúc giai đoạn',
    tabAccountVault:'🔐 Kho Tài khoản', avDesc:'Thông tin lưu cho quá trình chuyển nhượng/sở hữu tài khoản game. Chỉ admin mới xem được.', avAddBtn:'+ Thêm Tài khoản',
    thAvGameEmail:'Email Game', thAvGamePassword:'Mật khẩu Game', thAvEmailAccess:'Quyền truy cập Email', thAvRecoveryEmail:'Email Khôi phục', thAvRecoveryPassword:'Mật khẩu Khôi phục', thAvNote:'Ghi chú',
    emptyAvTitle:'Chưa có bản ghi nào', emptyAvDesc:'Dùng "+ Thêm Tài khoản" để tạo bản ghi đầu tiên.',
    lblAvMember:'Thành viên Liên kết (tùy chọn)', lblAvName:'Tên', lblAvGameEmail:'Email Tài khoản Game', lblAvGamePassword:'Mật khẩu Tài khoản Game', lblAvHasEmailAccess:'Có quyền truy cập email khôi phục', lblAvRecoveryEmail:'Email Khôi phục', lblAvRecoveryPassword:'Mật khẩu Email Khôi phục', lblAvNote:'Ghi chú',
    avNoMemberOption:'— Độc lập —', avEditTitle:'Sửa Tài khoản', avAddTitle:'Thêm Tài khoản', avPasswordKeepHint:'Nhập để đổi (để trống để giữ nguyên)', avPasswordPlaceholder:'Mật khẩu', avNameRequired:'Vui lòng nhập tên.',
    toastAccountVaultSaved:'Đã lưu bản ghi tài khoản.', toastAccountVaultDeleted:'Đã xóa bản ghi tài khoản.', confirmDeleteAccountVault:'Bạn có chắc muốn xóa bản ghi tài khoản này không?', avDecryptError:'Không thể giải mã.', avShow:'Hiện', avHide:'Ẩn', avStandaloneTag:'Độc lập',
    lblProspectDate:'Ngày Ứng tuyển/Thêm vào', prospectAddedByLabel:'Thêm bởi', prospectUpdatedByLabel:'Sửa lần cuối bởi',
    statMigrationTotal:'Tổng Ứng viên', migrationStatusCertain:'Chắc chắn', migrationStatusWaitlist:'Danh sách Chờ', migrationStatusUncertain:'Không chắc chắn',
    subMigrationActive:'Ứng viên', subMigrationFailed:'Thất bại', statMigrationFailedTotal:'Tổng Thất bại',
    markFailedTitle:'Đánh dấu Thất bại (Hết Chỗ)', confirmMarkFailed:'Đánh dấu ứng viên này là không thể di chuyển do hết chỗ? Họ sẽ được chuyển sang tab "Thất bại".',
    toastProspectFailed:'Đã đánh dấu ứng viên là thất bại.', restoreProspectTitle:'Khôi phục về Danh sách Ứng viên',
    copyToNextPeriodTitle:'Sao chép sang Đợt tiếp theo', confirmCopyProspectToNext:'Sao chép ứng viên này sang đợt di chuyển mới nhất để đánh giá lại? Họ sẽ được thêm với trạng thái "Chưa chắc chắn" — bản ghi "Thất bại" trong đợt này sẽ không bị xóa.',
    needNewerPeriodForCopy:'Vui lòng tạo một đợt di chuyển mới hơn trước khi sao chép.', toastProspectCopiedToNext:'Đã sao chép ứng viên sang đợt mới.',
    emptyMigrationFailedTitle:'Chưa có ứng viên thất bại nào', emptyMigrationFailedDesc:'Các ứng viên không thể di chuyển (vd. hết chỗ) được liệt kê ở đây.',
    subMigrationConfirmed:'Đã Xác nhận', statMigrationConfirmedTotal:'Tổng Đã Xác nhận',
    markConfirmedTitle:'Đánh dấu Đã Xác nhận', confirmMarkConfirmed:'Bạn có chắc muốn đánh dấu ứng viên này là đã xác minh và chắc chắn sẽ di chuyển không? Họ sẽ được chuyển sang tab "Đã Xác nhận".',
    toastProspectConfirmed:'Đã đánh dấu ứng viên là đã xác nhận.', unconfirmTitle:'Trả về Danh sách Ứng viên',
    emptyMigrationConfirmedTitle:'Chưa có ứng viên nào được xác nhận', emptyMigrationConfirmedDesc:'Dùng ➡️ trên một ứng viên ở tab Ứng viên để chuyển họ vào đây.',
    subMigrationFinalized:'Hoàn thành', statMigrationFinalizedTotal:'Tổng Hoàn thành',
    markFinalizedTitle:'Đánh dấu Hoàn thành', confirmMarkFinalized:'Bạn có chắc chắn ứng viên này sẽ gia nhập EXC không? Họ sẽ được chuyển sang tab "Hoàn thành", từ đó có thể được thêm làm thành viên.',
    toastProspectFinalized:'Đã đánh dấu ứng viên là hoàn thành.', unfinalizeTitle:'Trả về Danh sách Đã Xác nhận',
    emptyMigrationFinalizedTitle:'Chưa có ứng viên hoàn thành nào', emptyMigrationFinalizedDesc:'Dùng ➡️ trên một ứng viên ở tab Đã Xác nhận để chuyển họ vào đây.',
    addPeriod:'+ Thêm Đợt', periodAddTitle:'Thêm Đợt', periodEditTitle:'Sửa Đợt', lblPeriodLabel:'Tên Đợt',
    lblPeriodStartDate:'Ngày Bắt đầu', lblPeriodEndDate:'Ngày Kết thúc', periodWord:'Đợt',
    periodNameRequired:'Tên đợt là bắt buộc.', confirmDeletePeriod:'Bạn có chắc muốn xóa đợt này không? Tất cả ứng viên trong đó cũng sẽ bị xóa.',
    toastPeriodSaved:'Đã lưu đợt.', toastPeriodDeleted:'Đã xóa đợt.',
    emptyPeriodsTitle:'Chưa có đợt nào', emptyPeriodsDesc:'Dùng "+ Thêm Đợt" để tạo đợt di chuyển đầu tiên.',
    needPeriodFirst:'Hãy tạo một đợt di chuyển trước.',
    statTotal:'Tổng Thành viên', filterAll:'Tất cả', addMember:'+ Thêm Thành viên', searchPh:'Tìm theo tên hoặc ID…',
    thRank:'Cấp bậc', thUsername:'Tên người dùng', thId:'ID', thPower:'Sức mạnh', powerTotalLabel:'Tổng Sức mạnh', thCamp:'Cấp độ Trại', thTotalPoints:'Tổng Điểm',
    emptyMembersTitle:'Chưa có thành viên nào', emptyMembersDesc:'Dùng "+ Thêm Thành viên" để thêm người đầu tiên.',
    memberAddTitle:'Thêm Thành viên', memberEditTitle:'Sửa Thành viên',
    lblUsername:'Tên người dùng', lblGameId:'Số ID', thDiscordId:"ID Discord", lblDiscordId:"ID Discord (tùy chọn)", invalidDiscordId:"ID Discord phải là một số có 17-20 chữ số (trong Discord: nhấp chuột phải vào người dùng > Sao chép ID người dùng).", copyDiscordIdTitle:"Nhấp để sao chép", toastDiscordIdCopied:"Đã sao chép ID Discord", lblRank:'Cấp bậc', lblPower:'Sức mạnh', lblCamp:'Cấp độ Trại', lblJoinedAt:'Ngày Gia nhập', lblOld:'Thành viên cũ (OLD)',
    powerShorthandHint:'Lối tắt: chỉ cần nhập phần triệu, phần còn lại sẽ tự động điền (vd. 564 → 564.000.000).',
    cancel:'Hủy', save:'Lưu', close:'Đóng',
    toastMemberSaved:'Đã lưu thành viên.', toastMemberDeleted:'Đã xóa thành viên.', confirmDeleteMember:'Bạn có chắc muốn xóa thành viên này không?',
    nameIdRequired:'Tên người dùng và ID là bắt buộc.',
    invalidGameId:'Số ID chỉ được chứa chữ số và phải đúng 15 chữ số.',
    invalidNumberField:'Trường này chỉ được chứa chữ số.',
    addWeek:'+ Thêm Tuần', weekAddTitle:'Thêm Tuần', lblWeekLabel:'Tên Tuần', lblWeekDate:'Ngày', weekNameRequired:'Tên tuần là bắt buộc.', weekNamePrefix:'Tuần',
    toastWeekSaved:'Đã thêm tuần.', toastWeekDeleted:'Đã xóa tuần.', confirmDeleteWeek:'Xóa tuần này và toàn bộ dữ liệu của nó?',
    emptyWeeksTitle:'Chưa có tuần nào', emptyWeeksDesc:'Dùng "+ Thêm Tuần" để tạo tuần đầu tiên.',
    legendJoined:'Đã tham gia', legendNotJoined:'Chưa tham gia', legendAttended:'Đã đăng ký & Tham dự', legendRegNotAttend:'Đã đăng ký, Vắng mặt', legendNoReg:'Chưa đăng ký',
    dataVisibilityNote:'Lưu ý: Người chơi ngoài top 200 sẽ không hiển thị trong game, vì vậy dấu "Không tham gia"/"Không có dữ liệu" ở đây có thể không chính xác — hãy báo cho quản trị viên nếu thấy sai.',
    thJoined:'Đã tham gia', thPointsCol:'Điểm', thGroup:'Nhóm', thAttended:'Tham dự', groupNone:'—', groupA:'Nhóm A', groupB:'Nhóm B',
    thAppliedSlots:'Khung giờ Đã Đăng ký', thAttendStatus:'Trạng thái Tham gia', ssSlot1:'1 (09:00)', ssSlot2:'2 (18:00)', ssSlot3:'3 (23:00)', ssExcusedStatus:'Được miễn', ssAppliedNotSelected:'Đã đăng ký', ssAppliedSectionTitle:'Đăng ký (theo Khung giờ)', ssAppliedFillBtn:'📋 Tải Ảnh Chụp Đăng ký',
    entryTitleSVS:'Nhập liệu SVS', entryTitleGVG:'Nhập liệu GVG', entryTitleSS:'Nhập liệu SS', entryTitleKoD:'Nhập liệu King of Desert - SVS (KOD - SVS)', entryTitleKodGvg:'Nhập liệu KOD - GVG',
    toastEntrySaved:'Đã lưu.', notRegistered:'—',
    aiFillBtn:'🤖 Điền bằng AI', aiFillWorking:'Đang đọc…', aiFillWorkingBatch:'Đang đọc ({i}/{n})…', aiFillRateLimited:'Hết hạn ngạch, thử lại sau {s}s…', aiFillBatchFailed:'({n} nhóm thất bại)', aiFillDone:'Đã điền {n} thành viên — kiểm tra rồi lưu.', aiFillError:'AI đọc thất bại.', aiFillNoMembers:'Không có thành viên trong danh sách.', aiFillTooMany:'Bạn chỉ có thể chọn tối đa {n} ảnh cùng lúc.', aiUnmatchedTitle:'⚠️ {n} mục không khớp — kiểm tra thủ công:', aiFillUnmatchedToast:'({n} mục không khớp, liệt kê bên dưới)', aiUnmatchedRemove:'Xóa khỏi danh sách', powerAiFillBtn:'🤖 Cập nhật Sức mạnh bằng AI', powerDraftLabel:'Đã đề xuất sức mạnh mới cho {n} thành viên — kiểm tra rồi áp dụng.', applyPowerDraftBtn:'✅ Áp dụng Thay đổi', confirmApplyPowerDraft:'Cập nhật sức mạnh cho {n} thành viên?', toastPowerDraftApplied:'Đã cập nhật sức mạnh cho {n} thành viên.', powerSuspiciousLabel:'{n} cần được duyệt riêng (giảm/tăng vọt bất thường) — xem dấu ⚠️ trong bảng.', powerSuspiciousToast:'({n} đang chờ duyệt do giảm/tăng vọt)', powerSuspiciousTitle:'Giá trị này bị giảm hoặc tăng vọt bất thường — cần duyệt thủ công.', powerSuspiciousAccept:'Duyệt giá trị này', powerSuspiciousReject:'Từ chối giá trị này', powerOnlySuspiciousLeft:'Chỉ còn lại các giá trị chờ duyệt — hãy duyệt/từ chối các dòng ⚠️ trong bảng trước.',
    boardEmptyTitle:'Chưa có dữ liệu', boardEmptyDesc:'Bảng xếp hạng sẽ được điền khi bạn thêm thành viên và sự kiện.',
    searchMember:'Tìm thành viên…',
    statusYes:'Đã tham gia', statusNo:'Chưa tham gia', statusUnknown:'Không có thông tin', legendUnknown:'Không có thông tin',
    subOther:'Khác', addEvent:'+ Thêm Sự kiện', eventAddTitle:'Thêm Sự kiện', lblEventLabel:'Tên Sự kiện', eventNameRequired:'Tên sự kiện là bắt buộc.', eventNamePrefix:'Sự kiện',
    subEngagement:'🏆 Thử thách Tham gia', startEngagementPeriod:'🔄 Bắt đầu Kỳ mới', endEngagementPeriod:'🏁 Kết thúc Kỳ', confirmEndEngagementPeriod:'Kết thúc kỳ vào ngày {date}? Bảng xếp hạng sẽ được đóng băng vĩnh viễn — bạn có thể bắt đầu kỳ mới riêng bất cứ khi nào sẵn sàng.', toastEngagementPeriodEnded:'Đã kết thúc kỳ, bảng xếp hạng đã đóng băng.', engagementNoActivePeriod:'Hiện không có kỳ nào đang hoạt động.', deleteEngagementPeriodTitle:'Xóa kỳ này', confirmDeleteEngagementPeriod:'Xóa vĩnh viễn kỳ "{date}"? Bảng xếp hạng/người chiến thắng sẽ không thể khôi phục.', toastEngagementPeriodDeleted:'Đã xóa kỳ.', engagementOngoing:'đang diễn ra', engagementNewPeriodMustBeAfterStart:'Kỳ mới phải bắt đầu sau ngày bắt đầu của kỳ hiện tại.', thEngagementTotal:'Tổng', emptyEngagementTitle:'Chưa có dữ liệu cho kỳ này', emptyEngagementDesc:'Sẽ hiển thị khi tuần đầu tiên được thêm sau khi kỳ bắt đầu.', confirmStartNewEngagementPeriod:'Bắt đầu kỳ mới? Bảng xếp hạng sẽ tính từ {date} (dữ liệu cũ không bị xóa).', toastEngagementPeriodStarted:'Đã bắt đầu kỳ mới.',
    engagementBoardBtn:'🏆 Bảng Tham gia', downloadEngagementBoard:'📥 Tải xuống dạng Ảnh', engagementBoardFileName:'bang-tham-gia', ebSendBtn:"📣 Gửi lên Discord", ebSendTitle:"📣 Gửi Bảng lên Discord", ebSendDesc:"Ảnh {period} sẽ được gửi lên Discord cùng với tin nhắn của bạn.", ebSendMessageLabel:"Tin nhắn", ebSendMentionNote:"Nếu viết @everyone / @here, mọi người sẽ nhận được thông báo.", ebSendSubmit:"Gửi", ebSending:"Đang gửi…", ebSendConfirm:"Gửi bảng lên Discord? Hành động này không thể hoàn tác.", toastEbSent:"Đã gửi bảng lên Discord.", actionSent:"Đã gửi",
ebParticipationWord:'Tham gia', ebFootnote:'Nếu bạn dưới 50%, hãy tham gia nhiều sự kiện hơn nhé!', ebInvalidTiers:'Ngưỡng phải nằm trong khoảng 1-99 và giảm dần (vd. 70, 50, 30).', ebTiersSaved:'Đã lưu ngưỡng bảng tham gia.',
    ebSettingsBtnTitle:'Điều chỉnh ngưỡng', ebSettingsTitle:'Ngưỡng Bảng Tham gia', ebSettingsSubtitle:'Mức cao nhất (100%) và thấp nhất cố định — bạn đặt 3 ngưỡng ở giữa.', ebSetting2Label:'Ngưỡng Mức 2 (%)', ebSetting3Label:'Ngưỡng Mức 3 (%)', ebSetting4Label:'Ngưỡng Mức 4 (%)',
    toastEventSaved:'Đã thêm sự kiện.', toastEventDeleted:'Đã xóa sự kiện.', confirmDeleteEvent:'Xóa sự kiện này và toàn bộ dữ liệu của nó?',
    emptyEventsTitle:'Chưa có sự kiện nào', emptyEventsDesc:'Dùng "+ Thêm Sự kiện" để tạo sự kiện đầu tiên.',
    entryTitleOther:'Nhập liệu Sự kiện Khác', thStatus:'Trạng thái',
    lbRankCol:'Cấp bậc', lbMember:'Thành viên', lbGvgTotal:'Tổng GVG', lbKodGvgTotal:'Tổng KOD - GVG', lbSvsTotal:'Tổng SVS', lbSvsRatio:'Tỷ lệ Tham dự SVS', lbSsRatio:'Tỷ lệ Tham dự SS', lbKodRatio:'Tỷ lệ Tham dự KOD - SVS', lbOtherTotal:'Tổng Khác', lbOtherRatio:'Tỷ lệ Tham dự Khác',
    lbParticipation:'Tỷ lệ Tham gia Chung (4 Tuần gần nhất)', belowThresholdTitle:'Tỷ lệ tham gia dưới 50%',
    participationReportBtn:'📊 Báo cáo Tham gia', participationReportTitle:'Báo cáo Tham gia',
    groupAboveThreshold:'🟢 Trên Ngưỡng (≥ 50%)', groupBelowThreshold:'🔴 Dưới Ngưỡng (< 50%)', groupNoData:'⚪ Chưa có Dữ liệu',
    exemptLabel:'Miễn trừ', powerHistory:'Lịch sử Sức mạnh', teamPowerHistoryTitle:'Lịch sử Sức mạnh Đội 1', restoreMember:'Khôi phục về Hoạt động',
    exportBackupLabel:'Sao lưu', importBackupLabel:'Nhập', backupSuccess:'Đã tải bản sao lưu.',
    importConfirm:'Tệp này sẽ thay thế dữ liệu chung mà mọi người thấy. Tiếp tục?',
    importSuccess:'Đã nhập dữ liệu.', importFail:'Không thể đọc tệp, có thể tệp bị hỏng.',
    subActiveMembers:'Thành viên Hoạt động', subOldMembers:'Thành viên Cũ (OLD)',
    thDate:'Ngày', thPowerVal:'Sức mạnh', thDelta:'Thay đổi', thExcused:'Được miễn',
    loginTitle:'Đăng nhập Quản trị', lblEmail:'Email', lblPassword:'Mật khẩu', loginBtn:'Đăng nhập', logoutBtn:'Đăng xuất',
    gateDesc:'Đăng nhập bằng tài khoản của bạn để truy cập bảng điều khiển này.',
    loginFailed:'Đăng nhập thất bại.', loginSuccess:'Đã đăng nhập.', logoutSuccess:'Đã đăng xuất.',
    emailPasswordRequired:'Tên người dùng và mật khẩu là bắt buộc.', viewOnlyLabel:'Chỉ xem',
    changePasswordMenuLabel:'Đổi Mật Khẩu', changePasswordTitle:'Đổi Mật Khẩu',
    lblCurrentPassword:'Mật Khẩu Hiện Tại', lblNewPassword:'Mật Khẩu Mới', lblConfirmNewPassword:'Xác Nhận Mật Khẩu Mới', changePasswordBtn:'Đổi',
    msgPasswordsDontMatch:'Mật khẩu mới không khớp.', msgPasswordTooShort:'Mật khẩu phải có ít nhất 8 ký tự.',
    msgCurrentPasswordWrong:'Mật khẩu hiện tại không đúng.', toastPasswordChanged:'Mật khẩu của bạn đã được thay đổi.', clickToExpand:'Nhấn để xem toàn bộ nội dung',
    previousNames:'Tên người dùng Trước đây',
    userChangedHistoryLabel:'🔄 Đã Đổi Người dùng — Người dùng Trước',
    lblUserChanged:'Đổi Người dùng', userChangedBtn:'🔄 Đã Đổi Người dùng',
    confirmUserChanged:'Đánh dấu tài khoản này đã được một người dùng mới tiếp quản kể từ hôm nay? Các tuần sự kiện trước ngày này sẽ tự động được coi là miễn trừ đối với thành viên này. Nếu bạn tiếp tục, trường tên người dùng sẽ bị xóa — đừng quên nhập tên người dùng mới trước khi lưu (cập nhật cả sức mạnh nếu có thay đổi).',
    userChangedStagedLabel:'Đã đổi người dùng',
    subMigratedMembers:'Thành viên Đã Di chuyển', lblMigratedTo:'Di chuyển Đến Máy chủ',
    lblMigrated:'Đã di chuyển sang máy chủ khác', migratedTag:'Đã di chuyển', convertedTag:'✓ Đã trở thành Thành viên',
    suggestNameChangeTitle:'Đề xuất Đổi Tên', lblSuggestedName:'Đề xuất Tên người dùng Mới',
    nameSuggestionRequired:'Vui lòng nhập đề xuất tên người dùng mới.', nameSuggestionSameAsCurrent:'Tên đề xuất giống với tên hiện tại.',
    submitSuggestionBtn:'Gửi', toastNameSuggestionSent:'Đề xuất đổi tên của bạn đã được gửi, quản trị viên sẽ xem xét.',
    nameSuggestionsHeading:'📝 Đề xuất Tên', emptyNameSuggestionsDesc:'Các đề xuất đổi tên từ thành viên sẽ hiển thị ở đây.',
    thSuggestedName:'Tên Đề xuất', approveNameSuggestionTitle:'Duyệt Đề xuất',
    confirmApproveNameSuggestion:'Duyệt tên này và thay đổi tên đã lưu của thành viên?', confirmDismissNameSuggestion:'Bạn có chắc muốn từ chối đề xuất này không?',
    toastNameSuggestionApproved:'Đã duyệt đổi tên.', toastNameSuggestionDismissed:'Đã từ chối đề xuất.',
    nameSuggestionMemberGone:'Thành viên đã gửi đề xuất này không còn trong danh sách.',
    selfReportsHeading:'🖼️ Tham Gia Tự Báo Cáo từ Discord', emptySelfReportsDesc:'Các bản ghi tham gia mà người chơi tự gửi từ Discord bằng /report-participation sẽ hiện ở đây.',
    thSelfReportMember:'Thành viên', thSelfReportEvent:'Sự kiện', thSelfReportSummary:'AI Đọc Được', thSelfReportDate:'Ngày',
    selfReportUnmatched:'AI không tìm thấy thành viên này trong ảnh', selfReportViewImage:'Xem ảnh chụp màn hình', selfReportNoWeek:'không tìm thấy tuần',
    approveSelfReportTitle:'Duyệt và lưu', rejectSelfReportTitle:'Từ chối',
    confirmApproveSelfReport:'Duyệt bản ghi này và ghi vào bảng sự kiện tương ứng?', confirmRejectSelfReport:'Bạn có chắc muốn từ chối bản gửi này?',
    toastSelfReportApproved:'Đã duyệt và lưu bản gửi.', toastSelfReportRejected:'Đã từ chối bản gửi.',
    actionApproved:'Đã duyệt', actionRejected:'Đã từ chối', selfReportEntityLabel:'Tự Báo Cáo',
    nameSuggestionEntityLabel:'Đề Xuất Tên', teamPowerSuggestionEntityLabel:'Đề Xuất Sức Mạnh Đội',
    confirmRestoreSelfReport:'Hoàn tác duyệt này? Bản ghi tương ứng trong bảng sự kiện sẽ trở lại trạng thái trước khi duyệt (hoặc bị xóa nếu trước đó chưa tồn tại), và bản gửi sẽ quay lại hàng chờ.',
    toastSelfReportRestored:'Đã hoàn tác duyệt.', selfReportPreviousValue:'Giá trị trước khi duyệt', selfReportNoPreviousValue:'Chưa tồn tại (đã tạo bản ghi mới)',
    selfReportGapsHeading:'📋 Thiếu Tuần Này', selfReportGapsDesc:'Thành viên đang hoạt động chưa gửi dữ liệu tuần này (cả thủ công lẫn qua Discord). Dấu 🔗 nghĩa là ID Discord của thành viên đó chưa được liên kết (không thể tự báo cáo qua Discord).', selfReportGapsNone:'Không thiếu ai 🎉', selfReportGapNoDiscord:'Chưa liên kết ID Discord', selfReportGapCount:'thành viên còn thiếu',
    sendReminderBtn:'Nhắc nhở', sendReminderTitle:'Gửi DM nhắc nhở cho các thành viên còn thiếu đã liên kết Discord',
    confirmSendReminder:'Gửi ngay DM nhắc nhở cho tất cả những người đã liên kết Discord nhưng còn thiếu tuần này?',
    toastReminderSent:'Đã gửi nhắc nhở',
    thSelfReportGapEvent:'Sự kiện', thSelfReportGapWeek:'Tuần', thSelfReportGapMembers:'Thành Viên Còn Thiếu',
    selfReportUploadBtn:'📸 Báo Cáo Tham Gia', selfReportUploadTitle:'📸 Báo Cáo Tham Gia', selfReportUploadDesc:'Chọn sự kiện và tên của bạn, sau đó tải lên ảnh chụp màn hình — AI sẽ đọc điểm số, admin sẽ duyệt.',
    lblSelfReportEvent:'Sự kiện', lblSelfReportMember:'Tên của bạn', lblSelfReportImage:'Ảnh chụp màn hình', selfReportUploadSubmitBtn:'Gửi',
    toastSelfReportUploadSent:'Đã gửi — đang chờ admin duyệt.',
    selfReportReviewTitle:'Duyệt / Sửa Tham Gia', lblSelfReportWeek:'Tuần', selfReportReviewApproveBtn:'✅ Duyệt',
    teamPowerUploadBtn:'📸 Thêm Sức Mạnh Đội', teamPowerUploadTitle:'📸 Thêm Sức Mạnh Đội', teamPowerUploadDesc:'Chọn thành viên, tải lên ảnh chụp "Đội 1" — AI sẽ đọc sức mạnh/hệ của đội và đưa vào hàng chờ Đề Xuất Sức Mạnh Đội.',
    lblClaimedElement:'Hệ (nếu bạn biết, không bắt buộc)', teamPowerReviewTitle:'Duyệt / Sửa Sức Mạnh Đội',
    teamPowerMismatchShort:'Hệ không khớp ⚠️', teamPowerMismatchWarning:'⚠️ Hệ đã khai báo là {claimed}, nhưng AI thấy {ai} trong ảnh — kiểm tra xem cái nào đúng.',
    lblHawkBoss:'Boss Diều Hâu (Sky-Held Hawk)', lblSnakeBoss:'Boss Rắn (Ophidillain)', lblBossUnlocks:'Boss Nghiên Cứu (không bắt buộc)',
    bossShortHawk:'Diều Hâu', bossShortSnake:'Rắn',
    teamPowerSuggestionsHeading:'💪 Đề Xuất Sức Mạnh Đội từ Discord', emptyTeamPowerSuggestionsDesc:'Các đề xuất sức mạnh/hệ của Đội 1 mà người chơi tự gửi từ Discord bằng /suggest-team-power sẽ hiện ở đây.',
    thTeamPowerMember:'Thành viên', thTeamPowerElement:'Hệ', thTeamPowerValue:'Sức Mạnh Đội', thTeamPowerDate:'Ngày',
    weekReport:'Báo cáo Tuần', sortByWeekTitle:'Sắp xếp theo tuần này', zoneGreen:'Vùng Xanh', zoneYellow:'Vùng Vàng', zoneRed:'Vùng Đỏ',
    weekEditTitle:'Sửa Tuần', eventEditTitle:'Sửa Sự kiện',
    overallReportBtn:'📊 Báo cáo Tổng quan', overallReport:'Báo cáo Tổng quan', thWeeks:'Các Tuần',
    thTeam:'Đội 1', lblTeamPower:'Sức mạnh Đội 1', lblTeamElement:'Nguyên tố Đội 1',
    exportBtn:'⬇️ Xuất Excel', exportSelectAll:'Chọn Tất cả', exportSelectNone:'Bỏ chọn Tất cả', exportNoSelection:'Vui lòng chọn ít nhất một mục.', thListView:'Danh sách',
    elementWater:'Thủy', elementFire:'Hỏa', elementEarth:'Thổ', elementElectric:'Điện', elementNone:'Không Nguyên tố',
    tabActivity:'Hoạt động', thWhen:'Ngày', thAdmin:'Quản trị viên', thAction:'Hành động', thType:'Loại', thEntity:'Thành viên', entryKindLabel:'Mục nhập', restoreActionTitle:'Khôi phục', confirmRestoreMember:'Khôi phục thành viên này (và dữ liệu sự kiện của họ, nếu có)?', confirmRestoreWeek:'Khôi phục tuần này (và dữ liệu của tất cả thành viên cho tuần đó)?', toastMemberRestored:'Đã khôi phục thành viên.', toastWeekRestored:'Đã khôi phục tuần.', confirmRestoreGeneric:'Khôi phục mục này?', toastGenericRestored:'Đã khôi phục.', activityDetailsTitle:'Xem chi tiết', snapshotNoData:'Không tìm thấy chi tiết cho mục này.', snapshotPowerHistory:'Lịch sử Sức mạnh', snapshotTeamPowerHistory:'Lịch sử Sức mạnh Đội 1', snapshotEntryCounts:'Dữ liệu Sự kiện',
    actionCreated:'Đã tạo', actionUpdated:'Đã cập nhật', actionDeleted:'Đã xóa', actionRestored:'Đã khôi phục',
    emptyActivityTitle:'Chưa có hoạt động nào', emptyActivityDesc:'Các hành động thêm/sửa/xóa thành viên sẽ được liệt kê ở đây.',
    switchToDark:'Chuyển sang giao diện tối', switchToLight:'Chuyển sang giao diện sáng' }
};

/**
 * Aktif dile göre çeviri döndürür; anahtar bulunamazsa Türkçe'ye, o da
 * yoksa anahtarın kendisine düşer.
 */
export function t(key) {
  return (DICT[state.currentLang] && DICT[state.currentLang][key]) || DICT[DEFAULT_LANGUAGE][key] || key;
}

/**
 * Bir göç dönemi etiketini ("Dönem 4", "Period 4" vb.) o dönem HANGİ dilde
 * oluşturulmuş olursa olsun, geçerli dile çevirir. Depoda sadece tek bir
 * (oluşturulduğu andaki dildeki) metin tutulur — bu yüzden "periodWord"in
 * TÜM dillerdeki karşılıklarını dener, "<kelime> <sayı>" kalıbına uyan
 * etiketleri o anki dile çevirip gösterir. Admin'in serbestçe yazdığı,
 * bu kalıba uymayan özel etiketler DOKUNULMADAN olduğu gibi gösterilir.
 */
export function migrationPeriodDisplayLabel(label) {
  if (!label) return label;
  for (const lang of LANGUAGES) {
    const word = DICT[lang].periodWord;
    if (label.startsWith(word + " ")) {
      const rest = label.slice(word.length + 1).trim();
      if (/^\d+$/.test(rest)) return t("periodWord") + " " + rest;
    }
  }
  return label;
}

/**
 * Üst bardaki dil seçici düğmelerini (TR/EN/DE/ES/FR) yeniden çizer.
 * Düğmelerin onclick'i global `setLang` fonksiyonunu çağırır — bu
 * fonksiyon app.js içinde tanımlanıp window'a bağlanır, çünkü dil
 * değişince tüm tabloların yeniden çizilmesi (renderAll) gerekir ve
 * ui.js domain render fonksiyonlarını bilmez.
 */
export function buildLangSwitch() {
  const box = document.getElementById("langSwitch");
  box.innerHTML = LANGS.map(
    (lang) => `<div class="lang-opt ${lang === state.currentLang ? "active" : ""}" onclick="setLang('${lang}')">${LANG_FLAG[lang]}</div>`
  ).join("");
}

/**
 * Sayfadaki tüm sabit (statik) metinleri aktif dile göre günceller.
 * Tablolardaki dinamik içerik burada değil, ilgili domain modüllerinin
 * render fonksiyonlarında güncellenir.
 */
export function applyStaticText() {
  document.getElementById("t_appName").textContent = t("appName");
  document.getElementById("t_tagline").textContent = t("tagline");
  document.getElementById("t_refresh").textContent = t("refresh");
  document.getElementById("t_backToSite").textContent = t("backToSite");
  document.getElementById("t_tabMembers").textContent = t("tabMembers");
  document.getElementById("t_tabEvents").textContent = t("tabEvents");
  document.getElementById("t_tabBoard").textContent = t("tabBoard");
  document.getElementById("t_filterAll").textContent = t("filterAll");
  document.getElementById("t_addMember").textContent = t("addMember");
  document.getElementById("memberSearch").placeholder = t("searchPh");
  document.getElementById("t_thRank").textContent = t("thRank");
  document.getElementById("t_thUsername").textContent = t("thUsername");
  document.getElementById("t_thId").textContent = t("thId");
  document.getElementById("t_thPower").textContent = t("thPower");
  document.getElementById("t_thCamp").textContent = t("thCamp");
  document.getElementById("t_thTeam").textContent = t("thTeam");
  document.getElementById("t_emptyMembersTitle").textContent = t("emptyMembersTitle");
  document.getElementById("t_emptyMembersDesc").textContent = t("emptyMembersDesc");
  document.getElementById("t_lblUsername").textContent = t("lblUsername");
  document.getElementById("t_lblGameId").textContent = t("lblGameId");
  document.getElementById("t_lblDiscordId").textContent = t("lblDiscordId");
  document.getElementById("t_thDiscordId").textContent = t("thDiscordId");
  document.getElementById("t_lblRank").textContent = t("lblRank");
  document.getElementById("t_lblPower").textContent = t("lblPower");
  document.getElementById("t_lblCamp").textContent = t("lblCamp");
  document.getElementById("t_lblTeamPower").textContent = t("lblTeamPower");
  document.getElementById("t_powerHint_fPower").textContent = t("powerShorthandHint");
  document.getElementById("t_powerHint_fTeamPower").textContent = t("powerShorthandHint");
  document.getElementById("t_lblTeamElement").textContent = t("lblTeamElement");
  document.getElementById("t_lblJoinedAt").textContent = t("lblJoinedAt");
  document.getElementById("t_thJoinedAt").textContent = t("lblJoinedAt");
  document.getElementById("t_lblOld").textContent = t("lblOld");
  document.getElementById("t_cancel1").textContent = t("cancel");
  document.getElementById("t_save1").textContent = t("save");
  document.getElementById("t_cancel2").textContent = t("cancel");
  document.getElementById("t_save2").textContent = t("save");
  document.getElementById("t_close1").textContent = t("close");
  document.getElementById("t_save3").textContent = t("save");
  document.getElementById("t_aiFillBtn").textContent = t("aiFillBtn");
  document.getElementById("t_ssAppliedFillBtn").textContent = t("ssAppliedFillBtn");
  document.getElementById("t_powerAiFillBtn").textContent = t("powerAiFillBtn");
  document.getElementById("t_applyPowerDraft").textContent = t("applyPowerDraftBtn");
  document.getElementById("t_discardPowerDraft").textContent = t("cancel");
  document.getElementById("t_lblWeekLabel").textContent = t("lblWeekLabel");
  document.getElementById("t_lblWeekDate").textContent = t("lblWeekDate");
  document.getElementById("t_addWeek_svs").textContent = t("addWeek");
  document.getElementById("t_addWeek_gvg").textContent = t("addWeek");
  document.getElementById("t_addWeek_ss").textContent = t("addWeek");
  document.getElementById("t_addWeek_kodgvg").textContent = t("addWeek");
  document.getElementById("t_addWeek_stellar").textContent = t("addWeek");
  document.getElementById("t_stellarLegendJoined").textContent = t("stellarLegendJoined");
  document.getElementById("t_stellarLegendNotJoined").textContent = t("stellarLegendNotJoined");
  document.getElementById("t_stellarNote").textContent = t("stellarNoteText");
  document.getElementById("t_stellarAiSessionLabel").textContent = t("stellarAiSessionLabel");
  ["leagueAddSeason", "leagueLegendJoined", "leagueLegendNotJoined", "leagueLegendNeutral", "leagueNoteText", "leagueEmptyTitle", "leagueEmptyDesc", "lblLeagueStatus"].forEach((key) => {
    document.getElementById("t_" + key).textContent = t(key);
  });
  ["planned", "played", "skipped"].forEach((status, index) => {
    document.getElementById("wkLeagueStatus").options[index].textContent = t("leagueStatus_" + status);
  });
  ["tpReminderBtn", "tpReminderTitle", "tpReminderDesc", "tpReminderSelectAll", "tpReminderSelectNone", "tpReminderThLast", "tpReminderThNote"].forEach((key) => {
    document.getElementById("t_" + key).textContent = t(key);
  });
  document.getElementById("t_tpReminderThMember").textContent = t("lbMember");
  document.getElementById("t_tpReminderThRank").textContent = t("thRank");
  document.getElementById("t_tpReminderCancel").textContent = t("cancel");
  document.getElementById("t_lblSelfReportUploadSession").textContent = t("selfReportSessionLabel");
  document.getElementById("t_lblSelfReportReviewSession").textContent = t("selfReportSessionLabel");
  ["stellarAiSession", "selfReportUploadSession", "selfReportReviewSession"].forEach((id) => {
    const select = document.getElementById(id);
    select.options[0].textContent = t("stellarSession1");
    select.options[1].textContent = t("stellarSession2");
  });
  ["svs", "gvg", "ss", "kod", "kodgvg", "stellar", "league", "other", "engagement"].forEach((type) => {
    document.getElementById("t_overallReport_" + type).textContent = t("overallReportBtn");
  });
  document.getElementById("t_overallReportTitle").textContent = t("overallReport");
  document.getElementById("t_engagementBoardBtn").textContent = t("engagementBoardBtn");
  document.getElementById("t_engagementBoardTitle").textContent = t("engagementBoardBtn");
  document.getElementById("t_downloadEngagementBoard").textContent = t("downloadEngagementBoard");
  document.getElementById("t_ebSendBtn").textContent = t("ebSendBtn");
  document.getElementById("t_ebSendTitle").textContent = t("ebSendTitle");
  document.getElementById("t_ebSendMessageLabel").textContent = t("ebSendMessageLabel");
  document.getElementById("t_ebSendMentionNote").textContent = t("ebSendMentionNote");
  document.getElementById("t_cancelEbSend").textContent = t("cancel");
  document.getElementById("t_engagementBoardSettingsBtn").title = t("ebSettingsBtnTitle");
  document.getElementById("t_engagementBoardSettingsTitle").textContent = t("ebSettingsTitle");
  document.getElementById("t_ebSettingsSubtitle").textContent = t("ebSettingsSubtitle");
  document.getElementById("t_ebSetting2Label").textContent = t("ebSetting2Label");
  document.getElementById("t_ebSetting3Label").textContent = t("ebSetting3Label");
  document.getElementById("t_ebSetting4Label").textContent = t("ebSetting4Label");
  document.getElementById("t_cancelEbSettings").textContent = t("cancel");
  document.getElementById("t_saveEbSettings").textContent = t("save");
  document.getElementById("t_close5").textContent = t("close");
  document.getElementById("t_close9").textContent = t("close");
  document.getElementById("t_closeActivityDetails").textContent = t("close");
  document.getElementById("boardSearch").placeholder = t("searchMember");
  document.getElementById("t_participationReportBtn").textContent = t("participationReportBtn");
  document.getElementById("t_participationReportTitle").textContent = t("participationReportTitle");
  document.getElementById("t_close8").textContent = t("close");
  document.getElementById("t_legendJoined").textContent = t("legendJoined");
  document.getElementById("t_legendNotJoined").textContent = t("legendNotJoined");
  document.getElementById("t_legendUnknown").textContent = t("legendUnknown");
  document.getElementById("t_legendAttended").textContent = t("legendAttended");
  document.getElementById("t_legendRegNotAttend").textContent = t("legendRegNotAttend");
  document.getElementById("t_legendNoReg").textContent = t("legendNoReg");
  document.getElementById("t_addWeek_kod").textContent = t("addWeek");
  document.getElementById("t_legendJoinedKod").textContent = t("legendJoined");
  document.getElementById("t_legendNotJoinedKod").textContent = t("legendNotJoined");
  document.getElementById("t_legendUnknownKod").textContent = t("legendUnknown");
  document.getElementById("t_dataVisibilityNote1").textContent = t("dataVisibilityNote");
  document.getElementById("t_dataVisibilityNote2").textContent = t("dataVisibilityNote");
  document.getElementById("t_dataVisibilityNote3").textContent = t("dataVisibilityNote");
  document.getElementById("t_subOther").textContent = t("subOther");
  document.getElementById("t_legendJoinedOther").textContent = t("legendJoined");
  document.getElementById("t_legendNotJoinedOther").textContent = t("legendNotJoined");
  document.getElementById("t_legendUnknownOther").textContent = t("legendUnknown");
  document.getElementById("t_addEvent_other").textContent = t("addEvent");
  ["1", "2", "3", "5", "6", "7"].forEach((suffix) => {
    document.getElementById("t_emptyWeeksTitle" + suffix).textContent = t("emptyWeeksTitle");
    document.getElementById("t_emptyWeeksDesc" + suffix).textContent = t("emptyWeeksDesc");
  });
  document.getElementById("t_emptyWeeksTitle4").textContent = t("emptyEventsTitle");
  document.getElementById("t_emptyWeeksDesc4").textContent = t("emptyEventsDesc");
  document.getElementById("t_subEngagement").textContent = t("subEngagement");
  document.getElementById("t_startEngagementPeriod").textContent = t("startEngagementPeriod");
  document.getElementById("t_endEngagementPeriod").textContent = t("endEngagementPeriod");
  document.getElementById("t_deleteEngagementPeriod").title = t("deleteEngagementPeriodTitle");
  document.getElementById("engagementSearch").placeholder = t("searchMember");
  document.getElementById("entrySearch").placeholder = t("searchMember");
  document.getElementById("t_exportBackup").textContent = t("exportBackupLabel");
  document.getElementById("t_importBackup").textContent = t("importBackupLabel");
  document.getElementById("t_subActiveMembers").textContent = t("subActiveMembers");
  document.getElementById("t_subOldMembers").textContent = t("subOldMembers");
  document.getElementById("t_subMigratedMembers").textContent = t("subMigratedMembers");
  document.getElementById("t_lblMigratedTo").textContent = t("lblMigratedTo");
  document.getElementById("t_lblUserChanged").textContent = t("lblUserChanged");
  document.getElementById("t_userChangedBtn").textContent = t("userChangedBtn");
  document.getElementById("t_lblMigrated").textContent = t("lblMigrated");
  document.getElementById("t_thDate").textContent = t("thDate");
  document.getElementById("t_thPowerVal").textContent = t("thPowerVal");
  document.getElementById("t_thDelta").textContent = t("thDelta");
  document.getElementById("t_teamHistoryTitle").textContent = t("teamPowerHistoryTitle");
  document.getElementById("t_thDate2").textContent = t("thDate");
  document.getElementById("t_thTeamPowerVal").textContent = t("lblTeamPower");
  document.getElementById("t_thDelta2").textContent = t("thDelta");
  document.getElementById("t_close2").textContent = t("close");
  document.getElementById("t_close3").textContent = t("close");
  document.getElementById("t_gateTitle").textContent = t("loginTitle");
  document.getElementById("t_gateDesc").textContent = t("gateDesc");
  document.getElementById("t_gateLblUsername").textContent = t("lblUsername");
  document.getElementById("t_gateLblPassword").textContent = t("lblPassword");
  document.getElementById("t_gateSubmit").textContent = t("loginBtn");
  document.getElementById("t_gateBackToSite").textContent = t("backToSite");
  document.getElementById("t_logoutBtn").textContent = t("logoutBtn");
  document.getElementById("t_changePasswordMenuLabel").textContent = t("changePasswordMenuLabel");
  document.getElementById("t_changePasswordTitle").textContent = t("changePasswordTitle");
  document.getElementById("t_lblCurrentPassword").textContent = t("lblCurrentPassword");
  document.getElementById("t_lblNewPassword").textContent = t("lblNewPassword");
  document.getElementById("t_lblConfirmNewPassword").textContent = t("lblConfirmNewPassword");
  document.getElementById("t_cancelChangePassword").textContent = t("cancel");
  document.getElementById("t_submitChangePassword").textContent = t("changePasswordBtn");
  document.getElementById("t_thLeadColor").textContent = t("thColor");
  document.getElementById("t_leadViewPending").textContent = t("leadViewPending");
  document.getElementById("t_leadViewRejected").textContent = t("leadViewRejected");
  document.getElementById("t_tabAccountVault").textContent = t("tabAccountVault");
  document.getElementById("t_avDesc").textContent = t("avDesc");
  document.getElementById("t_avAddBtn").textContent = t("avAddBtn");
  document.getElementById("t_thAvMember").textContent = t("lbMember");
  document.getElementById("t_thAvGameId").textContent = t("thId");
  document.getElementById("t_thAvGameEmail").textContent = t("thAvGameEmail");
  document.getElementById("t_thAvGamePassword").textContent = t("thAvGamePassword");
  document.getElementById("t_thAvEmailAccess").textContent = t("thAvEmailAccess");
  document.getElementById("t_thAvRecoveryEmail").textContent = t("thAvRecoveryEmail");
  document.getElementById("t_thAvRecoveryPassword").textContent = t("thAvRecoveryPassword");
  document.getElementById("t_thAvNote").textContent = t("thAvNote");
  document.getElementById("t_emptyAvTitle").textContent = t("emptyAvTitle");
  document.getElementById("t_emptyAvDesc").textContent = t("emptyAvDesc");
  document.getElementById("t_lblAvMember").textContent = t("lblAvMember");
  document.getElementById("t_lblAvName").textContent = t("lblAvName");
  document.getElementById("t_lblAvGameId").textContent = t("lblGameId");
  document.getElementById("t_lblAvGameEmail").textContent = t("lblAvGameEmail");
  document.getElementById("t_lblAvGamePassword").textContent = t("lblAvGamePassword");
  document.getElementById("t_lblAvHasEmailAccess").textContent = t("lblAvHasEmailAccess");
  document.getElementById("t_lblAvRecoveryEmail").textContent = t("lblAvRecoveryEmail");
  document.getElementById("t_lblAvRecoveryPassword").textContent = t("lblAvRecoveryPassword");
  document.getElementById("t_lblAvNote").textContent = t("lblAvNote");
  document.getElementById("t_cancelAv").textContent = t("cancel");
  document.getElementById("t_saveAv").textContent = t("save");
  document.getElementById("t_lblProspectDate").textContent = t("lblProspectDate");
  document.getElementById("t_lblProspectContact").textContent = t("thLeadContact");
  document.getElementById("t_lblProspectMessage").textContent = t("thLeadMessage");
  document.getElementById("t_tabMigration").textContent = t("tabMigration");
  document.getElementById("t_tabActivity").textContent = t("tabActivity");
  document.getElementById("t_thWhen").textContent = t("thWhen");
  document.getElementById("t_thAdmin").textContent = t("thAdmin");
  document.getElementById("t_thAction").textContent = t("thAction");
  document.getElementById("t_thEntity").textContent = t("thEntity");
  document.getElementById("t_thType").textContent = t("thType");
  document.getElementById("t_emptyActivityTitle").textContent = t("emptyActivityTitle");
  document.getElementById("t_emptyActivityDesc").textContent = t("emptyActivityDesc");
  document.getElementById("t_addProspect").textContent = t("addProspect");
  document.getElementById("t_addPeriod").textContent = t("addPeriod");
  document.getElementById("t_lblPeriodLabel").textContent = t("lblPeriodLabel");
  document.getElementById("t_lblPeriodDate").textContent = t("lblPeriodStartDate");
  document.getElementById("t_lblPeriodEndDate").textContent = t("lblPeriodEndDate");
  document.getElementById("t_cancel6").textContent = t("cancel");
  document.getElementById("t_save6").textContent = t("save");
  document.getElementById("t_emptyPeriodsTitle").textContent = t("emptyPeriodsTitle");
  document.getElementById("t_emptyPeriodsDesc").textContent = t("emptyPeriodsDesc");
  document.getElementById("t_thColor").textContent = t("thColor");
  document.getElementById("t_thUsername2").textContent = t("thUsername");
  document.getElementById("t_thId2").textContent = t("thId");
  document.getElementById("t_thPower2").textContent = t("powerTotalLabel");
  document.getElementById("t_thCamp2").textContent = t("thCamp");
  document.getElementById("t_thTeam2").textContent = t("thTeam");
  document.getElementById("t_thServer").textContent = t("thServer");
  document.getElementById("t_emptyMigrationTitle").textContent = t("emptyMigrationTitle");
  document.getElementById("t_emptyMigrationDesc").textContent = t("emptyMigrationDesc");
  document.getElementById("t_subMigrationActive").textContent = t("subMigrationActive");
  document.getElementById("t_subMigrationConfirmed").textContent = t("subMigrationConfirmed");
  document.getElementById("t_subMigrationFinalized").textContent = t("subMigrationFinalized");
  document.getElementById("t_subMigrationFailed").textContent = t("subMigrationFailed");
  document.getElementById("t_lblProspectName").textContent = t("lblUsername");
  document.getElementById("t_lblProspectId").textContent = t("lblGameId");
  document.getElementById("t_lblProspectPower").textContent = t("powerTotalLabel");
  document.getElementById("t_powerHint_pPower").textContent = t("powerShorthandHint");
  document.getElementById("t_lblServer").textContent = t("lblServer");
  document.getElementById("t_lblColor").textContent = t("lblColor");
  document.getElementById("t_lblProspectCamp").textContent = t("lblCamp");
  document.getElementById("t_lblProspectTeamPower").textContent = t("lblTeamPower");
  document.getElementById("t_powerHint_pTeamPower").textContent = t("powerShorthandHint");
  document.getElementById("t_lblProspectTeamElement").textContent = t("lblTeamElement");
  document.getElementById("t_lblMigrationStatus").textContent = t("thStatus");
  document.getElementById("t_thMigrationStatus").textContent = t("thStatus");
  document.getElementById("t_leadsHeading").textContent = t("leadsHeading");
  document.getElementById("t_thLeadName2").textContent = t("thUsername");
  document.getElementById("t_thLeadContact").textContent = t("thLeadContact");
  document.getElementById("t_thLeadId2").textContent = t("thId");
  document.getElementById("t_emptyLeadsDesc").textContent = t("emptyLeadsDesc");
  document.getElementById("t_nameSuggestTitle").textContent = t("suggestNameChangeTitle");
  document.getElementById("t_lblCurrentName").textContent = t("lblUsername");
  document.getElementById("t_lblSuggestedName").textContent = t("lblSuggestedName");
  document.getElementById("t_cancelNs").textContent = t("cancel");
  document.getElementById("t_submitNs").textContent = t("submitSuggestionBtn");
  document.getElementById("t_nameSuggestionsHeading").textContent = t("nameSuggestionsHeading");
  document.getElementById("t_emptyNameSuggestionsDesc").textContent = t("emptyNameSuggestionsDesc");
  document.getElementById("t_thCurrentName2").textContent = t("lblUsername");
  document.getElementById("t_thSuggestedName").textContent = t("thSuggestedName");
  document.getElementById("t_selfReportsHeading").textContent = t("selfReportsHeading");
  document.getElementById("t_emptySelfReportsDesc").textContent = t("emptySelfReportsDesc");
  document.getElementById("t_thSelfReportMember").textContent = t("thSelfReportMember");
  document.getElementById("t_thSelfReportEvent").textContent = t("thSelfReportEvent");
  document.getElementById("t_thSelfReportSummary").textContent = t("thSelfReportSummary");
  document.getElementById("t_thSelfReportDate").textContent = t("thSelfReportDate");
  document.getElementById("t_selfReportGapsHeading").textContent = t("selfReportGapsHeading");
  document.getElementById("t_selfReportGapsDesc").textContent = t("selfReportGapsDesc");
  document.getElementById("t_thSelfReportGapEvent").textContent = t("thSelfReportGapEvent");
  document.getElementById("t_thSelfReportGapWeek").textContent = t("thSelfReportGapWeek");
  document.getElementById("t_thSelfReportGapMembers").textContent = t("thSelfReportGapMembers");
  document.getElementById("t_selfReportUploadBtn").textContent = t("selfReportUploadBtn");
  document.getElementById("t_selfReportUploadTitle").textContent = t("selfReportUploadTitle");
  document.getElementById("t_selfReportUploadDesc").textContent = t("selfReportUploadDesc");
  document.getElementById("t_lblSelfReportEvent").textContent = t("lblSelfReportEvent");
  document.getElementById("t_lblSelfReportMember").textContent = t("lblSelfReportMember");
  document.getElementById("t_lblSelfReportImage").textContent = t("lblSelfReportImage");
  document.getElementById("t_closeSelfReportUpload").textContent = t("cancel");
  document.getElementById("t_selfReportReviewTitle").textContent = t("selfReportReviewTitle");
  document.getElementById("t_lblSelfReportEvent2").textContent = t("lblSelfReportEvent");
  document.getElementById("t_lblSelfReportWeek").textContent = t("lblSelfReportWeek");
  document.getElementById("t_lblSelfReportStatus").textContent = t("thStatus");
  document.getElementById("t_selfReportReviewStatusJoined").textContent = t("legendJoined");
  document.getElementById("t_selfReportReviewStatusAbsent").textContent = t("legendNotJoined");
  document.getElementById("t_thExcusedReview").textContent = t("thExcused");
  document.getElementById("t_thPointsColReview").textContent = t("thPointsCol");
  document.getElementById("t_closeSelfReportReview").textContent = t("cancel");
  document.getElementById("selfReportReviewApproveBtn").textContent = t("selfReportReviewApproveBtn");
  document.getElementById("t_teamPowerUploadBtn").textContent = t("teamPowerUploadBtn");
  document.getElementById("t_teamPowerUploadTitle").textContent = t("teamPowerUploadTitle");
  document.getElementById("t_teamPowerUploadDesc").textContent = t("teamPowerUploadDesc");
  document.getElementById("t_lblSelfReportMember2").textContent = t("lbMember");
  document.getElementById("t_lblSelfReportImage2").textContent = t("lblSelfReportImage");
  document.getElementById("t_closeTeamPowerUpload").textContent = t("cancel");
  document.getElementById("t_lblClaimedElement").textContent = t("lblClaimedElement");
  ["1", "2", "3"].forEach((suffix) => {
    document.getElementById("t_lblBossUnlocks" + suffix).textContent = t("lblBossUnlocks");
  });
  document.getElementById("t_teamPowerReviewTitle").textContent = t("teamPowerReviewTitle");
  document.getElementById("t_lblTeamPowerReview").textContent = t("lblTeamPower");
  document.getElementById("t_lblTeamElementReview").textContent = t("lblTeamElement");
  document.getElementById("t_closeTeamPowerReview").textContent = t("cancel");
  document.getElementById("t_teamPowerReviewApproveBtn").textContent = t("selfReportReviewApproveBtn");
  document.getElementById("t_teamPowerSuggestionsHeading").textContent = t("teamPowerSuggestionsHeading");
  document.getElementById("t_emptyTeamPowerSuggestionsDesc").textContent = t("emptyTeamPowerSuggestionsDesc");
  document.getElementById("t_thTeamPowerMember").textContent = t("thTeamPowerMember");
  document.getElementById("t_thTeamPowerElement").textContent = t("thTeamPowerElement");
  document.getElementById("t_thTeamPowerValue").textContent = t("thTeamPowerValue");
  document.getElementById("t_thTeamPowerDate").textContent = t("thTeamPowerDate");
  document.getElementById("t_thNsDate").textContent = t("thWhen");
  document.getElementById("t_siteLinksDesc").textContent = t("siteLinksDesc");
  document.getElementById("t_lblDiscordUrl").textContent = t("lblDiscordUrl");
  document.getElementById("t_lblYoutubeUrl").textContent = t("lblYoutubeUrl");
  document.getElementById("t_lblInstagramUrl").textContent = t("lblInstagramUrl");
  document.getElementById("t_save7").textContent = t("save");
  document.getElementById("t_tabSiteLinks").textContent = t("tabSiteLinks");
  document.getElementById("t_chooserTitle").textContent = t("chooserTitle");
  document.getElementById("t_chooserDataTitle").textContent = t("chooserDataTitle");
  document.getElementById("t_chooserDataDesc").textContent = t("chooserDataDesc");
  document.getElementById("t_chooserSiteTitle").textContent = t("chooserSiteTitle");
  document.getElementById("t_chooserSiteDesc").textContent = t("chooserSiteDesc");
  document.getElementById("t_backToChooser").textContent = t("backToChooser");
  document.getElementById("t_tabNews").textContent = t("tabNews");
  document.getElementById("t_addNews").textContent = t("addNews");
  document.getElementById("t_thNewsImage").textContent = t("thNewsImage");
  document.getElementById("t_thNewsTitle").textContent = t("thNewsTitle");
  document.getElementById("t_thNewsDate").textContent = t("thNewsDate");
  document.getElementById("t_emptyNewsTitle").textContent = t("emptyNewsTitle");
  document.getElementById("t_emptyNewsDesc").textContent = t("emptyNewsDesc");
  document.getElementById("t_lblNewsTitle").textContent = t("lblNewsTitle");
  document.getElementById("t_lblNewsBody").textContent = t("lblNewsBody");
  document.getElementById("t_lblNewsDate").textContent = t("lblNewsDate");
  document.getElementById("t_lblNewsImage").textContent = t("lblNewsImage");
  document.getElementById("t_cancel8").textContent = t("cancel");
  document.getElementById("t_save8").textContent = t("save");
  document.getElementById("t_tabVideos").textContent = t("tabVideos");
  document.getElementById("t_addVideo").textContent = t("addVideo");
  document.getElementById("t_thVideoThumb").textContent = t("thVideoThumb");
  document.getElementById("t_thVideoTitle").textContent = t("thVideoTitle");
  document.getElementById("t_emptyVideosTitle").textContent = t("emptyVideosTitle");
  document.getElementById("t_emptyVideosDesc").textContent = t("emptyVideosDesc");
  document.getElementById("t_lblVideoUrl").textContent = t("lblVideoUrl");
  document.getElementById("t_lblVideoTitle").textContent = t("lblVideoTitle");
  document.getElementById("t_cancel9").textContent = t("cancel");
  document.getElementById("t_save9").textContent = t("save");
  document.getElementById("t_thLeadServer2").textContent = t("thServer");
  document.getElementById("t_thLeadPower2").textContent = t("powerTotalLabel");
  document.getElementById("t_thLeadCamp").textContent = t("thCamp");
  document.getElementById("t_thLeadTeam").textContent = t("thTeam");
  document.getElementById("t_thLeadMessage").textContent = t("thLeadMessage");
  document.getElementById("t_thLeadDate").textContent = t("thLeadDate");
  document.getElementById("t_lblProspectNote").textContent = t("lblProspectNote");
  document.getElementById("t_lblInvitedBy").textContent = t("lblInvitedBy");
  document.getElementById("t_lblProspectScore").textContent = t("lblProspectScore");
  document.getElementById("t_statusCertainOpt").textContent = t("migrationStatusCertain");
  document.getElementById("t_statusWaitlistOpt").textContent = t("migrationStatusWaitlist");
  document.getElementById("t_statusUncertainOpt").textContent = t("migrationStatusUncertain");
  document.getElementById("t_cancel5").textContent = t("cancel");
  document.getElementById("t_save5").textContent = t("save");
  document.getElementById("t_exportSelectAll").textContent = t("exportSelectAll");
  document.getElementById("t_exportSelectNone").textContent = t("exportSelectNone");
  document.getElementById("t_cancelExport").textContent = t("cancel");
  document.getElementById("t_confirmExport").textContent = t("exportBtn");
  document.getElementById("t_exportMembers").textContent = t("exportBtn");
  document.getElementById("t_exportMigration").textContent = t("exportBtn");
  document.getElementById("t_export_svs").textContent = t("exportBtn");
  document.getElementById("t_export_gvg").textContent = t("exportBtn");
  document.getElementById("t_export_ss").textContent = t("exportBtn");
  document.getElementById("t_export_kod").textContent = t("exportBtn");
  document.getElementById("t_export_kodgvg").textContent = t("exportBtn");
  document.getElementById("t_export_stellar").textContent = t("exportBtn");
  document.getElementById("t_export_league").textContent = t("exportBtn");
  document.getElementById("t_export_other").textContent = t("exportBtn");
  updateAdminUI();
  buildCampOptions();
  buildMigrationColorOptions();
  buildProspectCampOptions();
  buildProspectElementPicker();
  document.title = t("appName");
  updateThemeToggleUI();
}

/**
 * Tarayıcıda daha önce kaydedilmiş dil tercihini `state.currentLang`'a
 * yükler. Dil tercihi kasıtlı olarak tarayıcıya özeldir (localStorage) —
 * Supabase'deki paylaşılan `settings` tablosunda TUTULMAZ, çünkü bu
 * herkesin dilini birbirine karıştırır (bkz. proje geçmişi).
 */
export function initLangFromStorage() {
  try {
    const savedLang = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (savedLang && LANGS.includes(savedLang)) state.currentLang = savedLang;
  } catch (error) {
    // localStorage kullanılamıyorsa (gizli sekme, kısıtlı ortam) sessizce varsayılan dile devam et.
  }
}

/** Seçilen dili tarayıcıya (sadece bu tarayıcıya) kalıcı olarak kaydeder. */
export function persistLanguage(lang) {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch (error) {
    // Depolama kullanılamıyorsa tercih sadece bu oturum için geçerli olur.
  }
}

/**
 * Tarayıcıda kayıtlı tema tercihini `state.currentTheme`'e yükler
 * (varsayılan "light"). Sayfa gövdesindeki `light-theme` sınıfı zaten
 * panel/index.html'in en başındaki satır-içi script tarafından JS
 * modülleri yüklenmeden ÖNCE uygulanmış olur — burada sadece uygulama
 * durumunu (state) o kararla eşitliyoruz, sınıfı tekrar değiştirmiyoruz.
 */
export function initThemeFromStorage() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    state.currentTheme = saved === "dark" ? "dark" : "light";
  } catch (error) {
    state.currentTheme = "light";
  }
}

/** Açık/koyu temayı değiştirir, body sınıfını günceller ve tercihi kaydeder. */
export function setTheme(theme) {
  state.currentTheme = theme === "dark" ? "dark" : "light";
  document.body.classList.toggle("light-theme", state.currentTheme === "light");
  try {
    localStorage.setItem(THEME_STORAGE_KEY, state.currentTheme);
  } catch (error) {
    // Depolama kullanılamıyorsa tercih sadece bu oturum için geçerli olur.
  }
  updateThemeToggleUI();
}

export function toggleTheme() {
  setTheme(state.currentTheme === "dark" ? "light" : "dark");
}

/** Tema düğmesindeki ikonu ve başlığı geçerli temaya göre günceller. */
export function updateThemeToggleUI() {
  const sun = document.getElementById("themeIconSun");
  const moon = document.getElementById("themeIconMoon");
  const btn = document.getElementById("themeToggle");
  if (!sun || !moon) return;
  const isLight = state.currentTheme === "light";
  sun.style.display = isLight ? "" : "none";
  moon.style.display = isLight ? "none" : "";
  if (btn) btn.title = t(isLight ? "switchToDark" : "switchToLight");
}

// =====================================================================
// GENEL DOM / BİÇİMLENDİRME YARDIMCILARI
// =====================================================================

/** Alt kısımda kısa süreliğine görünen bilgi/başarı/hata mesajı. */
export function showToast(message) {
  const toastEl = document.getElementById("toast");
  toastEl.textContent = message;
  toastEl.classList.add("show");
  setTimeout(() => toastEl.classList.remove("show"), TOAST_DISPLAY_DURATION_MS);
}

/** Kullanıcıdan gelen metni HTML içine güvenle basmak için kaçış (escape) uygular. */
export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

/** Büyük sayıları K/M/B kısaltmalarıyla okunur hale getirir (ör. 1250000 -> "1.25M"). */
export function formatPower(value) {
  const number = Number(value) || 0;
  if (number >= 1e9) return (number / 1e9).toFixed(2).replace(/\.00$/, "") + "B";
  if (number >= 1e6) return (number / 1e6).toFixed(2).replace(/\.00$/, "") + "M";
  if (number >= 1e3) return (number / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
  return String(number);
}

/** "x/y (%z)" biçiminde katılım oranı metni üretir; payda sıfırsa "Kayıt Yok" döner. */
export function formatRatio(numerator, denominator) {
  if (!denominator) return t("notRegistered");
  const percentage = Math.round((numerator / denominator) * 100);
  return percentage + "% (" + numerator + "/" + denominator + ")";
}

/** Üye/etkinlik tablolarında rütbe rozetinin soluna konan sıra numarası (1, 2, 3...) — mevcut sıralama/filtreye göre satırın konumu. */
export function rowNumHtml(index) {
  return `<span class="row-num">${index + 1}.</span>`;
}

/** Rütbe rozetinin renk sınıfını döndürür. */
export function rankClass(rank) {
  return { R5: "r5-c", R4: "r4-c", R3: "r3-c", R2: "r2-c", R1: "r1-c" }[rank] || "r1-c";
}

/** Rütbe rozetindeki şeflik (▲) sayısını döndürür. */
export function rankChevrons(rank) {
  return "▲".repeat(RANK_ORDER[rank] || 1);
}

/** Göç adayı renk rozetinin CSS sınıfını döndürür (mc-gold/mc-purple/mc-blue/mc-gray/mc-unknown). */
export function migrationColorClass(color) {
  return "mc-" + (MIGRATION_COLORS.includes(color) ? color : "unknown");
}

/** Göç adayı renginin çevrilmiş etiketini döndürür. */
export function migrationColorLabel(color) {
  return t({ gold: "colorGold", purple: "colorPurple", blue: "colorBlue", gray: "colorGray", unknown: "colorUnknown" }[color] || "colorUnknown");
}

/** Göç adayının "bize kesin mi belirsiz mi geleceği, ya da yedek mi" durumunun hücre rengi sınıfını döndürür. */
export function migrationStatusClass(status) {
  if (status === "certain") return "pill-blue";
  if (status === "waitlist") return "pill-gray";
  return "pill-yellow";
}

/** Göç adayının durumunun çevrilmiş etiketini döndürür. */
export function migrationStatusLabel(status) {
  if (status === "certain") return t("migrationStatusCertain");
  if (status === "waitlist") return t("migrationStatusWaitlist");
  return t("migrationStatusUncertain");
}

/** GVG haftalık puanına göre hücre rengi sınıfını döndürür (config.js'teki eşiklere göre). */
export function gvgColorClass(points, type = "gvg") {
  const value = Number(points) || 0;
  const thresholds = GVG_THRESHOLDS[type] || GVG_THRESHOLDS.gvg;
  if (value >= thresholds.green) return "pill-green";
  if (value >= thresholds.yellow) return "pill-yellow";
  return "pill-red";
}

/**
 * Bir üyenin, verilen haftada henüz loncaya katılmamış (veya hesabı henüz
 * devralmamış) olması nedeniyle "muaf" sayılıp sayılmayacağını hesaplar.
 * Eşik tarihi, `user_changed_at` doluysa (hesabı devralan yeni kullanıcı)
 * onu, yoksa `joined_at`'i esas alır — böylece hem yeni eklenen bir üye
 * hem de "Kullanıcı Değişti" ile işaretlenmiş bir üye, kendinden önceki
 * haftalardan otomatik muaf sayılır. Bu SADECE o hafta için hiç kayıt
 * girilmemişse bir varsayım olarak kullanılmalıdır — gerçek bir kayıt
 * varsa her zaman kayıttaki veri gösterilir (bkz. members/gvg/svs/ss
 * modüllerindeki "cellInfo" fonksiyonları).
 */
export function isExempt(member, week) {
  if (!week || !week.date || !member) return false;
  const threshold = member.userChangedAt || member.joinedAt;
  if (!threshold) return false;
  return week.date < threshold.slice(0, 10);
}

/** Bir katılım kaydının durumunu ('joined' | 'absent' | 'unknown') normalize eder. */
export function statusOf(entry) {
  if (!entry) return "unknown";
  if (entry.status) return entry.status;
  if (entry.joined === true) return "joined";
  if (entry.joined === false) return "absent";
  return "unknown";
}

/** {cls, text} biçimindeki hücre bilgisini tablo `<td>` hücresine dönüştürür. */
export function cellInfoHtml(info) {
  // info.html: hücrenin kendi özel işaretlemesi (ör. SS'te yan yana A/B kutuları, bkz. ssCellInfo).
  return `<td class="week-col">${info.html || `<span class="cell-pill ${info.cls}">${info.text}</span>`}</td>`;
}

/** Bugünün tarihini "YYYY-MM-DD" biçiminde döndürür. */
export function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Bir metnin sadece rakamlardan oluşup oluşmadığını kontrol eder (harf, boşluk,
 * eksi işareti, ondalık nokta, "e" bilimsel gösterimi — hiçbiri kabul edilmez).
 * `exactLength` verilirse basamak sayısı da tam olarak eşleşmelidir (üye ID'si
 * için 15 basamak kuralı gibi). Boş metin için false döner — çağıran taraf,
 * alanın opsiyonel olduğu durumlarda boşluğu ayrıca kontrol etmelidir.
 */
export function isDigitsOnly(value, exactLength) {
  if (!/^\d+$/.test(value)) return false;
  if (exactLength && value.length !== exactLength) return false;
  return true;
}

/** Bir değerdeki rakam DIŞINDAKİ her şeyi atar (ör. "1.000.000" -> "1000000") — biçimlendirilmiş bir güç alanını kaydetmeden/doğrulamadan önce kullanılır. */
export function stripNumberFormatting(value) {
  return String(value == null ? "" : value).replace(/\D/g, "");
}

/** Bir değeri, sadece rakamlarını 3'lü gruplar hâlinde nokta ile ayırarak biçimlendirir (ör. "1000000" -> "1.000.000") — güç gibi büyük sayı alanlarında kaç sıfır girildiğini görünür kılmak için. */
export function formatNumberInput(raw) {
  const digits = stripNumberFormatting(raw);
  return digits ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : "";
}

/**
 * Güç alanlarına şimdilik en fazla bu kadar hane girilebilir — yanlışlıkla
 * uzun/hatalı bir sayı (ör. fazladan bir sıfır) yazılmasını engellemek için;
 * herkes milyon (bazıları artık milyar) seviyesinde olduğundan 4 hane
 * (ör. "9999" -> 9.999.000.000) şimdilik yeterli (bkz. expandPowerShorthand).
 */
const POWER_SHORTHAND_MAX_DIGITS = 4;

/**
 * Bir alana odaklanılınca çağrılır (onfocus): alanda hâlâ mevcut, zaten uzun
 * bir değer varsa (ör. bir üyenin kayıtlı 367.000.000'ı) "ham düzenleme
 * modu"na geçer — bu oturumda hane sınırı/kısayol genişletmesi devreye
 * GİRMEZ, tuş vuruşu başına tüm değeri 4 haneye kesip elin altında sayıyı
 * bozmaz. Alan boş/kısaysa (yeni giriş) normal kısayol modunda kalır.
 */
export function initPowerShorthandMode(inputEl) {
  inputEl._powerRawEditMode = stripNumberFormatting(inputEl.value).length > POWER_SHORTHAND_MAX_DIGITS;
}

/**
 * Biçimlendirilmiş (nokta içeren) bir sayı alanında, yeniden biçimlendirme
 * imleci sona ATMASIN diye kullanılır: imlecin SOLUNDA kaç hane olduğunu
 * sayıp yeni metinde de imleci tam o kadar haneden sonra konumlandırır
 * (araya yeni bir nokta girse bile hemen o nokta ÖNCESİNDE kalır — ör.
 * "367.000.000" ortasında "67"yi silip "7" yazınca imleç "37" 'den hemen
 * sonra, noktadan önce kalmalı).
 */
function cursorPosKeepingDigitsBefore(formatted, digitsBefore) {
  if (digitsBefore <= 0) return 0;
  let count = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i])) {
      count++;
      if (count === digitsBefore) return i + 1;
    }
  }
  return formatted.length;
}

/** Bir input'un o anki değerini formatNumberInput ile yeniden yazar (imleç konumunu koruyarak) — güç alanlarının oninput'undan çağrılır, yazarken canlı nokta ekler; sadece kısayol modundayken (bkz. initPowerShorthandMode) hane sınırını (POWER_SHORTHAND_MAX_DIGITS) aşan fazla haneleri atar. */
export function liveFormatNumberInput(inputEl) {
  const oldValue = inputEl.value;
  const oldCursor = inputEl.selectionStart == null ? oldValue.length : inputEl.selectionStart;
  const digitsBeforeCursor = stripNumberFormatting(oldValue.slice(0, oldCursor)).length;

  const digits = stripNumberFormatting(oldValue);
  // Alan tamamen temizlendiyse (ör. mevcut değeri silip yeniden kısayolla
  // yazmak isteniyor) kısayol moduna geri dön.
  if (!digits.length) inputEl._powerRawEditMode = false;

  const cappedDigits = inputEl._powerRawEditMode ? digits : digits.slice(0, POWER_SHORTHAND_MAX_DIGITS);
  const newValue = formatNumberInput(cappedDigits);
  inputEl.value = newValue;
  const newCursor = cursorPosKeepingDigitsBefore(newValue, digitsBeforeCursor);
  inputEl.setSelectionRange(newCursor, newCursor);

  if (!inputEl._powerRawEditMode) scheduleShorthandExpansion(inputEl);
}

/**
 * Güç alanına girilen kısayolu genişletir: en fazla POWER_SHORTHAND_MAX_DIGITS haneli
 * bir sayı girildiyse (ör. "564") bunun milyon cinsinden söylendiğini varsayıp
 * 1.000.000 ile çarpar ("564" -> "564000000"). Daha uzun (zaten tam yazılmış,
 * ör. mevcut bir üyenin kayıtlı değeri) girişlere dokunmaz.
 */
export function expandPowerShorthand(raw) {
  const digits = stripNumberFormatting(raw);
  if (digits && digits.length <= POWER_SHORTHAND_MAX_DIGITS) {
    return String(Number(digits) * 1000000);
  }
  return digits;
}

/** Bir güç input'unun değerini kısayolu genişletip yeniden biçimlendirir — alandan çıkılınca (onblur) ÇAĞRILIR. */
export function expandPowerShorthandInput(inputEl) {
  if (inputEl._powerShorthandTimer) {
    clearTimeout(inputEl._powerShorthandTimer);
    inputEl._powerShorthandTimer = null;
  }
  inputEl.value = formatNumberInput(expandPowerShorthand(inputEl.value));
}

/**
 * Kullanıcı yazmayı ~600ms kesince (alandan hiç çıkmadan) kısayolu otomatik
 * genişletir — böylece "564" yazıp beklemek, Tab'a basmak kadar işe yarar.
 * Her tuş vuruşunda önceki zamanlayıcı iptal edilir, sadece son duraklamada çalışır.
 */
function scheduleShorthandExpansion(inputEl) {
  if (inputEl._powerShorthandTimer) clearTimeout(inputEl._powerShorthandTimer);
  inputEl._powerShorthandTimer = setTimeout(() => {
    inputEl._powerShorthandTimer = null;
    const expanded = formatNumberInput(expandPowerShorthand(inputEl.value));
    if (expanded !== inputEl.value) inputEl.value = expanded;
  }, 600);
}

// =====================================================================
// HAFTALIK HÜCRE BİLGİSİ VE TOPLAM/ORAN HESAPLARI
// =====================================================================
// Bu fonksiyonlar hem etkinlik tablolarında (gvg.js/svs.js/ss.js) hem de
// üye kartındaki etkinlik özetinde (members.js) ve puan sıralamasında
// (dashboard.js) kullanılır. Birden fazla domain dosyası tarafından
// paylaşıldığı için burada (ui.js) tutulur — aksi halde members.js ile
// gvg.js/svs.js/ss.js/dashboard.js birbirini import etmeye çalışıp
// döngüsel bağımlılık oluştururdu. `store` (haftalar+kayıtlar) her zaman
// çağıran taraftan açıkça geçirilir, örtük bir global okuma yapılmaz.

/** SVS/Diğer türü bir hücrenin (üye × hafta) rengini ve metnini hesaplar. */
export function svsOtherCellInfo(store, member, week) {
  const entry = store.entries.find((e) => e.memberId === member.id && e.weekId === week.id);
  if (!entry) return isExempt(member, week) ? { cls: "pill-gray", text: t("exemptLabel") } : { cls: "pill-gray", text: t("notRegistered") };
  const status = statusOf(entry);
  if (status === "joined") return { cls: "pill-green", text: "✓ " + (Number(entry.points) || 0) };
  if (status === "unknown") return { cls: "pill-gray", text: t("notRegistered") };
  const excused = !!entry.excused;
  return { cls: excused ? "pill-yellow" : "pill-red", text: "✕" + (excused ? " (M)" : "") };
}


/** GVG türü bir hücrenin (üye × hafta) rengini ve metnini hesaplar. */
// Bir hafta için hiç kayıt girilmemişse ve üye o hafta henüz katılmamışsa
// (bkz. isExempt) muaf sayılır (diğer etkinlik türleriyle aynı kural).
// Katılmış olup kayıt girilmemişse 0 puan girilmiş gibi işlem görür.
export function gvgCellInfo(store, member, week, type = "gvg") {
  const entry = store.entries.find((e) => e.memberId === member.id && e.weekId === week.id);
  if (!entry && isExempt(member, week)) return { cls: "pill-gray", text: t("exemptLabel") };
  const points = entry ? (Number(entry.points) || 0) : 0;
  return { cls: gvgColorClass(points, type), text: String(points) };
}

/**
 * Stellar Pursuit hücresi (üye × hafta): iki oturumun puanı ayrı ayrı gösterilir.
 * Oturumlardan herhangi birinde puan > 0 ise yeşil (katıldı), ikisinde de yoksa
 * kırmızı — Katılım Yarışması'ndaki kuralla AYNI (bkz. engagement.js -> isStellarPoint).
 * Henüz kaydı olmayan muaf üyeler gri.
 */
export function stellarCellInfo(store, member, week) {
  const entry = store.entries.find((e) => e.memberId === member.id && e.weekId === week.id);
  if (!entry && isExempt(member, week)) return { cls: "pill-gray", text: t("exemptLabel") };
  const points1 = entry ? (Number(entry.points1) || 0) : 0;
  const points2 = entry ? (Number(entry.points2) || 0) : 0;
  return { cls: points1 > 0 || points2 > 0 ? "pill-green" : "pill-red", text: `1: ${formatPower(points1)} · 2: ${formatPower(points2)}` };
}

/** Rift Battlefield League oturumunun aşama adı ("Ön Eleme 3", "Eleme 1. Tur", "Zirve Çarpışması"). */
export function leagueStageLabel(stage, round) {
  if (stage === "final") return t("leagueStageFinal");
  if (stage === "elim") return t("leagueStageElim").replace("{n}", String(round));
  return t("leagueStagePre").replace("{n}", String(round));
}

/**
 * Rift Battlefield League hücresi (üye × oturum). Listede olmayan üye gri "—"; oturum oynanmadıysa
 * (elendik) gri; henüz oynanmadıysa (planlandı) girilmiş puan varsa nötr, yoksa "…".
 * Oynanmış oturumda puan >= LEAGUE_MIN_POINTS (200.000) yeşil, altı kırmızı — Katılım
 * Yarışması'ndaki kuralla AYNI (bkz. engagement.js -> isLeaguePoint).
 */
export function leagueCellInfo(store, member, week) {
  const entry = store.entries.find((e) => e.memberId === member.id && e.weekId === week.id);
  if (!entry && isExempt(member, week)) return { cls: "pill-gray", text: t("exemptLabel") };
  if (!entry || !entry.inRoster) return { cls: "pill-gray", text: t("leagueNotInRoster") };
  if (week.status === "skipped") return { cls: "pill-gray", text: t("leagueStatus_skipped") };
  const points = Number(entry.points) || 0;
  if (week.status !== "played") return { cls: "pill-gray", text: points ? formatPower(points) : "…" };
  return { cls: points >= LEAGUE_MIN_POINTS ? "pill-green" : "pill-red", text: formatPower(points) };
}

/** SS türü bir hücrenin (üye × hafta) rengini ve metnini hesaplar. */
export function ssCellInfo(store, member, week) {
  const entry = store.entries.find((e) => e.memberId === member.id && e.weekId === week.id);
  if (!entry) return isExempt(member, week) ? { cls: "pill-gray", text: t("exemptLabel") } : { cls: "pill-gray", text: t("notRegistered") };
  if (!entry.group) {
    // Kontenjan (30 kişi) yüzünden seçilememiş olabilir — "hiç uğraşmadı" ile
    // "başvurdu ama yer bulamadı" ayrı görünsün diye ayrı bir etiket kullanılır.
    const applied = !!(entry.appliedSlot1 || entry.appliedSlot2 || entry.appliedSlot3);
    return { cls: "pill-gray", text: applied ? t("ssAppliedNotSelected") : t("notRegistered") };
  }
  const excused = !!entry.excused;
  const cls = entry.attended ? "pill-green" : excused ? "pill-yellow" : "pill-red";
  // A ve B yan yana, AYRI iki kutu (html — sadece etkinlik tablosu, bkz. cellInfoHtml): üyenin
  // grubu durumunun rengiyle ("A ✓" yeşil / "A ✕" kırmızı / "A M" sarı), diğer grup soluk gri.
  // Tek kutuda "A: ✓ · B: —" biçimi, renk tüm hücreye yayıldığı için kafa karıştırıyordu.
  // `text` (CSV, oyuncu kartı, rapor etiketleri) kısa tek etiket olarak kalır.
  if (entry.group === "A" || entry.group === "B") {
    const mark = entry.attended ? "✓" : excused ? "M" : "✕";
    const groupPill = (grp) => grp === entry.group
      ? `<span class="cell-pill ${cls}" style="min-width:44px;">${grp} ${mark}</span>`
      : `<span class="cell-pill pill-gray" style="min-width:44px; opacity:.5;">${grp}</span>`;
    return { cls, text: `${entry.group} ${mark}`, html: `<span style="display:inline-flex; gap:4px;">${groupPill("A")}${groupPill("B")}</span>` };
  }
  // Eylül 2026'da kısa bir süre grup yerine saat dilimi ("1"/"2"/"3") kaydedilmişti —
  // o eski haftalar eskisi gibi gösterilir.
  return { cls, text: entry.group + (!entry.attended && excused ? " (M)" : "") };
}

/** Bir üyenin belirli bir GVG deposundaki toplam puanını hesaplar. */
export function sumGvgPoints(store, memberId) {
  return store.entries.filter((e) => e.memberId === memberId).reduce((sum, e) => sum + (Number(e.points) || 0), 0);
}

/** Bir üyenin "katıldı" işaretli kayıtlarındaki toplam puanını hesaplar (SVS/Diğer). */
export function sumStatusPoints(store, memberId) {
  return store.entries.filter((e) => e.memberId === memberId && statusOf(e) === "joined").reduce((sum, e) => sum + (Number(e.points) || 0), 0);
}

// =====================================================================
// HAFTA SÜTUNU BAŞLIĞINDAN SIRALAMA (puanlı etkinlikler — gvg/kodgvg/svs/other)
// =====================================================================
// SS/King of Desert'te sayısal bir puan olmadığı için (grup/katılım) bu
// sıralama onlara uygulanmaz. Sıralanan liste zaten filteredSortedMembers()
// (rütbe -> isim) sırasıyla geldiği için, eşit puanlı üyeler arasında bu
// sıra korunur (Array.prototype.sort kararlıdır).

/** Bir üyenin belirli bir hafta+etkinlikteki, sıralamada kullanılacak puanı — GVG/KOD-GVG'de doğrudan puan, SVS/Diğer'de sadece "katıldı" işaretliyse puanı (sumStatusPoints ile aynı kural), yoksa 0. */
function weekSortValue(type, store, member, week) {
  const entry = store.entries.find((e) => e.memberId === member.id && e.weekId === week.id);
  if (!entry) return 0;
  if (type === "gvg" || type === "kodgvg") return Number(entry.points) || 0;
  if (type === "stellar") return (Number(entry.points1) || 0) + (Number(entry.points2) || 0); // iki oturumun toplamı
  if (type === "league") return entry.inRoster ? (Number(entry.points) || 0) : 0;
  return statusOf(entry) === "joined" ? (Number(entry.points) || 0) : 0;
}

/** `members` listesini, bu etkinlik türü için aktif bir hafta sıralaması kuruluysa (bkz. setEventWeekSort) o haftanın puanına göre yeniden sıralar; aktif değilse (ya da o hafta artık yoksa) listeyi olduğu gibi döndürür. */
export function sortMembersForWeek(type, store, members) {
  const s = state.eventWeekSort;
  if (!s || s.type !== type) return members;
  const week = store.weeks.find((w) => w.id === s.weekId);
  if (!week) return members;
  return [...members].sort((a, b) => (weekSortValue(type, store, b, week) - weekSortValue(type, store, a, week)) * s.dir);
}

/** Bir hafta başlığındaki sıralama ikonunu (etkin değilse nötr, etkinse yönü) döndürür — bkz. gvg.js/kodgvg.js/svs.js render fonksiyonları. */
export function weekSortIcon(type, weekId) {
  const s = state.eventWeekSort;
  if (!s || s.type !== type || s.weekId !== weekId) return "⇅";
  return s.dir === 1 ? "▼" : "▲";
}

/** Bir hafta başlığındaki sıralama butonuna tıklanınca çağrılır: aynı hafta zaten aktifse yönü ters çevirir, değilse o haftayı (en yüksek puandan başlayarak) aktif sıralama yapar. */
export function setEventWeekSort(type, weekId) {
  const s = state.eventWeekSort;
  if (s && s.type === type && s.weekId === weekId) s.dir *= -1;
  else state.eventWeekSort = { type, weekId, dir: 1 };
  renderAll();
}

/** SVS/Diğer türü bir üyenin katılım oranını (x/y) hesaplar; gerçek kaydı olan haftalar muaf sayılmaz. */
export function ratioStatus(store, member) {
  const applicableWeeks = store.weeks.filter((week) => {
    const entry = store.entries.find((e) => e.memberId === member.id && e.weekId === week.id);
    return !!entry || !isExempt(member, week);
  });
  const denominator = applicableWeeks.length;
  const numerator = applicableWeeks.filter((week) => {
    const entry = store.entries.find((e) => e.memberId === member.id && e.weekId === week.id);
    return statusOf(entry) === "joined";
  }).length;
  return { num: numerator, den: denominator };
}

/**
 * SS türü bir üyenin katılım oranını (x/y) hesaplar. Sadece gerçekten bir
 * gruba ATANMIŞ (kayıt yapılmış) haftalar orana dahil edilir — "Kayıt Yok"
 * haftaları (hiç gruba atanmamış) ne payda ne pay olarak sayılır, çünkü o
 * hafta üye için hiç bir katılım fırsatı/kararı yoktu.
 */
export function ratioSs(store, member) {
  const registeredWeeks = store.weeks.filter((week) => {
    const entry = store.entries.find((e) => e.memberId === member.id && e.weekId === week.id);
    return !!(entry && entry.group);
  });
  const denominator = registeredWeeks.length;
  const numerator = registeredWeeks.filter((week) => {
    const entry = store.entries.find((e) => e.memberId === member.id && e.weekId === week.id);
    return !!entry.attended;
  }).length;
  return { num: numerator, den: denominator };
}

// =====================================================================
// KAMP SEVİYESİ SEÇENEKLERİ
// =====================================================================

/** Üye formundaki "Kamp Seviyesi" açılır listesini (config.js'teki sabit listeden) doldurur. */
export function buildCampOptions() {
  const select = document.getElementById("fCamp");
  const currentValue = select.value;
  select.innerHTML = CAMP_LEVELS.map((level) => `<option value="${level}">${level}</option>`).join("");
  if (currentValue) select.value = currentValue;
}

/** Göç adayı formundaki "Göç Rengi" açılır listesini (Altın>Mor>Mavi>Gri sırasıyla) doldurur. */
export function buildMigrationColorOptions() {
  const select = document.getElementById("pColor");
  const currentValue = select.value;
  select.innerHTML = MIGRATION_COLORS.map((color) => `<option value="${color}">${migrationColorLabel(color)}</option>`).join("");
  if (currentValue) select.value = currentValue;
}

/** Göç adayı formundaki "Kamp Seviyesi" açılır listesini doldurur — üye formundakinden ayrı çünkü aday için bu bilgi henüz bilinmeyebilir (boş seçenek içerir). */
export function buildProspectCampOptions() {
  const select = document.getElementById("pCamp");
  const currentValue = select.value;
  select.innerHTML = `<option value="">—</option>` + CAMP_LEVELS.map((level) => `<option value="${level}">${level}</option>`).join("");
  if (currentValue) select.value = currentValue;
}

export { campLevelSortValue };

// =====================================================================
// 1. TAKIM ELEMENTİ ROZETLERİ
// =====================================================================
// Palmon Survival'daki dört elementin (su/ateş/toprak/elektrik) oyun içi
// ikonlarını birebir KOPYALAMAYAN, aynı fikri (damla/alev/dağ/şimşek + renk)
// taşıyan özgün SVG rozetler. Hem üye tablosunda hem de üye formundaki
// element seçicide (bkz. buildElementPicker) kullanılır.
const ELEMENT_STYLE = {
  water: { bg: "#1E6FB8", glyph: '<path d="M12 3.5c-2.6 4-4.6 7.1-4.6 9.9a4.6 4.6 0 0 0 9.2 0c0-2.8-2-5.9-4.6-9.9z"/>' },
  fire: { bg: "#C23B3B", glyph: '<path d="M12 2.5c.8 2.6 2.9 3.6 2.9 6.3 0 .9-.3 1.7-.8 2.3.6-.2 1.2-.6 1.5-1.2.8 1.1 1.1 2.2 1.1 3.1a4.7 4.7 0 0 1-9.4 0c0-2.3 1.5-3.9 2.6-5.1-.1.8.1 1.5.5 2C9.2 8.1 10.3 5.7 12 2.5z"/>' },
  earth: { bg: "#B5822A", glyph: '<path d="M12 3 5.5 16.5h4.2L12 11l2.3 5.5h4.2L12 3z"/>' },
  electric: { bg: "#7A3BC2", glyph: '<path d="M13.2 2.5 6.8 13h3.6l-.9 8.5 7.2-10.8h-3.7l.9-8.2z"/>' }
};

/** Bir elementin çevrilmiş adını döndürür ("water" -> t("elementWater") gibi). */
export function elementLabel(element) {
  return t("element" + element.charAt(0).toUpperCase() + element.slice(1));
}

/** Bir üyenin 1. takım elementi için dairesel bir SVG rozet üretir. Element yoksa boş döner. */
export function elementBadge(element, size) {
  const style = ELEMENT_STYLE[element];
  if (!style) return "";
  const px = size || 22;
  return `<span class="element-badge" style="--el-bg:${style.bg}; width:${px}px; height:${px}px;" title="${elementLabel(element)}">
    <svg viewBox="0 0 24 24" width="${Math.round(px * 0.56)}" height="${Math.round(px * 0.56)}" fill="#fff">${style.glyph}</svg>
  </span>`;
}

/** Üye formundaki element seçici butonlarını (4 sabit element) doldurur; tıklanınca setTeamElement (members.js) çağrılır. */
export function buildElementPicker() {
  const container = document.getElementById("elementPicker");
  if (!container) return;
  container.innerHTML = ELEMENTS.map((el) =>
    `<div class="element-opt" data-el="${el}" onclick="setTeamElement('${el}')" title="${elementLabel(el)}">${elementBadge(el, 32)}</div>`
  ).join("");
}

/** Element seçicide hangi butonun aktif (seçili) göründüğünü günceller. */
export function setElementPickerActive(element) {
  document.querySelectorAll("#elementPicker .element-opt").forEach((el) => {
    el.classList.toggle("active", el.dataset.el === element);
  });
}

// =====================================================================
// OPSİYONEL ARAŞTIRMA BOSS'LARI (Şahin/Yılan) — bkz. css -> .boss-badge/.boss-opt,
// sql/add_team_boss_flags.sql. Element rozetinden FARKI: karşılıklı dışlayan
// TEK seçim değil, BAĞIMSIZ iki açma/kapama (her ikisi de aynı anda aktif
// olabilir) — bu yüzden buildElementPicker/setElementPickerActive'in AYNISI
// değil, ayrı bir çift fonksiyon.
// =====================================================================
const BOSS_IMAGE_SRC = { hawk: "../images/boss-hawk.jpg", snake: "../images/boss-snake.jpg" };
// Oyundaki orijinal (İngilizce) boss adları — özel isim oldukları için
// dile göre ÇEVRİLMEZ, her dilde aynı kalır (kullanıcı talebi: kısa
// yerelleştirilmiş adın yanında parantez içinde de görünsün).
const BOSS_ORIGINAL_NAME = { hawk: "Sky-Held Hawk", snake: "Ophidillain" };
// Oyunun kendi ikon rengiyle AYNI (Sky-Held Hawk = kırmızı/saldırı rozeti,
// Ophidillain = mavi/savunma rozeti, bkz. kullanıcının attığı ekran
// görüntüleri) - element-badge'teki fire/water renkleriyle AYNI paleti
// kullanır, böylece iki boss ikisi de soluklaştığında bile (seçici
// widget'ında "kapalı" durum) çerçeve renginden ayırt edilebilir.
const BOSS_RING_COLOR = { hawk: "#C23B3B", snake: "#1E6FB8" };

/** Şahin/Yılan boss'u için gerçek oyun görseliyle, saldırı/savunma rengine göre çerçeveli dairesel bir rozet üretir. */
export function bossBadge(kind, size) {
  const src = BOSS_IMAGE_SRC[kind];
  if (!src) return "";
  const px = size || 22;
  const title = t(kind === "hawk" ? "lblHawkBoss" : "lblSnakeBoss");
  // Oyundaki rozetlerle AYNI: Sky-Held Hawk = saldırı (⚔️), Ophidillain =
  // savunma (🛡️) - rozetin sağ-alt köşesine küçük bir rozet olarak eklenir,
  // böylece üye/öneri LİSTELERİNDEKİ küçük boyutta da (ayrı bir satır/metin
  // etiketi olmadan, tek satıra sığacak şekilde) görünür (kullanıcı talebi).
  const roleIcon = kind === "hawk" ? "⚔️" : "🛡️";
  return `<span class="boss-badge" style="--boss-ring:${BOSS_RING_COLOR[kind]}; width:${px}px; height:${px}px;" title="${title}"><img src="${src}" alt=""><span class="boss-role-badge">${roleIcon}</span></span>`;
}

/**
 * Bir container'a Şahin/Yılan iki toggle'ını doldurur — tıklanınca
 * `toggleBossOpt(containerId, kind)` çağrılır (bkz. aşağıdaki fonksiyon).
 * KASITLI OLARAK bir renderer DEĞİL - buildElementPicker'daki AYNI notta
 * açıklanan render-sırası hatasından kaçınmak için sadece modal açılırken
 * BİR KEZ çağrılmalı (çağıran taraf sorumludur).
 */
export function buildBossPicker(containerId, handlerFnName) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const fn = handlerFnName || "toggleBossOpt";
  // İkon soluklaştığında (kapalı durumda) hangi boss olduğu anlaşılmıyordu
  // (kullanıcı geri bildirimi) — rozetin altına kısa isim eklendi.
  container.innerHTML = ["hawk", "snake"].map((kind) => {
    const title = t(kind === "hawk" ? "lblHawkBoss" : "lblSnakeBoss");
    const shortName = t(kind === "hawk" ? "bossShortHawk" : "bossShortSnake");
    const label = `${shortName} (${BOSS_ORIGINAL_NAME[kind]})`;
    // Saldırı/savunma rozeti artık bossBadge()'in KENDİSİNDE (sağ-alt köşe
    // rozeti) - burada ayrıca tekrar edilmez.
    return `<div class="boss-opt" data-boss="${kind}" onclick="${fn}('${containerId}','${kind}')" title="${title}">
      ${bossBadge(kind, 32)}
      <div class="boss-opt-label">${escapeHtml(label)}</div>
    </div>`;
  }).join("");
}

/** Bir container'daki Şahin/Yılan toggle'larının aktif (seçili) görünümünü günceller. */
export function setBossPickerActive(containerId, hawkActive, snakeActive) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const hawkEl = container.querySelector('[data-boss="hawk"]');
  const snakeEl = container.querySelector('[data-boss="snake"]');
  if (hawkEl) hawkEl.classList.toggle("active", !!hawkActive);
  if (snakeEl) snakeEl.classList.toggle("active", !!snakeActive);
}

/**
 * Üye modalı ve takım gücü yükleme modalındaki BASİT (state'e bağlı olmayan,
 * sadece kaydet/gönder anında DOM'dan okunan) boss toggle'ları için genel
 * tıklama işleyicisi — sadece .active class'ını çevirir. Takım gücü ONAY
 * modalında bu KULLANILMAZ, onun yerine admin'in düzenleme taslağını
 * (state.teamPowerSuggestions) güncelleyen ayrı bir fonksiyon vardır
 * (bkz. teamPowerSuggestions.js -> toggleReviewingBossFlag) — çünkü o
 * değer aynı zamanda öneri satır listesindeki rozete de yansımalı.
 */
export function toggleBossOpt(containerId, kind) {
  const container = document.getElementById(containerId);
  const el = container && container.querySelector(`[data-boss="${kind}"]`);
  if (el) el.classList.toggle("active");
}

/** Göç adayı formundaki element seçici butonlarını doldurur; tıklanınca setProspectTeamElement (migration.js) çağrılır. */
export function buildProspectElementPicker() {
  const container = document.getElementById("pElementPicker");
  if (!container) return;
  container.innerHTML = ELEMENTS.map((el) =>
    `<div class="element-opt" data-el="${el}" onclick="setProspectTeamElement('${el}')" title="${elementLabel(el)}">${elementBadge(el, 32)}</div>`
  ).join("");
}

/** Aday element seçicide hangi butonun aktif göründüğünü günceller. */
export function setProspectElementPickerActive(element) {
  document.querySelectorAll("#pElementPicker .element-opt").forEach((el) => {
    el.classList.toggle("active", el.dataset.el === element);
  });
}

/** "1. Takım" tablo başlığındaki element filtre rozetlerini state.elementFilter'a göre (yeniden) çizer. */
export function renderElementFilter() {
  const container = document.getElementById("elementFilterRow");
  if (!container) return;
  container.innerHTML = ELEMENTS.map((el) =>
    `<div class="element-opt ${state.elementFilter === el ? "active" : ""}" data-el="${el}" onclick="event.stopPropagation(); setElementFilter('${el}')" title="${elementLabel(el)}">${elementBadge(el, 16)}</div>`
  ).join("");
}

export { ELEMENTS };

// =====================================================================
// ADMIN GÖRÜNÜRLÜĞÜ
// =====================================================================
// Gerçek yazma yetkisi Supabase RLS politikalarıyla (sql/auth_policies.sql)
// sağlanır; bu fonksiyon sadece arayüzdeki "admin-only" öğelerin
// görünürlüğünü `state.isAdmin`'e göre günceller. Kimlik doğrulama
// mantığının kendisi (giriş/çıkış, Supabase Auth çağrıları) auth.js'de.

/** Admin/üye oturumuna göre üst bar ve "admin-only" sınıflı öğelerin görünürlüğünü günceller. */
export function updateAdminUI() {
  const loggedIn = state.isAdmin || state.isMember;
  document.body.classList.toggle("is-admin", state.isAdmin);
  document.getElementById("logoutBtn").style.display = loggedIn ? "" : "none";
  // Sadece admin — paylaşılan "exc" (viewer) girişi kendi şifresini
  // değiştiremez, aksi halde o şifreyi bilen tek bir üye diğer tüm loncayı
  // dışarıda bırakabilirdi (bkz. auth.js -> submitChangePassword yorumu).
  document.getElementById("changePasswordBtn").style.display = state.isAdmin ? "" : "none";
  const statusEl = document.getElementById("authStatus");
  if (!statusEl) return;
  if (state.isAdmin) statusEl.textContent = state.currentAdminUsername || t("logoutBtn");
  else if (state.isMember) statusEl.textContent = (state.currentAdminUsername ? state.currentAdminUsername + " · " : "") + t("viewOnlyLabel");
  else statusEl.textContent = t("viewOnlyLabel");
}
