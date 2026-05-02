/* =====================================================
   FixMyRoad v3 – script.js
   NEW: Delete reports, Analytics charts, Comments,
   Dark/Light theme, Notifications, Export CSV,
   Name editing, Admin Users tab, Tags, Address field,
   Report Detail Modal, Password show/hide
   ===================================================== */

// ── Storage keys ─────────────────────────────────────
const KEY_USERS   = 'fmr_users';
const KEY_REPORTS = 'fmr_reports';
const KEY_SESSION = 'fmr_session';
const KEY_NOTIFS  = 'fmr_notifs';
const KEY_THEME   = 'fmr_theme';

// ── State ─────────────────────────────────────────────
let map          = null;
let mapMarkers   = [];
let selectedImage= null;
let gpsLat       = null;
let gpsLng       = null;
let pendingDupId = null;   // id of existing report if duplicate
let pendingDeleteId     = null;
let pendingDeleteTarget = null; // 'report' | 'allMine' | 'allReports' | 'user'
let openReportId = null;   // report shown in detail modal

// ════════════════════════════════════════════════════
// 1. STORAGE HELPERS
// ════════════════════════════════════════════════════
const getUsers   = () => JSON.parse(localStorage.getItem(KEY_USERS)   || '[]');
const getReports = () => JSON.parse(localStorage.getItem(KEY_REPORTS) || '[]');
const getNotifs  = () => JSON.parse(localStorage.getItem(KEY_NOTIFS)  || '[]');

const saveUsers   = u => localStorage.setItem(KEY_USERS,   JSON.stringify(u));
const saveReports = r => localStorage.setItem(KEY_REPORTS, JSON.stringify(r));
const saveNotifs  = n => localStorage.setItem(KEY_NOTIFS,  JSON.stringify(n));

function getSession()     { const s = localStorage.getItem(KEY_SESSION); return s ? JSON.parse(s) : null; }
function setSession(user) { localStorage.setItem(KEY_SESSION, JSON.stringify(user)); }
function clearSession()   { localStorage.removeItem(KEY_SESSION); }

function refreshSession() {
  const s = getSession(); if (!s) return;
  const u = getUsers().find(u => u.email === s.email);
  if (u) setSession(u);
}

// ════════════════════════════════════════════════════
// 2. THEME TOGGLE
// ════════════════════════════════════════════════════
function toggleTheme() {
  const html    = document.documentElement;
  const isDark  = html.getAttribute('data-theme') === 'dark';
  const newTheme= isDark ? 'light' : 'dark';
  html.setAttribute('data-theme', newTheme);
  document.getElementById('themeBtn').textContent = isDark ? '🌙' : '☀️';
  localStorage.setItem(KEY_THEME, newTheme);
}

function applyStoredTheme() {
  const theme = localStorage.getItem(KEY_THEME) || 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  const btn = document.getElementById('themeBtn');
  if (btn) btn.textContent = theme === 'dark' ? '🌙' : '☀️';
}

// ════════════════════════════════════════════════════
// 3. PASSWORD SHOW/HIDE
// ════════════════════════════════════════════════════
function togglePass(inputId, btn) {
  const inp = document.getElementById(inputId);
  const show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  btn.textContent = show ? '🙈' : '👁';
}

// ════════════════════════════════════════════════════
// 4. AUTH
// ════════════════════════════════════════════════════
function seedAdminUser() {
  const users = getUsers();
  if (!users.find(u => u.email === 'admin@fix.com')) {
    users.push({ name:'Admin', email:'admin@fix.com', password:'admin123',
      points:0, role:'admin', joined:new Date().toISOString(), phone:'' });
    saveUsers(users);
  }
}

function switchAuthTab(tab) {
  document.getElementById('loginForm').classList.toggle('hidden',  tab !== 'login');
  document.getElementById('signupForm').classList.toggle('hidden', tab !== 'signup');
  document.getElementById('tabLogin').classList.toggle('active',   tab === 'login');
  document.getElementById('tabSignup').classList.toggle('active',  tab === 'signup');
}

function handleLogin(e) {
  e.preventDefault();
  const email    = document.getElementById('loginEmail').value.trim().toLowerCase();
  const password = document.getElementById('loginPassword').value;
  const errEl    = document.getElementById('loginError');
  const user     = getUsers().find(u => u.email === email && u.password === password);
  if (!user) { showAuthError(errEl, '❌ Invalid email or password.'); return; }
  setSession(user);
  bootApp();
}

function handleSignup(e) {
  e.preventDefault();
  const name     = document.getElementById('signupName').value.trim();
  const phone    = document.getElementById('signupPhone').value.trim();
  const email    = document.getElementById('signupEmail').value.trim().toLowerCase();
  const password = document.getElementById('signupPassword').value;
  const errEl    = document.getElementById('signupError');
  if (getUsers().find(u => u.email === email)) {
    showAuthError(errEl, '❌ Email already registered.'); return;
  }
  const newUser = { name, email, password, phone, points:0, role:'user', joined:new Date().toISOString() };
  const users   = getUsers(); users.push(newUser); saveUsers(users);
  setSession(newUser);
  bootApp();
}

function logout() { clearSession(); location.reload(); }

function showAuthError(el, msg) {
  el.textContent = msg; el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 4000);
}

// ════════════════════════════════════════════════════
// 5. APP BOOT
// ════════════════════════════════════════════════════
function bootApp() {
  const user = getSession(); if (!user) return;
  document.getElementById('authOverlay').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  const isAdmin = user.role === 'admin';
  document.getElementById('adminNavBtn').style.display    = isAdmin ? '' : 'none';
  document.getElementById('adminMobileBtn').style.display = isAdmin ? '' : 'none';
  updateNavUser();
  renderNotifBadge();
  showView('dashboard');
}

function updateNavUser() {
  const user = getSession(); if (!user) return;
  document.getElementById('navAvatar').textContent   = user.name.charAt(0).toUpperCase();
  document.getElementById('navUsername').textContent = user.name.split(' ')[0];
  document.getElementById('navPoints').textContent   = user.points + ' pts';
}

