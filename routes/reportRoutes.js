const express = require("express");
const { ObjectId } = require("mongodb");
const { getCollection } = require("../config/db");
const verifyToken = require("../middleware/verifyToken");
const { verifySupporter, verifyAdmin } = require("../middleware/verifyRole");

const router = express.Router();

/**
 * POST /reports
 * Supporter কোনো ক্যাম্পেইনকে সন্দেহজনক/জালিয়াতি মনে করলে রিপোর্ট করে।
 */
router.post("/reports", verifyToken, verifySupporter, async (req, res) => {
  try {
    const { campaign_id, campaign_title, reason } = req.body;

    if (!reason || reason.trim().length < 5) {
      return res.status(400).send({ message: "Please provide a reason (at least 5 characters)" });
    }

    const reportsCollection = getCollection("reports");
    const reportDoc = {
      campaign_id,
      campaign_title,
      reporter_name: req.userFromDb.name,
      reporter_email: req.userFromDb.email,
      reason: reason.trim(),
      date: new Date(),
      status: "pending", // pending | resolved
    };

    const result = await reportsCollection.insertOne(reportDoc);
    res.send(result);
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

/**
 * GET /reports
 * Admin এর Reports পেজ — সব রিপোর্ট দেখাবে, নতুনগুলো আগে।
 */
router.get("/reports", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const reportsCollection = getCollection("reports");
    const reports = await reportsCollection.find().sort({ date: -1 }).toArray();
    res.send(reports);
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

/**
 * PATCH /reports/:id/resolve
 * Admin রিপোর্ট resolve/dismiss করলে (campaign suspend/delete টা campaignRoutes থেকে হবে)।
 */
router.patch("/reports/:id/resolve", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const reportsCollection = getCollection("reports");
    const result = await reportsCollection.updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { status: "resolved" } }
    );
    res.send(result);
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

module.exports = router;
