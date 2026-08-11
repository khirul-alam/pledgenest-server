const express = require("express");
const { getCollection } = require("../config/db");
const verifyToken = require("../middleware/verifyToken");

const router = express.Router();

/**
 * GET /notifications/:email
 * লগইন করা ইউজারের সব নোটিফিকেশন — toEmail ম্যাচ করে, নতুনগুলো আগে (descending)।
 * এটাই floating notification popup এর ডেটা সোর্স।
 */
router.get("/notifications/:email", verifyToken, async (req, res) => {
  try {
    if (req.params.email !== req.decoded.email) {
      return res.status(403).send({ message: "Forbidden access" });
    }
    const notificationsCollection = getCollection("notifications");
    const notifications = await notificationsCollection
      .find({ toEmail: req.params.email })
      .sort({ time: -1 })
      .toArray();
    res.send(notifications);
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

module.exports = router;
