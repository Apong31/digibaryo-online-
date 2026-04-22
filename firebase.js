/* ═══════════════════════════════════════════════════════
   DigiBaryo — Firebase Integration v4 (Clean Rewrite)
═══════════════════════════════════════════════════════ */

import { initializeApp }
    from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";

import {
    getFirestore, collection, doc, getDoc, getDocs,
    addDoc, setDoc, updateDoc, deleteDoc,
    query, where, serverTimestamp, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

import {
    getAuth,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

/* ════════════════════════
   INIT
════════════════════════ */
const firebaseConfig = {
    apiKey: "AIzaSyA5zVm3sup-9mDFid0_A-y32g8wpFNkrgo",
    authDomain: "digibaryo-dc208.firebaseapp.com",
    projectId: "digibaryo-dc208",
    storageBucket: "digibaryo-dc208.firebasestorage.app",
    messagingSenderId: "705868034165",
    appId: "1:705868034165:web:3714b379b24015cd68883c"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

/* ════════════════════════
   COLLECTION NAMES
════════════════════════ */
const COLS = {
    USERS: "users",
    RESIDENTS: "residents",
    OFFICIALS: "officials",
    DOCUMENTS: "documents",
    BLOTTERS: "blotters",
    ANNOUNCEMENTS: "announcements",
    PAYMENTS: "payments"
};

/* ════════════════════════
   SESSION  (localStorage)
════════════════════════ */
function saveSession(uid, data) {
    localStorage.setItem("digi_uid", uid);
    localStorage.setItem("digi_user", JSON.stringify({ ...data, id: uid, userId: uid }));
}

function clearSession() {
    localStorage.removeItem("digi_uid");
    localStorage.removeItem("digi_user");
}

function getCurrentUser() {
    try {
        var u = localStorage.getItem("digi_user");
        return u ? JSON.parse(u) : null;
    } catch (e) { return null; }
}

/* ════════════════════════
   NOTIFICATION TOAST
════════════════════════ */
function showNotification(msg, type, duration) {
    type = type || "info";
    duration = duration || 3500;
    var old = document.querySelectorAll(".digi-notif");
    for (var i = 0; i < old.length; i++) old[i].remove();

    var colors = { success: "#0ecf7c", error: "#f5365c", warning: "#f5a623", info: "#3b82f6" };
    var icons = { success: "✅", error: "❌", warning: "⚠️", info: "ℹ️" };

    var el = document.createElement("div");
    el.className = "digi-notif";
    el.innerHTML = (icons[type] || "ℹ️") + " " + msg;
    el.style.cssText = [
        "position:fixed", "top:20px", "right:20px", "z-index:99999",
        "background:#1a2847", "color:#eef2ff",
        "border:1px solid rgba(255,255,255,0.12)",
        "border-left:4px solid " + (colors[type] || "#3b82f6"),
        "border-radius:10px", "padding:13px 18px",
        "font-family:'DM Sans',sans-serif", "font-size:0.84rem",
        "box-shadow:0 8px 32px rgba(0,0,0,0.5)",
        "min-width:260px", "max-width:380px",
        "animation:digiIn 0.3s ease"
    ].join(";");

    if (!document.getElementById("digi-anim")) {
        var s = document.createElement("style");
        s.id = "digi-anim";
        s.textContent = "@keyframes digiIn{from{opacity:0;transform:translateX(30px)}to{opacity:1;transform:translateX(0)}}";
        document.head.appendChild(s);
    }
    document.body.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.remove(); }, duration);
}

/* ════════════════════════
   AUTH — LOGIN
════════════════════════ */
function handleLogin() {
    var emailEl = document.getElementById("email");
    var passEl = document.getElementById("password");
    if (!emailEl || !passEl) { showNotification("Form not found", "error"); return; }

    var email = emailEl.value.trim();
    var pass = passEl.value;
    if (!email || !pass) { showNotification("Please enter email and password", "error"); return; }

    var btn = document.getElementById("loginBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Signing in..."; }

    signInWithEmailAndPassword(auth, email, pass)
        .then(function (cred) {
            return getDoc(doc(db, COLS.USERS, cred.user.uid))
                .then(function (snap) {
                    if (!snap.exists()) {
                        return signOut(auth).then(function () {
                            throw { customMsg: "Account profile not found. Contact your administrator." };
                        });
                    }
                    var data = snap.data();
                    if (data.status === "suspended") {
                        return signOut(auth).then(function () {
                            throw { customMsg: "Your account has been suspended. Contact admin." };
                        });
                    }
                    saveSession(cred.user.uid, data);
                    // Update last login (fire and forget)
                    updateDoc(doc(db, COLS.USERS, cred.user.uid), { lastLogin: serverTimestamp() })
                        .catch(function () { });
                    showNotification("Welcome back, " + data.name + "! 👋", "success");
                    setTimeout(function () {
                        window.location.href = data.role === "admin"
                            ? "admin-dashboard.html"
                            : "user-dashboard.html";
                    }, 900);
                });
        })
        .catch(function (err) {
            var msgs = {
                "auth/user-not-found": "No account found with this email.",
                "auth/wrong-password": "Incorrect password.",
                "auth/invalid-email": "Please enter a valid email address.",
                "auth/invalid-credential": "Incorrect email or password.",
                "auth/too-many-requests": "Too many attempts. Please wait and try again.",
                "auth/network-request-failed": "Network error. Check your internet connection."
            };
            var msg = err.customMsg || msgs[err.code] || ("Login failed: " + (err.message || err.code || "unknown"));
            showNotification(msg, "error");
            if (btn) { btn.disabled = false; btn.textContent = "Sign In"; }
        });
}

/* ════════════════════════
   AUTH — SIGNUP
════════════════════════ */
function handleSignup() {
    var name = (document.getElementById("name") || {}).value || "";
    var email = (document.getElementById("email") || {}).value || "";
    var pass = (document.getElementById("password") || {}).value || "";
    name = name.trim(); email = email.trim();

    if (!name || !email || !pass) { showNotification("Please fill in all fields", "error"); return; }
    if (pass.length < 6) { showNotification("Password must be at least 6 characters", "error"); return; }

    var btn = document.querySelector("#signupForm button:not(.pw-eye)");
    if (btn) { btn.disabled = true; btn.textContent = "Creating account..."; }

    createUserWithEmailAndPassword(auth, email, pass)
        .then(function (cred) {
            var data = {
                name: name, email: email,
                role: "resident", status: "active",
                createdAt: serverTimestamp()
            };
            return setDoc(doc(db, COLS.USERS, cred.user.uid), data)
                .then(function () {
                    saveSession(cred.user.uid, data);
                    showNotification("Account created! Redirecting...", "success");
                    setTimeout(function () { window.location.href = "user-dashboard.html"; }, 900);
                });
        })
        .catch(function (err) {
            var msgs = {
                "auth/email-already-in-use": "An account with this email already exists.",
                "auth/invalid-email": "Please enter a valid email address.",
                "auth/weak-password": "Password is too weak.",
                "auth/network-request-failed": "Network error. Check your internet connection."
            };
            showNotification(msgs[err.code] || ("Signup failed: " + err.message), "error");
            if (btn) { btn.disabled = false; btn.textContent = "Create Account"; }
        });
}

/* ════════════════════════
   AUTH — LOGOUT
════════════════════════ */
function logoutUser() {
    if (!confirm("Are you sure you want to sign out?")) return;
    clearSession();
    signOut(auth).catch(function () { });
    window.location.href = "login.html";
}

/* ════════════════════════
   PASSWORD RESET
════════════════════════ */
function _sendPasswordResetEmail(email) {
    return sendPasswordResetEmail(auth, email);
}

/* ════════════════════════
   FIRESTORE CRUD
════════════════════════ */
function getData(col) {
    return getDocs(collection(db, col))
        .then(function (snap) {
            return snap.docs.map(function (d) {
                return Object.assign({ id: d.id }, d.data());
            });
        })
        .catch(function (err) {
            console.error("getData error [" + col + "]:", err.code, err.message);
            return [];
        });
}

function getDataById(col, id) {
    return getDoc(doc(db, col, id))
        .then(function (snap) {
            return snap.exists() ? Object.assign({ id: snap.id }, snap.data()) : null;
        })
        .catch(function (err) {
            console.error("getDataById error:", err);
            return null;
        });
}

function addDataItem(col, data) {
    var payload = Object.assign({}, data, { createdAt: serverTimestamp() });
    return addDoc(collection(db, col), payload)
        .then(function (ref) { return ref.id; })
        .catch(function (err) {
            console.error("addDataItem error [" + col + "]:", err.code, err.message);
            showNotification("Failed to save. " + (err.message || ""), "error");
            return null;
        });
}

function updateDataItem(col, id, updates) {
    var payload = Object.assign({}, updates, { updatedAt: serverTimestamp() });
    return updateDoc(doc(db, col, id), payload)
        .then(function () { return true; })
        .catch(function (err) {
            console.error("updateDataItem error [" + col + "]:", err.code, err.message);
            showNotification("Failed to update. " + (err.message || ""), "error");
            return false;
        });
}

function deleteDataItem(col, id) {
    return deleteDoc(doc(db, col, id))
        .then(function () { return true; })
        .catch(function (err) {
            console.error("deleteDataItem error:", err);
            showNotification("Failed to delete. " + (err.message || ""), "error");
            return false;
        });
}

function queryData(col, field, op, value) {
    var q = query(collection(db, col), where(field, op, value));
    return getDocs(q)
        .then(function (snap) {
            return snap.docs.map(function (d) {
                return Object.assign({ id: d.id }, d.data());
            });
        })
        .catch(function (err) {
            console.error("queryData error [" + col + "]:", err.code, err.message);
            return [];
        });
}

function listenToCollection(col, cb, filters) {
    filters = filters || [];
    var q = filters.length
        ? query(collection(db, col), ...filters.map(function (f) { return where(f.field, f.op, f.value); }))
        : collection(db, col);
    return onSnapshot(q, function (snap) {
        cb(snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }));
    });
}

