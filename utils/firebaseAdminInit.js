const admin = require("firebase-admin");
require("dotenv").config();

/**
 * Firebase Admin SDK ইনিশিয়ালাইজ করে।
 * সার্ভিস অ্যাকাউন্ট JSON টা .env এ base64 আকারে রাখা হয়েছে, কারণ multi-line JSON
 * সরাসরি .env এ রাখা ঝামেলার। কিভাবে বানাবেন (README তেও লেখা থাকবে):
 *
 * 1) Firebase Console > Project Settings > Service Accounts > Generate New Private Key
 * 2) ডাউনলোড হওয়া JSON ফাইলটাকে base64 এ কনভার্ট করুন:
 *    Mac/Linux: base64 -i serviceAccountKey.json | tr -d '\n'
 *    Windows (PowerShell): [Convert]::ToBase64String([IO.File]::ReadAllBytes("serviceAccountKey.json"))
 * 3) ফলাফলটা .env এ FIREBASE_SERVICE_ACCOUNT_BASE64= এর পরে বসান
 *
 * ⚠️ serviceAccountKey.json ফাইলটা কখনো GitHub এ পুশ করবেন না — .gitignore এ রাখুন।
 */
function initFirebaseAdmin() {
  if (admin.apps.length > 0) return admin;

  const base64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;

  if (!base64) {
    console.warn(
      "⚠️ FIREBASE_SERVICE_ACCOUNT_BASE64 পাওয়া যায়নি। Firebase token verification কাজ করবে না।"
    );
    return null;
  }

  const decoded = Buffer.from(base64, "base64").toString("utf-8");
  const serviceAccount = JSON.parse(decoded);

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });

  return admin;
}

module.exports = { initFirebaseAdmin, admin };
