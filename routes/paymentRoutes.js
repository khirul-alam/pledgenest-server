const express = require("express");
const { getCollection } = require("../config/db");
const verifyToken = require("../middleware/verifyToken");
const { verifySupporter } = require("../middleware/verifyRole");

const router = express.Router();

// Stripe secret key .env থেকে — না থাকলে dummy mode এ চলবে (README এ নোট আছে)
const stripe = process.env.STRIPE_SECRET_KEY
  ? require("stripe")(process.env.STRIPE_SECRET_KEY)
  : null;

// Credit প্যাকেজ — spec অনুযায়ী ফিক্সড
const CREDIT_PACKAGES = {
  100: 10,
  300: 25,
  800: 60,
  1500: 110,
};

/**
 * POST /create-payment-intent
 * body: { credits: 100 | 300 | 800 | 1500 }
 * price সবসময় সার্ভার-সাইড এ ফিক্সড প্যাকেজ থেকে হিসাব হয় — client থেকে
 * পাঠানো দাম বিশ্বাস করা হয় না (নিরাপত্তার জন্য)।
 */
router.post("/create-payment-intent", verifyToken, verifySupporter, async (req, res) => {
  try {
    const { credits } = req.body;
    const priceInDollars = CREDIT_PACKAGES[credits];

    if (!priceInDollars) {
      return res.status(400).send({ message: "Invalid credit package" });
    }

    if (!stripe) {
      // Stripe key সেট করা না থাকলে dummy client secret রিটার্ন করা হচ্ছে,
      // যাতে ফ্রন্টএন্ড ডেভেলপমেন্ট আটকে না থাকে (README এ dummy payment এর কথা বলা আছে)
      return res.send({ clientSecret: "dummy_client_secret_stripe_key_not_configured" });
    }

    const paymentIntent = await stripe.paymentIntents.create({
      amount: priceInDollars * 100, // Stripe সেন্টে কাজ করে
      currency: "usd",
      metadata: { credits, supporter_email: req.decoded.email },
    });

    res.send({ clientSecret: paymentIntent.client_secret });
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

/**
 * POST /payments
 * পেমেন্ট সফল হওয়ার পর client এই রুট কল করবে:
 * - payment info সেভ হবে
 * - Supporter এর credits বাড়বে
 */
router.post("/payments", verifyToken, verifySupporter, async (req, res) => {
  try {
    const { credits, transactionId, payment_system } = req.body;

    const priceInDollars = CREDIT_PACKAGES[credits];
    if (!priceInDollars) {
      return res.status(400).send({ message: "Invalid credit package" });
    }

    const paymentsCollection = getCollection("payments");
    const usersCollection = getCollection("users");

    const paymentDoc = {
      supporter_email: req.decoded.email,
      supporter_name: req.userFromDb.name,
      credits: Number(credits),
      price: priceInDollars,
      transactionId: transactionId || `dummy_txn_${Date.now()}`,
      payment_system: payment_system || "stripe",
      paymentDate: new Date(),
    };

    const result = await paymentsCollection.insertOne(paymentDoc);

    await usersCollection.updateOne(
      { email: req.decoded.email },
      { $inc: { credits: Number(credits) } }
    );

    res.send(result);
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

/**
 * GET /payments/supporter/:email
 * Supporter এর Payment History পেজ।
 */
router.get("/payments/supporter/:email", verifyToken, verifySupporter, async (req, res) => {
  try {
    if (req.params.email !== req.decoded.email) {
      return res.status(403).send({ message: "Forbidden access" });
    }
    const paymentsCollection = getCollection("payments");
    const payments = await paymentsCollection
      .find({ supporter_email: req.params.email })
      .sort({ paymentDate: -1 })
      .toArray();
    res.send(payments);
  } catch (error) {
    res.status(500).send({ message: "Server error", error: error.message });
  }
});

module.exports = router;
