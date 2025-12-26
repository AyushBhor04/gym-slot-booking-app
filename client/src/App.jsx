import { useEffect, useState } from "react";

const API = import.meta.env.VITE_API_URL;

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

export default function App() {
  const [user, setUser] = useState("");
  const [tempName, setTempName] = useState("");

  const [selectedDate, setSelectedDate] = useState(formatDate(new Date()));
  const [slots, setSlots] = useState([]);
  const [message, setMessage] = useState("");

  const [myBookings, setMyBookings] = useState([]);

  const loadSlots = async (date) => {
    const res = await fetch(`${API}/api/slots?date=${date}`);
    const data = await res.json();
    setSlots(data);
  };

  const loadMyBookings = async (username) => {
    const res = await fetch(`${API}/api/my-bookings?user=${username}`);
    const data = await res.json();
    setMyBookings(data);
  };

  useEffect(() => {
    if (user) {
      loadSlots(selectedDate);
      loadMyBookings(user);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, selectedDate]);

  const login = () => {
    if (!tempName.trim()) {
      alert("Enter username");
      return;
    }
    setUser(tempName.trim());
    setMessage("");
  };

  const logout = () => {
    setUser("");
    setTempName("");
    setSlots([]);
    setMyBookings([]);
    setMessage("");
  };

  const bookSlot = async (slotId) => {
    setMessage("");

    const res = await fetch(`${API}/api/book`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slotId,
        date: selectedDate,
        user
      })
    });

    const data = await res.json();

    if (!res.ok) {
      setMessage(data.message || "Booking failed");
      return;
    }

    setMessage(data.message);

    loadSlots(selectedDate);
    loadMyBookings(user);
  };

  if (!user) {
    return (
      <div style={{ padding: 20, fontFamily: "Arial" }}>
        <h2>Gym Slot Booking App</h2>
        <p style={{ color: "gray" }}>Login to book your gym slots.</p>

        <input
          placeholder="Enter username"
          value={tempName}
          onChange={(e) => setTempName(e.target.value)}
          style={{ padding: 10, width: 260 }}
        />
        <br />
        <br />
        <button onClick={login} style={{ padding: "10px 18px" }}>
          Login
        </button>
      </div>
    );
  }

  return (
    <div style={{ padding: 20, fontFamily: "Arial", maxWidth: 900 }}>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <h2>Welcome, {user} 👋</h2>
        <button onClick={logout} style={{ padding: "8px 14px" }}>
          Logout
        </button>
      </div>

      <div style={{ marginBottom: 12 }}>
        <label style={{ marginRight: 10 }}>Select Date:</label>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          style={{ padding: 8 }}
        />
      </div>

      {message && (
        <div
          style={{
            background: "#eee",
            padding: 10,
            borderRadius: 6,
            marginBottom: 12
          }}
        >
          {message}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        <div>
          <h3>Available Slots</h3>
          <table
            width="100%"
            border="1"
            cellPadding="10"
            style={{ borderCollapse: "collapse" }}
          >
            <thead>
              <tr>
                <th>Time</th>
                <th>Left</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {slots.map((s) => {
                const left = s.capacity - (s.booked || 0);
                const isFull = left <= 0;

                return (
                  <tr key={s.id}>
                    <td>{s.time}</td>
                    <td>
                      {left} / {s.capacity}
                    </td>
                    <td>
                      <button
                        disabled={isFull}
                        onClick={() => bookSlot(s.id)}
                        style={{
                          padding: "8px 12px",
                          cursor: isFull ? "not-allowed" : "pointer"
                        }}
                      >
                        {isFull ? "Full" : "Book"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div>
          <h3>My Bookings</h3>

          {myBookings.length === 0 ? (
            <p style={{ color: "gray" }}>No bookings yet.</p>
          ) : (
            <div style={{ border: "1px solid #ccc", borderRadius: 8 }}>
              {myBookings.map((b) => (
                <div
                  key={b._id}
                  style={{
                    padding: 12,
                    borderBottom: "1px solid #ddd"
                  }}
                >
                  <b>{b.date}</b> — {b.time}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <p style={{ marginTop: 15, color: "gray" }}>
        Bookings are stored permanently in MongoDB Atlas ✅
      </p>
    </div>
  );
}
