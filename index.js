const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
require("dotenv").config();

const { connectDB } = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const campaignRoutes = require("./routes/campaignRoutes");
const contributionRoutes = require("./routes/contributionRoutes");
const withdrawalRoutes = require("./routes/withdrawalRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const reportRoutes = require("./routes/reportRoutes");
const adminRoutes = require("./routes/adminRoutes");
const statsRoutes = require("./routes/statsRoutes");

const app = express();
// Vercel/Render এর মতো প্ল্যাটফর্মের proxy এর পেছনে সঠিক client IP পাওয়ার জন্য
app.set("trust proxy", 1);
const port = process.env.PORT || 5000;

// ===== Middleware =====
app.use(
  cors({
    origin: [process.env.CLIENT_URL || "http://localhost:3000"],
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

// ===== Routes =====
app.get("/", (req, res) => {
  res.send("🚀 PledgeNest server is running");
});

app.get("/health", (req, res) => {
  res.status(200).send({ status: "ok", timestamp: new Date().toISOString() });
});

app.use("/", authRoutes);
app.use("/", campaignRoutes);
app.use("/", contributionRoutes);
app.use("/", withdrawalRoutes);
app.use("/", paymentRoutes);
app.use("/", notificationRoutes);
app.use("/", reportRoutes);
app.use("/", adminRoutes);
app.use("/", statsRoutes);

// ===== 404 হ্যান্ডলার =====
app.use((req, res) => {
  res.status(404).send({ message: "Route not found" });
});

// ===== Global Error Handler =====
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).send({ message: "Something went wrong", error: err.message });
});

async function startServer() {
  await connectDB();
  app.listen(port, () => {
    console.log(`✅ PledgeNest সার্ভার চলছে পোর্ট ${port} এ`);
  });
}

startServer();
