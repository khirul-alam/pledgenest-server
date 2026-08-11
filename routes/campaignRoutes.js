const express = require("express");
const { ObjectId } = require("mongodb");
const { getCollection } = require("../config/db");
const verifyToken = require("../middleware/verifyToken");
const { verifyCreator, verifyAdmin } = require("../middleware/verifyRole");
const { createNotification } = require("../utils/notify");

const router = express.Router();

/**
 * POST /campaigns
 * Creator নতুন ক্যাম্পেইন তৈরি করে — status সবসময় "pending" দিয়ে শুরু হয়,
 * Admin অনুমোদন করলে তবেই Supporter-রা এটা দেখতে পাবে।
 */
router.post("/campaigns", verifyToken, verifyCreator, async (req, res) => {
  try {
    const campaignsCollection = getCollection("campaigns");
    const campaign = req.body;

    const campaignDoc = {
      campaign_title: campaign.campaign_title,
      campaign_story: campaign.campaign_story,
      category: campaign.category,
      funding_goal: Number(campaign.funding_goal),
      minimum_contribution: Number(campaign.minimum_contribution),
      deadline: campaign.deadline,
      reward_info: campaign.reward_info,
      campaign_image_url: campaign.campaign_image_url,
      creator_name: req.userFromDb.name,
      creator_email: req.userFromDb.email,
      amount_raised: 0,
      status: "pending", // pending | approved | rejected | suspended
      createdAt: new Date(),
    };

    const result = await campaignsCollection.insertOne(campaignDoc);
    res.send(result);
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

/**
 * GET /campaigns
 * পাবলিক রুট — Explore Campaigns পেজের জন্য। শুধু approved এবং deadline
 * পার হয়নি এমন ক্যাম্পেইন দেখাবে। ?category=, ?search= দিয়ে ফিল্টার সাপোর্ট করে
 * (Advanced Search চ্যালেঞ্জের জন্য প্রস্তুত)।
 */
router.get("/campaigns", async (req, res) => {
  try {
    const campaignsCollection = getCollection("campaigns");
    const { category, search } = req.query;

    const query = {
      status: "approved",
      deadline: { $gte: new Date().toISOString().split("T")[0] },
    };

    if (category) query.category = category;
    if (search) query.campaign_title = { $regex: search, $options: "i" };

    const campaigns = await campaignsCollection
      .find(query)
      .sort({ createdAt: -1 })
      .toArray();

    res.send(campaigns);
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

/**
 * GET /campaigns/top-funded
 * হোমপেজের জন্য — সবচেয়ে বেশি amount_raised অনুযায়ী টপ ৬টা ক্যাম্পেইন।
 */
router.get("/campaigns/top-funded", async (req, res) => {
  try {
    const campaignsCollection = getCollection("campaigns");
    const campaigns = await campaignsCollection
      .find({ status: "approved" })
      .sort({ amount_raised: -1 })
      .limit(6)
      .toArray();
    res.send(campaigns);
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

/**
 * GET /campaigns/creator/:email
 * প্রাইভেট — Creator এর "My Campaigns" রুট। deadline অনুযায়ী descending sort।
 */
router.get("/campaigns/creator/:email", verifyToken, verifyCreator, async (req, res) => {
  try {
    if (req.params.email !== req.decoded.email) {
      return res.status(403).send({ message: "Forbidden access" });
    }
    const campaignsCollection = getCollection("campaigns");
    const campaigns = await campaignsCollection
      .find({ creator_email: req.params.email })
      .sort({ deadline: -1 })
      .toArray();
    res.send(campaigns);
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

/**
 * GET /campaigns/:id
 * ক্যাম্পেইন ডিটেইলস পেজের জন্য পাবলিক রুট।
 */
router.get("/campaigns/:id", async (req, res) => {
  try {
    const campaignsCollection = getCollection("campaigns");
    const campaign = await campaignsCollection.findOne({ _id: new ObjectId(req.params.id) });
    if (!campaign) return res.status(404).send({ message: "ক্যাম্পেইন পাওয়া যায়নি" });
    res.send(campaign);
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

/**
 * PATCH /campaigns/:id
 * শুধু campaign_title, campaign_story, reward_info আপডেট করা যাবে (spec অনুযায়ী)।
 * নিজের ক্যাম্পেইন ছাড়া আপডেট করা যাবে না।
 */
router.patch("/campaigns/:id", verifyToken, verifyCreator, async (req, res) => {
  try {
    const campaignsCollection = getCollection("campaigns");
    const { campaign_title, campaign_story, reward_info } = req.body;

    const campaign = await campaignsCollection.findOne({ _id: new ObjectId(req.params.id) });
    if (!campaign) return res.status(404).send({ message: "ক্যাম্পেইন পাওয়া যায়নি" });
    if (campaign.creator_email !== req.decoded.email) {
      return res.status(403).send({ message: "Forbidden access: এটা আপনার ক্যাম্পেইন না" });
    }

    const result = await campaignsCollection.updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { campaign_title, campaign_story, reward_info } }
    );
    res.send(result);
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

/**
 * DELETE /campaigns/:id
 * Creator নিজের ক্যাম্পেইন ডিলিট করলে, সেই ক্যাম্পেইনে যত approved
 * Contribution ছিল, সব Supporter-কে credits ফেরত দিতে হবে (spec অনুযায়ী)।
 */
router.delete("/campaigns/:id", verifyToken, verifyCreator, async (req, res) => {
  try {
    const campaignsCollection = getCollection("campaigns");
    const contributionsCollection = getCollection("contributions");
    const usersCollection = getCollection("users");

    const campaign = await campaignsCollection.findOne({ _id: new ObjectId(req.params.id) });
    if (!campaign) return res.status(404).send({ message: "ক্যাম্পেইন পাওয়া যায়নি" });
    if (campaign.creator_email !== req.decoded.email) {
      return res.status(403).send({ message: "Forbidden access: এটা আপনার ক্যাম্পেইন না" });
    }

    // এই ক্যাম্পেইনের approved সব contribution বের করে, প্রত্যেক Supporter-কে refund
    const approvedContributions = await contributionsCollection
      .find({ campaign_id: req.params.id, status: "approved" })
      .toArray();

    for (const contribution of approvedContributions) {
      await usersCollection.updateOne(
        { email: contribution.supporter_email },
        { $inc: { credits: contribution.contribution_amount } }
      );
    }

    await campaignsCollection.deleteOne({ _id: new ObjectId(req.params.id) });
    res.send({ message: "ক্যাম্পেইন ডিলিট হয়েছে এবং Supporter-দের credits ফেরত দেওয়া হয়েছে" });
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

// ============ Admin রুট ============

/**
 * GET /campaigns-pending/admin
 * Admin এর Campaign Approvals পেজের জন্য — status pending সব ক্যাম্পেইন।
 */
router.get("/campaigns-pending/admin", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const campaignsCollection = getCollection("campaigns");
    const campaigns = await campaignsCollection.find({ status: "pending" }).toArray();
    res.send(campaigns);
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

/**
 * GET /campaigns-all/admin
 * Admin এর Manage Campaigns পেজের জন্য — সব ক্যাম্পেইন (যেকোনো status)।
 */
router.get("/campaigns-all/admin", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const campaignsCollection = getCollection("campaigns");
    const campaigns = await campaignsCollection.find().sort({ createdAt: -1 }).toArray();
    res.send(campaigns);
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

/**
 * PATCH /campaigns/:id/status
 * Admin ক্যাম্পেইন approve/reject করে। body: { status: "approved" | "rejected" }
 * Creator-কে notification পাঠানো হবে (spec অনুযায়ী)।
 */
router.patch("/campaigns/:id/status", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { status } = req.body; // "approved" | "rejected"
    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).send({ message: "status অবশ্যই approved অথবা rejected হতে হবে" });
    }

    const campaignsCollection = getCollection("campaigns");
    const campaign = await campaignsCollection.findOne({ _id: new ObjectId(req.params.id) });
    if (!campaign) return res.status(404).send({ message: "ক্যাম্পেইন পাওয়া যায়নি" });

    await campaignsCollection.updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { status } }
    );

    const message =
      status === "approved"
        ? `আপনার "${campaign.campaign_title}" ক্যাম্পেইনটি Admin কর্তৃক অনুমোদিত হয়েছে`
        : `আপনার "${campaign.campaign_title}" ক্যাম্পেইনটি Admin কর্তৃক প্রত্যাখ্যাত হয়েছে`;

    await createNotification(message, campaign.creator_email, "/dashboard/creator-home");

    res.send({ message: "ক্যাম্পেইনের status আপডেট হয়েছে" });
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

/**
 * PATCH /campaigns/:id/suspend
 * Admin রিপোর্ট দেখে ক্যাম্পেইন suspend করতে পারে।
 */
router.patch("/campaigns/:id/suspend", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const campaignsCollection = getCollection("campaigns");
    const result = await campaignsCollection.updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { status: "suspended" } }
    );
    res.send(result);
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

/**
 * DELETE /campaigns/:id/admin
 * Admin যেকোনো ক্যাম্পেইন ডিলিট করতে পারে (Manage Campaigns অথবা Reports থেকে)।
 */
router.delete("/campaigns/:id/admin", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const campaignsCollection = getCollection("campaigns");
    const result = await campaignsCollection.deleteOne({ _id: new ObjectId(req.params.id) });
    res.send(result);
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

module.exports = router;
