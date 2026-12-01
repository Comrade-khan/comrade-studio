import './styles.css';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
  writeBatch,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

// SETUP: replace these values in src/main.ts and in firestore.rules.txt
const ADMIN_EMAIL = 'omanadeveloper@gmail.com';
const firebaseConfig = {
  apiKey: 'AIzaSyBG9LG3_53YSYSMCAGM-0GT56uc_-yYLOk',
  authDomain: 'comrade-studio.firebaseapp.com',
  projectId: 'comrade-studio',
  appId: '1:879976450673:web:3ab1845cf87e91450529d0',
};
const app = initializeApp(firebaseConfig),
  auth = getAuth(app),
  db = getFirestore(app);
const $ = (id: string) => document.getElementById(id)!;
let user: any = null,
  profile: any = null,
  admin = false,
  tests: any[] = [],
  access: Record<string, string> = {},
  tab = 'tests';
const esc = (v: any) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c: string) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!
  );
let noticeTimer: any;
function msg(s: string, bad = false) {
  $('notice').textContent = s;
  $('notice').className = 'notice' + (bad ? ' error' : '');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => $('notice').classList.add('hidden'), bad ? 9000 : 5000);
}
function fail(e: any) {
  console.error(e);
  const c = e?.code || '';
  msg(
    c.includes('permission-denied')
      ? 'You do not have permission to do that. If you were just approved, refresh the page.'
      : c.includes('unauthorized-domain')
        ? 'Add this website under Firebase Authentication → Settings → Authorized domains.'
        : c.includes('popup')
          ? 'Google sign-in popup blocked. Allow popups or try Chrome.'
          : e?.message || 'Something went wrong. Check Firebase setup.',
    true
  );
}
function card(t: any) {
  const s = access[t.id] || 'Not requested';
  const action =
    s === 'approved'
      ? '<button class="primary open" data-id=\"' + esc(t.id) + '">Open test</button>'
      : '<button class="primary request" data-id=\"' + esc(t.id) +
        '" ' +
        (s === 'pending' ? 'disabled' : '') +
        '>' +
        (s === 'pending'
          ? 'Awaiting approval'
          : s === 'rejected'
            ? 'Request again'
            : 'Request access') +
        '</button>';
  return (
    '<article class="test-card"><div class="card-top"><span class="test-icon">▤</span><span class="status ' +
    esc(s) +
    '">' +
    esc(s) +
    '</span></div><h3>' +
    esc(t.title) +
    '</h3><p class="muted">' +
    esc(t.description || 'Interactive MCQ practice test') +
    '</p><div class="card-actions">' +
    action +
    '</div></article>'
  );
}
async function loadTests() {
  const s = await getDocs(
    query(collection(db, 'tests'), where('hidden', '==', false))
  );
  tests = s.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => String(a.title).localeCompare(String(b.title)));
  $('testCount').textContent = tests.length + ' tests';
  $('testsList').innerHTML = tests.length
    ? tests.map(card).join('')
    : '<div class="empty">No tests available yet.</div>';
  document
    .querySelectorAll('.request')
    .forEach((b: any) =>
      b.addEventListener('click', () => request(b.dataset.id))
    );
  document
    .querySelectorAll('.open')
    .forEach((b: any) =>
      b.addEventListener('click', () => openTest(b.dataset.id))
    );
}
async function loadAccess() {
  access = {};
  if (!user) return;
  const s = await getDocs(collection(db, 'users', user.uid, 'access'));
  s.forEach(d => (access[d.id] = d.data().status));
}
async function request(id: string) {
  try {
    if (!user) throw Error('Sign in first.');
    if (!profile?.name?.trim()) {
      msg('Save your name first.');
      $('studentName').focus();
      return;
    }
    const t = tests.find(x => x.id === id);
    if (!t) return;
    const data = {
      uid: user.uid,
      studentName: profile.name,
      email: user.email,
      testId: id,
      testTitle: t.title,
      status: 'pending',
      requestedAt: serverTimestamp(),
    };
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', user.uid, 'access', id), data);
    batch.set(doc(db, 'requests', user.uid + '_' + id), data);
    await batch.commit();
    await loadAccess();
    await loadTests();
    await loadRequests();
    msg('Access request sent. Status: Pending.');
  } catch (e) {
    fail(e);
  }
}
async function openTest(id: string) {
  try {
    if (!admin) {
      const a = await getDoc(doc(db, 'users', user.uid, 'access', id));
      if (!a.exists() || a.data().status !== 'approved')
        throw Error('This test is not approved for your account.');
    }
    const c = await getDoc(doc(db, 'testContent', id));
    if (!c.exists())
      throw Error('Test content not found. Ask the admin to upload it again.');
    $('runnerTitle').textContent =
      tests.find(t => t.id === id)?.title || 'Practice test';
    ($('testFrame') as HTMLIFrameElement).srcdoc = c.data().html;
    $('runner').classList.remove('hidden');
    $('runner').scrollIntoView({ behavior: 'smooth' });
  } catch (e) {
    fail(e);
  }
}
$('closeRunner').addEventListener('click', () => {
  ($('testFrame') as HTMLIFrameElement).srcdoc = '';
  $('runner').classList.add('hidden');
});
async function loadRequests() {
  if (!user) return;
  const s = await getDocs(collection(db, 'users', user.uid, 'access'));
  const rows = s.docs.map(d => ({ id: d.id, ...d.data() }));
  $('myRequests').classList.remove('hidden');
  $('requestsList').innerHTML = rows.length
    ? rows
        .map(
          (r: any) =>
            '<div class="request-row"><div><strong>' +
            esc(r.testTitle || r.id) +
            '</strong><p class="muted">' +
            esc(r.status) +
            '</p></div><span class="status ' +
            esc(r.status) +
            '">' +
            esc(r.status) +
            '</span></div>'
        )
        .join('')
    : '<div class="empty">No requests yet.</div>';
}
$('signInBtn').addEventListener('click', () =>
  signInWithPopup(auth, new GoogleAuthProvider()).catch(fail)
);
$('signOutBtn').addEventListener('click', () => signOut(auth).catch(fail));
$('saveNameBtn').addEventListener('click', async () => {
  try {
    if (!user) throw Error('Sign in first.');
    const name = ($('studentName') as HTMLInputElement).value.trim();
    if (name.length < 2)
      throw Error('Enter a name with at least 2 characters.');
    await setDoc(
      doc(db, 'users', user.uid),
      {
        name,
        email: user.email,
        displayName: user.displayName || '',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    profile = { ...profile, name, email: user.email };
    msg('Name saved.');
  } catch (e) {
    fail(e);
  }
});
onAuthStateChanged(auth, async u => {
  user = u;
  admin = !!u && (u.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase();
  $('signInBtn').classList.toggle('hidden', !!u);
  $('signOutBtn').classList.toggle('hidden', !u);
  $('profilePanel').classList.toggle('hidden', !u);
  $('welcome').classList.toggle('hidden', !!u);
  $('adminTabs').classList.toggle('hidden', !admin);
  $('adminPanel').classList.toggle('hidden', !admin);
  $('myRequests').classList.toggle('hidden', !u);
  if (!u) {
    profile = null;
    access = {};
    $('testCount').textContent = '';
    $('testsList').innerHTML =
      '<div class="empty">Sign in with Google to browse and request practice tests.</div>';
    return;
  }
  try {
    const p = await getDoc(doc(db, 'users', u.uid));
    profile = p.exists() ? p.data() : { name: u.displayName || '' };
    ($('studentName') as HTMLInputElement).value =
      profile.name || u.displayName || '';
    await loadAccess();
    await loadTests();
    await loadRequests();
    if (admin) await renderAdmin();
  } catch (e) {
    fail(e);
  }
});
async function renderAdmin() {
  if (!admin) return;
  if (tab === 'tests') {
    const s = await getDocs(collection(db, 'tests'));
    const all = s.docs.map(d => ({ id: d.id, ...d.data() }));
    $('adminPanel').innerHTML =
      '<div class="section-heading"><div><p class="eyebrow">ADMIN WORKSPACE</p><h2>Manage tests</h2></div></div><form id="uploadForm" class="upload-form"><label>Test title<input id="newTitle" maxlength="120" required></label><label>Description<input id="newDescription" maxlength="300"></label><label>HTML test file<input id="htmlFile" type="file" accept=".html,text/html" required></label><button class="primary" type="submit">Upload test</button><p class="muted">HTML is stored as text in Firestore. Maximum upload: 850 KB.</p></form><h3 class="subhead">All tests</h3><div class="admin-list">' +
      (all
        .map(
          (t: any) =>
            '<div class="admin-row"><div><strong>' +
            esc(t.title) +
            '</strong><p class="muted">' +
            (t.hidden ? 'Hidden' : 'Visible') +
            '</p></div><div class="admin-actions"><button class="small edit" data-id=\"' + esc(t.id) +
            '">Edit</button><button class="small toggle" data-id=\"' + esc(t.id) +
            '">' +
            (t.hidden ? 'Show' : 'Hide') +
            '</button><button class="small danger delete" data-id=\"' + esc(t.id) +
            '">Delete</button></div></div>'
        )
        .join('') || '<div class="empty">No tests uploaded.</div>') +
      '</div>';
    $('uploadForm').addEventListener('submit', async (e: any) => {
      e.preventDefault();
      try {
        const title = ($('newTitle') as HTMLInputElement).value.trim(),
          description = ($('newDescription') as HTMLInputElement).value.trim(),
          file = ($('htmlFile') as HTMLInputElement).files?.[0];
        if (!title || !file) throw Error('Choose a title and .html file.');
        if (!file.name.toLowerCase().endsWith('.html'))
          throw Error('Select an .html file.');
        if (file.size > 850000)
          throw Error('HTML is too large; keep it under 850 KB.');
        const html = await file.text(),
          ref = doc(collection(db, 'tests'));
        const wb = writeBatch(db);
        wb.set(ref, {
          title,
          description,
          hidden: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        wb.set(doc(db, 'testContent', ref.id), {
          html,
          updatedAt: serverTimestamp(),
        });
        await wb.commit();
        msg('Test uploaded.');
        await renderAdmin();
        await loadTests();
      } catch (e) {
        fail(e);
      }
    });
    document.querySelectorAll('.toggle').forEach((b: any) =>
      b.addEventListener('click', async () => {
        try {
          const t = all.find(x => x.id === b.dataset.id);
          await updateDoc(doc(db, 'tests', t.id), {
            hidden: !t.hidden,
            updatedAt: serverTimestamp(),
          });
          await renderAdmin();
          await loadTests();
        } catch (e) {
          fail(e);
        }
      })
    );
    document.querySelectorAll('.delete').forEach((b: any) =>
      b.addEventListener('click', async () => {
        if (!confirm('Delete this test and its content?')) return;
        try {
          const id = b.dataset.id;
          const rs = await getDocs(
            query(collection(db, 'requests'), where('testId', '==', id))
          );
          if (rs.size > 240) throw Error('Too many requests to delete at once.');
          const db2 = writeBatch(db);
          db2.delete(doc(db, 'testContent', id));
          db2.delete(doc(db, 'tests', id));
          rs.docs.forEach((r: any) => {
            db2.delete(r.ref);
            db2.delete(doc(db, 'users', r.data().uid, 'access', id));
          });
          await db2.commit();
          msg('Test deleted.');
          await renderAdmin();
          await loadTests();
        } catch (e) {
          fail(e);
        }
      })
    );
    document.querySelectorAll('.edit').forEach((b: any) =>
      b.addEventListener('click', async () => {
        const t = all.find(x => x.id === b.dataset.id),
          title = prompt('New title:', t.title);
        if (title === null || !title.trim()) return;
        const description = prompt('New description:', t.description || '');
        if (description === null) return;
        try {
          await updateDoc(doc(db, 'tests', t.id), {
            title: title.trim(),
            description: description.trim(),
            updatedAt: serverTimestamp(),
          });
          await renderAdmin();
          await loadTests();
        } catch (e) {
          fail(e);
        }
      })
    );
  } else if (tab === 'requests') {
    const s = await getDocs(collection(db, 'requests')),
      rows = s.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort(
          (a: any, b: any) =>
            (b.requestedAt?.seconds || 0) - (a.requestedAt?.seconds || 0)
        );
    $('adminPanel').innerHTML =
      '<div class="section-heading"><div><p class="eyebrow">REVIEW ACCESS</p><h2>Student requests</h2></div></div><div class="admin-list">' +
      (rows
        .map(
          (r: any) =>
            '<div class="admin-row"><div><strong>' +
            esc(r.studentName) +
            '</strong><p class="muted">' +
            esc(r.email) +
            ' · ' +
            esc(r.testTitle) +
            ' · ' +
            (r.requestedAt?.toDate
              ? r.requestedAt.toDate().toLocaleString()
              : 'Just now') +
            '</p><span class="status ' +
            esc(r.status) +
            '">' +
            esc(r.status) +
            '</span></div><div class="admin-actions"><button class="small approve" data-id=\"' + esc(r.id) +
            '">Approve</button><button class="small reject" data-id=\"' + esc(r.id) +
            '">Reject</button><button class="small danger remove" data-id=\"' + esc(r.id) +
            '">Remove access</button></div></div>'
        )
        .join('') || '<div class="empty">No requests.</div>') +
      '</div>';
    for (const action of ['approve', 'reject', 'remove'])
      document.querySelectorAll('.' + action).forEach((b: any) =>
        b.addEventListener('click', async () => {
          try {
            const r = rows.find(x => x.id === b.dataset.id);
            if (action === 'remove') {
              await deleteDoc(doc(db, 'users', r.uid, 'access', r.testId));
              await updateDoc(doc(db, 'requests', r.id), {
                status: 'rejected',
              });
            } else {
              const status = action === 'approve' ? 'approved' : 'rejected';
              await setDoc(doc(db, 'users', r.uid, 'access', r.testId), {
                uid: r.uid,
                studentName: r.studentName,
                email: r.email,
                testId: r.testId,
                testTitle: r.testTitle,
                status,
                requestedAt: r.requestedAt || serverTimestamp(),
                reviewedAt: serverTimestamp(),
              });
              await updateDoc(doc(db, 'requests', r.id), {
                status,
                reviewedAt: serverTimestamp(),
              });
            }
            msg('Request updated.');
            await renderAdmin();
          } catch (e) {
            fail(e);
          }
        })
      );
  } else {
    const s = await getDocs(collection(db, 'requests')),
      map = new Map<string, any>();
    s.forEach(d => {
      const r = d.data();
      if (!map.has(r.uid))
        map.set(r.uid, { name: r.studentName, email: r.email, tests: [] });
      map.get(r.uid).tests.push({ title: r.testTitle, status: r.status });
    });
    $('adminPanel').innerHTML =
      '<div class="section-heading"><div><p class="eyebrow">STUDENT DIRECTORY</p><h2>Students and access</h2></div></div><div class="admin-list">' +
      (Array.from(map.values())
        .map(
          (v: any) =>
            '<div class="admin-row"><div><strong>' +
            esc(v.name) +
            '</strong><p class="muted">' +
            esc(v.email) +
            '</p><p>' +
            v.tests
              .map(
                (t: any) =>
                  '<span class="mini-tag">' +
                  esc(t.title) +
                  ': ' +
                  esc(t.status) +
                  '</span>'
              )
              .join(' ') +
            '</p></div></div>'
        )
        .join('') ||
        '<div class="empty">Students appear after requesting access.</div>') +
      '</div>';
  }
}
document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b =>
  b.addEventListener('click', () => {
    tab = b.dataset.tab;
    document
      .querySelectorAll('[data-tab]')
      .forEach(x => x.classList.toggle('active', x === b));
    renderAdmin().catch(fail);
  })
);
if (
  firebaseConfig.apiKey.startsWith('PASTE_') ||
  ADMIN_EMAIL.startsWith('YOUR_')
)
  msg(
    'Setup needed: paste Firebase config and admin email into src/main.ts, then publish Firestore rules.',
    true
  );
