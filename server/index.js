const express = require("express");
const cors = require("cors");
const { MongoClient } = require("mongodb");
require("dotenv").config();

const app = express();
app.use(cors({ origin: "*" }));
app.use(express.json());

/**
 * MongoDB setup
 */
const client = new MongoClient(process.env.MONGO_URI);

let bookingsCollection;

/**
 * Connect to MongoDB once
 */
async function connectDB() {
  try {
    await client.connect();
    const db = client.db(); // uses db name from URI
    bookingsCollection = db.collection("bookings");
    console.log("MongoDB connected successfully ✅");
  } catch (err) {
    console.error("MongoDB connection failed ❌", err);
  }
}

connectDB();

/**
 * Health check
 */
app.get("/", (req, res) => {
  res.json({ message: "Gym Slot Booking API with MongoDB running ✅" });
});

/**
 * In-memory slots (capacity logic only)
 */
const slotsByDate = {};

function getSlotsForDate(date) {
  if (!slotsByDate[date]) {
    slotsByDate[date] = [
      { id: 1, time: "06:00 - 07:00", capacity: 10 },
      { id: 2, time: "07:00 - 08:00", capacity: 10 },
      { id: 3, time: "08:00 - 09:00", capacity: 10 },
      { id: 4, time: "18:00 - 19:00", capacity: 12 }
    ];
  }
  return slotsByDate[date];
}

/**
 * GET slots (calculates booked count from DB)
 */
app.get("/api/slots", async (req, res) => {
  const date = req.query.date;
  if (!date) {
    return res.status(400).json({ message: "date is required" });
  }

  const slots = getSlotsForDate(date);

  for (let slot of slots) {
    const count = await bookingsCollection.countDocuments({
      date,
      slotId: slot.id
    });
    slot.booked = count;
  }

  res.json(slots);
});

/**
 * POST book slot (stored in MongoDB)
 */
app.post("/api/book", async (req, res) => {
  const { slotId, date, user } = req.body;

  if (!user || !slotId || !date) {
    return res.status(400).json({ message: "Missing fields" });
  }

  const slots = getSlotsForDate(date);
  const slot = slots.find((s) => s.id === Number(slotId));

  const currentBookings = await bookingsCollection.countDocuments({
    date,
    slotId: slot.id
  });

  if (currentBookings >= slot.capacity) {
    return res.status(400).json({ message: "Slot is full" });
  }

  await bookingsCollection.insertOne({
    user,
    slotId: slot.id,
    time: slot.time,
    date,
    createdAt: new Date()
  });

  res.json({ message: `Slot booked successfully for ${user} ✅` });
});

/**
 * GET bookings for a user
 */
app.get("/api/my-bookings", async (req, res) => {
  const user = req.query.user;
  if (!user) {
    return res.status(400).json({ message: "user is required" });
  }

  const bookings = await bookingsCollection
    .find({ user })
    .sort({ createdAt: -1 })
    .toArray();

  res.json(bookings);
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () =>
  console.log(`Server running on http://localhost:${PORT}`)
);