// ════════════════════════════════════════════════════
// 6. VIEW ROUTER
// ════════════════════════════════════════════════════
function showView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active-view'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active-nav'));
  const el = document.getElementById('view-' + name);
  if (el) el.classList.add('active-view');
  if (name === 'dashboard')   renderDashboard();
  if (name === 'map')         { renderMapView(); applyFilters(); }
  if (name === 'analytics')   renderAnalytics();
  if (name === 'leaderboard') renderLeaderboard();
  if (name === 'profile')     renderProfile();
  if (name === 'admin')       renderAdmin();
  // Close mobile nav + notif panel
  document.getElementById('mobileNav').classList.add('hidden');
  document.getElementById('notifPanel').classList.add('hidden');
  window.scrollTo(0, 0);
}

function toggleMobileNav() {
  document.getElementById('mobileNav').classList.toggle('hidden');
}

// ════════════════════════════════════════════════════
// 7. NOTIFICATIONS
// ════════════════════════════════════════════════════
function addNotif(msg, type = 'info') {
  const notifs = getNotifs();
  notifs.unshift({ msg, type, time: new Date().toISOString(), read: false });
  saveNotifs(notifs.slice(0, 30)); // keep last 30
  renderNotifBadge();
}

function renderNotifBadge() {
  const unread = getNotifs().filter(n => !n.read).length;
  document.getElementById('notifDot').classList.toggle('hidden', unread === 0);
}

function toggleNotifPanel() {
  const panel = document.getElementById('notifPanel');
  panel.classList.toggle('hidden');
  if (!panel.classList.contains('hidden')) renderNotifList();
}

function renderNotifList() {
  const notifs = getNotifs();
  const el     = document.getElementById('notifList');
  // Mark all as read
  saveNotifs(notifs.map(n => ({ ...n, read:true })));
  renderNotifBadge();
  if (!notifs.length) {
    el.innerHTML = '<p class="empty-state" style="padding:16px">No notifications</p>'; return;
  }
  el.innerHTML = notifs.map(n => {
    const icon = n.type === 'success' ? '✅' : n.type === 'error' ? '❌' : 'ℹ️';
    const time = new Date(n.time).toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit' });
    return `<div class="notif-item">${icon} ${escHTML(n.msg)} <span style="color:var(--muted);font-size:.7rem;float:right">${time}</span></div>`;
  }).join('');
}

function clearNotifs() {
  saveNotifs([]);
  renderNotifBadge();
  document.getElementById('notifList').innerHTML = '<p class="empty-state" style="padding:16px">No notifications</p>';
}

// ════════════════════════════════════════════════════
// 8. DASHBOARD
// ════════════════════════════════════════════════════
function renderDashboard() {
  const user    = getSession();
  const reports = getReports();
  const users   = getUsers();
  const hour    = new Date().getHours();
  const greet   = hour < 12 ? 'Good morning,' : hour < 17 ? 'Good afternoon,' : 'Good evening,';

  document.getElementById('dashGreeting').textContent = greet;
  document.getElementById('dashName').textContent     = user.name + ' 👋';

  const { icon, label } = getLevel(user.points);
  const { next }        = ptsToNextLevel(user.points);
  const prog            = Math.min(100, Math.round((user.points / next) * 100));

  document.getElementById('dashBadge').textContent          = icon;
  document.getElementById('dashLevel').textContent          = label;
  document.getElementById('dashPts').textContent            = user.points + ' pts';
  document.getElementById('dashProgress').style.width       = prog + '%';

  document.getElementById('statTotal').textContent      = reports.length;
  document.getElementById('statResolved').textContent   = reports.filter(r => r.status === 'Completed').length;
  document.getElementById('statPending').textContent    = reports.filter(r => r.status === 'Pending').length;
  document.getElementById('statInProgress').textContent = reports.filter(r => r.status === 'In Progress').length;
  document.getElementById('statUsers').textContent      = users.length;

  const myRecent = reports.filter(r => r.reporterEmail === user.email).slice(0, 4);
  renderReportCards(myRecent, 'recentReports', true);

  const community = [...reports].sort((a,b) => b.id - a.id).slice(0, 6);
  renderReportCards(community, 'communityFeed', false);
}

// ════════════════════════════════════════════════════
// 9. REPORT CARDS
// ════════════════════════════════════════════════════
function renderReportCards(list, containerId, showDelete = false) {
  const el      = document.getElementById(containerId);
  const session = getSession();
  const isAdmin = session.role === 'admin';

  if (!list.length) {
    el.innerHTML = '<p class="empty-state">No reports found.</p>'; return;
  }

  el.innerHTML = list.map(r => {
    const imgHTML = r.image
      ? `<img class="rc-img" src="${r.image}" alt="report" loading="lazy" />`
      : `<div class="rc-img-placeholder">${typeEmoji(r.type)}</div>`;

    const coords  = r.lat ? `📍 ${r.lat.toFixed(4)}, ${r.lng.toFixed(4)}` : '📍 No location';
    const date    = new Date(r.timestamp).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
    const aiCls   = r.aiResult === 'valid' ? 'ai-valid' : 'ai-fake';
    const aiTxt   = r.aiResult === 'valid' ? '✅ Valid' : '❌ Fake';
    const canDel  = showDelete && (isAdmin || r.reporterEmail === session.email);

    const tagsHTML = r.tags && r.tags.length
      ? `<div class="rc-tags">${r.tags.map(t => `<span class="tag">#${escHTML(t)}</span>`).join('')}</div>`
      : '';

    const commentCount = r.comments ? r.comments.length : 0;

    return `
    <div class="report-card" onclick="openDetailModal(${r.id})">
      ${imgHTML}
      <div class="rc-body">
        <div class="rc-top">
          <span class="rc-type">${escHTML(r.type)}</span>
          <span class="severity-tag sev-${r.severity}">${r.severity}</span>
          <span class="${aiCls}">${aiTxt}</span>
        </div>
        ${tagsHTML}
        <p class="rc-desc">${escHTML(r.description)}</p>
        <div class="rc-meta">
          <span>${coords}</span>
          <span>🕒 ${date}</span>
          <span>👍 ${r.upvotes || 0}</span>
          <span>💬 ${commentCount}</span>
        </div>
      </div>
      <div class="rc-footer">
        <span class="status-badge st-${r.status.replace(/ /g,'-')}">${r.status}</span>
        <div class="rc-actions" onclick="event.stopPropagation()">
          <button class="btn-icon-sm" onclick="upvoteReport(${r.id})">👍</button>
          ${canDel ? `<button class="btn-icon-sm del" onclick="confirmDelete(${r.id},'report')">🗑️</button>` : ''}
        </div>
      </div>
    </div>`;
  }).join('');
}

