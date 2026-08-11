const express = require("express");
const jwt = require("jsonwebtoken");
const { getCollection } = require("../config/db");
const verifyToken = require("../middleware/verifyToken");

const router = express.Router();

/**
 * POST /jwt
 * Firebase লগইন/রেজিস্ট্রেশন সফল হওয়ার পর client এই রুটে email পাঠাবে,
 * সার্ভার একটা JWT বানিয়ে রিটার্ন করবে। Client সেটা localStorage এ রাখবে।
 */
router.post("/jwt", (req, res) => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).send({ message: "Email is required" });
  }

  const token = jwt.sign({ email }, process.env.JWT_ACCESS_SECRET, {
    expiresIn: "7d",
  });

  res.send({ token });
});

/**
 * POST /users
 * নতুন ইউজার রেজিস্ট্রেশন। ইমেইল আগে থেকে থাকলে duplicate insert হবে না,
 * শুধু existing user রিটার্ন হবে (upsert-এর মতো আচরণ, কিন্তু credits duplicate হবে না)।
 * role অনুযায়ী default credits সেট হবে: supporter -> 50, creator -> 20
 */
router.post("/users", async (req, res) => {
  try {
    const usersCollection = getCollection("users");
    const newUser = req.body; // { name, email, photoURL, role }

    if (!newUser?.email || !newUser?.role) {
      return res.status(400).send({ message: "name, email, and role are required" });
    }

    const existingUser = await usersCollection.findOne({ email: newUser.email });
    if (existingUser) {
      return res.send({ message: "User already exists", insertedId: null });
    }

    const defaultCredits = newUser.role === "creator" ? 20 : 50;

    const userDoc = {
      name: newUser.name,
      email: newUser.email,
      photoURL: newUser.photoURL || "",
      role: newUser.role, // 'supporter' | 'creator' | 'admin'
      credits: defaultCredits,
      raisedCredits: 0, // creator-দের জন্য: withdraw করা যায়নি এমন raised amount
      createdAt: new Date(),
    };

    const result = await usersCollection.insertOne(userDoc);
    res.send(result);
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

/**
 * GET /users/role/:email
 * প্রাইভেট। লগইন করা ইউজারের রোল জানার জন্য (dashboard sidebar দেখানোর আগে)।
 */
router.get("/users/role/:email", verifyToken, async (req, res) => {
  try {
    if (req.params.email !== req.decoded.email) {
      return res.status(403).send({ message: "Forbidden access" });
    }
    const usersCollection = getCollection("users");
    const user = await usersCollection.findOne(
      { email: req.params.email },
      { projection: { role: 1, credits: 1, name: 1, photoURL: 1 } }
    );
    if (!user) return res.status(404).send({ message: "User not found" });
    res.send(user);
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

module.exports = router;
