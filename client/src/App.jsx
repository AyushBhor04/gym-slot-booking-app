import { useEffect, useMemo, useState } from "react";
import { apiFetch, setToken, getToken, clearToken } from "./api";

function today() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

function safeJsonParse(s) {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

const USER_KEY = "kenzo_user";

function saveUser(u) {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(u || null));
  } catch {}
}

function readUser() {
  try {
    return safeJsonParse(localStorage.getItem(USER_KEY) || "");
  } catch {
    return null;
  }
}

export default function App() {
  const [tokenExists, setTokenExists] = useState(!!getToken());
  const [user, setUser] = useState(() => readUser());

  const [mode, setMode] = useState("login"); // login | signup
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  // login
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  // signup
  const [fullName, setFullName] = useState("");
  const [signupUsername, setSignupUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState("prefer_not_to_say");
  const [dob, setDob] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // app
  const [date, setDate] = useState(today());
  const [slots, setSlots] = useState([]);
  const [bookings, setBookings] = useState([]);

  // admin
  const [adminTab, setAdminTab] = useState("book"); // book | mine | admin
  const [adminBookings, setAdminBookings] = useState([]);

  // ✅ capacity settings
  const [defaultCapacity, setDefaultCapacity] = useState(10);
  const [capacityInput, setCapacityInput] = useState("10");

  const isAuthed = tokenExists;
  const isAdmin = user?.role === "admin" || user?.username === "gymadmin";

  function cxBtn(active) {
    return {
      ...styles.navBtn,
      ...(active ? styles.navBtnActive : {}),
    };
  }

  const navbar = useMemo(() => {
    return (
      <div style={styles.navbar}>
        <div style={styles.brandRow}>
          <div style={styles.logoDot}>🏋️</div>
          <div>
            <div style={styles.brandTitle}>Kenzo Fitness</div>
            {isAuthed && (
              <div style={styles.brandSub}>
                Welcome, <b>{user?.username || "user"}</b> {isAdmin ? "👑" : "👋"}
              </div>
            )}
          </div>
        </div>

        <div style={styles.navRight}>
          {!isAuthed ? (
            <>
              <button
                onClick={() => {
                  setError("");
                  setMsg("");
                  setMode("login");
                }}
                style={cxBtn(mode === "login")}
              >
                Login
              </button>
              <button
                onClick={() => {
                  setError("");
                  setMsg("");
                  setMode("signup");
                }}
                style={cxBtn(mode === "signup")}
              >
                Signup
              </button>
            </>
          ) : (
            <button
              onClick={() => {
                clearToken();
                saveUser(null);
                setUser(null);
                setTokenExists(false);
                setSlots([]);
                setBookings([]);
                setAdminBookings([]);
                setAdminTab("book");
                setMsg("Logged out.");
              }}
              style={styles.logoutBtn}
            >
              Logout
            </button>
          )}
        </div>
      </div>
    );
  }, [isAuthed, mode, user, isAdmin]);

  async function loadSlotsAndMine(selectedDate) {
    setLoading(true);
    setError("");
    setMsg("");
    try {
      const a = await apiFetch(`/api/slots?date=${selectedDate}`);
      setSlots(a.slots || []);
      if (typeof a.defaultCapacity === "number") {
        setDefaultCapacity(a.defaultCapacity);
        setCapacityInput(String(a.defaultCapacity));
      }

      const b = await apiFetch(`/api/bookings?date=${selectedDate}`);
      setBookings(b.bookings || []);
    } catch (e) {
      setError(e.message || "Failed to load data");
    } finally {
      setLoading(false);
    }
  }

  async function loadAdminBookings(selectedDate) {
    setLoading(true);
    setError("");
    setMsg("");
    try {
      const r = await apiFetch(`/api/admin/bookings?date=${selectedDate}`);
      setAdminBookings(r.bookings || []);
    } catch (e) {
      setError(e.message || "Failed to load admin bookings");
    } finally {
      setLoading(false);
    }
  }

  // ✅ load capacity setting explicitly when Admin tab opens
  async function loadCapacitySetting() {
    if (!isAdmin) return;
    try {
      const r = await apiFetch("/api/admin/capacity");
      const cap = Number(r.defaultCapacity);
      if (Number.isFinite(cap)) {
        setDefaultCapacity(cap);
        setCapacityInput(String(cap));
      }
    } catch (e) {
      // don’t hard-fail the UI
    }
  }

  useEffect(() => {
    if (!isAuthed) return;
    loadSlotsAndMine(date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthed, date]);

  useEffect(() => {
    if (!isAuthed) return;
    if (isAdmin && adminTab === "admin") {
      loadAdminBookings(date);
      loadCapacitySetting();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthed, isAdmin, adminTab, date]);

  async function handleLogin(e) {
    e.preventDefault();
    setError("");
    setMsg("");

    if (!username.trim()) return setError("Username is required");
    if (!password) return setError("Password is required");

    setLoading(true);
    try {
      const r = await apiFetch("/api/auth/login", {
        method: "POST",
        body: { username, password },
      });

      setToken(r.token);
      setTokenExists(true);

      const u = r.user || { username: username.trim().toLowerCase(), role: "user" };
      setUser(u);
      saveUser(u);

      setMsg("Login successful ✅");
      setAdminTab("book");
    } catch (e2) {
      setError(e2.message || "Login failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignup(e) {
    e.preventDefault();
    setError("");
    setMsg("");

    if (fullName.trim().length < 3) return setError("Full name must be at least 3 characters");
    if (signupUsername.trim().length < 3) return setError("Username must be at least 3 characters");
    if (!email.includes("@")) return setError("Please enter a valid email");
    if (!/^\d{10,15}$/.test(phone.trim())) return setError("Phone must be 10 to 15 digits");
    if (!dob) return setError("Date of birth is required");
    if (signupPassword.length < 6) return setError("Password must be at least 6 characters");
    if (signupPassword !== confirmPassword) return setError("Passwords do not match");

    setLoading(true);
    try {
      const r = await apiFetch("/api/auth/signup", {
        method: "POST",
        body: {
          fullName,
          username: signupUsername,
          email,
          phone,
          gender,
          dob,
          password: signupPassword,
          confirmPassword,
        },
      });

      setMsg(r.message || "Registration successful. Please login.");
      setMode("login");
      setUsername(signupUsername);
      setPassword("");
    } catch (e2) {
      setError(e2.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  async function bookSlot(slotId) {
    setError("");
    setMsg("");
    setLoading(true);
    try {
      const r = await apiFetch("/api/bookings", {
        method: "POST",
        body: { date, slotId },
      });
      setMsg(r.message || "Booked ✅");
      await loadSlotsAndMine(date);
      if (isAdmin && adminTab === "admin") await loadAdminBookings(date);
    } catch (e) {
      setError(e.message || "Booking failed");
    } finally {
      setLoading(false);
    }
  }

  async function cancelBooking(id) {
    setError("");
    setMsg("");
    setLoading(true);
    try {
      const r = await apiFetch(`/api/bookings/${id}`, { method: "DELETE" });
      setMsg(r.message || "Cancelled ✅");
      await loadSlotsAndMine(date);
      if (isAdmin && adminTab === "admin") await loadAdminBookings(date);
    } catch (e) {
      setError(e.message || "Cancel failed");
    } finally {
      setLoading(false);
    }
  }

  // ✅ Save capacity
  async function saveCapacity() {
    setError("");
    setMsg("");

    const cap = Number(capacityInput);
    if (!Number.isFinite(cap) || cap < 1 || cap > 50) {
      setError("Capacity must be a number between 1 and 50");
      return;
    }

    setLoading(true);
    try {
      const r = await apiFetch("/api/admin/capacity", {
        method: "PUT",
        body: { defaultCapacity: cap },
      });

      setDefaultCapacity(r.defaultCapacity);
      setCapacityInput(String(r.defaultCapacity));
      setMsg("✅ Slot capacity updated");

      // refresh slots so left count updates instantly
      await loadSlotsAndMine(date);
    } catch (e) {
      setError(e.message || "Failed to update capacity");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={styles.page}>
      <div style={styles.bgGlowLeft} />
      <div style={styles.bgGlowRight} />

      <div style={styles.shell}>
        {navbar}

        {!isAuthed ? (
          <div style={styles.authOuter}>
            <div style={styles.authGrid}>
              <div style={styles.authCard}>
                <h1 style={styles.h1}>{mode === "login" ? "Login" : "Signup"}</h1>
                <p style={styles.sub}>
                  {mode === "login"
                    ? "Welcome back — book your slot in seconds."
                    : "Create your account — start your fitness routine today."}
                </p>

                {error ? <div style={styles.error}>{error}</div> : null}
                {msg ? <div style={styles.success}>{msg}</div> : null}

                {mode === "login" ? (
                  <form onSubmit={handleLogin} style={styles.form}>
                    <label style={styles.label}>Username</label>
                    <input
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Enter username"
                      style={styles.input}
                      autoComplete="username"
                    />

                    <label style={styles.label}>Password</label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      style={styles.input}
                      autoComplete="current-password"
                    />

                    <button disabled={loading} style={styles.primaryBtn}>
                      {loading ? "Please wait..." : "Login"}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleSignup} style={styles.form}>
                    <label style={styles.label}>Full Name</label>
                    <input value={fullName} onChange={(e) => setFullName(e.target.value)} style={styles.input} />

                    <label style={styles.label}>Username</label>
                    <input value={signupUsername} onChange={(e) => setSignupUsername(e.target.value)} style={styles.input} />

                    <label style={styles.label}>Email</label>
                    <input value={email} onChange={(e) => setEmail(e.target.value)} style={styles.input} />

                    <label style={styles.label}>Phone</label>
                    <input value={phone} onChange={(e) => setPhone(e.target.value)} style={styles.input} inputMode="numeric" />

                    <div style={styles.row2}>
                      <div style={{ flex: 1 }}>
                        <label style={styles.label}>Gender</label>
                        <select value={gender} onChange={(e) => setGender(e.target.value)} style={styles.input}>
                          <option value="male">Male</option>
                          <option value="female">Female</option>
                          <option value="other">Other</option>
                          <option value="prefer_not_to_say">Prefer not to say</option>
                        </select>
                      </div>
                      <div style={{ flex: 1 }}>
                        <label style={styles.label}>Date of Birth</label>
                        <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} style={styles.input} />
                      </div>
                    </div>

                    <label style={styles.label}>Password</label>
                    <input type="password" value={signupPassword} onChange={(e) => setSignupPassword(e.target.value)} style={styles.input} />

                    <label style={styles.label}>Confirm Password</label>
                    <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} style={styles.input} />

                    <button disabled={loading} style={styles.primaryBtn}>
                      {loading ? "Creating..." : "Create account"}
                    </button>
                  </form>
                )}
              </div>

              <div style={styles.heroCard}>
                <div style={styles.heroTopTag}>🔥 Train • Track • Transform</div>
                <div style={styles.heroTitle}>Kenzo Fitness</div>
                <div style={styles.heroText}>Book your gym slot fast, stay consistent, and build your routine.</div>
                <div style={styles.heroImgWrap}>
                  <div style={styles.heroImgFake}>
                    <div style={styles.heroImgOverlay} />
                    <div style={styles.heroImgCaption}>Your next session starts here.</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div style={styles.appWrap}>
            <div style={styles.cardWide}>
              <div style={styles.tabsRow}>
                <button onClick={() => setAdminTab("book")} style={cxBtn(adminTab === "book")}>
                  Book Slot
                </button>
                <button onClick={() => setAdminTab("mine")} style={cxBtn(adminTab === "mine")}>
                  My Bookings
                </button>
                {isAdmin && (
                  <button onClick={() => setAdminTab("admin")} style={cxBtn(adminTab === "admin")}>
                    Admin Panel
                  </button>
                )}
              </div>

              <div style={styles.cardHeaderRow}>
                <div>
                  <div style={styles.h2}>
                    {adminTab === "admin" ? "Admin Control Panel" : adminTab === "mine" ? "My Bookings" : "Book Slot"}
                  </div>
                  <div style={styles.sub}>Selected date controls the view.</div>
                </div>

                <div style={styles.dateBox}>
                  <div style={styles.dateLabel}>Selected date</div>
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={styles.dateInput} />
                </div>
              </div>

              {error ? <div style={styles.error}>{error}</div> : null}
              {msg ? <div style={styles.success}>{msg}</div> : null}

              {adminTab === "book" && (
                <div style={styles.panel}>
                  <div style={styles.panelTitleRow}>
                    <div style={styles.panelTitle}>Available Slots</div>
                    <div style={styles.badge}>Capacity: {defaultCapacity}</div>
                  </div>

                  <div style={styles.table}>
                    <div style={styles.thead}>
                      <div style={styles.timeCellHead}>Time</div>
                      <div style={styles.leftCellHead}>Left</div>
                      <div style={{ textAlign: "right" }}>Action</div>
                    </div>

                    {slots.map((s) => (
                      <div key={s.slotId} style={styles.trow}>
                        <div style={styles.timeCell}>{s.label}</div>
                        <div style={styles.leftCell}>{s.left}</div>
                        <div style={{ textAlign: "right" }}>
                          <button disabled={loading || s.left <= 0} onClick={() => bookSlot(s.slotId)} style={styles.bookBtn}>
                            Book
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {adminTab === "mine" && (
                <div style={styles.panel}>
                  <div style={styles.panelTitleRow}>
                    <div style={styles.panelTitle}>My Bookings</div>
                    <div style={styles.badge}>Count: {bookings.length}</div>
                  </div>

                  {bookings.length === 0 ? (
                    <div style={styles.empty}>No booking for this date.</div>
                  ) : (
                    bookings.map((b) => (
                      <div key={b._id} style={styles.bookingCard}>
                        <div style={styles.bookingTime}>{b.label}</div>
                        <div style={styles.bookingDate}>{b.date}</div>
                        <button disabled={loading} onClick={() => cancelBooking(b._id)} style={styles.cancelBtn}>
                          Cancel
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {adminTab === "admin" && isAdmin && (
                <div style={styles.panel}>
                  {/* ✅ Capacity Controls */}
                  <div style={styles.adminBox}>
                    <div style={styles.panelTitleRow}>
                      <div style={styles.panelTitle}>Slot Capacity Settings</div>
                      <div style={styles.badge}>Current: {defaultCapacity}</div>
                    </div>

                    <div style={styles.capacityRow}>
                      <input
                        value={capacityInput}
                        onChange={(e) => setCapacityInput(e.target.value)}
                        style={styles.capacityInput}
                        inputMode="numeric"
                        placeholder="Enter capacity (1-50)"
                      />
                      <button disabled={loading} onClick={saveCapacity} style={styles.primaryBtnSmall}>
                        {loading ? "Saving..." : "Save Capacity"}
                      </button>
                    </div>

                    <div style={styles.smallNote}>
                      Example: Set to <b>20</b> to allow 20 users per slot.
                    </div>
                  </div>

                  {/* ✅ Bookings list */}
                  <div style={{ marginTop: 14 }}>
                    <div style={styles.panelTitleRow}>
                      <div style={styles.panelTitle}>All Customer Bookings</div>
                      <div style={styles.badge}>Count: {adminBookings.length}</div>
                    </div>

                    <div style={styles.adminTable}>
                      <div style={styles.adminHead}>
                        <div>Date</div>
                        <div>Slot</div>
                        <div>Username</div>
                        <div>Customer</div>
                        <div>Email</div>
                        <div>Phone</div>
                      </div>

                      {adminBookings.map((b) => (
                        <div key={b._id} style={styles.adminRow}>
                          <div>{b.date}</div>
                          <div>{b.label}</div>
                          <div>{b.username || "-"}</div>
                          <div>{b.fullName || "-"}</div>
                          <div>{b.email || "-"}</div>
                          <div>{b.phone || "-"}</div>
                        </div>
                      ))}

                      {adminBookings.length === 0 && <div style={styles.empty}>No bookings found for this date.</div>}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// -------------------- Styles --------------------
const styles = {
  page: {
    minHeight: "100vh",
    background: "linear-gradient(120deg, #0a0f1c 0%, #060817 40%, #041a1d 100%)",
    color: "#eaf0ff",
    fontFamily: 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, "Helvetica Neue", Arial',
    position: "relative",
    overflow: "hidden",
  },
  bgGlowLeft: {
    position: "absolute",
    left: "-220px",
    top: "-220px",
    width: "520px",
    height: "520px",
    background: "radial-gradient(circle, rgba(163,99,255,0.45), transparent 60%)",
    filter: "blur(10px)",
  },
  bgGlowRight: {
    position: "absolute",
    right: "-220px",
    bottom: "-220px",
    width: "520px",
    height: "520px",
    background: "radial-gradient(circle, rgba(58,200,255,0.35), transparent 60%)",
    filter: "blur(10px)",
  },
  shell: { width: "100%", maxWidth: 1100, margin: "0 auto", padding: "24px 16px", position: "relative", zIndex: 2 },

  navbar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "14px 14px",
    borderRadius: 16,
    border: "1px solid rgba(255,255,255,0.08)",
    background: "rgba(10,15,28,0.55)",
    backdropFilter: "blur(10px)",
  },
  brandRow: { display: "flex", alignItems: "center", gap: 12 },
  logoDot: {
    width: 38,
    height: 38,
    borderRadius: 12,
    background: "rgba(138, 92, 255, 0.18)",
    display: "grid",
    placeItems: "center",
    border: "1px solid rgba(255,255,255,0.08)",
  },
  brandTitle: { fontWeight: 800, letterSpacing: 0.2, fontSize: 18 },
  brandSub: { opacity: 0.75, fontSize: 12, marginTop: 2 },
  navRight: { display: "flex", gap: 10, alignItems: "center" },
  navBtn: {
    padding: "8px 14px",
    borderRadius: 12,
    border: "1px solid rgba(255,255,255,0.10)",
    background: "rgba(255,255,255,0.04)",
    color: "#eaf0ff",
    cursor: "pointer",
    fontWeight: 700,
  },
  navBtnActive: { background: "rgba(138, 92, 255, 0.22)", border: "1px solid rgba(138, 92, 255, 0.35)" },
  logoutBtn: {
    padding: "8px 14px",
    borderRadius: 12,
    border: "1px solid rgba(255,255,255,0.10)",
    background: "rgba(255,255,255,0.05)",
    color: "#eaf0ff",
    cursor: "pointer",
    fontWeight: 800,
  },

  authOuter: { display: "flex", justifyContent: "center", marginTop: 18 },
  authGrid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, width: "100%" },

  authCard: {
    borderRadius: 18,
    border: "1px solid rgba(255,255,255,0.08)",
    background: "rgba(10,15,28,0.55)",
    backdropFilter: "blur(10px)",
    padding: 18,
  },
  heroCard: {
    borderRadius: 18,
    border: "1px solid rgba(255,255,255,0.08)",
    background: "rgba(10,15,28,0.35)",
    backdropFilter: "blur(10px)",
    padding: 18,
    position: "relative",
    overflow: "hidden",
  },
  heroTopTag: {
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    padding: "6px 10px",
    borderRadius: 999,
    border: "1px solid rgba(255,255,255,0.10)",
    background: "rgba(255,255,255,0.04)",
    fontSize: 12,
    opacity: 0.9,
    marginBottom: 12,
  },
  heroTitle: { fontSize: 26, fontWeight: 900, marginTop: 2 },
  heroText: { opacity: 0.8, marginTop: 6, lineHeight: 1.4, maxWidth: 420 },
  heroImgWrap: { marginTop: 14 },
  heroImgFake: {
    height: 260,
    borderRadius: 16,
    border: "1px solid rgba(255,255,255,0.08)",
    background: "linear-gradient(120deg, rgba(138,92,255,0.25), rgba(58,200,255,0.12))",
    position: "relative",
    overflow: "hidden",
  },
  heroImgOverlay: {
    position: "absolute",
    inset: 0,
    background: "radial-gradient(circle at 20% 20%, rgba(255,255,255,0.10), transparent 45%)",
  },
  heroImgCaption: {
    position: "absolute",
    left: 14,
    bottom: 12,
    padding: "8px 10px",
    borderRadius: 12,
    border: "1px solid rgba(255,255,255,0.10)",
    background: "rgba(0,0,0,0.25)",
    backdropFilter: "blur(8px)",
    fontWeight: 700,
  },

  h1: { fontSize: 32, margin: 0, fontWeight: 900 },
  h2: { fontSize: 20, margin: 0, fontWeight: 900 },
  sub: { opacity: 0.75, marginTop: 6, marginBottom: 14 },

  form: { display: "flex", flexDirection: "column", gap: 8 },
  label: { fontSize: 13, opacity: 0.9, fontWeight: 700, marginTop: 6 },
  input: {
    padding: "10px 12px",
    borderRadius: 12,
    border: "1px solid rgba(255,255,255,0.10)",
    background: "rgba(255,255,255,0.04)",
    color: "#eaf0ff",
    outline: "none",
  },
  row2: { display: "flex", gap: 10, marginTop: 4 },

  primaryBtn: {
    marginTop: 10,
    padding: "11px 12px",
    borderRadius: 14,
    border: "1px solid rgba(138, 92, 255, 0.45)",
    background: "linear-gradient(90deg, rgba(138,92,255,0.92), rgba(58,200,255,0.65))",
    color: "#0b1020",
    fontWeight: 900,
    cursor: "pointer",
  },

  error: {
    padding: "10px 12px",
    borderRadius: 12,
    border: "1px solid rgba(255,90,90,0.35)",
    background: "rgba(255,90,90,0.10)",
    color: "#ffd5d5",
    fontWeight: 700,
    marginBottom: 8,
  },
  success: {
    padding: "10px 12px",
    borderRadius: 12,
    border: "1px solid rgba(60,255,170,0.25)",
    background: "rgba(60,255,170,0.10)",
    color: "#d7ffef",
    fontWeight: 700,
    marginBottom: 8,
  },

  appWrap: { marginTop: 18, display: "flex", flexDirection: "column", gap: 14, alignItems: "center" },
  cardWide: {
    width: "100%",
    maxWidth: 1100,
    borderRadius: 18,
    border: "1px solid rgba(255,255,255,0.08)",
    background: "rgba(10,15,28,0.55)",
    backdropFilter: "blur(10px)",
    padding: 16,
  },
  tabsRow: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 },

  cardHeaderRow: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap", marginBottom: 10 },
  dateBox: { minWidth: 240, padding: 10, borderRadius: 14, border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.03)" },
  dateLabel: { fontSize: 12, opacity: 0.75, marginBottom: 6 },
  dateInput: { width: "100%", padding: "10px 12px", borderRadius: 12, border: "1px solid rgba(255,255,255,0.10)", background: "rgba(255,255,255,0.04)", color: "#eaf0ff", outline: "none" },

  panel: { borderRadius: 16, border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.03)", padding: 12 },
  panelTitleRow: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  panelTitle: { fontWeight: 900, fontSize: 16 },
  badge: { fontSize: 12, padding: "5px 10px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.10)", background: "rgba(255,255,255,0.04)", opacity: 0.9 },

  table: { marginTop: 10, borderRadius: 14, overflow: "hidden" },
  thead: { display: "grid", gridTemplateColumns: "1fr 90px 120px", columnGap: 12, padding: "10px 10px", fontSize: 12, opacity: 0.8, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 12, alignItems: "center" },
  trow: { display: "grid", gridTemplateColumns: "1fr 90px 120px", columnGap: 12, padding: "10px 10px", marginTop: 8, borderRadius: 12, border: "1px solid rgba(255,255,255,0.06)", background: "rgba(0,0,0,0.12)", alignItems: "center" },
  timeCellHead: { paddingRight: 10 },
  leftCellHead: { textAlign: "center" },
  timeCell: { paddingRight: 10, whiteSpace: "nowrap" },
  leftCell: { textAlign: "center", fontWeight: 800 },

  bookBtn: { padding: "8px 12px", borderRadius: 12, border: "1px solid rgba(138, 92, 255, 0.35)", background: "rgba(138, 92, 255, 0.25)", color: "#eaf0ff", fontWeight: 900, cursor: "pointer" },

  bookingCard: { marginTop: 10, padding: 12, borderRadius: 14, border: "1px solid rgba(255,255,255,0.08)", background: "rgba(0,0,0,0.12)" },
  bookingTime: { fontSize: 18, fontWeight: 900 },
  bookingDate: { opacity: 0.75, marginTop: 4, fontSize: 12 },
  cancelBtn: { marginTop: 10, padding: "8px 12px", borderRadius: 12, border: "1px solid rgba(255,120,120,0.35)", background: "rgba(255,120,120,0.12)", color: "#ffd5d5", fontWeight: 900, cursor: "pointer" },

  adminTable: { marginTop: 10, display: "flex", flexDirection: "column", gap: 8 },
  adminHead: { display: "grid", gridTemplateColumns: "110px 190px 120px 180px 220px 140px", gap: 10, padding: "10px", borderRadius: 12, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)", fontSize: 12, opacity: 0.85, fontWeight: 900 },
  adminRow: { display: "grid", gridTemplateColumns: "110px 190px 120px 180px 220px 140px", gap: 10, padding: "10px", borderRadius: 12, background: "rgba(0,0,0,0.12)", border: "1px solid rgba(255,255,255,0.06)", fontSize: 13 },

  adminBox: { padding: 12, borderRadius: 14, border: "1px solid rgba(255,255,255,0.08)", background: "rgba(0,0,0,0.10)" },
  capacityRow: { marginTop: 10, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" },
  capacityInput: { flex: "0 0 220px", padding: "10px 12px", borderRadius: 12, border: "1px solid rgba(255,255,255,0.10)", background: "rgba(255,255,255,0.04)", color: "#eaf0ff", outline: "none" },
  primaryBtnSmall: { padding: "10px 12px", borderRadius: 12, border: "1px solid rgba(138, 92, 255, 0.45)", background: "linear-gradient(90deg, rgba(138,92,255,0.92), rgba(58,200,255,0.65))", color: "#0b1020", fontWeight: 900, cursor: "pointer" },

  smallNote: { marginTop: 10, fontSize: 12, opacity: 0.75 },
  empty: { opacity: 0.8, marginTop: 10 },
};