function typeEmoji(type) {
  const m = { Pothole:'🕳️','Water Logging':'💧','Road Crack':'⚡',Garbage:'🗑️',
    'Streetlight Issue':'💡','Footpath Damage':'🚶',Other:'🔧' };
  return m[type] || '🚧';
}

// ════════════════════════════════════════════════════
// 10. UPVOTE (outside form)
// ════════════════════════════════════════════════════
function upvoteReport(id) {
  const reports = getReports();
  const idx     = reports.findIndex(r => r.id === id);
  if (idx === -1) return;
  reports[idx].upvotes = (reports[idx].upvotes || 0) + 1;
  saveReports(reports);
  showToast('👍 Upvoted!', 'success');
  // Refresh whichever view is active
  const active = document.querySelector('.active-view');
  if (active) {
    const id2 = active.id.replace('view-','');
    if (id2 === 'dashboard') renderDashboard();
    else if (id2 === 'map') applyFilters();
    else if (id2 === 'profile') renderProfile();
  }
}

// ════════════════════════════════════════════════════
// 11. DELETE FLOWS
// ════════════════════════════════════════════════════
function confirmDelete(id, target) {
  pendingDeleteId     = id;
  pendingDeleteTarget = target;
  const msgs = {
    report:      'Delete this report permanently?',
    allMine:     'Delete ALL your reports? This cannot be undone.',
    allReports:  'Delete ALL reports from the platform? This cannot be undone.',
    user:        'Delete this user account permanently?'
  };
  document.getElementById('deleteMsg').textContent = msgs[target] || 'Are you sure?';
  document.getElementById('deleteModal').classList.remove('hidden');
}

function closeDeleteModal() {
  document.getElementById('deleteModal').classList.add('hidden');
  pendingDeleteId = null; pendingDeleteTarget = null;
}

document.getElementById('btnConfirmDelete').addEventListener('click', () => {
  const target = pendingDeleteTarget;
  const id     = pendingDeleteId;
  const session= getSession();

  if (target === 'report') {
    let reports = getReports();
    reports = reports.filter(r => r.id !== id);
    saveReports(reports);
    showToast('🗑️ Report deleted.', 'info');
    addNotif('A report was deleted.');
  } else if (target === 'allMine') {
    let reports = getReports();
    reports = reports.filter(r => r.reporterEmail !== session.email);
    saveReports(reports);
    showToast('🗑️ All your reports deleted.', 'info');
  } else if (target === 'allReports') {
    saveReports([]);
    showToast('🗑️ All reports deleted.', 'info');
  } else if (target === 'user') {
    // Remove user + their reports
    const users   = getUsers().filter(u => u.email !== id);
    const reports = getReports().filter(r => r.reporterEmail !== id);
    saveUsers(users); saveReports(reports);
    showToast('🗑️ User deleted.', 'info');
  }

  closeDeleteModal();
  // Refresh active view
  const active = document.querySelector('.active-view');
  if (active) {
    const vid = active.id.replace('view-','');
    if (vid === 'dashboard')   renderDashboard();
    else if (vid === 'map')    applyFilters();
    else if (vid === 'profile') renderProfile();
    else if (vid === 'admin')  renderAdmin();
  }
});

function deleteAllMyReports() { confirmDelete(null, 'allMine'); }
function deleteAllReports()   { confirmDelete(null, 'allReports'); }

// ════════════════════════════════════════════════════
// 12. IMAGE UPLOAD
// ════════════════════════════════════════════════════
const uploadZone = document.getElementById('uploadZone');
const imgInput   = document.getElementById('imgInput');

uploadZone.addEventListener('click', () => imgInput.click());
imgInput.addEventListener('change', () => { if (imgInput.files[0]) readImage(imgInput.files[0]); });
uploadZone.addEventListener('dragover', e => { e.preventDefault(); uploadZone.classList.add('drag-over'); });
uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
uploadZone.addEventListener('drop', e => {
  e.preventDefault(); uploadZone.classList.remove('drag-over');
  const f = e.dataTransfer.files[0];
  if (f && f.type.startsWith('image/')) readImage(f);
});

function readImage(file) {
  const reader = new FileReader();
  reader.onload = e => {
    selectedImage = e.target.result;
    document.getElementById('imgPreview').src = selectedImage;
    document.getElementById('imgPreview').classList.remove('hidden');
    document.getElementById('uploadPlaceholder').classList.add('hidden');
    document.getElementById('removeImg').classList.remove('hidden');
    toggleSMSPreview();
  };
  reader.readAsDataURL(file);
}

document.getElementById('removeImg').addEventListener('click', e => {
  e.stopPropagation();
  selectedImage = null; imgInput.value = '';
  document.getElementById('imgPreview').src = '';
  document.getElementById('imgPreview').classList.add('hidden');
  document.getElementById('uploadPlaceholder').classList.remove('hidden');
  document.getElementById('removeImg').classList.add('hidden');
});

// ════════════════════════════════════════════════════
// 13. LOCATION
// ════════════════════════════════════════════════════
function detectLocation() {
  const btn = document.querySelector('.btn-detect');
  btn.textContent = '⏳…'; btn.disabled = true;
  if (!navigator.geolocation) { showToast('Geolocation not supported.','error'); btn.textContent='📡 Detect'; btn.disabled=false; return; }
  navigator.geolocation.getCurrentPosition(
    pos => {
      gpsLat = pos.coords.latitude; gpsLng = pos.coords.longitude;
      const d = document.getElementById('locDisplay');
      d.querySelector('span:last-child').textContent = `${gpsLat.toFixed(5)}, ${gpsLng.toFixed(5)}`;
      d.classList.add('located');
      btn.textContent = '✅ Detected'; btn.disabled = false;
      toggleSMSPreview();
    },
    err => { showToast('Location error: ' + err.message,'error'); btn.textContent='📡 Detect'; btn.disabled=false; },
    { timeout:10000 }
  );
}

