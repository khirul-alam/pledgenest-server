# PledgeNest — Server

**PledgeNest** একটা crowdfunding প্ল্যাটফর্ম — Supporter, Creator, এবং Admin, এই তিনটা রোলের জন্য আলাদা ফিচার নিয়ে বানানো। এটা তার Express + MongoDB সার্ভার সাইড (Phase 1: ফাউন্ডেশন)।

## ফোল্ডার স্ট্রাকচার

```
pledgenest-server/
├── index.js                     # মেইন এন্ট্রি পয়েন্ট
├── package.json
├── .env.example                 # .env বানানোর টেমপ্লেট (আসল .env গিটে যাবে না)
├── .gitignore
│
├── config/
│   └── db.js                    # MongoDB কানেকশন (connection pooling)
│
├── middleware/
│   ├── verifyToken.js           # JWT verify — প্রাইভেট রুট প্রোটেক্ট করে
│   └── verifyRole.js            # verifySupporter / verifyCreator / verifyAdmin
│
├── routes/                      # সব রুট + লজিক এখানেই (controllers আলাদা করা হয়নি)
│   ├── authRoutes.js            # /jwt, /users, /users/role/:email
│   ├── campaignRoutes.js        # Campaign CRUD + Admin approval/suspend
│   ├── contributionRoutes.js    # Contribution create/approve/reject + pagination
│   ├── withdrawalRoutes.js      # Creator withdraw request + Admin approval
│   ├── paymentRoutes.js         # Stripe credit purchase
│   ├── notificationRoutes.js    # Notification fetch
│   ├── reportRoutes.js          # Report suspicious campaign
│   ├── adminRoutes.js           # Manage Users
│   └── statsRoutes.js           # Creator-home ও Admin-home এর states
│
└── utils/
    ├── firebaseAdminInit.js     # Firebase Admin SDK সেটআপ
    └── notify.js                # createNotification() হেল্পার (সব রুট থেকে ব্যবহৃত)
```

## এখন পর্যন্ত যা কাজ করে (Phase 1 + Phase 2 ✅)

- MongoDB কানেকশন, ইউজার রেজিস্ট্রেশন (default credits), JWT auth, রোল-বেজড মিডলওয়্যার
- **Campaign:** তৈরি (pending status), Explore (approved + not expired), Top Funded, My Campaigns, Update, Delete (refund সহ), Admin approve/reject/suspend/delete
- **Contribution:** তৈরি (credits hold করে), Creator approve/reject (credit ট্রান্সফার + refund লজিক), My Contributions (pagination সহ), Supporter stats
- **Withdrawal:** Creator request (20 credits = $1, ন্যূনতম 200 credits), Admin approval (raisedCredits deduct)
- **Payment (Stripe):** create-payment-intent, payment সেভ + credits বৃদ্ধি, Payment History
- **Notification:** createNotification() হেল্পার সব জায়গা থেকে ব্যবহার হচ্ছে (contribution approve/reject, withdrawal approve, campaign approve/reject, নতুন contribution)
- **Report:** Supporter রিপোর্ট করে, Admin দেখে/resolve করে
- **Admin:** Manage Users (role change, remove), Admin stats

## এখনো বাকি (Phase 3+, ক্লায়েন্ট সাইডে)

- Login/Register পেজ, ImgBB আপলোড ইন্টিগ্রেশন
- Dashboard routes (Supporter/Creator/Admin UI)
- Notification popup UI, Report ফর্ম UI
- Stripe Elements দিয়ে ফ্রন্টএন্ড checkout ফর্ম

## সেটআপ করবেন কীভাবে

```bash
npm install
cp .env.example .env   # তারপর .env এ আসল ভ্যালু বসান
npm run dev
```

`.env` এ যা যা বসাতে হবে:
- `MONGODB_URI` — আপনার MongoDB Atlas connection string
- `JWT_ACCESS_SECRET` — যেকোনো লম্বা random স্ট্রিং
- `FIREBASE_SERVICE_ACCOUNT_BASE64` — Firebase service account JSON এর base64 (utils/firebaseAdminInit.js এ ইনস্ট্রাকশন লেখা আছে)
- `STRIPE_SECRET_KEY` — Stripe test secret key