/* ════════════════════════
   IMAGE COMPRESSION
════════════════════════ */
function compressImage(base64, maxW, quality) {
    maxW = maxW || 800;
    quality = quality || 0.6;
    return new Promise(function (resolve) {
        var img = new Image();
        img.onload = function () {
            var w = img.width, h = img.height;
            if (w > maxW) { h = Math.round(h * maxW / w); w = maxW; }
            var c = document.createElement("canvas");
            c.width = w; c.height = h;
            c.getContext("2d").drawImage(img, 0, 0, w, h);
            resolve(c.toDataURL("image/jpeg", quality));
        };
        img.onerror = function () { resolve(base64); };
        img.src = base64;
    });
}

function compressPhotos(photos) {
    if (!photos || !photos.length) return Promise.resolve([]);
    var promises = photos.map(function (p) {
        return (typeof p === "string" && p.startsWith("data:image"))
            ? compressImage(p)
            : Promise.resolve(p);
    });
    return Promise.all(promises);
}

/* ════════════════════════
   DOMAIN FUNCTIONS
════════════════════════ */
function createUser(data) {
    return createUserWithEmailAndPassword(auth, data.email, data.password)
        .then(function (cred) {
            var safe = Object.assign({}, data);
            delete safe.password;
            safe.id = cred.user.uid;
            safe.status = "active";
            safe.createdAt = serverTimestamp();
            return setDoc(doc(db, COLS.USERS, cred.user.uid), safe)
                .then(function () {
                    showNotification("User created!", "success");
                    return cred.user.uid;
                });
        })
        .catch(function (err) {
            var msgs = {
                "auth/email-already-in-use": "Email already in use.",
                "auth/weak-password": "Password too weak (min 6 chars)."
            };
            showNotification(msgs[err.code] || err.message, "error");
            return null;
        });
}