// ════════════════════════════════════════════════════
// 14. SMS PREVIEW
// ════════════════════════════════════════════════════
function toggleSMSPreview() {
  const isOffline = document.getElementById('offlineMode').checked;
  const preview   = document.getElementById('smsPreview');
  if (!isOffline) { preview.classList.add('hidden'); return; }
  const desc = document.getElementById('repDesc').value.trim() || 'No description';
  const lat  = gpsLat ? gpsLat.toFixed(5) : 'LAT';
  const lng  = gpsLng ? gpsLng.toFixed(5) : 'LNG';
  const type = document.querySelector('input[name="issueType"]:checked')?.value || 'Issue';
  preview.textContent = `📱 SMS: FIXMYROAD#${lat}#${lng}#${type}#${desc.slice(0,80)}`;
  preview.classList.remove('hidden');
}

// ════════════════════════════════════════════════════
// 15. AI VALIDATION
// ════════════════════════════════════════════════════
function runAIValidation(image, description) {
  if (!image || !description || description.length < 10) return 'fake';
  const spam = ['test','abc','xxx','fake','dummy','sample','asdf'];
  if (spam.includes(description.trim().toLowerCase())) return 'fake';
  if (Math.random() < 0.08) return 'fake'; // 8% random flag
  return 'valid';
}

// ════════════════════════════════════════════════════
// 16. DUPLICATE DETECTION
// ════════════════════════════════════════════════════
function haversine(lat1,lng1,lat2,lng2) {
  const R = 6371000, dL = (lat2-lat1)*Math.PI/180, dG = (lng2-lng1)*Math.PI/180;
  const a = Math.sin(dL/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dG/2)**2;
  return R*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
}

function findDuplicate(lat, lng, type) {
  if (!lat || !lng) return null;
  return getReports().find(r =>
    r.lat && r.lng && r.type === type && r.status !== 'Completed' &&
    haversine(lat,lng,r.lat,r.lng) <= 100
  ) || null;
}

// ════════════════════════════════════════════════════
// 17. REWARDS
// ════════════════════════════════════════════════════
const POINTS = { valid:10, verified:20, upvote:5, comment:2, fake:-15, duplicate:0 };

function addPoints(amount) {
  const users = getUsers(), s = getSession();
  const idx   = users.findIndex(u => u.email === s.email);
  if (idx === -1) return;
  users[idx].points = Math.max(0, (users[idx].points||0) + amount);
  saveUsers(users); refreshSession(); updateNavUser();
}

function getLevel(pts) {
  if (pts >= 300) return { icon:'🦸', label:'City Hero' };
  if (pts >= 150) return { icon:'🛡️', label:'Road Guardian' };
  if (pts >= 50)  return { icon:'🏙️', label:'Active Citizen' };
  return                 { icon:'🌱', label:'Beginner' };
}

function ptsToNextLevel(pts) {
  if (pts >= 300) return { next:300, label:'Max level reached 🎉' };
  if (pts >= 150) return { next:300, label:`${300-pts} pts to City Hero` };
  if (pts >= 50)  return { next:150, label:`${150-pts} pts to Road Guardian` };
  return                 { next:50,  label:`${50-pts}  pts to Active Citizen` };
}

// ════════════════════════════════════════════════════
// 18. REPORT SUBMISSION
// ════════════════════════════════════════════════════
document.getElementById('reportForm').addEventListener('submit', handleReportSubmit);

async function handleReportSubmit(e) {
  e.preventDefault();
  clearRepUI();

  const desc     = document.getElementById('repDesc').value.trim();
  const type     = document.querySelector('input[name="issueType"]:checked')?.value;
  const severity = document.querySelector('input[name="severity"]:checked')?.value;
  const address  = document.getElementById('repAddress').value.trim();
  const rawTags  = document.getElementById('repTags').value.trim();
  const tags     = rawTags ? rawTags.split(',').map(t=>t.trim()).filter(Boolean) : [];
  const btn      = document.getElementById('repSubmitBtn');
  const lbl      = document.getElementById('repSubmitLabel');

  if (!selectedImage) { showRepError('⚠️ Please upload a photo.'); return; }
  if (!desc || desc.length < 10) { showRepError('⚠️ Description must be at least 10 characters.'); return; }

  lbl.textContent = '📡 Getting location…'; btn.disabled = true;

  if (!gpsLat || !gpsLng) {
    try { const p = await getLocPromise(); gpsLat=p.lat; gpsLng=p.lng; }
    catch { gpsLat=null; gpsLng=null; }
  }

  lbl.textContent = '🤖 AI Checking…';
  await sleep(600); // simulate API delay
  const aiResult = runAIValidation(selectedImage, desc);

  const aiEl = document.getElementById('aiStatus');
  aiEl.classList.remove('hidden');
  aiEl.className  = 'ai-status ' + (aiResult === 'valid' ? 'valid' : 'fake');
  aiEl.textContent= aiResult === 'valid'
    ? '✅ Valid Report – AI confirmed this looks genuine.'
    : '❌ Possible Fake – AI flagged this report.';

  // Duplicate check
  const dup = findDuplicate(gpsLat, gpsLng, type);
  if (dup && aiResult === 'valid') {
    pendingDupId = dup.id;
    const dist   = Math.round(haversine(gpsLat,gpsLng,dup.lat,dup.lng));
    document.getElementById('upvoteMsg').textContent =
      `A "${type}" was already reported ${dist}m away. Upvote it instead?`;
    document.getElementById('upvoteModal').classList.remove('hidden');
    lbl.textContent='🚀 Submit Report'; btn.disabled=false;
    return;
  }

  const user   = getSession();
  const report = {
    id:            Date.now(),
    reporterEmail: user.email,
    reporterName:  user.name,
    image:         selectedImage,
    type, severity, description: desc, address, tags,
    lat: gpsLat, lng: gpsLng,
    timestamp:  new Date().toISOString(),
    status:     'Pending',
    aiResult,
    upvotes:    0,
    comments:   []
  };

  const reports = getReports(); reports.unshift(report); saveReports(reports);

  if (aiResult === 'valid') {
    addPoints(POINTS.valid);
    showToast(`🎉 Report submitted! +${POINTS.valid} pts`, 'success');
    addNotif(`Your report on "${type}" was submitted successfully.`, 'success');
  } else {
    addPoints(POINTS.fake);
    showToast(`⚠️ Report flagged as fake. ${POINTS.fake} pts`, 'error');
    addNotif(`A report was flagged as fake. Points deducted.`, 'error');
  }

  if (document.getElementById('offlineMode').checked) {
    const sms = JSON.parse(localStorage.getItem('fmr_sms')||'[]');
    sms.push({ text: document.getElementById('smsPreview').textContent, time:new Date().toISOString() });
    localStorage.setItem('fmr_sms', JSON.stringify(sms));
  }

  resetReportForm();
  lbl.textContent='🚀 Submit Report'; btn.disabled=false;
}

