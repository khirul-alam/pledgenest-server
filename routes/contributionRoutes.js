const express = require("express");
const { ObjectId } = require("mongodb");
const { getCollection } = require("../config/db");
const verifyToken = require("../middleware/verifyToken");
const { verifySupporter, verifyCreator } = require("../middleware/verifyRole");
const { createNotification } = require("../utils/notify");

const router = express.Router();

/**
 * POST /contributions
 * Supporter একটা ক্যাম্পেইনে Contribution করে। status "pending" দিয়ে শুরু হয়।
 *
 * ⚠️ বিজনেস লজিক: Contribution করার সাথে সাথেই Supporter এর credits থেকে
 * টাকাটা কেটে নেওয়া হয় (hold করা হয়)। কারণ:
 * - Approve হলে -> ওই amount campaign এর raised এ যোগ হবে (credits আগেই কাটা ছিল, তাই ঠিক আছে)
 * - Reject হলে -> ওই amount আবার Supporter কে ফেরত দেওয়া হবে (spec অনুযায়ী)
 * এভাবে না করলে Supporter চাইলে একই credits দিয়ে বারবার pending contribution বানিয়ে ফেলতে পারতো।
 */
router.post("/contributions", verifyToken, verifySupporter, async (req, res) => {
  try {
    const { campaign_id, contribution_amount } = req.body;
    const amount = Number(contribution_amount);

    if (!amount || amount <= 0) {
      return res.status(400).send({ message: "Please enter a valid contribution amount" });
    }

    const campaignsCollection = getCollection("campaigns");
    const usersCollection = getCollection("users");
    const contributionsCollection = getCollection("contributions");

    const campaign = await campaignsCollection.findOne({ _id: new ObjectId(campaign_id) });
    if (!campaign) return res.status(404).send({ message: "Campaign not found" });

    if (amount < campaign.minimum_contribution) {
      return res
        .status(400)
        .send({ message: `Minimum contribution amount is ${campaign.minimum_contribution} credits` });
    }

    const supporter = req.userFromDb;
    if (supporter.credits < amount) {
      return res.status(400).send({ message: "Insufficient credits" });
    }

    // Supporter এর credits থেকে কেটে নেওয়া (hold)
    await usersCollection.updateOne({ email: supporter.email }, { $inc: { credits: -amount } });

    const contributionDoc = {
      campaign_id,
      campaign_title: campaign.campaign_title,
      contribution_amount: amount,
      supporter_email: supporter.email,
      supporter_name: supporter.name,
      creator_name: campaign.creator_name,
      creator_email: campaign.creator_email,
      current_date: new Date(),
      status: "pending", // pending | approved | rejected
    };

    const result = await contributionsCollection.insertOne(contributionDoc);

    // Creator কে নোটিফাই করা (spec অনুযায়ী: নতুন Contribution তৈরি হলে creator কে জানানো)
    await createNotification(
      `${supporter.name} contributed ${amount} credits to your campaign "${campaign.campaign_title}"`,
      campaign.creator_email,
      "/dashboard/creator-home"
    );

    res.send(result);
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

/**
 * GET /contributions/creator/:email?status=pending
 * Creator এর "Contributions To Review" টেবিলের জন্য।
 */
router.get("/contributions/creator/:email", verifyToken, verifyCreator, async (req, res) => {
  try {
    if (req.params.email !== req.decoded.email) {
      return res.status(403).send({ message: "Forbidden access" });
    }
    const contributionsCollection = getCollection("contributions");
    const status = req.query.status; // optional filter

    const query = { creator_email: req.params.email };
    if (status) query.status = status;

    const contributions = await contributionsCollection
      .find(query)
      .sort({ current_date: -1 })
      .toArray();

    res.send(contributions);
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

/**
 * PATCH /contributions/:id/approve
 * Creator একটা pending contribution approve করলে:
 * - campaign এর amount_raised এ যোগ হবে
 * - creator এর raisedCredits এ যোগ হবে (withdraw করার জন্য এটা ট্র্যাক করা হয়)
 * - contribution status "approved" হবে
 * - Supporter কে notification যাবে
 */
router.patch("/contributions/:id/approve", verifyToken, verifyCreator, async (req, res) => {
  try {
    const contributionsCollection = getCollection("contributions");
    const campaignsCollection = getCollection("campaigns");
    const usersCollection = getCollection("users");

    const contribution = await contributionsCollection.findOne({ _id: new ObjectId(req.params.id) });
    if (!contribution) return res.status(404).send({ message: "Contribution not found" });
    if (contribution.creator_email !== req.decoded.email) {
      return res.status(403).send({ message: "Forbidden access" });
    }
    if (contribution.status !== "pending") {
      return res.status(400).send({ message: "This contribution has already been processed" });
    }

    await contributionsCollection.updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { status: "approved" } }
    );

    await campaignsCollection.updateOne(
      { _id: new ObjectId(contribution.campaign_id) },
      { $inc: { amount_raised: contribution.contribution_amount } }
    );

    await usersCollection.updateOne(
      { email: contribution.creator_email },
      { $inc: { raisedCredits: contribution.contribution_amount } }
    );

    await createNotification(
      `Your contribution of ${contribution.contribution_amount} credits to "${contribution.campaign_title}" was approved by ${contribution.creator_name}`,
      contribution.supporter_email,
      "/dashboard/supporter-home"
    );

    res.send({ message: "Contribution approved" });
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

/**
 * PATCH /contributions/:id/reject
 * Creator reject করলে Supporter এর credits ফেরত যাবে + notification যাবে।
 */
router.patch("/contributions/:id/reject", verifyToken, verifyCreator, async (req, res) => {
  try {
    const contributionsCollection = getCollection("contributions");
    const usersCollection = getCollection("users");

    const contribution = await contributionsCollection.findOne({ _id: new ObjectId(req.params.id) });
    if (!contribution) return res.status(404).send({ message: "Contribution not found" });
    if (contribution.creator_email !== req.decoded.email) {
      return res.status(403).send({ message: "Forbidden access" });
    }
    if (contribution.status !== "pending") {
      return res.status(400).send({ message: "This contribution has already been processed" });
    }

    await contributionsCollection.updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { status: "rejected" } }
    );

    // Supporter কে credits ফেরত
    await usersCollection.updateOne(
      { email: contribution.supporter_email },
      { $inc: { credits: contribution.contribution_amount } }
    );

    await createNotification(
      `Your contribution of ${contribution.contribution_amount} credits to "${contribution.campaign_title}" was rejected and the credits have been refunded`,
      contribution.supporter_email,
      "/dashboard/supporter-home"
    );

    res.send({ message: "Contribution rejected and credits refunded" });
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

/**
 * GET /contributions/supporter/:email/approved
 * Supporter Home এর "Approved Contributions" টেবিলের জন্য।
 */
router.get("/contributions/supporter/:email/approved", verifyToken, verifySupporter, async (req, res) => {
  try {
    if (req.params.email !== req.decoded.email) {
      return res.status(403).send({ message: "Forbidden access" });
    }
    const contributionsCollection = getCollection("contributions");
    const contributions = await contributionsCollection
      .find({ supporter_email: req.params.email, status: "approved" })
      .sort({ current_date: -1 })
      .toArray();
    res.send(contributions);
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

/**
 * GET /contributions/supporter/:email
 * "My Contributions" রুট — pagination সহ (?page=1&limit=10)
 */
router.get("/contributions/supporter/:email", verifyToken, verifySupporter, async (req, res) => {
  try {
    if (req.params.email !== req.decoded.email) {
      return res.status(403).send({ message: "Forbidden access" });
    }
    const contributionsCollection = getCollection("contributions");

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const query = { supporter_email: req.params.email };

    const [contributions, total] = await Promise.all([
      contributionsCollection
        .find(query)
        .sort({ current_date: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      contributionsCollection.countDocuments(query),
    ]);

    res.send({
      contributions,
      total,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
    });
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

/**
 * GET /supporter-stats/:email
 * Supporter Home এর states (total contributions, pending count, total contributed amount)
 */
router.get("/supporter-stats/:email", verifyToken, verifySupporter, async (req, res) => {
  try {
    if (req.params.email !== req.decoded.email) {
      return res.status(403).send({ message: "Forbidden access" });
    }
    const contributionsCollection = getCollection("contributions");
    const email = req.params.email;

    const [totalContributions, totalPending, approvedContributions] = await Promise.all([
      contributionsCollection.countDocuments({ supporter_email: email }),
      contributionsCollection.countDocuments({ supporter_email: email, status: "pending" }),
      contributionsCollection.find({ supporter_email: email, status: "approved" }).toArray(),
    ]);

    const totalAmountContributed = approvedContributions.reduce(
      (sum, c) => sum + c.contribution_amount,
      0
    );

    res.send({ totalContributions, totalPending, totalAmountContributed });
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

module.exports = router;