function getUsers() { return getData(COLS.USERS); }
function suspendUser(id) { return updateDataItem(COLS.USERS, id, { status: "suspended" }); }
function activateUser(id) { return updateDataItem(COLS.USERS, id, { status: "active" }); }

function createResident(data) {
    return addDataItem(COLS.RESIDENTS, Object.assign({ status: "active" }, data))
        .then(function (id) { if (id) showNotification("Resident added!", "success"); return id; });
}
function getResidents() { return getData(COLS.RESIDENTS); }
function updateResident(id, u) { return updateDataItem(COLS.RESIDENTS, id, u); }
function deleteResident(id) { return deleteDataItem(COLS.RESIDENTS, id); }

function createDocumentRequest(data) {
    return addDataItem(COLS.DOCUMENTS, Object.assign({ status: "pending" }, data));
}
function updateDocumentStatus(id, status) { return updateDataItem(COLS.DOCUMENTS, id, { status: status }); }
function getDocuments(userId) {
    return userId
        ? queryData(COLS.DOCUMENTS, "userId", "==", userId)
        : getData(COLS.DOCUMENTS);
}

function createBlotterReport(data) {
    var promise = (data.photos && data.photos.length)
        ? compressPhotos(data.photos).then(function (compressed) {
            var d = Object.assign({}, data, { photos: compressed });
            return addDataItem(COLS.BLOTTERS, Object.assign({ status: "pending" }, d));
        })
        : addDataItem(COLS.BLOTTERS, Object.assign({ status: "pending" }, data));

    return promise.catch(function (err) {
        console.error("createBlotterReport error:", err);
        // Save without photos if too large
        var safe = Object.assign({}, data, { photos: [], photoCount: 0 });
        showNotification("Photos too large — saving without photos.", "warning");
        return addDataItem(COLS.BLOTTERS, Object.assign({ status: "pending" }, safe));
    });
}
function updateBlotterStatus(id, status) { return updateDataItem(COLS.BLOTTERS, id, { status: status }); }
function getBlotters(userId) {
    return userId
        ? queryData(COLS.BLOTTERS, "userId", "==", userId)
        : getData(COLS.BLOTTERS);
}

function createAnnouncement(data) {
    return addDataItem(COLS.ANNOUNCEMENTS, Object.assign({ status: "active" }, data))
        .then(function (id) { if (id) showNotification("Announcement posted!", "success"); return id; });
}
function updateAnnouncement(id, u) { return updateDataItem(COLS.ANNOUNCEMENTS, id, u); }
function deleteAnnouncement(id) { return deleteDataItem(COLS.ANNOUNCEMENTS, id); }
function getAnnouncements() { return getData(COLS.ANNOUNCEMENTS); }

function createPayment(data) { return addDataItem(COLS.PAYMENTS, Object.assign({ status: "pending" }, data)); }
function updatePaymentStatus(id, status) { return updateDataItem(COLS.PAYMENTS, id, { status: status }); }
function getPayments(userId) {
    return userId
        ? queryData(COLS.PAYMENTS, "userId", "==", userId)
        : getData(COLS.PAYMENTS);
}

