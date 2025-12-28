require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { MongoClient, ObjectId } = require("mongodb");

const app = express();

// -------------------- Config --------------------
const PORT = process.env.PORT || 4000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const JWT_SECRET = process.env.JWT_SECRET || "dev_secret_change_me";
const MONGO_URI = process.env.MONGO_URI;

if (!MONGO_URI) {
  console.error("❌ Missing MONGO_URI in .env");
  process.exit(1);
}

// -------------------- Middleware --------------------
app.use(express.json({ limit: "200kb" }));
app.use(helmet());
app.use(morgan("dev"));

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

app.use(
  cors({
    origin: function (origin, cb) {
      if (!origin) return cb(null, true);
      const allowed = [CLIENT_ORIGIN, "http://localhost:5173"];
      if (allowed.includes(origin)) return cb(null, true);
      return cb(new Error("CORS blocked: " + origin));
    },
    credentials: true,
  })
);

// -------------------- DB --------------------
const client = new MongoClient(MONGO_URI);
let db;

async function connectDB() {
  await client.connect();
  db = client.db("gym_booking_app");
  console.log("✅ MongoDB connected");

  await db.collection("users").createIndex({ username: 1 }, { unique: true });

  await db.collection("users").createIndex(
    { email: 1 },
    {
      unique: true,
      partialFilterExpression: { email: { $type: "string" } },
    }
  );

  // One booking per day per user
  await db.collection("bookings").createIndex(
    { userId: 1, date: 1 },
    { unique: true }
  );

  // Extra safety: prevent same slot double booking
  await db.collection("bookings").createIndex(
    { userId: 1, date: 1, slotId: 1 },
    { unique: true }
  );

  await db.collection("bookings").createIndex({ date: 1, slotId: 1 });

  // ✅ Ensure settings doc exists
  await ensureCapacitySetting();
}

// -------------------- Helpers --------------------
function sendError(res, status, message, extra = {}) {
  return res.status(status).json({ ok: false, message, ...extra });
}

function sendOk(res, data = {}) {
  return res.json({ ok: true, ...data });
}

function isValidDateYYYYMMDD(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

function isValidEmail(s) {
  return typeof s === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
}

function isValidPhone(s) {
  return typeof s === "string" && /^[0-9]{10,15}$/.test(s.trim());
}

const SETTINGS_ID = "slotCapacity";

// ✅ Create settings doc if missing
async function ensureCapacitySetting() {
  const existing = await db.collection("settings").findOne({ _id: SETTINGS_ID });
  if (!existing) {
    await db.collection("settings").insertOne({
      _id: SETTINGS_ID,
      defaultCapacity: 10,
      updatedAt: new Date(),
    });
  }
}

// ✅ Read capacity from DB (always consistent)
async function getDefaultCapacity() {
  const doc = await db.collection("settings").findOne({ _id: SETTINGS_ID });
  const cap = Number(doc?.defaultCapacity);
  return Number.isFinite(cap) && cap > 0 ? cap : 10;
}

function buildSlots(defaultCapacity) {
  const slots = [];
  for (let h = 7; h < 22; h++) {
    const start = String(h).padStart(2, "0") + ":00";
    const end = String(h + 1).padStart(2, "0") + ":00";
    const slotId = `${start}-${end}`;
    slots.push({
      slotId,
      label: `${start} - ${end}`,
      capacity: defaultCapacity,
    });
  }
  return slots;
}

// -------------------- Auth Middleware --------------------
function auth(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const [type, token] = header.split(" ");
    if (type !== "Bearer" || !token) {
      return sendError(res, 401, "Missing or invalid Authorization header");
    }
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    return next();
  } catch (e) {
    return sendError(res, 401, "Invalid or expired token");
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin" && req.user?.username !== "gymadmin") {
    return sendError(res, 403, "Admin access required");
  }
  return next();
}

// -------------------- Routes --------------------
app.get("/api/health", (req, res) => {
  return sendOk(res, {
    service: "gym-booking-api",
    status: "up",
    time: new Date().toISOString(),
  });
});

