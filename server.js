const express = require("express");
const axios = require("axios");
const cors = require("cors");   // 👈 ADD THIS
require("dotenv").config();

const app = express();

app.use(cors());                // 👈 ADD THIS (IMPORTANT POSITION)
app.use(express.json());

const CONSUMER_KEY = process.env.CONSUMER_KEY;
const CONSUMER_SECRET = process.env.CONSUMER_SECRET;

let paymentStatus = {};


console.log("KEY:", CONSUMER_KEY);
console.log("SECRET:", CONSUMER_SECRET);

// 👉 Get access token
app.get("/token", async (req, res) => {
  try {
    const auth = Buffer.from(
      `${CONSUMER_KEY}:${CONSUMER_SECRET}`
    ).toString("base64");

    const response = await axios.get(
      "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials",
      {
        headers: {
          Authorization: `Basic ${auth}`
        }
      }
    );

    res.json(response.data);

  } catch (error) {
    console.error(error.response?.data || error.message);
    res.status(500).json({ error: "Failed to get token" });
  }
});


// 🔥 STK PUSH ROUTE
app.post("/stkpush", async (req, res) => {
  console.log("STK HIT:", req.body);
  try {
    const { phone, amount } = req.body;

    const auth = Buffer.from(
      `${CONSUMER_KEY}:${CONSUMER_SECRET}`
    ).toString("base64");

    const tokenRes = await axios.get(
      "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials",
      {
        headers: { Authorization: `Basic ${auth}` }
      }
    );

    const token = tokenRes.data.access_token;

    const date = new Date();

    const timestamp =
    date.getFullYear() +
    ("0" + (date.getMonth() + 1)).slice(-2) +
    ("0" + date.getDate()).slice(-2) +
    ("0" + date.getHours()).slice(-2) +
    ("0" + date.getMinutes()).slice(-2) +
    ("0" + date.getSeconds()).slice(-2);

    const SHORTCODE = "174379";
    const PASSKEY = "bfb279f9aa9bdbcf158e97dd71a467cd2e0c893059b10f78e6b72ada1ed2c919";

    const password = Buffer.from(
      SHORTCODE + PASSKEY + timestamp
    ).toString("base64");

    console.log("TOKEN:", token);
    console.log("TIMESTAMP:", timestamp);
    console.log("PASSWORD:", password);

    const response = await axios.post(
    "https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest",
    {
        BusinessShortCode: "174379",
        Password: password,
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: Number(amount),
        PartyA: phone,
        PartyB: "174379",
        PhoneNumber: phone,
        CallBackURL: "https://mydomain.com/mpesa-express-simulate/",
        AccountReference: "Test",
        TransactionDesc: "Test"
    },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        }
      }
    );

    console.log("STK RESPONSE:", response.data);

    res.json(response.data);

  } catch (error) {
    console.error(error.response?.data || error.message);
    res.status(500).json({ error: "STK failed" });
  }
});

app.post("/callback", (req, res) => {
  console.log("📩 CALLBACK RECEIVED:");

  const callback = req.body.Body.stkCallback;

  const resultCode = callback.ResultCode;
  const resultDesc = callback.ResultDesc;

  console.log("ResultCode:", resultCode);
  console.log("ResultDesc:", resultDesc);

  // ✅ If successful payment
  if (resultCode === 0) {
    const metadata = callback.CallbackMetadata.Item;

    let amount, phone, receipt;

    metadata.forEach(item => {
      if (item.Name === "Amount") amount = item.Value;
      if (item.Name === "PhoneNumber") phone = item.Value;
      if (item.Name === "MpesaReceiptNumber") receipt = item.Value;
    });

    console.log("✅ PAYMENT SUCCESS");
    console.log("Amount:", amount);
    console.log("Phone:", phone);
    console.log("Receipt:", receipt);

    paymentStatus[phone] = {
      status: "success",
      amount,
      receipt
    };

  } else {
    console.log("❌ PAYMENT FAILED OR CANCELLED");

    paymentStatus["failed"] = {
      status: "failed"
    };
  }

  res.status(200).send("OK");
});

// 🔍 CHECK PAYMENT STATUS
app.get("/status/:phone", (req, res) => {
  const phone = req.params.phone;

  if (paymentStatus[phone]) {
    res.json(paymentStatus[phone]);
  } else {
    res.json({ status: "pending" });
  }
});

app.listen(5000, () => {
  console.log("Server running on port 5000");
});