/* ════════════════════════
   PRINT HELPERS
════════════════════════ */
function printDocument(d) {
    var now = new Date().toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" });
    var req = d.createdAt && d.createdAt.toDate
        ? d.createdAt.toDate().toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" }) : "—";
    var html = "<!DOCTYPE html><html><head><meta charset='UTF-8'><title>Document Request</title>"
        + "<style>body{font-family:Arial,sans-serif;max-width:700px;margin:40px auto;padding:0 20px}"
        + ".hdr{text-align:center;border-bottom:2px solid #000;padding-bottom:14px;margin-bottom:18px}"
        + ".hdr h2{margin:0;font-size:1rem;text-transform:uppercase}.hdr p{margin:2px 0;font-size:0.8rem}"
        + ".ttl{text-align:center;font-weight:bold;text-transform:uppercase;letter-spacing:2px;"
        + "margin:18px 0;border:1px solid #000;padding:8px}"
        + "table{width:100%;border-collapse:collapse;margin-top:14px}"
        + "td{padding:8px 10px;font-size:0.86rem;border-bottom:1px solid #ddd}"
        + "td:first-child{font-weight:bold;width:38%;color:#444}"
        + ".footer{margin-top:50px;display:flex;justify-content:space-between}"
        + ".sig{text-align:center;border-top:1px solid #000;padding-top:8px;width:190px;font-size:0.78rem}"
        + ".pdate{text-align:right;font-size:0.72rem;color:#666;margin-top:10px}"
        + "@media print{button{display:none!important}}</style></head><body>"
        + "<div class='hdr'><h2>Republic of the Philippines</h2>"
        + "<h2>Province of Negros Occidental — Municipality of Pontevedra</h2>"
        + "<h2>Barangay General Malvar</h2>"
        + "<p>Barangay Hall, General Malvar, Pontevedra, Negros Occidental</p></div>"
        + "<div class='ttl'>Document Request Receipt</div>"
        + "<table>"
        + "<tr><td>Request ID</td><td>" + (d.requestId || d.id && d.id.slice(0, 12) || "—") + "</td></tr>"
        + "<tr><td>Resident Name</td><td>" + (d.residentName || "—") + "</td></tr>"
        + "<tr><td>Document Type</td><td>" + (d.documentType || "—") + "</td></tr>"
        + "<tr><td>Purpose</td><td>" + (d.purpose || "—") + "</td></tr>"
        + "<tr><td>Copies</td><td>" + (d.copies || 1) + "</td></tr>"
        + "<tr><td>Date Requested</td><td>" + req + "</td></tr>"
        + "<tr><td>Status</td><td><strong>" + (d.status || "pending").toUpperCase() + "</strong></td></tr>"
        + (d.notes ? "<tr><td>Notes</td><td>" + d.notes + "</td></tr>" : "")
        + "</table>"
        + "<div class='footer'>"
        + "<div class='sig'>Requesting Party<br><br><br>" + (d.residentName || "_______________") + "</div>"
        + "<div class='sig'>Verified By<br><br><br>Barangay Secretary</div>"
        + "<div class='sig'>Approved By<br><br><br>Punong Barangay</div>"
        + "</div>"
        + "<div class='pdate'>Printed: " + now + "</div><br>"
        + "<button onclick='window.print()' style='padding:8px 20px;cursor:pointer;margin-right:8px;'>🖨️ Print</button>"
        + "<button onclick='window.close()' style='padding:8px 20px;cursor:pointer;'>✕ Close</button>"
        + "</body></html>";
    var w = window.open("", "_blank", "width=750,height=650");
    w.document.write(html); w.document.close();
}