// ---------- Auth ----------
app.post("/api/auth/signup", async (req, res) => {
  try {
    const {
      fullName,
      username,
      email,
      phone,
      gender,
      dob,
      password,
      confirmPassword,
    } = req.body || {};

    if (!fullName || String(fullName).trim().length < 3) {
      return sendError(res, 400, "Full name must be at least 3 characters");
    }

    if (!username || typeof username !== "string" || username.trim().length < 3) {
      return sendError(res, 400, "Username must be at least 3 characters");
    }

    if (!email || !isValidEmail(email)) {
      return sendError(res, 400, "Please enter a valid email");
    }

    if (!phone || !isValidPhone(phone)) {
      return sendError(res, 400, "Phone must be 10 to 15 digits");
    }

    const allowedGenders = ["male", "female", "other", "prefer_not_to_say"];
    if (!gender || !allowedGenders.includes(String(gender))) {
      return sendError(res, 400, "Please select a valid gender");
    }

    if (!dob || !isValidDateYYYYMMDD(dob)) {
      return sendError(res, 400, "DOB must be YYYY-MM-DD");
    }

    if (!password || typeof password !== "string" || password.length < 6) {
      return sendError(res, 400, "Password must be at least 6 characters");
    }

    if (confirmPassword !== undefined && password !== confirmPassword) {
      return sendError(res, 400, "Passwords do not match");
    }

    const cleanUsername = String(username).trim().toLowerCase();
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanPhone = String(phone).trim();
    const cleanFullName = String(fullName).trim();
    const isAdmin = cleanUsername === "gymadmin";

    const passwordHash = await bcrypt.hash(password, 10);

    const doc = {
      fullName: cleanFullName,
      username: cleanUsername,
      email: cleanEmail,
      phone: cleanPhone,
      gender: String(gender),
      dob,
      role: isAdmin ? "admin" : "user",
      passwordHash,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await db.collection("users").insertOne(doc);
    return sendOk(res, { message: "Registration successful. Please login." });
  } catch (e) {
    if (e && e.code === 11000) {
      const key = e.keyPattern?.username
        ? "username"
        : e.keyPattern?.email
        ? "email"
        : "field";
      return sendError(res, 409, `This ${key} is already registered`);
    }
    console.error(e);
    return sendError(res, 500, "Registration failed");
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return sendError(res, 400, "Username and password are required");
    }

    const cleanUsername = String(username).trim().toLowerCase();
    const user = await db.collection("users").findOne({ username: cleanUsername });

    if (!user) return sendError(res, 401, "Invalid credentials");

    const ok = await bcrypt.compare(password, user.passwordHash || "");
    if (!ok) return sendError(res, 401, "Invalid credentials");

    const token = jwt.sign(
      { userId: user._id.toString(), username: user.username, role: user.role },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    return sendOk(res, {
      token,
      user: {
        username: user.username,
        role: user.role,
        fullName: user.fullName || "",
        email: user.email || "",
      },
    });
  } catch (e) {
    console.error(e);
    return sendError(res, 500, "Login failed");
  }
});

// ---------- Slots ----------
app.get("/api/slots", auth, async (req, res) => {
  try {
    const date = req.query.date;

    if (!isValidDateYYYYMMDD(date)) {
      return sendError(res, 400, "date must be YYYY-MM-DD");
    }

    const defaultCapacity = await getDefaultCapacity();
    const slots = buildSlots(defaultCapacity);

    const bookedAgg = await db
      .collection("bookings")
      .aggregate([
        { $match: { date } },
        { $group: { _id: "$slotId", count: { $sum: 1 } } },
      ])
      .toArray();

    const bookedMap = new Map(bookedAgg.map((x) => [x._id, x.count]));

    const result = slots.map((s) => {
      const booked = bookedMap.get(s.slotId) || 0;
      const left = Math.max(0, s.capacity - booked);
      return { ...s, left };
    });

    return sendOk(res, { date, slots: result, defaultCapacity });
  } catch (e) {
    console.error(e);
    return sendError(res, 500, "Failed to load slots");
  }
});

// ---------- Bookings (user) ----------
app.get("/api/bookings", auth, async (req, res) => {
  try {
    const userId = req.user.userId;
    const date = req.query.date;

    const filter = { userId };
    if (date) {
      if (!isValidDateYYYYMMDD(date)) {
        return sendError(res, 400, "date must be YYYY-MM-DD");
      }
      filter.date = date;
    }

    const bookings = await db
      .collection("bookings")
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();

    return sendOk(res, { bookings });
  } catch (e) {
    console.error(e);
    return sendError(res, 500, "Failed to load bookings");
  }
});

app.post("/api/bookings", auth, async (req, res) => {
  try {
    const userId = req.user.userId;
    const { date, slotId } = req.body || {};

    if (!isValidDateYYYYMMDD(date)) {
      return sendError(res, 400, "date must be YYYY-MM-DD");
    }
    if (!slotId || typeof slotId !== "string") {
      return sendError(res, 400, "slotId is required");
    }

    const defaultCapacity = await getDefaultCapacity();
    const slots = buildSlots(defaultCapacity);
    const slot = slots.find((s) => s.slotId === slotId);
    if (!slot) return sendError(res, 400, "Invalid slotId");

    const bookedCount = await db.collection("bookings").countDocuments({ date, slotId });
    if (bookedCount >= slot.capacity) {
      return sendError(res, 409, "Slot is full");
    }

    const doc = {
      userId,
      date,
      slotId,
      label: slot.label,
      createdAt: new Date(),
    };

    const r = await db.collection("bookings").insertOne(doc);

    return sendOk(res, {
      message: "Booking successful",
      booking: { _id: r.insertedId.toString(), ...doc },
    });
  } catch (e) {
    if (e && e.code === 11000) {
      return sendError(res, 409, "You already have a booking for this date (1 booking/day rule).");
    }
    console.error(e);
    return sendError(res, 500, "Booking failed");
  }
});

app.delete("/api/bookings/:id", auth, async (req, res) => {
  try {
    const userId = req.user.userId;
    const id = req.params.id;

    if (!ObjectId.isValid(id)) {
      return sendError(res, 400, "Invalid booking id");
    }

    const booking = await db.collection("bookings").findOne({ _id: new ObjectId(id) });
    if (!booking) return sendError(res, 404, "Booking not found");

    if (booking.userId !== userId) {
      return sendError(res, 403, "Not allowed");
    }

    await db.collection("bookings").deleteOne({ _id: new ObjectId(id) });
    return sendOk(res, { message: "Booking cancelled" });
  } catch (e) {
    console.error(e);
    return sendError(res, 500, "Failed to cancel booking");
  }
});

// ---------- Admin (all bookings) ----------
app.get("/api/admin/bookings", auth, requireAdmin, async (req, res) => {
  try {
    const date = req.query.date; // optional
    const filter = {};
    if (date) {
      if (!isValidDateYYYYMMDD(date)) return sendError(res, 400, "date must be YYYY-MM-DD");
      filter.date = date;
    }

    const pipeline = [
      { $match: filter },
      {
        $addFields: {
          userObjectId: {
            $convert: { input: "$userId", to: "objectId", onError: null, onNull: null },
          },
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "userObjectId",
          foreignField: "_id",
          as: "user",
        },
      },
      { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 1,
          date: 1,
          slotId: 1,
          label: 1,
          createdAt: 1,
          userId: 1,
          username: "$user.username",
          fullName: "$user.fullName",
          email: "$user.email",
          phone: "$user.phone",
        },
      },
      { $sort: { date: -1, createdAt: -1 } },
    ];

    const bookings = await db.collection("bookings").aggregate(pipeline).toArray();
    return sendOk(res, { bookings });
  } catch (e) {
    console.error(e);
    return sendError(res, 500, "Failed to load admin bookings");
  }
});

