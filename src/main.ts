import './styles.css';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore, collection, doc, getDoc, getDocs, setDoc, query, where, serverTimestamp, writeBatch } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

// Must match firestore.rules.txt. Real protection is enforced by the rules, not this UI check.
const ADMIN_EMAIL = 'omanadeveloper@gmail.com';
const firebaseConfig = {
  apiKey: 'AIzaSyBG9LG3_53YSYSMCAGM-0GT56uc_-yYLOk',
  authDomain: 'comrade-studio.firebaseapp.com',
  projectId: 'comrade-studio',
  appId: '1:879976450673:web:3ab1845cf87e91450529d0',
};
const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const S: any = { ready: false, user: null, profile: null, admin: false, tests: [], access: {}, reqs: [], users: [], view: 'tests', q: '', f: 'all', cat: '', loading: false };
const esc = (v: any) => String(v ?? '').replace(/[&<>"']/g, (c: string) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const root = document.documentElement;
function setTheme(t: string) { root.dataset.theme = t; try { localStorage.setItem('cs-theme', t); } catch {} }
let saved = ''; try { saved = localStorage.getItem('cs-theme') || ''; } catch {}
root.dataset.theme = saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

const P: Record<string, string> = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', moon: '<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', plus: '<path d="M12 5v14M5 12h14"/>',
};
const ic = (n: string) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
const LBL: any = { approved: 'Approved', pending: 'Pending review', rejected: 'Rejected', none: 'Not requested' };
const badge = (s: string) => `<span class="badge ${esc(s)}">${esc(LBL[s] || s)}</span>`;
const fmt = (t: any) => (t?.toDate ? t.toDate().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'just now');
const empty = (i: string, h: string, p: string) => `<div class="empty">${ic(i)}<h3>${esc(h)}</h3><p>${esc(p)}</p></div>`;

function toast(m: string, bad = false) {
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = m;
  $('#toasts').append(t); setTimeout(() => t.remove(), bad ? 7000 : 4000);
}
function fail(e: any) {
  console.error(e); const c = e?.code || '';
  toast(c.includes('permission-denied') ? 'You do not have permission to do that. If you were just approved, refresh the page.'
    : c.includes('unauthorized-domain') ? 'This website is not an authorized Firebase sign-in domain.'
    : c.includes('popup-blocked') ? 'Your browser blocked the sign-in popup. Allow popups and try again.'
    : c.includes('popup-closed') || c.includes('cancelled') ? 'Sign-in was cancelled.'
    : e?.message || 'Something went wrong. Please try again.', true);
}
const dlg = $('#dlg') as HTMLDialogElement;
function modal(h: string) { dlg.returnValue = ''; dlg.onclose = null; dlg.innerHTML = h; if (!dlg.open) dlg.showModal(); }
const closeModal = () => dlg.open && dlg.close();
function confirmBox(title: string, body: string, ok: string, danger = false): Promise<boolean> {
  return new Promise(res => {
    modal(`<form method="dialog" class="dlg-body"><h3>${esc(title)}</h3><p class="muted">${esc(body)}</p><div class="dlg-actions"><button class="btn" value="no">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" value="yes">${esc(ok)}</button></div></form>`);
    dlg.onclose = () => res(dlg.returnValue === 'yes');
  });
}

async function loadAll() {
  S.loading = true; render();
  try {
    const tq = S.admin ? collection(db, 'tests') : query(collection(db, 'tests'), where('hidden', '==', false));
    const [ts, ac] = await Promise.all([getDocs(tq), getDocs(collection(db, 'users', S.user.uid, 'access'))]);
    S.tests = ts.docs.map((d: any) => ({ id: d.id, ...d.data() })).sort((a: any, b: any) => String(a.title).localeCompare(String(b.title)));
    S.access = {}; ac.forEach((d: any) => (S.access[d.id] = d.data().status));
    if (S.admin) {
      const [rq, us] = await Promise.all([getDocs(collection(db, 'requests')), getDocs(collection(db, 'users'))]);
      S.reqs = rq.docs.map((d: any) => ({ id: d.id, ...d.data() })).sort((a: any, b: any) => (b.requestedAt?.seconds || 0) - (a.requestedAt?.seconds || 0));
      S.users = us.docs.map((d: any) => ({ id: d.id, ...d.data() }));
    }
  } catch (e) { fail(e); }
  S.loading = false; render();
}

// ---------- views ----------
function topbar() {
  const pend = S.reqs.filter((r: any) => r.status === 'pending').length;
  const nav = !S.user ? [] : S.admin ? [['overview', 'Overview'], ['atests', 'Tests'], ['requests', 'Requests' + (pend ? ` (${pend})` : '')], ['students', 'Students']] : [['tests', 'Tests']];
  const name = S.profile?.name || S.user?.displayName || 'Profile';
  return `<header class="top"><div class="bar"><div class="brand"><span class="logo">CS</span>Comrade Studio</div>
  <nav aria-label="Main">${nav.map(([id, l]) => `<button class="tab${S.view === id ? ' on' : ''}" data-act="nav" data-id="${id}">${esc(l)}</button>`).join('')}</nav><div class="sp"></div>
  <button class="btn icon" data-act="theme" aria-label="Toggle dark mode">${ic(root.dataset.theme === 'dark' ? 'sun' : 'moon')}</button>
  ${S.user ? `<button class="btn" data-act="profile" aria-label="Edit profile"><span id="nm">${esc(name)}</span></button><button class="btn icon" data-act="signout" aria-label="Sign out">${ic('out')}</button>` : `<button class="btn primary" data-act="signin">Sign in with Google</button>`}</div></header>`;
}
const landing = () => `<main class="wrap"><section class="hero"><h1>Practice MCQ tests, with approved access.</h1><p>Sign in with Google, request the tests you need, and start as soon as your teacher approves.</p><button class="btn primary" data-act="signin">Sign in with Google</button></section>
<section class="feats"><div class="feat"><span class="ico">${ic('search')}</span><h3>Browse the library</h3><p>See every published test with its category and description.</p></div><div class="feat"><span class="ico">${ic('clock')}</span><h3>Request access</h3><p>Send a request and track whether it is pending, approved or rejected.</p></div><div class="feat"><span class="ico">${ic('lock')}</span><h3>Secure by design</h3><p>Test content only unlocks for approved students and runs in a sandbox.</p></div></section></main>`;
const ph = (t: string, s: string, r = '') => `<div class="ph"><div><h1>${esc(t)}</h1><p class="muted">${esc(s)}</p></div><div>${r}</div></div>`;
const stat = (l: string, v: any, s = '') => `<div class="stat"><b>${esc(v)}</b><span>${esc(l)}${s ? ' · ' + esc(s) : ''}</span></div>`;
const tools = (opts: [string, string][], extra = '') => `<div class="tools"><label class="field">${ic('search')}<input id="q" type="search" placeholder="Search…" aria-label="Search" value="${esc(S.q)}"></label>${opts.length ? `<select id="flt" aria-label="Filter">${opts.map(([v, l]) => `<option value="${v}"${S.f === v ? ' selected' : ''}>${l}</option>`).join('')}</select>` : ''}${extra}</div>`;
const skeleton = () => `<div class="grid"><div class="card skel"></div><div class="card skel"></div><div class="card skel"></div></div>`;

function card(t: any) {
  const s = S.access[t.id] || 'none', id = esc(t.id);
  const act = S.admin ? `<button class="btn primary" data-act="open" data-id="${id}">Preview</button>`
    : s === 'approved' ? `<button class="btn primary" data-act="open" data-id="${id}">Start test</button>`
    : s === 'pending' ? `<button class="btn" disabled>${ic('clock')} Awaiting approval</button>`
    : `<button class="btn" data-act="req" data-id="${id}">${s === 'rejected' ? 'Request again' : 'Request access'}</button>`;
  return `<article class="card"><div class="row"><span class="ico">${ic(s === 'approved' || S.admin ? 'file' : 'lock')}</span>${S.admin ? '' : badge(s)}</div>${t.category ? `<span class="chip">${esc(t.category)}</span>` : ''}<h3>${esc(t.title)}</h3><p class="muted">${esc(t.description || 'Interactive MCQ practice test')}</p>${act}</article>`;
}
function testGrid() {
  const q = S.q.toLowerCase();
  const l = S.tests.filter((t: any) => (S.f === 'all' || S.f === (S.access[t.id] || 'none')) && (!S.cat || t.category === S.cat) && `${t.title} ${t.description || ''} ${t.category || ''}`.toLowerCase().includes(q));
  return l.length ? `<div class="grid">${l.map(card).join('')}</div>` : S.tests.length ? empty('search', 'No tests match', 'Try a different search or filter.') : empty('file', 'No tests yet', 'Tests will appear here once the admin publishes them.');
}
const rrow = (r: any) => { const id = esc(r.id); return `<div class="item"><div class="grow"><strong>${esc(r.studentName)}</strong><span class="muted">${esc(r.email)} · ${esc(r.testTitle)} · ${fmt(r.requestedAt)}</span></div>${badge(r.status)}<div class="acts">${r.status !== 'approved' ? `<button class="btn sm primary" data-act="approve" data-id="${id}">Approve</button>` : ''}${r.status === 'pending' ? `<button class="btn sm" data-act="reject" data-id="${id}">Reject</button>` : ''}${r.status === 'approved' ? `<button class="btn sm danger" data-act="remove" data-id="${id}">Remove access</button>` : ''}</div></div>`; };
function reqList() {
  const q = S.q.toLowerCase();
  const l = S.reqs.filter((r: any) => (S.f === 'all' || r.status === S.f) && `${r.studentName} ${r.email} ${r.testTitle}`.toLowerCase().includes(q));
  return l.length ? `<div class="list">${l.map(rrow).join('')}</div>` : empty('clock', 'No requests found', 'Student access requests will show up here.');
}
function adminTests() {
  const q = S.q.toLowerCase(), l = S.tests.filter((t: any) => `${t.title} ${t.category || ''}`.toLowerCase().includes(q));
  return l.length ? `<div class="list">${l.map((t: any) => { const id = esc(t.id); return `<div class="item"><span class="ico">${ic('file')}</span><div class="grow"><strong>${esc(t.title)}</strong><span class="muted">${esc(t.category || 'Uncategorized')} · ${esc(t.description || 'No description')}</span></div><span class="badge ${t.hidden ? 'none' : 'approved'}">${t.hidden ? 'Hidden' : 'Visible'}</span><div class="acts"><button class="btn sm" data-act="open" data-id="${id}">Preview</button><button class="btn sm" data-act="edit" data-id="${id}">Edit</button><button class="btn sm" data-act="toggle" data-id="${id}">${t.hidden ? 'Show' : 'Hide'}</button><button class="btn sm danger" data-act="del" data-id="${id}">Delete</button></div></div>`; }).join('')}</div>` : empty('file', 'No tests found', 'Upload your first HTML test to get started.');
}
function stuList() {
  const q = S.q.toLowerCase(), l = S.users.filter((u: any) => `${u.name} ${u.email}`.toLowerCase().includes(q));
  return l.length ? `<div class="list">${l.map((u: any) => { const mine = S.reqs.filter((r: any) => r.uid === u.id); return `<div class="item"><div class="grow"><strong>${esc(u.name)}</strong><span class="muted">${esc(u.email)}</span></div><span class="badge approved">${mine.filter((r: any) => r.status === 'approved').length} approved</span><span class="badge pending">${mine.filter((r: any) => r.status === 'pending').length} pending</span></div>`; }).join('')}</div>` : empty('search', 'No students found', 'Students appear here after they sign in and save their name.');
}
function page() {
  const cnt = (s: string) => S.reqs.filter((r: any) => r.status === s).length;
  if (S.view === 'overview') {
    const p = S.reqs.filter((r: any) => r.status === 'pending').slice(0, 5);
    return ph('Overview', 'A live summary of your platform.') + `<div class="stats">${stat('Students', S.users.length)}${stat('Tests', S.tests.length, S.tests.filter((t: any) => t.hidden).length + ' hidden')}${stat('Pending requests', cnt('pending'))}${stat('Approved access', cnt('approved'))}</div><h2 style="font-size:18px;margin-bottom:12px">Needs your attention</h2>` + (p.length ? `<div class="list">${p.map(rrow).join('')}</div>` : empty('clock', 'All caught up', 'No requests are waiting for review.'));
  }
  if (S.view === 'atests') return ph('Tests', 'Upload and manage practice tests.', `<button class="btn primary" data-act="upload">${ic('plus')} Upload test</button>`) + tools([]) + `<div id="list">${adminTests()}</div>`;
  if (S.view === 'requests') return ph('Requests', 'Approve or reject access to tests.') + tools([['all', 'All statuses'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected']]) + `<div id="list">${reqList()}</div>`;
  if (S.view === 'students') return ph('Students', 'Everyone who has signed in and saved a name.') + tools([]) + `<div id="list">${stuList()}</div>`;
  const ac = S.tests.filter((t: any) => S.access[t.id] === 'approved').length, pe = S.tests.filter((t: any) => S.access[t.id] === 'pending').length;
  const cats = [...new Set(S.tests.map((t: any) => t.category).filter(Boolean))] as string[];
  const catSel = cats.length ? `<select id="cat" aria-label="Category"><option value="">All categories</option>${cats.map(c => `<option${S.cat === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>` : '';
  const first = String(S.profile?.name || S.user.displayName || '').split(' ')[0];
  return ph(first ? `Welcome back, ${first}` : 'Welcome', 'Pick a test and request access.') + `<div class="stats">${stat('Available tests', S.tests.length)}${stat('Approved', ac)}${stat('Pending', pe)}</div>` + tools([['all', 'All tests'], ['approved', 'Approved'], ['pending', 'Pending'], ['rejected', 'Rejected'], ['none', 'Not requested']], catSel) + `<div id="list">${testGrid()}</div>`;
}
const lists: any = { tests: testGrid, atests: adminTests, requests: reqList, students: stuList };
function fill() { const l = document.getElementById('list'); if (l) l.innerHTML = lists[S.view]?.() || ''; }
function render() {
  if (!S.ready) { $('#app').innerHTML = '<div class="boot"><div class="spin" role="status" aria-label="Loading"></div></div>'; return; }
  $('#app').innerHTML = topbar() + (!S.user ? landing() : `<main class="wrap">${S.loading ? skeleton() : page()}</main>`);
}

// ---------- actions ----------
function openProfile() {
  modal(`<form id="fName" class="dlg-body"><h3>Your profile</h3><p class="muted">The admin sees this name on your access requests.</p><label>Full name<input name="name" required minlength="2" maxlength="80" autocomplete="name" value="${esc(S.profile?.name || S.user.displayName || '')}"></label><p class="muted">${esc(S.user.email)}</p><div class="dlg-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save</button></div></form>`);
}
async function requestAccess(id: string) {
  if (!S.profile?.name?.trim()) { toast('Add your name first so the admin knows who you are.'); return openProfile(); }
  const t = S.tests.find((x: any) => x.id === id); if (!t) return;
  const data = { uid: S.user.uid, studentName: S.profile.name, email: S.user.email, testId: id, testTitle: t.title, status: 'pending', requestedAt: serverTimestamp() };
  const b = writeBatch(db);
  b.set(doc(db, 'users', S.user.uid, 'access', id), data); b.set(doc(db, 'requests', S.user.uid + '_' + id), data);
  await b.commit(); S.access[id] = 'pending'; render(); toast('Request sent. The admin will review it.');
}
function openIntro(id: string) {
  const t = S.tests.find((x: any) => x.id === id);
  modal(`<div class="dlg-body"><h3>${esc(t?.title)}</h3><p class="muted">${esc(t?.description || 'Interactive MCQ practice test')}</p><ul><li>Read each question carefully before answering.</li><li>You can exit at any time, but progress is not saved.</li><li>Never enter passwords or personal details in a test.</li></ul><div class="dlg-actions"><button class="btn" data-close>Cancel</button><button class="btn primary" data-act="start" data-id="${esc(id)}">Start test</button></div></div>`);
}
async function startTest(id: string) {
  closeModal();
  if (!S.admin && S.access[id] !== 'approved') throw Error('This test is not approved for your account.');
  const c = await getDoc(doc(db, 'testContent', id));
  if (!c.exists()) throw Error('Test content not found. Ask the admin to upload it again.');
  const r = document.createElement('div'); r.id = 'runner'; r.className = 'runner';
  r.innerHTML = `<div class="rbar"><strong>${esc(S.tests.find((t: any) => t.id === id)?.title)}</strong><button class="btn sm" data-act="exit">Exit test</button></div><iframe title="Interactive MCQ test" sandbox="allow-forms allow-scripts" referrerpolicy="no-referrer"></iframe>`;
  (r.querySelector('iframe') as HTMLIFrameElement).srcdoc = c.data().html;
  document.body.append(r); document.body.classList.add('lock');
}
function testForm(t: any) {
  const cats = [...new Set(S.tests.map((x: any) => x.category).filter(Boolean))] as string[];
  modal(`<form id="fTest" class="dlg-body" data-id="${esc(t?.id || '')}"><h3>${t ? 'Edit test' : 'Upload test'}</h3>
<label>Title<input name="title" required maxlength="120" value="${esc(t?.title || '')}"></label>
<label>Category (optional)<input name="category" maxlength="40" list="cats" value="${esc(t?.category || '')}"><datalist id="cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
<label>Description<textarea name="description" maxlength="300" rows="3">${esc(t?.description || '')}</textarea></label>
<label>${t ? 'Replace HTML file (optional)' : 'HTML test file'}<input name="file" type="file" accept=".html,text/html"${t ? '' : ' required'}></label>
<p class="muted">Stored as text in Firestore. Maximum 850 KB.</p>
<div class="dlg-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">${t ? 'Save changes' : 'Upload test'}</button></div></form>`);
}
async function readHtml(f: File) {
  if (!/\.html?$/i.test(f.name)) throw Error('Choose an .html file.');
  if (f.size > 850000) throw Error('File is too large. Keep it under 850 KB.');
  const h = await f.text();
  if (!/<\s*(!doctype|html|body|script|div|form)/i.test(h)) throw Error('This file does not look like an HTML test.');
  return h;
}
async function saveTest(id: string, fd: FormData) {
  const title = String(fd.get('title')).trim(), category = String(fd.get('category')).trim(), description = String(fd.get('description')).trim();
  const file = fd.get('file') as File, html = file && file.size ? await readHtml(file) : null;
  if (!title) throw Error('Enter a title.');
  const b = writeBatch(db), ref = id ? doc(db, 'tests', id) : doc(collection(db, 'tests'));
  if (id) b.update(ref, { title, category, description, updatedAt: serverTimestamp() });
  else b.set(ref, { title, category, description, hidden: false, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  if (html) b.set(doc(db, 'testContent', ref.id), { html, updatedAt: serverTimestamp() });
  await b.commit(); closeModal(); toast(id ? 'Test updated.' : 'Test uploaded.'); await loadAll();
}
async function setStatus(id: string, status: string) {
  const r = S.reqs.find((x: any) => x.id === id), b = writeBatch(db);
  b.set(doc(db, 'users', r.uid, 'access', r.testId), { uid: r.uid, studentName: r.studentName, email: r.email, testId: r.testId, testTitle: r.testTitle, status, requestedAt: r.requestedAt || serverTimestamp(), reviewedAt: serverTimestamp() });
  b.update(doc(db, 'requests', r.id), { status, reviewedAt: serverTimestamp() });
  await b.commit(); r.status = status; render(); toast(status === 'approved' ? 'Access approved.' : 'Request rejected.');
}
async function removeAccess(id: string) {
  const r = S.reqs.find((x: any) => x.id === id);
  if (!(await confirmBox('Remove access?', `${r.studentName} will no longer be able to open "${r.testTitle}".`, 'Remove access', true))) return;
  const b = writeBatch(db); b.delete(doc(db, 'users', r.uid, 'access', r.testId)); b.update(doc(db, 'requests', r.id), { status: 'rejected' });
  await b.commit(); r.status = 'rejected'; render(); toast('Access removed.');
}
async function delTest(id: string) {
  const t = S.tests.find((x: any) => x.id === id);
  if (!(await confirmBox('Delete this test?', `"${t.title}" and its content will be permanently deleted, along with its access requests.`, 'Delete test', true))) return;
  const rs = await getDocs(query(collection(db, 'requests'), where('testId', '==', id)));
  if (rs.size > 240) throw Error('Too many requests to delete at once.');
  const b = writeBatch(db); b.delete(doc(db, 'testContent', id)); b.delete(doc(db, 'tests', id));
  rs.docs.forEach((r: any) => { b.delete(r.ref); b.delete(doc(db, 'users', r.data().uid, 'access', id)); });
  await b.commit(); toast('Test deleted.'); await loadAll();
}
async function run(a: string, id: string) {
  switch (a) {
    case 'signin': { const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); await signInWithPopup(auth, p); break; }
    case 'signout': await signOut(auth); break;
    case 'theme': setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark'); render(); break;
    case 'nav': S.view = id; S.q = ''; S.f = 'all'; S.cat = ''; render(); break;
    case 'profile': openProfile(); break;
    case 'req': await requestAccess(id); break;
    case 'open': openIntro(id); break;
    case 'start': await startTest(id); break;
    case 'exit': if (await confirmBox('Exit test?', 'Your progress in this test will be lost.', 'Exit test', true)) { document.getElementById('runner')?.remove(); document.body.classList.remove('lock'); } break;
    case 'upload': testForm(null); break;
    case 'edit': testForm(S.tests.find((t: any) => t.id === id)); break;
    case 'toggle': { const t = S.tests.find((x: any) => x.id === id), b = writeBatch(db); b.update(doc(db, 'tests', id), { hidden: !t.hidden, updatedAt: serverTimestamp() }); await b.commit(); toast(t.hidden ? 'Test is now visible.' : 'Test hidden from students.'); await loadAll(); break; }
    case 'del': await delTest(id); break;
    case 'approve': await setStatus(id, 'approved'); break;
    case 'reject': await setStatus(id, 'rejected'); break;
    case 'remove': await removeAccess(id); break;
  }
}
document.addEventListener('click', (e: any) => {
  if (e.target.closest('[data-close]')) return closeModal();
  const el = e.target.closest('[data-act]') as HTMLElement | null;
  if (el) run(el.dataset.act!, el.dataset.id || '').catch(fail);
});
document.addEventListener('input', (e: any) => {
  const i = e.target.id;
  if (i === 'q') S.q = e.target.value; else if (i === 'flt') S.f = e.target.value; else if (i === 'cat') S.cat = e.target.value; else return;
  fill();
});
document.addEventListener('submit', async (e: any) => {
  const f = e.target as HTMLFormElement; if (!f.id) return; e.preventDefault();
  const btn = f.querySelector('button.primary') as HTMLButtonElement, fd = new FormData(f); btn.disabled = true;
  try {
    if (f.id === 'fName') {
      const name = String(fd.get('name')).trim(); if (name.length < 2) throw Error('Enter at least 2 characters.');
      await setDoc(doc(db, 'users', S.user.uid), { name, email: S.user.email, displayName: S.user.displayName || '', updatedAt: serverTimestamp() }, { merge: true });
      S.profile = { ...S.profile, name }; closeModal(); render(); toast('Profile saved.');
    } else if (f.id === 'fTest') await saveTest(f.dataset.id || '', fd);
  } catch (x) { fail(x); }
  btn.disabled = false;
});
onAuthStateChanged(auth, async (u: any) => {
  S.user = u; S.admin = !!u && !!u.emailVerified && (u.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase();
  S.view = S.admin ? 'overview' : 'tests'; S.profile = null; S.tests = []; S.access = {}; S.reqs = []; S.users = []; S.ready = true;
  document.getElementById('runner')?.remove(); document.body.classList.remove('lock');
  if (!u) { render(); return; }
  try { const p = await getDoc(doc(db, 'users', u.uid)); S.profile = p.exists() ? p.data() : { name: '' }; } catch (e) { fail(e); }
  await loadAll();
  if (!S.admin && !S.profile?.name) openProfile();
});
render();
