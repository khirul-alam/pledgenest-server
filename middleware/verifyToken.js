const jwt = require("jsonwebtoken");
require("dotenv").config();

/**
 * verifyToken মিডলওয়্যার
 * -----------------------
 * ফ্লো: Login/Register সফল হলে server /jwt রুট থেকে একটা JWT ইস্যু করবে
 * (payload এ থাকবে শুধু email)। Client সেটা localStorage এ রাখবে এবং
 * প্রতিটা secure API কলের সাথে Authorization: Bearer <token> হেডারে পাঠাবে।
 *
 * এই মিডলওয়্যার সেই টোকেন যাচাই করে req.decoded এ email বসিয়ে দেয়,
 * যাতে পরের কন্ট্রোলারে req.decoded.email ব্যবহার করা যায়।
 *
 * এটা fix করে "reload করলে private route থেকে login এ redirect হয়ে যাওয়া"
 * বাগটাও — কারণ token localStorage এ persist থাকে, memory তে না।
 */
function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).send({ message: "Unauthorized access: টোকেন পাওয়া যায়নি" });
  }

  const token = authHeader.split(" ")[1];

  jwt.verify(token, process.env.JWT_ACCESS_SECRET, (err, decoded) => {
    if (err) {
      return res.status(401).send({ message: "Unauthorized access: টোকেন ইনভ্যালিড বা মেয়াদোত্তীর্ণ" });
    }
    req.decoded = decoded;
    next();
  });
}

module.exports = verifyToken;
