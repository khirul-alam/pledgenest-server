const express = require("express");
const { ObjectId } = require("mongodb");
const { getCollection } = require("../config/db");
const verifyToken = require("../middleware/verifyToken");
const { verifyAdmin } = require("../middleware/verifyRole");

const router = express.Router();

/**
 * GET /users-all/admin
 * Admin এর Manage Users পেজ — display_name, email, photo_url, role, credits সহ সব ইউজার।
 */
router.get("/users-all/admin", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const usersCollection = getCollection("users");
    const users = await usersCollection.find().sort({ createdAt: -1 }).toArray();
    res.send(users);
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

/**
 * PATCH /users/:id/role
 * Admin কোনো ইউজারের role পরিবর্তন করে (Supporter/Creator/Admin)।
 */
router.patch("/users/:id/role", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { role } = req.body;
    if (!["supporter", "creator", "admin"].includes(role)) {
      return res.status(400).send({ message: "Invalid role" });
    }
    const usersCollection = getCollection("users");
    const result = await usersCollection.updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { role } }
    );
    res.send(result);
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

/**
 * DELETE /users/:id
 * Admin ইউজার রিমুভ করে।
 */
router.delete("/users/:id", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const usersCollection = getCollection("users");
    const result = await usersCollection.deleteOne({ _id: new ObjectId(req.params.id) });
    res.send(result);
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

module.exports = router;
