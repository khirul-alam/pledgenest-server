const express = require("express");
const { getCollection } = require("../config/db");
const verifyToken = require("../middleware/verifyToken");
const { verifyCreator, verifyAdmin } = require("../middleware/verifyRole");

const router = express.Router();

/**
 * GET /creator-stats/:email
 * Creator Home এর states: মোট ক্যাম্পেইন, সক্রিয় ক্যাম্পেইন (deadline পার হয়নি),
 * এবং সব ক্যাম্পেইন মিলিয়ে মোট raised amount।
 */
router.get("/creator-stats/:email", verifyToken, verifyCreator, async (req, res) => {
  try {
    if (req.params.email !== req.decoded.email) {
      return res.status(403).send({ message: "Forbidden access" });
    }
    const campaignsCollection = getCollection("campaigns");
    const today = new Date().toISOString().split("T")[0];

    const campaigns = await campaignsCollection
      .find({ creator_email: req.params.email })
      .toArray();

    const totalCampaigns = campaigns.length;
    const activeCampaigns = campaigns.filter((c) => c.deadline >= today).length;
    const totalRaised = campaigns.reduce((sum, c) => sum + (c.amount_raised || 0), 0);

    res.send({ totalCampaigns, activeCampaigns, totalRaised });
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

/**
 * GET /admin-stats
 * Admin Home এর states: মোট Supporter, মোট Creator, মোট available credits, মোট payments।
 */
router.get("/admin-stats", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const usersCollection = getCollection("users");
    const paymentsCollection = getCollection("payments");

    const [totalSupporters, totalCreators, users, totalPayments] = await Promise.all([
      usersCollection.countDocuments({ role: "supporter" }),
      usersCollection.countDocuments({ role: "creator" }),
      usersCollection.find().toArray(),
      paymentsCollection.countDocuments(),
    ]);

    const totalAvailableCredits = users.reduce((sum, u) => sum + (u.credits || 0), 0);

    res.send({ totalSupporters, totalCreators, totalAvailableCredits, totalPayments });
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

module.exports = router;
