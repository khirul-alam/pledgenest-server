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

app.use(
  cors({
    origin: [process.env.CLIENT_URL || "http://localhost:3000"],
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser());

/**
 * ⚠️ Serverless-safe DB connection
 * ---------------------------------
 * Vercel এ প্রতিটা রিকোয়েস্ট আলাদা serverless function invocation হতে পারে,
 * তাই startup এ একবার connectDB() কল করে app.listen() করার পুরনো পদ্ধতি
 * এখানে কাজ করে না। এর বদলে প্রতিটা রিকোয়েস্টের আগে connectDB() কল করা হচ্ছে —
 * কিন্তু config/db.js এ ইতিমধ্যে caching আছে (db instance একবার তৈরি হলে
 * reuse হয়), তাই এটা practically প্রতি রিকোয়েস্টে নতুন কানেকশন খোলে না।
 */
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    res.status(500).send({ message: "Database connection failed" });
  }
});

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

app.use((req, res) => {
  res.status(404).send({ message: "Route not found" });
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).send({ message: "Something went wrong", error: err.message });
});

// লোকাল ডেভেলপমেন্টে (npm run dev) সরাসরি চালানোর জন্য — Vercel এ এই ব্লক
// এক্সিকিউট হয় না, কারণ Vercel নিজেই app কে serverless function হিসেবে চালায়।
if (require.main === module) {
  const port = process.env.PORT || 5000;
  connectDB().then(() => {
    app.listen(port, () => {
      console.log(`✅ PledgeNest সার্ভার চলছে পোর্ট ${port} এ`);
    });
  });
}

module.exports = app;