function printBlotter(b) {
    var now = new Date().toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" });
    var rep = b.createdAt && b.createdAt.toDate
        ? b.createdAt.toDate().toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" }) : "—";
    var inc = b.date ? new Date(b.date).toLocaleString("en-PH") : "—";
    var photos = (b.photos && b.photos.length)
        ? "<p style='font-weight:bold;margin-top:18px;margin-bottom:6px;'>Photos (" + b.photos.length + "):</p>"
        + "<div style='display:flex;flex-wrap:wrap;gap:8px'>"
        + b.photos.map(function (s) { return "<img src='" + s + "' style='width:150px;height:120px;object-fit:cover;border:1px solid #ccc;border-radius:4px;'>"; }).join("")
        + "</div>"
        : "";
    var html = "<!DOCTYPE html><html><head><meta charset='UTF-8'><title>Blotter Report</title>"
        + "<style>body{font-family:Arial,sans-serif;max-width:700px;margin:40px auto;padding:0 20px}"
        + ".hdr{text-align:center;border-bottom:2px solid #000;padding-bottom:14px;margin-bottom:18px}"
        + ".hdr h2{margin:0;font-size:1rem;text-transform:uppercase}.hdr p{margin:2px 0;font-size:0.8rem}"
        + ".ttl{text-align:center;font-weight:bold;text-transform:uppercase;letter-spacing:2px;"
        + "margin:18px 0;border:1px solid #000;padding:8px}"
        + "table{width:100%;border-collapse:collapse;margin-top:14px}"
        + "td{padding:8px 10px;font-size:0.86rem;border-bottom:1px solid #ddd;vertical-align:top}"
        + "td:first-child{font-weight:bold;width:35%;color:#444}"
        + ".desc{border:1px solid #ccc;padding:12px;min-height:70px;font-size:0.86rem;"
        + "margin-top:12px;border-radius:4px;white-space:pre-wrap}"
        + ".footer{margin-top:50px;display:flex;justify-content:space-between}"
        + ".sig{text-align:center;border-top:1px solid #000;padding-top:8px;width:190px;font-size:0.78rem}"
        + ".pdate{text-align:right;font-size:0.72rem;color:#666;margin-top:10px}"
        + "@media print{button{display:none!important}}</style></head><body>"
        + "<div class='hdr'><h2>Republic of the Philippines</h2>"
        + "<h2>Province of Negros Occidental — Municipality of Pontevedra</h2>"
        + "<h2>Barangay General Malvar</h2>"
        + "<p>Barangay Hall, General Malvar, Pontevedra, Negros Occidental</p></div>"
        + "<div class='ttl'>Barangay Blotter Report</div>"
        + "<table>"
        + "<tr><td>Blotter ID</td><td>" + (b.blotterId || b.id && b.id.slice(0, 12) || "—") + "</td></tr>"
        + "<tr><td>Incident Title</td><td>" + (b.title || "—") + "</td></tr>"
        + "<tr><td>Incident Type</td><td>" + (b.type || "—") + "</td></tr>"
        + "<tr><td>Reporter</td><td>" + (b.reporterName || "—") + "</td></tr>"
        + "<tr><td>Date & Time of Incident</td><td>" + inc + "</td></tr>"
        + "<tr><td>Location</td><td>" + (b.location || "—") + "</td></tr>"
        + "<tr><td>Date Filed</td><td>" + rep + "</td></tr>"
        + "<tr><td>Status</td><td><strong>" + (b.status || "pending").toUpperCase() + "</strong></td></tr>"
        + "</table>"
        + "<p style='font-weight:bold;margin-top:18px;margin-bottom:6px;'>Incident Description:</p>"
        + "<div class='desc'>" + (b.description || "—") + "</div>"
        + photos
        + "<div class='footer'>"
        + "<div class='sig'>Complainant<br><br><br>" + (b.reporterName || "_______________") + "</div>"
        + "<div class='sig'>Recorded By<br><br><br>Barangay Secretary</div>"
        + "<div class='sig'>Noted By<br><br><br>Punong Barangay</div>"
        + "</div>"
        + "<div class='pdate'>Printed: " + now + "</div><br>"
        + "<button onclick='window.print()' style='padding:8px 20px;cursor:pointer;margin-right:8px;'>🖨️ Print</button>"
        + "<button onclick='window.close()' style='padding:8px 20px;cursor:pointer;'>✕ Close</button>"
        + "</body></html>";
    var w = window.open("", "_blank", "width=750,height=700");
    w.document.write(html); w.document.close();
}

/* ════════════════════════
   SEED DEFAULT DATA
════════════════════════ */
function seedDefaultData() {
    var officials = [
        { name: "John Paul Ramilla", position: "Punong Barangay", contact: "0993-641-8905", status: "active" },
        { name: "Abbygel Ramas", position: "Barangay Secretary", contact: "0956-889-3415", status: "active" },
        { name: "Rafayla Demerin", position: "Barangay Treasurer", contact: "0910-964-3932", status: "active" },
        { name: "Lee Alolod", position: "Kagawad", contact: "0976-421-4780", status: "active" },
        { name: "Renjay Lopez", position: "Kagawad", contact: "0981-244-5963", status: "active" },
        { name: "Jade Samillano", position: "Kagawad", contact: "0951-608-4129", status: "active" }
    ];
    var announcements = [
        { title: "Barangay Assembly Meeting", content: "All residents are invited to attend the Quarterly Barangay Assembly on March 15, 2026 at 2:00 PM at the Barangay Hall.", category: "general", status: "active" },
        { title: "Free Medical Mission", content: "The Barangay Health Center will conduct a Free Medical and Dental Mission on March 20, 2026. Bring your Barangay ID.", category: "health", status: "active" },
        { title: "Calamity Cash Distribution", content: "Distribution of cash assistance for qualified beneficiaries. Please bring your valid ID and proof of damage.", category: "urgent", status: "active" }
    ];
    var promises = [];
    officials.forEach(function (o) { promises.push(addDataItem(COLS.OFFICIALS, o)); });
    announcements.forEach(function (a) { promises.push(addDataItem(COLS.ANNOUNCEMENTS, a)); });
    return Promise.all(promises).then(function () {
        showNotification("Default data seeded!", "success");
        console.log("✅ Seed complete!");
    });
}


/* ════════════════════════
   DOMAIN FUNCTIONS
════════════════════════ */
function createUser(data) {
    return createUserWithEmailAndPassword(auth, data.email, data.password)
        .then(function (cred) {
            var safe = Object.assign({}, data);
            delete safe.password;
            safe.id = cred.user.uid;
            safe.status = "active";
            safe.createdAt = serverTimestamp();
            return setDoc(doc(db, COLS.USERS, cred.user.uid), safe)
                .then(function () {
                    showNotification("User created!", "success");
                    return cred.user.uid;
                });
        })
        .catch(function (err) {
            var msgs = {
                "auth/email-already-in-use": "Email already in use.",
                "auth/weak-password": "Password too weak (min 6 chars)."
            };
            showNotification(msgs[err.code] || err.message, "error");
            return null;
        });
}

