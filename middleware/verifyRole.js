const { getCollection } = require("../config/db");

/**
 * নির্দিষ্ট রোল চেক করার জেনেরিক ফাংশন।
 * verifyToken এর পরে ব্যবহার হবে, কারণ req.decoded.email দরকার।
 *
 * ব্যবহার: router.get('/route', verifyToken, verifyRole('admin'), handler)
 */
function verifyRole(...allowedRoles) {
  return async (req, res, next) => {
    try {
      const email = req.decoded?.email;
      if (!email) {
        return res.status(401).send({ message: "Unauthorized access" });
      }

      const usersCollection = getCollection("users");
      const user = await usersCollection.findOne({ email });

      if (!user) {
        return res.status(404).send({ message: "ব্যবহারকারী পাওয়া যায়নি" });
      }

      if (!allowedRoles.includes(user.role)) {
        return res.status(403).send({ message: "Forbidden access: এই রোলের অনুমতি নেই" });
      }

      req.userFromDb = user; // পরে কন্ট্রোলারে দরকার হতে পারে (credits, name ইত্যাদি)
      next();
    } catch (error) {
      res.status(500).send({ message: "সার্ভার এরর", error: error.message });
    }
  };
}

// সুবিধার জন্য শর্টকাট মিডলওয়্যার
const verifySupporter = verifyRole("supporter");
const verifyCreator = verifyRole("creator");
const verifyAdmin = verifyRole("admin");
const verifyCreatorOrAdmin = verifyRole("creator", "admin");

module.exports = {
  verifyRole,
  verifySupporter,
  verifyCreator,
  verifyAdmin,
  verifyCreatorOrAdmin,
};