function getLocPromise() {
  return new Promise((res,rej) =>
    navigator.geolocation.getCurrentPosition(
      p => res({ lat:p.coords.latitude, lng:p.coords.longitude }),
      e => rej(e), { timeout:8000 }
    )
  );
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function resetReportForm() {
  document.getElementById('reportForm').reset();
  selectedImage=null; gpsLat=null; gpsLng=null;
  document.getElementById('imgPreview').classList.add('hidden');
  document.getElementById('imgPreview').src='';
  document.getElementById('uploadPlaceholder').classList.remove('hidden');
  document.getElementById('removeImg').classList.add('hidden');
  document.getElementById('locDisplay').classList.remove('located');
  document.getElementById('locText').textContent='Not detected';
  document.getElementById('smsPreview').classList.add('hidden');
  document.getElementById('descLen').textContent='0';
}

function clearRepUI() {
  ['repError','aiStatus','dupWarning'].forEach(id =>
    document.getElementById(id).classList.add('hidden')
  );
}
function showRepError(msg) {
  const el = document.getElementById('repError');
  el.textContent=msg; el.classList.remove('hidden');
  document.getElementById('repSubmitBtn').disabled=false;
  document.getElementById('repSubmitLabel').textContent='🚀 Submit Report';
}

// Upvote modal
document.getElementById('btnUpvote').addEventListener('click', () => {
  if (!pendingDupId) return;
  const reports = getReports(), idx=reports.findIndex(r=>r.id===pendingDupId);
  if (idx!==-1) { reports[idx].upvotes=(reports[idx].upvotes||0)+1; saveReports(reports); }
  addPoints(POINTS.upvote);
  showToast(`👍 Upvoted! +${POINTS.upvote} pts`,'success');
  closeUpvoteModal(); resetReportForm(); clearRepUI();
  document.getElementById('repSubmitLabel').textContent='🚀 Submit Report';
  document.getElementById('repSubmitBtn').disabled=false;
});
function closeUpvoteModal() {
  document.getElementById('upvoteModal').classList.add('hidden');
  pendingDupId=null;
}

// ════════════════════════════════════════════════════
// 19. REPORT DETAIL MODAL
// ════════════════════════════════════════════════════
function openDetailModal(id) {
  const reports = getReports();
  const r       = reports.find(r => r.id === id);
  if (!r) return;
  openReportId = id;

  const date    = new Date(r.timestamp).toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'});
  const imgHTML = r.image ? `<img class="detail-img" src="${r.image}" alt="report" />` : '';
  const address = r.address ? `<span>🏠 ${escHTML(r.address)}</span>` : '';
  const coords  = r.lat ? `<span>📍 ${r.lat.toFixed(4)}, ${r.lng.toFixed(4)}</span>` : '';
  const tagsHTML= (r.tags||[]).length
    ? `<div class="rc-tags">${r.tags.map(t=>`<span class="tag">#${escHTML(t)}</span>`).join('')}</div>`:'';

  document.getElementById('detailContent').innerHTML = `
    ${imgHTML}
    <div class="rc-top" style="margin-bottom:8px">
      <span class="rc-type">${escHTML(r.type)}</span>
      <span class="severity-tag sev-${r.severity}">${r.severity}</span>
      <span class="status-badge st-${r.status.replace(/ /g,'-')}">${r.status}</span>
      <span class="${r.aiResult==='valid'?'ai-valid':'ai-fake'}">${r.aiResult==='valid'?'✅ Valid':'❌ Fake'}</span>
    </div>
    ${tagsHTML}
    <p class="detail-desc">${escHTML(r.description)}</p>
    <div class="detail-meta">
      ${address}${coords}
      <span>🕒 ${date}</span>
      <span>👤 ${escHTML(r.reporterName)}</span>
      <span>👍 ${r.upvotes||0}</span>
    </div>
  `;

  renderComments(r.comments || []);
  document.getElementById('commentInput').value = '';
  document.getElementById('detailModal').classList.remove('hidden');
}

function closeDetailModal() {
  document.getElementById('detailModal').classList.add('hidden');
  openReportId = null;
}

function renderComments(comments) {
  const el = document.getElementById('detailComments');
  if (!comments.length) {
    el.innerHTML = '<p style="color:var(--muted);font-size:.82rem;padding:4px 0">No comments yet. Be first!</p>'; return;
  }
  el.innerHTML = comments.map(c => `
    <div class="comment-item">
      <div class="comment-author">${escHTML(c.author)} · ${new Date(c.time).toLocaleDateString('en-IN',{day:'numeric',month:'short'})}</div>
      ${escHTML(c.text)}
    </div>`).join('');
  el.scrollTop = el.scrollHeight;
}

function submitComment() {
  const input = document.getElementById('commentInput');
  const text  = input.value.trim();
  if (!text || !openReportId) return;

  const user    = getSession();
  const reports = getReports();
  const idx     = reports.findIndex(r => r.id === openReportId);
  if (idx === -1) return;

  if (!reports[idx].comments) reports[idx].comments = [];
  reports[idx].comments.push({ author:user.name, text, time:new Date().toISOString() });
  saveReports(reports);

  addPoints(POINTS.comment);
  input.value = '';
  renderComments(reports[idx].comments);
  showToast(`💬 Comment posted! +${POINTS.comment} pts`,'success');
}

// Allow Enter key in comment box
document.getElementById('commentInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') submitComment();
});

// ════════════════════════════════════════════════════
// 20. MAP VIEW
// ════════════════════════════════════════════════════
function renderMapView() {
  if (!map) {
    map = L.map('map', { center:[20.5937,78.9629], zoom:5 });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:'© <a href="https://openstreetmap.org">OpenStreetMap</a>', maxZoom:19
    }).addTo(map);
  }
}