function getUsers() { return getData(COLS.USERS); }
function suspendUser(id) { return updateDataItem(COLS.USERS, id, { status: "suspended" }); }
function activateUser(id) { return updateDataItem(COLS.USERS, id, { status: "active" }); }

function createResident(data) {
    return addDataItem(COLS.RESIDENTS, Object.assign({ status: "active" }, data))
        .then(function (id) { if (id) showNotification("Resident added!", "success"); return id; });
}
function getResidents() { return getData(COLS.RESIDENTS); }
function updateResident(id, u) { return updateDataItem(COLS.RESIDENTS, id, u); }
function deleteResident(id) { return deleteDataItem(COLS.RESIDENTS, id); }

function createDocumentRequest(data) {
    return addDataItem(COLS.DOCUMENTS, Object.assign({ status: "pending" }, data));
}
function updateDocumentStatus(id, status) { return updateDataItem(COLS.DOCUMENTS, id, { status: status }); }
function getDocuments(userId) {
    return userId
        ? queryData(COLS.DOCUMENTS, "userId", "==", userId)
        : getData(COLS.DOCUMENTS);
}

function createBlotterReport(data) {
    var promise = (data.photos && data.photos.length)
        ? compressPhotos(data.photos).then(function (compressed) {
            var d = Object.assign({}, data, { photos: compressed });
            return addDataItem(COLS.BLOTTERS, Object.assign({ status: "pending" }, d));
        })
        : addDataItem(COLS.BLOTTERS, Object.assign({ status: "pending" }, data));

    return promise.catch(function (err) {
        console.error("createBlotterReport error:", err);
        // Save without photos if too large
        var safe = Object.assign({}, data, { photos: [], photoCount: 0 });
        showNotification("Photos too large — saving without photos.", "warning");
        return addDataItem(COLS.BLOTTERS, Object.assign({ status: "pending" }, safe));
    });
}
function updateBlotterStatus(id, status) { return updateDataItem(COLS.BLOTTERS, id, { status: status }); }
function getBlotters(userId) {
    return userId
        ? queryData(COLS.BLOTTERS, "userId", "==", userId)
        : getData(COLS.BLOTTERS);
}

function createAnnouncement(data) {
    return addDataItem(COLS.ANNOUNCEMENTS, Object.assign({ status: "active" }, data))
        .then(function (id) { if (id) showNotification("Announcement posted!", "success"); return id; });
}
function updateAnnouncement(id, u) { return updateDataItem(COLS.ANNOUNCEMENTS, id, u); }
function deleteAnnouncement(id) { return deleteDataItem(COLS.ANNOUNCEMENTS, id); }
function getAnnouncements() { return getData(COLS.ANNOUNCEMENTS); }

function createPayment(data) { return addDataItem(COLS.PAYMENTS, Object.assign({ status: "pending" }, data)); }
function updatePaymentStatus(id, status) { return updateDataItem(COLS.PAYMENTS, id, { status: status }); }
function getPayments(userId) {
    return userId
        ? queryData(COLS.PAYMENTS, "userId", "==", userId)
        : getData(COLS.PAYMENTS);
}

