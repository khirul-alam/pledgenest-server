const { MongoClient, ServerApiVersion } = require("mongodb");
require("dotenv").config();

const uri = process.env.MONGODB_URI;

if (!uri) {
  console.error("❌ MONGODB_URI .env ফাইলে পাওয়া যায়নি। .env.example দেখে .env বানান।");
  process.exit(1);
}

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

let db = null;

/**
 * MongoDB এর সাথে একবার কানেক্ট করে db instance রিটার্ন করে।
 * পুরো অ্যাপে এই একই db instance ব্যবহার হবে (connection pooling)।
 */
async function connectDB() {
  if (db) return db;

  try {
    await client.connect();

    // কানেকশন ভেরিফাই করার জন্য ping
    await client.db("admin").command({ ping: 1 });

    db = client.db("pledgenestDB");
    console.log("✅ MongoDB এর সাথে সফলভাবে কানেক্ট হয়েছে");
    return db;
  } catch (error) {
    console.error("❌ MongoDB কানেকশন ব্যর্থ:", error.message);
    process.exit(1);
  }
  // ইনডেক্স তৈরি — বারবার query হওয়া ফিল্ডগুলোতে (email lookup, campaign filter)
    // পারফরম্যান্স বাড়ানোর জন্য। প্রথমবার চালানোর সময়ই তৈরি হয়, এরপর no-op।
    await db.collection("users").createIndex({ email: 1 }, { unique: true });
    await db.collection("campaigns").createIndex({ status: 1, deadline: 1 });
    await db.collection("contributions").createIndex({ supporter_email: 1 });
    await db.collection("contributions").createIndex({ creator_email: 1, status: 1 });
    await db.collection("notifications").createIndex({ toEmail: 1 });
}

/**
 * নির্দিষ্ট একটা collection রিটার্ন করার হেল্পার ফাংশন।
 * ব্যবহার: const usersCollection = getCollection("users");
 */
function getCollection(name) {
  if (!db) {
    throw new Error("Database এখনো কানেক্ট হয়নি। আগে connectDB() কল করুন।");
  }
  return db.collection(name);
}

/**
 * অ্যাপ বন্ধ হলে MongoDB কানেকশন gracefully বন্ধ করে।
 */
async function closeDB() {
  try {
    if (client) {
      await client.close();
      db = null;
      console.log("🔌 MongoDB কানেকশন বন্ধ করা হয়েছে");
    }
  } catch (error) {
    console.error("MongoDB কানেকশন বন্ধ করতে সমস্যা:", error.message);
  }
}

// অ্যাপ বন্ধ হলে কানেকশন ক্লোজ করা
process.on("SIGINT", async () => {
  await closeDB();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await closeDB();
  process.exit(0);
});

module.exports = { connectDB, getCollection, closeDB, client };