function plotMapMarkers(reports) {
  mapMarkers.forEach(m => map.removeLayer(m));
  mapMarkers = [];
  const valid = reports.filter(r => r.lat && r.lng);
  if (!valid.length) return;
  const bounds = [];
  valid.forEach(r => {
    const colour = r.severity==='Critical'?'#ff0000':r.status==='Completed'?'#22c55e':r.status==='In Progress'?'#3b82f6':'#f59e0b';
    const icon   = L.divIcon({
      html:`<div style="width:24px;height:24px;border-radius:50% 50% 50% 0;background:${colour};border:2px solid #fff;transform:rotate(-45deg);box-shadow:0 2px 8px rgba(0,0,0,.4)"></div>`,
      className:'',iconSize:[24,24],iconAnchor:[12,24],popupAnchor:[0,-24]
    });
    const imgPop  = r.image ? `<img src="${r.image}" style="width:100%;height:90px;object-fit:cover;border-radius:6px;margin-bottom:7px" />` : '';
    const marker  = L.marker([r.lat,r.lng],{icon}).bindPopup(`
      <div style="font-family:'Outfit',sans-serif;max-width:210px">
        ${imgPop}
        <b>${r.type}</b> – ${r.severity}<br/>
        <span style="font-size:.78rem;color:#666">${escHTML(r.description.slice(0,90))}${r.description.length>90?'…':''}</span><br/>
        <span style="font-size:.72rem">📌 ${r.status} · 👍 ${r.upvotes||0}</span>
      </div>`);
    marker.addTo(map); mapMarkers.push(marker); bounds.push([r.lat,r.lng]);
  });
  if (bounds.length) map.fitBounds(bounds,{padding:[40,40],maxZoom:14});
}

function applyFilters() {
  const type     = document.getElementById('filterType')?.value     || '';
  const status   = document.getElementById('filterStatus')?.value   || '';
  const severity = document.getElementById('filterSeverity')?.value || '';
  const search   = document.getElementById('searchInput')?.value.toLowerCase() || '';

  const filtered = getReports().filter(r =>
    (!type     || r.type     === type)     &&
    (!status   || r.status   === status)   &&
    (!severity || r.severity === severity) &&
    (!search   || r.description.toLowerCase().includes(search) ||
                  r.type.toLowerCase().includes(search) ||
                  r.reporterName.toLowerCase().includes(search) ||
                  (r.tags||[]).some(t=>t.toLowerCase().includes(search)))
  );

  const fcEl = document.getElementById('filteredCount');
  if (fcEl) fcEl.textContent = filtered.length;
  if (map)  plotMapMarkers(filtered);
  renderReportCards(filtered, 'allReportsList', false);
}

function resetFilters() {
  ['filterType','filterStatus','filterSeverity'].forEach(id => { const el=document.getElementById(id); if(el) el.value=''; });
  const si = document.getElementById('searchInput'); if(si) si.value='';
  applyFilters();
}

