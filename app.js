// app.js (Shared across pages)
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged, doc, setDoc, getDoc } from 'https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js';
import { collection, addDoc, getDocs, query, where, runTransaction, increment, onSnapshot } from 'https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js';

// Auth State Listener
onAuthStateChanged(auth, async (user) => {
  const logoutBtn = document.getElementById('logout-btn');
  const adminLink = document.getElementById('admin-link');
  const adminIcon = document.getElementById('admin-icon');
  if (user) {
    if (logoutBtn) logoutBtn.style.display = 'block';
    const isAdmin = await checkAdmin(user.uid);
    if (isAdmin) {
      if (adminLink) adminLink.style.display = 'block';
      if (adminIcon) adminIcon.style.display = 'block';
    }
    if (window.location.pathname.includes('login.html')) {
      window.location.href = 'home.html';
    }
  } else {
    if (logoutBtn) logoutBtn.style.display = 'none';
    if (adminLink) adminLink.style.display = 'none';
    if (adminIcon) adminIcon.style.display = 'none';
    if (!window.location.pathname.includes('index.html') && !window.location.pathname.includes('login.html')) {
      window.location.href = 'login.html';
    }
  }
  if (window.location.pathname.includes('categories.html')) loadCategories();
  if (window.location.pathname.includes('admin.html')) loadAdmin();
});

// Check if user is admin (assumes 'admins' collection)
async function checkAdmin(uid) {
  const adminRef = doc(db, 'admins', uid);
  const adminSnap = await getDoc(adminRef);
  return adminSnap.exists();
}

// Login
window.login = async () => {
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  try {
    await signInWithEmailAndPassword(auth, email, password);
    window.location.href = 'home.html';
  } catch (error) {
    alert(error.message);
  }
};

// Toggle Signup Form
window.toggleSignup = () => {
  document.getElementById('signup-form').style.display = 'block';
};

// Signup
window.signup = async () => {
  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;
  const displayName = document.getElementById('displayName').value;
  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    await setDoc(doc(db, 'users', userCredential.user.uid), { email, displayName });
    window.location.href = 'home.html';
  } catch (error) {
    alert(error.message);
  }
};

// Logout
window.logout = async () => {
  await signOut(auth);
  window.location.href = 'index.html';
};

// Load Categories for Voting
async function loadCategories() {
  const categoryList = document.getElementById('category-list');
  if (!categoryList) return;
  categoryList.innerHTML = '';
  const q = query(collection(db, 'categories'), where('isActive', '==', true));
  const snapshot = await getDocs(q);
  snapshot.forEach((docSnap) => {
    const cat = docSnap.data();
    const card = document.createElement('div');
    card.className = 'category-card';
    card.innerHTML = `<h3>${cat.name}</h3><p>${cat.description}</p><button onclick="loadNominees('${docSnap.id}')">Vote</button>`;
    categoryList.appendChild(card);
  });
}

// Load Nominees for a Category
window.loadNominees = async (categoryId) => {
  const categoryList = document.getElementById('category-list');
  categoryList.innerHTML = '';
  const q = query(collection(db, 'nominees'), where('categoryId', '==', categoryId));
  const snapshot = await getDocs(q);
  snapshot.forEach((docSnap) => {
    const nom = docSnap.data();
    const card = document.createElement('div');
    card.className = 'nominee-card';
    card.innerHTML = `<p>${nom.name}</p><button onclick="vote('${categoryId}', '${docSnap.id}')">Vote</button><span id="count-${categoryId}-${docSnap.id}"></span>`;
    categoryList.appendChild(card);
    // Real-time count
    onSnapshot(doc(db, 'vote_counts', `${categoryId}_${docSnap.id}`), (snap) => {
      const data = snap.data();
      document.getElementById(`count-${categoryId}-${docSnap.id}`).innerText = data ? `Votes: ${data.count}` : 'Votes: 0';
    });
  });
};

// Submit Vote
window.vote = async (categoryId, nomineeId) => {
  const user = auth.currentUser;
  if (!user) return alert('Login required');
  const voteId = `${user.uid}_${categoryId}`;
  try {
    await runTransaction(db, async (transaction) => {
      const voteRef = doc(db, 'votes', voteId);
      const voteSnap = await transaction.get(voteRef);
      if (voteSnap.exists()) throw new Error('Already voted');
      transaction.set(voteRef, { userId: user.uid, categoryId, nomineeId, timestamp: new Date() });
      const countRef = doc(db, 'vote_counts', `${categoryId}_${nomineeId}`);
      transaction.set(countRef, { count: increment(1) }, { merge: true });
    });
    alert('Vote recorded!');
  } catch (error) {
    alert(error.message);
  }
};

// Load Admin Features
async function loadAdmin() {
  const catSelect = document.getElementById('cat-select');
  const results = document.getElementById('results');
  if (!catSelect || !results) return;
  catSelect.innerHTML = '';
  const snapshot = await getDocs(collection(db, 'categories'));
  snapshot.forEach((docSnap) => {
    const option = document.createElement('option');
    option.value = docSnap.id;
    option.text = docSnap.data().name;
    catSelect.appendChild(option);
  });
  // Load results (example: all vote counts)
  const countSnapshot = await getDocs(collection(db, 'vote_counts'));
  results.innerHTML = '';
  countSnapshot.forEach((docSnap) => {
    const data = docSnap.data();
    results.innerHTML += `<p>Category ${data.categoryId}, Nominee ${data.nomineeId}: ${data.count} votes</p>`;
  });
}

// Add Category (Admin)
window.addCategory = async () => {
  const name = document.getElementById('cat-name').value;
  const desc = document.getElementById('cat-desc').value;
  try {
    await addDoc(collection(db, 'categories'), { name, description: desc, isActive: true });
    alert('Category added!');
  } catch (error) {
    alert(error.message);
  }
};

// Add Nominee (Admin)
window.addNominee = async () => {
  const categoryId = document.getElementById('cat-select').value;
  const name = document.getElementById('nom-name').value;
  try {
    await addDoc(collection(db, 'nominees'), { categoryId, name });
    alert('Nominee added!');
  } catch (error) {
    alert(error.message);
  }
};