// ✅ Admin capacity setting (GET)
app.get("/api/admin/capacity", auth, requireAdmin, async (req, res) => {
  try {
    await ensureCapacitySetting();
    const doc = await db.collection("settings").findOne({ _id: SETTINGS_ID });
    return sendOk(res, { defaultCapacity: Number(doc?.defaultCapacity || 10) });
  } catch (e) {
    console.error(e);
    return sendError(res, 500, "Failed to load capacity setting");
  }
});

// ✅ Admin capacity setting (PUT)
app.put("/api/admin/capacity", auth, requireAdmin, async (req, res) => {
  try {
    const { defaultCapacity } = req.body || {};
    const cap = Number(defaultCapacity);

    if (!Number.isFinite(cap) || cap < 1 || cap > 50) {
      return sendError(res, 400, "defaultCapacity must be a number between 1 and 50");
    }

    await db.collection("settings").updateOne(
      { _id: SETTINGS_ID },
      { $set: { defaultCapacity: cap, updatedAt: new Date() } },
      { upsert: true }
    );

    return sendOk(res, { message: "Slot capacity updated", defaultCapacity: cap });
  } catch (e) {
    console.error(e);
    return sendError(res, 500, "Failed to update capacity");
  }
});

app.use((err, req, res, next) => {
  console.error("🔥 Unhandled error:", err);
  return sendError(res, 500, "Something went wrong");
});

connectDB()
  .then(() => {
    app.listen(PORT, () => console.log(`🚀 API running on http://localhost:${PORT}`));
  })
  .catch((e) => {
    console.error("❌ DB connection failed", e);
    process.exit(1);
  });