/* ════════════════════════
   PRINT HELPERS
════════════════════════ */
function printDocument(d) {
    var now = new Date().toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" });
    var req = d.createdAt && d.createdAt.toDate
        ? d.createdAt.toDate().toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" }) : "—";
    var html = "<!DOCTYPE html><html><head><meta charset='UTF-8'><title>Document Request</title>"
        + "<style>body{font-family:Arial,sans-serif;max-width:700px;margin:40px auto;padding:0 20px}"
        + ".hdr{text-align:center;border-bottom:2px solid #000;padding-bottom:14px;margin-bottom:18px}"
        + ".hdr h2{margin:0;font-size:1rem;text-transform:uppercase}.hdr p{margin:2px 0;font-size:0.8rem}"
        + ".ttl{text-align:center;font-weight:bold;text-transform:uppercase;letter-spacing:2px;"
        + "margin:18px 0;border:1px solid #000;padding:8px}"
        + "table{width:100%;border-collapse:collapse;margin-top:14px}"
        + "td{padding:8px 10px;font-size:0.86rem;border-bottom:1px solid #ddd}"
        + "td:first-child{font-weight:bold;width:38%;color:#444}"
        + ".footer{margin-top:50px;display:flex;justify-content:space-between}"
        + ".sig{text-align:center;border-top:1px solid #000;padding-top:8px;width:190px;font-size:0.78rem}"
        + ".pdate{text-align:right;font-size:0.72rem;color:#666;margin-top:10px}"
        + "@media print{button{display:none!important}}</style></head><body>"
        + "<div class='hdr'><h2>Republic of the Philippines</h2>"
        + "<h2>Province of Negros Occidental — Municipality of Pontevedra</h2>"
        + "<h2>Barangay General Malvar</h2>"
        + "<p>Barangay Hall, General Malvar, Pontevedra, Negros Occidental</p></div>"
        + "<div class='ttl'>Document Request Receipt</div>"
        + "<table>"
        + "<tr><td>Request ID</td><td>" + (d.requestId || d.id && d.id.slice(0, 12) || "—") + "</td></tr>"
        + "<tr><td>Resident Name</td><td>" + (d.residentName || "—") + "</td></tr>"
        + "<tr><td>Document Type</td><td>" + (d.documentType || "—") + "</td></tr>"
        + "<tr><td>Purpose</td><td>" + (d.purpose || "—") + "</td></tr>"
        + "<tr><td>Copies</td><td>" + (d.copies || 1) + "</td></tr>"
        + "<tr><td>Date Requested</td><td>" + req + "</td></tr>"
        + "<tr><td>Status</td><td><strong>" + (d.status || "pending").toUpperCase() + "</strong></td></tr>"
        + (d.notes ? "<tr><td>Notes</td><td>" + d.notes + "</td></tr>" : "")
        + "</table>"
        + "<div class='footer'>"
        + "<div class='sig'>Requesting Party<br><br><br>" + (d.residentName || "_______________") + "</div>"
        + "<div class='sig'>Verified By<br><br><br>Barangay Secretary</div>"
        + "<div class='sig'>Approved By<br><br><br>Punong Barangay</div>"
        + "</div>"
        + "<div class='pdate'>Printed: " + now + "</div><br>"
        + "<button onclick='window.print()' style='padding:8px 20px;cursor:pointer;margin-right:8px;'>🖨️ Print</button>"
        + "<button onclick='window.close()' style='padding:8px 20px;cursor:pointer;'>✕ Close</button>"
        + "</body></html>";
    var w = window.open("", "_blank", "width=750,height=650");
    w.document.write(html); w.document.close();
}

function printBlotter(b) {
    var now = new Date().toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" });
    var rep = b.createdAt && b.createdAt.toDate
        ? b.createdAt.toDate().toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" }) : "—";
    var inc = b.date ? new Date(b.date).toLocaleString("en-PH") : "—";
    var photos = (b.photos && b.photos.length)
        ? "<p style='font-weight:bold;margin-top:18px;margin-bottom:6px;'>Photos (" + b.photos.length + "):</p>"
        + "<div style='display:flex;flex-wrap:wrap;gap:8px'>"
        + b.photos.map(function (s) { return "<img src='" + s + "' style='width:150px;height:120px;object-fit:cover;border:1px solid #ccc;border-radius:4px;'>"; }).join("")
        + "</div>"
        : "";
    var html = "<!DOCTYPE html><html><head><meta charset='UTF-8'><title>Blotter Report</title>"
        + "<style>body{font-family:Arial,sans-serif;max-width:700px;margin:40px auto;padding:0 20px}"
        + ".hdr{text-align:center;border-bottom:2px solid #000;padding-bottom:14px;margin-bottom:18px}"
        + ".hdr h2{margin:0;font-size:1rem;text-transform:uppercase}.hdr p{margin:2px 0;font-size:0.8rem}"
        + ".ttl{text-align:center;font-weight:bold;text-transform:uppercase;letter-spacing:2px;"
        + "margin:18px 0;border:1px solid #000;padding:8px}"
        + "table{width:100%;border-collapse:collapse;margin-top:14px}"
        + "td{padding:8px 10px;font-size:0.86rem;border-bottom:1px solid #ddd;vertical-align:top}"
        + "td:first-child{font-weight:bold;width:35%;color:#444}"
        + ".desc{border:1px solid #ccc;padding:12px;min-height:70px;font-size:0.86rem;"
        + "margin-top:12px;border-radius:4px;white-space:pre-wrap}"
        + ".footer{margin-top:50px;display:flex;justify-content:space-between}"
        + ".sig{text-align:center;border-top:1px solid #000;padding-top:8px;width:190px;font-size:0.78rem}"
        + ".pdate{text-align:right;font-size:0.72rem;color:#666;margin-top:10px}"
        + "@media print{button{display:none!important}}</style></head><body>"
        + "<div class='hdr'><h2>Republic of the Philippines</h2>"
        + "<h2>Province of Negros Occidental — Municipality of Pontevedra</h2>"
        + "<h2>Barangay General Malvar</h2>"
        + "<p>Barangay Hall, General Malvar, Pontevedra, Negros Occidental</p></div>"
        + "<div class='ttl'>Barangay Blotter Report</div>"
        + "<table>"
        + "<tr><td>Blotter ID</td><td>" + (b.blotterId || b.id && b.id.slice(0, 12) || "—") + "</td></tr>"
        + "<tr><td>Incident Title</td><td>" + (b.title || "—") + "</td></tr>"
        + "<tr><td>Incident Type</td><td>" + (b.type || "—") + "</td></tr>"
        + "<tr><td>Reporter</td><td>" + (b.reporterName || "—") + "</td></tr>"
        + "<tr><td>Date & Time of Incident</td><td>" + inc + "</td></tr>"
        + "<tr><td>Location</td><td>" + (b.location || "—") + "</td></tr>"
        + "<tr><td>Date Filed</td><td>" + rep + "</td></tr>"
        + "<tr><td>Status</td><td><strong>" + (b.status || "pending").toUpperCase() + "</strong></td></tr>"
        + "</table>"
        + "<p style='font-weight:bold;margin-top:18px;margin-bottom:6px;'>Incident Description:</p>"
        + "<div class='desc'>" + (b.description || "—") + "</div>"
        + photos
        + "<div class='footer'>"
        + "<div class='sig'>Complainant<br><br><br>" + (b.reporterName || "_______________") + "</div>"
        + "<div class='sig'>Recorded By<br><br><br>Barangay Secretary</div>"
        + "<div class='sig'>Noted By<br><br><br>Punong Barangay</div>"
        + "</div>"
        + "<div class='pdate'>Printed: " + now + "</div><br>"
        + "<button onclick='window.print()' style='padding:8px 20px;cursor:pointer;margin-right:8px;'>🖨️ Print</button>"
        + "<button onclick='window.close()' style='padding:8px 20px;cursor:pointer;'>✕ Close</button>"
        + "</body></html>";
    var w = window.open("", "_blank", "width=750,height=700");
    w.document.write(html); w.document.close();
}

