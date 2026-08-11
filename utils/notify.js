const { getCollection } = require("../config/db");

/**
 * createNotification()
 * ---------------------
 * অ্যাসাইনমেন্টে বলা format অনুযায়ী notification বানিয়ে notifications
 * কালেকশনে সেভ করে। এই ফাংশনটা অন্য রুট থেকে (contribution approve/reject,
 * withdrawal approve, campaign approve/reject, নতুন contribution তৈরি) কল হবে।
 *
 * @param {string} message   - যেমন: "Your Contribution of 100 credits to X was approved by Y"
 * @param {string} toEmail   - যাকে নোটিফিকেশন পাঠানো হচ্ছে
 * @param {string} actionRoute - ক্লিক করলে কোথায় যাবে, যেমন "/dashboard/supporter-home"
 */
async function createNotification(message, toEmail, actionRoute) {
  const notificationsCollection = getCollection("notifications");
  await notificationsCollection.insertOne({
    message,
    toEmail,
    actionRoute,
    time: new Date(),
  });
}

module.exports = { createNotification };
