const express = require("express");
const { ObjectId } = require("mongodb");
const { getCollection } = require("../config/db");
const verifyToken = require("../middleware/verifyToken");
const { verifyCreator, verifyAdmin } = require("../middleware/verifyRole");
const { createNotification } = require("../utils/notify");

const router = express.Router();

const CREDITS_PER_DOLLAR_WITHDRAW = 20; // 20 credits = $1 (creator withdraw করার সময়)
const MINIMUM_WITHDRAW_CREDITS = 200; // সর্বনিম্ন 200 credits = $10

/**
 * GET /creator-earnings/:email
 * Withdrawals পেজের উপরে "Creator Total Earnings" দেখানোর জন্য।
 */
router.get("/creator-earnings/:email", verifyToken, verifyCreator, async (req, res) => {
  try {
    if (req.params.email !== req.decoded.email) {
      return res.status(403).send({ message: "Forbidden access" });
    }
    const raisedCredits = req.userFromDb.raisedCredits || 0;
    res.send({
      raisedCredits,
      withdrawableAmount: raisedCredits / CREDITS_PER_DOLLAR_WITHDRAW,
      minimumWithdrawCredits: MINIMUM_WITHDRAW_CREDITS,
      canWithdraw: raisedCredits >= MINIMUM_WITHDRAW_CREDITS,
    });
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

/**
 * POST /withdrawals
 * Creator withdraw রিকোয়েস্ট করে। withdraw_amount ($) সবসময় server-side এ
 * হিসাব করা হয় (20 credits = $1) — client থেকে পাঠানো amount বিশ্বাস করা হয় না।
 */
router.post("/withdrawals", verifyToken, verifyCreator, async (req, res) => {
  try {
    const { withdrawal_credit, payment_system, account_number } = req.body;
    const credits = Number(withdrawal_credit);

    if (!credits || credits < MINIMUM_WITHDRAW_CREDITS) {
      return res
        .status(400)
        .send({ message: `সর্বনিম্ন ${MINIMUM_WITHDRAW_CREDITS} credits withdraw করা যাবে` });
    }

    const creator = req.userFromDb;
    if (credits > (creator.raisedCredits || 0)) {
      return res.status(400).send({ message: "Insufficient credit" });
    }

    const withdrawalsCollection = getCollection("withdrawals");
    const withdrawalDoc = {
      creator_email: creator.email,
      creator_name: creator.name,
      withdrawal_credit: credits,
      withdrawal_amount: credits / CREDITS_PER_DOLLAR_WITHDRAW,
      payment_system,
      account_number,
      withdraw_date: new Date(),
      status: "pending", // pending | approved
    };

    const result = await withdrawalsCollection.insertOne(withdrawalDoc);
    res.send(result);
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

/**
 * GET /withdrawals/creator/:email
 * Creator এর Payment History পেজ।
 */
router.get("/withdrawals/creator/:email", verifyToken, verifyCreator, async (req, res) => {
  try {
    if (req.params.email !== req.decoded.email) {
      return res.status(403).send({ message: "Forbidden access" });
    }
    const withdrawalsCollection = getCollection("withdrawals");
    const withdrawals = await withdrawalsCollection
      .find({ creator_email: req.params.email })
      .sort({ withdraw_date: -1 })
      .toArray();
    res.send(withdrawals);
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

/**
 * GET /withdrawals-pending/admin
 * Admin এর Withdrawal Requests পেজ।
 */
router.get("/withdrawals-pending/admin", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const withdrawalsCollection = getCollection("withdrawals");
    const withdrawals = await withdrawalsCollection.find({ status: "pending" }).toArray();
    res.send(withdrawals);
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

/**
 * PATCH /withdrawals/:id/approve
 * Admin "Payment Success" বাটনে ক্লিক করলে:
 * - status "approved" হবে
 * - creator এর raisedCredits থেকে withdrawal_credit বিয়োগ হবে
 * - creator কে notification যাবে
 */
router.patch("/withdrawals/:id/approve", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const withdrawalsCollection = getCollection("withdrawals");
    const usersCollection = getCollection("users");

    const withdrawal = await withdrawalsCollection.findOne({ _id: new ObjectId(req.params.id) });
    if (!withdrawal) return res.status(404).send({ message: "Withdrawal request পাওয়া যায়নি" });
    if (withdrawal.status !== "pending") {
      return res.status(400).send({ message: "এই request আগেই প্রসেস হয়ে গেছে" });
    }

    await withdrawalsCollection.updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { status: "approved" } }
    );

    await usersCollection.updateOne(
      { email: withdrawal.creator_email },
      { $inc: { raisedCredits: -withdrawal.withdrawal_credit } }
    );

    await createNotification(
      `আপনার ${withdrawal.withdrawal_credit} credits ($${withdrawal.withdrawal_amount}) এর withdrawal রিকোয়েস্ট অনুমোদিত হয়েছে`,
      withdrawal.creator_email,
      "/dashboard/payment-history"
    );

    res.send({ message: "Withdrawal অনুমোদিত হয়েছে" });
  } catch (error) {
    res.status(500).send({ message: "সার্ভার এরর", error: error.message });
  }
});

module.exports = router;