/* ════════════════════════
   SEED DEFAULT DATA
════════════════════════ */
function seedDefaultData() {
    var officials = [
        { name: "John Paul Ramilla", position: "Punong Barangay", contact: "0993-641-8905", status: "active" },
        { name: "Abbygel Ramas", position: "Barangay Secretary", contact: "0956-889-3415", status: "active" },
        { name: "Rafayla Demerin", position: "Barangay Treasurer", contact: "0910-964-3932", status: "active" },
        { name: "Lee Alolod", position: "Kagawad", contact: "0976-421-4780", status: "active" },
        { name: "Renjay Lopez", position: "Kagawad", contact: "0981-244-5963", status: "active" },
        { name: "Jade Samillano", position: "Kagawad", contact: "0951-608-4129", status: "active" }
    ];
    var announcements = [
        { title: "Barangay Assembly Meeting", content: "All residents are invited to attend the Quarterly Barangay Assembly on March 15, 2026 at 2:00 PM at the Barangay Hall.", category: "general", status: "active" },
        { title: "Free Medical Mission", content: "The Barangay Health Center will conduct a Free Medical and Dental Mission on March 20, 2026. Bring your Barangay ID.", category: "health", status: "active" },
        { title: "Calamity Cash Distribution", content: "Distribution of cash assistance for qualified beneficiaries. Please bring your valid ID and proof of damage.", category: "urgent", status: "active" }
    ];
    var promises = [];
    officials.forEach(function (o) { promises.push(addDataItem(COLS.OFFICIALS, o)); });
    announcements.forEach(function (a) { promises.push(addDataItem(COLS.ANNOUNCEMENTS, a)); });
    return Promise.all(promises).then(function () {
        showNotification("Default data seeded!", "success");
        console.log("✅ Seed complete!");
    });
}



window.db = db;
window.auth = auth;
window.COLS = COLS;
window.showNotification = showNotification;
window.getCurrentUser = getCurrentUser;
window.saveSession = saveSession;
window.clearSession = clearSession;
window.handleLogin = handleLogin;
window.handleSignup = handleSignup;
window.logoutUser = logoutUser;
window._sendPasswordResetEmail = _sendPasswordResetEmail;
window.getData = getData;
window.getDataById = getDataById;
window.addDataItem = addDataItem;
window.updateDataItem = updateDataItem;
window.deleteDataItem = deleteDataItem;
window.queryData = queryData;
window.listenToCollection = listenToCollection;
window.createUser = createUser;
window.getUsers = getUsers;
window.suspendUser = suspendUser;
window.activateUser = activateUser;
window.createResident = createResident;
window.getResidents = getResidents;
window.updateResident = updateResident;
window.deleteResident = deleteResident;
window.createDocumentRequest = createDocumentRequest;
window.updateDocumentStatus = updateDocumentStatus;
window.getDocuments = getDocuments;
window.createBlotterReport = createBlotterReport;
window.updateBlotterStatus = updateBlotterStatus;
window.getBlotters = getBlotters;
window.createAnnouncement = createAnnouncement;
window.updateAnnouncement = updateAnnouncement;
window.deleteAnnouncement = deleteAnnouncement;
window.getAnnouncements = getAnnouncements;
window.createPayment = createPayment;
window.updatePaymentStatus = updatePaymentStatus;
window.getPayments = getPayments;
window.printDocument = printDocument;
window.printBlotter = printBlotter;
window.seedDefaultData = seedDefaultData;
window.generateId = function (p) { return (p || "ID") + "-" + Date.now() + "-" + Math.random().toString(36).substr(2, 6).toUpperCase(); };
window.formatDate = function (d) { return new Date(d).toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" }); };

/* ════════════════════════
   MARK READY — must be LAST
════════════════════════ */
window._firebaseReady = true;
document.dispatchEvent(new Event("firebaseReady"));
console.log("✅ DigiBaryo Firebase v4 ready");