// ════════════════════════════════════════════════════
// 21. EXPORT CSV
// ════════════════════════════════════════════════════
function exportCSV() {
  const reports = getReports();
  if (!reports.length) { showToast('No reports to export.','info'); return; }

  const headers = ['ID','Reporter','Type','Severity','Description','Status','AI Result','Lat','Lng','Address','Tags','Timestamp'];
  const rows    = reports.map(r => [
    r.id, r.reporterName, r.type, r.severity,
    `"${(r.description||'').replace(/"/g,'""')}"`,
    r.status, r.aiResult,
    r.lat||'', r.lng||'',
    `"${(r.address||'').replace(/"/g,'""')}"`,
    (r.tags||[]).join('|'),
    r.timestamp
  ]);

  const csv   = [headers, ...rows].map(r => r.join(',')).join('\n');
  const blob  = new Blob([csv], { type:'text/csv' });
  const url   = URL.createObjectURL(blob);
  const a     = document.createElement('a');
  a.href      = url;
  a.download  = `fixmyroad_reports_${Date.now()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('✅ CSV exported!','success');
}

// ════════════════════════════════════════════════════
// 22. ANALYTICS
// ════════════════════════════════════════════════════
function renderAnalytics() {
  const reports = getReports();

  // Top-level stats
  const statsEl = document.getElementById('analyticsStats');
  const valid   = reports.filter(r=>r.aiResult==='valid').length;
  const fakes   = reports.filter(r=>r.aiResult==='fake').length;
  const total   = reports.length;
  const upvotes = reports.reduce((s,r)=>s+(r.upvotes||0),0);
  const comments= reports.reduce((s,r)=>s+(r.comments?.length||0),0);

  statsEl.innerHTML=`
    <div class="stat-card"><div class="stat-icon">📊</div><div class="stat-num">${total}</div><div class="stat-label">Total Reports</div></div>
    <div class="stat-card"><div class="stat-icon">✅</div><div class="stat-num">${valid}</div><div class="stat-label">Valid</div></div>
    <div class="stat-card"><div class="stat-icon">❌</div><div class="stat-num">${fakes}</div><div class="stat-label">Fake</div></div>
    <div class="stat-card"><div class="stat-icon">👍</div><div class="stat-num">${upvotes}</div><div class="stat-label">Total Upvotes</div></div>
    <div class="stat-card"><div class="stat-icon">💬</div><div class="stat-num">${comments}</div><div class="stat-label">Comments</div></div>
  `;

  // Charts
  const types    = ['Pothole','Water Logging','Road Crack','Garbage','Streetlight Issue','Footpath Damage','Other'];
  const statuses = ['Pending','In Progress','Completed'];
  const severities=['Low','Medium','High','Critical'];

  renderBarChart('chartByType', types.map(t=>({ label:t, val:reports.filter(r=>r.type===t).length })));
  renderBarChart('chartByStatus', statuses.map(s=>({ label:s, val:reports.filter(r=>r.status===s).length })));
  renderBarChart('chartBySeverity', severities.map(s=>({ label:s, val:reports.filter(r=>r.severity===s).length })));

  // Activity last 7 days
  const today = new Date(); today.setHours(0,0,0,0);
  const days  = Array.from({length:7},(_,i)=>{
    const d = new Date(today); d.setDate(d.getDate()-6+i);
    return { label:d.toLocaleDateString('en-IN',{day:'numeric',month:'short'}), date:d };
  });
  const activity = days.map(d=>({
    label:d.label,
    val: reports.filter(r=>{
      const rd=new Date(r.timestamp); rd.setHours(0,0,0,0);
      return rd.getTime()===d.date.getTime();
    }).length
  }));
  renderBarChart('chartActivity', activity);
}

function renderBarChart(containerId, data) {
  const el  = document.getElementById(containerId);
  const max = Math.max(...data.map(d=>d.val), 1);
  el.innerHTML = data.map(d => `
    <div class="bar-row">
      <div class="bar-label" title="${escHTML(d.label)}">${escHTML(d.label)}</div>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.round((d.val/max)*100)}%"></div></div>
      <div class="bar-val">${d.val}</div>
    </div>`).join('');
}

// ════════════════════════════════════════════════════
// 23. LEADERBOARD
// ════════════════════════════════════════════════════
function renderLeaderboard() {
  const users   = getUsers().sort((a,b)=>(b.points||0)-(a.points||0));
  const session = getSession();
  const medals  = ['🥇','🥈','🥉'];
  const el      = document.getElementById('leaderboardList');
  if (!users.length) { el.innerHTML='<p class="empty-state">No users yet.</p>'; return; }
  el.innerHTML = users.map((u,i)=>{
    const { icon,label } = getLevel(u.points||0);
    const isMe           = u.email === session.email;
    return `
    <div class="lb-item ${i<3?'top-'+(i+1):''}" style="${isMe?'border-color:var(--accent2)':''}">
      <div class="lb-rank">${i<3?medals[i]:'#'+(i+1)}</div>
      <div class="lb-avatar">${u.name.charAt(0).toUpperCase()}</div>
      <div class="lb-info">
        <div class="lb-name">${escHTML(u.name)}${isMe?' (You)':''}</div>
        <div class="lb-level">${label}</div>
      </div>
      <div style="font-size:1.2rem">${icon}</div>
      <div class="lb-pts">${u.points||0} pts</div>
    </div>`;
  }).join('');
}

// ════════════════════════════════════════════════════
// 24. PROFILE
// ════════════════════════════════════════════════════
function renderProfile() {
  refreshSession();
  const user    = getSession();
  const reports = getReports();
  const users   = getUsers().sort((a,b)=>(b.points||0)-(a.points||0));
  const rank    = users.findIndex(u=>u.email===user.email)+1;

  const { icon,label } = getLevel(user.points);
  const { next,label:nextLabel } = ptsToNextLevel(user.points);
  const prog = Math.min(100,Math.round((user.points/next)*100));

  document.getElementById('profileAvatar').textContent   = user.name.charAt(0).toUpperCase();
  document.getElementById('profileName').textContent     = user.name;
  document.getElementById('profileEmail').textContent    = user.email;
  document.getElementById('profilePhone').textContent    = user.phone ? '📞 '+user.phone : '';
  document.getElementById('profileBadge').textContent    = icon;
  document.getElementById('profileLevel').textContent    = label;
  document.getElementById('profilePts').textContent      = user.points+' pts';
  document.getElementById('profileProgress').style.width = prog+'%';
  document.getElementById('progressLabel').textContent   = nextLabel;
  document.getElementById('profileJoined').textContent   = '📅 Joined '+new Date(user.joined).toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'});

  const myReports = reports.filter(r=>r.reporterEmail===user.email);
  document.getElementById('myReportCount').textContent = myReports.length;
  document.getElementById('myValidCount').textContent  = myReports.filter(r=>r.aiResult==='valid').length;
  document.getElementById('myUpvotes').textContent     = myReports.reduce((s,r)=>s+(r.upvotes||0),0);
  document.getElementById('myRank').textContent        = rank?'#'+rank:'–';

  const delAllBtn = document.getElementById('deleteAllBtn');
  if (delAllBtn) delAllBtn.style.display = myReports.length ? '' : 'none';

  renderReportCards(myReports, 'myReportsList', true);
}

// Name editing
function enableNameEdit() {
  document.getElementById('nameEditInput').value = document.getElementById('profileName').textContent;
  document.getElementById('nameEditInput').classList.remove('hidden');
  document.getElementById('nameEditBtns').classList.remove('hidden');
  document.getElementById('nameEditBtns').style.display='flex';
}
function saveName() {
  const newName = document.getElementById('nameEditInput').value.trim();
  if (!newName) return;
  const users = getUsers(), s = getSession();
  const idx   = users.findIndex(u=>u.email===s.email);
  if (idx===-1) return;
  users[idx].name = newName; saveUsers(users); refreshSession(); updateNavUser();
  cancelNameEdit(); renderProfile(); showToast('✅ Name updated!','success');
}
function cancelNameEdit() {
  document.getElementById('nameEditInput').classList.add('hidden');
  document.getElementById('nameEditBtns').classList.add('hidden');
}

// ════════════════════════════════════════════════════
// 25. ADMIN PANEL
// ════════════════════════════════════════════════════
function switchAdminTab(tab) {
  document.getElementById('adminReportsPanel').classList.toggle('hidden', tab!=='reports');
  document.getElementById('adminUsersPanel').classList.toggle('hidden',   tab!=='users');
  document.getElementById('atReports').classList.toggle('active', tab==='reports');
  document.getElementById('atUsers').classList.toggle('active',   tab==='users');
  if (tab==='users') renderAdminUsers();
}

function renderAdmin() {
  const reports    = getReports();
  const filterSt   = document.getElementById('adminFilterStatus')?.value || '';
  const filterAI   = document.getElementById('adminFilterAI')?.value     || '';

  const filtered   = reports.filter(r=>
    (!filterSt || r.status   === filterSt) &&
    (!filterAI || r.aiResult === filterAI)
  );

  // Stats
  const statsEl = document.getElementById('adminStats');
  statsEl.innerHTML=`
    <div class="stat-card"><div class="stat-icon">📊</div><div class="stat-num">${reports.length}</div><div class="stat-label">Total</div></div>
    <div class="stat-card"><div class="stat-icon">⏳</div><div class="stat-num">${reports.filter(r=>r.status==='Pending').length}</div><div class="stat-label">Pending</div></div>
    <div class="stat-card"><div class="stat-icon">⚡</div><div class="stat-num">${reports.filter(r=>r.status==='In Progress').length}</div><div class="stat-label">In Progress</div></div>
    <div class="stat-card"><div class="stat-icon">✅</div><div class="stat-num">${reports.filter(r=>r.status==='Completed').length}</div><div class="stat-label">Completed</div></div>
    <div class="stat-card"><div class="stat-icon">🤖</div><div class="stat-num">${reports.filter(r=>r.aiResult==='fake').length}</div><div class="stat-label">Fake</div></div>
  `;

  const tbody = document.getElementById('adminTableBody');
  if (!filtered.length) {
    tbody.innerHTML='<tr><td colspan="8" style="text-align:center;padding:28px;color:var(--muted)">No reports found.</td></tr>';
    return;
  }
  tbody.innerHTML = filtered.map(r=>`
    <tr>
      <td>${r.image?`<img class="admin-thumb" src="${r.image}" />`:`<div class="admin-thumb-ph">${typeEmoji(r.type)}</div>`}</td>
      <td style="white-space:nowrap">${escHTML(r.reporterName)}</td>
      <td><span class="rc-type">${r.type}</span></td>
      <td><div class="admin-desc">${escHTML(r.description)}</div></td>
      <td style="font-size:.75rem;white-space:nowrap">${r.lat?r.lat.toFixed(3)+', '+r.lng.toFixed(3):'N/A'}</td>
      <td><span class="${r.aiResult==='valid'?'ai-valid':'ai-fake'}">${r.aiResult==='valid'?'✅':'❌'}</span></td>
      <td>
        <select class="status-select" onchange="adminChangeStatus(${r.id},this.value)">
          <option ${r.status==='Pending'?'selected':''}>Pending</option>
          <option ${r.status==='In Progress'?'selected':''}>In Progress</option>
          <option ${r.status==='Completed'?'selected':''}>Completed</option>
        </select>
      </td>
      <td>
        <div class="admin-actions">
          <button class="btn-approve" onclick="adminApprove(${r.id})">✅</button>
          <button class="btn-reject"  onclick="adminReject(${r.id})">❌</button>
          <button class="btn-delete"  onclick="confirmDelete(${r.id},'report')">🗑️</button>
        </div>
      </td>
    </tr>`).join('');
}

function renderAdminUsers() {
  const users   = getUsers().sort((a,b)=>(b.points||0)-(a.points||0));
  const session = getSession();
  const reports = getReports();
  const tbody   = document.getElementById('adminUsersBody');
  tbody.innerHTML = users.map(u=>{
    const cnt      = reports.filter(r=>r.reporterEmail===u.email).length;
    const { icon,label } = getLevel(u.points||0);
    const isSelf   = u.email===session.email;
    return `<tr>
      <td><div style="width:36px;height:36px;border-radius:50%;background:var(--accent);color:#000;font-weight:700;display:flex;align-items:center;justify-content:center">${u.name.charAt(0).toUpperCase()}</div></td>
      <td>${escHTML(u.name)}</td>
      <td style="font-size:.78rem">${u.email}</td>
      <td style="font-size:.78rem">${u.phone||'–'}</td>
      <td><span class="rc-type">${u.role}</span></td>
      <td>${u.points||0}</td>
      <td>${icon} ${label}</td>
      <td>
        <div class="admin-actions">
          <span style="font-size:.75rem;color:var(--muted)">${cnt} reports</span>
          ${!isSelf?`<button class="btn-delete" onclick="confirmDelete('${u.email}','user')">🗑️</button>`:'<span style="font-size:.7rem;color:var(--muted)">(you)</span>'}
        </div>
      </td>
    </tr>`;
  }).join('');
}

function adminChangeStatus(id, status) {
  const reports = getReports(), idx=reports.findIndex(r=>r.id===id);
  if (idx===-1) return;
  reports[idx].status = status;
  if (status==='Completed' && reports[idx].aiResult==='valid') {
    const users=getUsers(), uidx=users.findIndex(u=>u.email===reports[idx].reporterEmail);
    if (uidx!==-1){ users[uidx].points=(users[uidx].points||0)+POINTS.verified; saveUsers(users); refreshSession(); updateNavUser(); }
    addNotif(`Report by ${reports[idx].reporterName} marked Completed. +${POINTS.verified} pts awarded.`,'success');
    showToast(`+${POINTS.verified} pts awarded to ${reports[idx].reporterName}`,'success');
  }
  saveReports(reports); renderAdmin();
}
function adminApprove(id){ adminChangeStatus(id,'Completed'); }
function adminReject(id) {
  const reports=getReports(), idx=reports.findIndex(r=>r.id===id);
  if (idx===-1) return;
  reports[idx].aiResult='fake';
  const users=getUsers(), uidx=users.findIndex(u=>u.email===reports[idx].reporterEmail);
  if (uidx!==-1){ users[uidx].points=Math.max(0,(users[uidx].points||0)+POINTS.fake); saveUsers(users); refreshSession(); updateNavUser(); }
  saveReports(reports); showToast('Report rejected.','error'); renderAdmin();
}

// ════════════════════════════════════════════════════
// 26. TOAST
// ════════════════════════════════════════════════════
let toastTimer=null;
function showToast(msg, type='info'){
  const el=document.getElementById('toast');
  el.textContent=msg; el.className=`toast ${type}`; el.classList.remove('hidden');
  if(toastTimer) clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.classList.add('hidden'),3500);
}

// ════════════════════════════════════════════════════
// 27. UTILITIES
// ════════════════════════════════════════════════════
function escHTML(str){
  const d=document.createElement('div'); d.textContent=str||''; return d.innerHTML;
}

// Close notif panel when clicking outside
document.addEventListener('click', e => {
  const wrap  = document.getElementById('notifBell')?.closest('.notif-wrap');
  const panel = document.getElementById('notifPanel');
  if (wrap && !wrap.contains(e.target) && panel) panel.classList.add('hidden');
});

// ════════════════════════════════════════════════════
// 28. INIT
// ════════════════════════════════════════════════════
(function init(){
  applyStoredTheme();
  seedAdminUser();
  const session=getSession();
  if (session) bootApp();
})();
